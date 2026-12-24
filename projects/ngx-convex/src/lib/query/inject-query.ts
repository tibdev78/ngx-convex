import { computed, signal, type Injector, type Signal } from '@angular/core';
import type { ConvexClient } from 'convex/browser';
import { CONVEX_CLIENT, CONVEX_CONFIG } from '../core/config';
import type {
  ArgsInput,
  ArgsOf,
  EmptyArgs,
  QueryReference,
  ReturnOf,
  WithInjector,
} from '../core/types';
import { resolveInjector } from '../util/compat';
import { functionName, sameTarget, targetSource, type Target } from '../util/args';
import { deliverCached } from '../util/cached-result';
import { connectReactive } from '../util/reactive';
import { prefetchOnServer, transferredResult } from './server-prefetch';

/** Lifecycle of a query. */
export type QueryStatus = 'pending' | 'success' | 'error' | 'skipped';

export interface QueryOptions<T> extends WithInjector {
  /** Value exposed while the first result is loading. */
  initialValue?: T;
  /**
   * Keep showing the previous result while the arguments change and the new
   * result loads. Defaults to `false` (data resets to `initialValue`).
   */
  keepPreviousData?: boolean;
  /** Set to `false` to skip the SSR prefetch of this query. Defaults to `true`. */
  ssr?: boolean;
  /**
   * Reading the data while the query is in error throws that error (React's
   * `throwOnError`): it reaches Angular's `ErrorHandler`, or the `@error` block
   * of a surrounding `@defer`. Defaults to `false` (read `error()` instead).
   */
  throwOnError?: boolean;
}

/**
 * A live Convex query. Calling it returns the latest data (same as `data()`).
 */
export interface ConvexQuery<T> extends Signal<T | undefined> {
  readonly data: Signal<T | undefined>;
  readonly error: Signal<Error | undefined>;
  readonly status: Signal<QueryStatus>;
  /** `true` until the first result (or error) for the current arguments. */
  readonly isLoading: Signal<boolean>;
  readonly isSuccess: Signal<boolean>;
  readonly isError: Signal<boolean>;
  readonly isSkipped: Signal<boolean>;
}

interface QueryState<T> {
  status: QueryStatus;
  data: T | undefined;
  error: Error | undefined;
}

/**
 * Subscribes to a Convex query and exposes its result as Signals.
 *
 * ```ts
 * readonly todos = injectQuery(api.todos.list, () => ({ done: this.filter() }));
 * // template: @for (t of todos(); track t._id) { ... }
 * ```
 *
 * - `args` may be static, `'skip'`, or a function reading signals: the
 *   subscription is replaced whenever the serialized arguments change.
 * - The subscription is released when the injection context is destroyed.
 * - Identical subscriptions are deduplicated by the Convex client.
 */
export function injectQuery<Query extends QueryReference>(
  query: Query,
  ...rest: QueryRest<Query>
): ConvexQuery<ReturnOf<Query>> {
  const [args, options = {}] = rest as [ArgsInput<Query> | undefined, QueryOptions<ReturnOf<Query>>?];
  const injector = resolveInjector(options.injector);
  return createQuery(injector, query, args ?? {}, options);
}

/** `args` is optional for functions without arguments (see {@link OptionalArgs}). */
export type QueryRest<Query extends QueryReference> = ArgsOf<Query> extends EmptyArgs
  ? [args?: ArgsInput<Query>, options?: QueryOptions<ReturnOf<Query>>]
  : [args: ArgsInput<Query>, options?: QueryOptions<ReturnOf<Query>>];

/** Told of what a query returns. */
interface QueryObserver {
  success: (value: unknown) => void;
  error: (error: Error) => void;
}

/** Gets the results of a query for one target, until the returned function is called. */
type QuerySource = (target: Target, on: QueryObserver) => () => void;

const NOTHING_TO_RELEASE = () => undefined;

function createQuery<T>(
  injector: Injector,
  query: QueryReference,
  args: unknown,
  options: QueryOptions<T>,
): ConvexQuery<T> {
  const initial: QueryState<T> = { status: 'pending', data: options.initialValue, error: undefined };
  const state = signal(initial);
  const { isServer } = injector.get(CONVEX_CONFIG);
  const source = isServer ? serverSource(injector, query, options.ssr) : liveSource(injector, query);
  const observer: QueryObserver = {
    success: (value) => state.set({ status: 'success', data: value as T, error: undefined }),
    error: (error) => state.update(({ data }) => ({ status: 'error', data, error })),
  };

  connectReactive(injector, targetSource(functionName(query), args), sameTarget, (target: Target) => {
    if (target.skip) {
      state.set({ ...initial, status: 'skipped' });
      return NOTHING_TO_RELEASE;
    }
    state.update(({ data }) => (options.keepPreviousData ? { ...initial, data } : initial));
    return source(target, observer);
  });

  return toConvexQuery(state, options.throwOnError);
}

/** On the server: one HTTP request, whose result is handed over to the browser. */
function serverSource(injector: Injector, query: QueryReference, enabled = true): QuerySource {
  if (!enabled || !injector.get(CONVEX_CONFIG).ssr.prefetch) return () => NOTHING_TO_RELEASE;
  return (target, on) =>
    prefetchOnServer(injector, query, target, {
      success: (value) => {
        on.success(value);
        transferredResult(injector, target).write(value);
      },
      error: on.error,
    });
}

/** In the browser: what the server rendered, if anything, then the live subscription. */
function liveSource(injector: Injector, query: QueryReference): QuerySource {
  const client = injector.get(CONVEX_CLIENT);
  return (target, on) => {
    const transferred = transferredResult(injector, target);
    const rendered = transferred.read();
    if (rendered !== undefined) on.success(rendered);
    return subscribe(client, query, target, {
      success: (value) => {
        transferred.remove();
        on.success(value);
      },
      error: (error) => {
        transferred.remove();
        on.error(error);
      },
    });
  };
}

/** Opens the live subscription. */
function subscribe(client: ConvexClient, query: QueryReference, target: Target, on: QueryObserver): () => void {
  const unsubscribe = client.onUpdate(query, target.args, on.success, on.error);
  deliverCached(unsubscribe, on);
  return () => unsubscribe();
}

/** Exposes a state signal as the public `ConvexQuery` shape. */
function toConvexQuery<T>(state: Signal<QueryState<T>>, throwOnError = false): ConvexQuery<T> {
  const data = computed(() => {
    const { status, data, error } = state();
    if (throwOnError && status === 'error') throw error;
    return data;
  });
  const status = computed(() => state().status);
  return Object.assign(data, {
    data,
    error: computed(() => state().error),
    status,
    isLoading: computed(() => status() === 'pending'),
    isSuccess: computed(() => status() === 'success'),
    isError: computed(() => status() === 'error'),
    isSkipped: computed(() => status() === 'skipped'),
  }) as ConvexQuery<T>;
}
