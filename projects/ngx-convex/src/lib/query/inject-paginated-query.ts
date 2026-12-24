import { computed, signal, untracked, type Signal } from '@angular/core';
import type { ConvexClient } from 'convex/browser';
import { CONVEX_CLIENT } from '../core/config';
import type { QueryReference, ReturnOf, SkipToken, WithInjector, ArgsOf } from '../core/types';
import { resolveInjector } from '../util/compat';
import { functionName, sameTarget, targetSource, type Target } from '../util/args';
import { deliverCached } from '../util/cached-result';
import { connectReactive } from '../util/reactive';

/** Mirrors `PaginationStatus` from `convex/browser`. */
export type PaginationStatus = 'LoadingFirstPage' | 'CanLoadMore' | 'LoadingMore' | 'Exhausted';

/** Item type of a paginated query (`PaginationResult<Item>`). */
export type PaginatedItem<Query extends QueryReference> = ReturnOf<Query> extends { page: (infer Item)[] } ? Item : unknown;

/** Arguments of a paginated query without `paginationOpts`. */
export type PaginatedArgs<Query extends QueryReference> = Omit<ArgsOf<Query>, 'paginationOpts'>;

export interface PaginatedQueryOptions extends WithInjector {
  /** Size of the first page. */
  initialNumItems: number;
  /** Reading `results()` while the query is in error throws that error. Defaults to `false`. */
  throwOnError?: boolean;
}

export interface ConvexPaginatedQuery<Item> {
  /** All loaded items, across pages, kept up to date in real time. */
  readonly results: Signal<Item[]>;
  readonly status: Signal<PaginationStatus | 'Skipped'>;
  readonly error: Signal<Error | undefined>;
  readonly isLoading: Signal<boolean>;
  readonly canLoadMore: Signal<boolean>;
  /** Requests `numItems` more items. Returns `false` if nothing was started. */
  loadMore(numItems: number): boolean;
}

/** What the Convex client reports for the pages loaded so far. */
interface Pages<Item> {
  results: Item[];
  status: PaginationStatus | 'Skipped';
  loadMore: (numItems: number) => boolean;
}

interface PaginatedState<Item> extends Pages<Item> {
  error: Error | undefined;
}

/**
 * Live, paginated query (React `usePaginatedQuery`). The server function must
 * take `paginationOpts` and return `ctx.db.query(...).paginate(paginationOpts)`.
 * Changing the arguments restarts from the first page.
 */
export function injectPaginatedQuery<Query extends QueryReference>(
  query: Query,
  args: PaginatedArgs<Query> | SkipToken | (() => PaginatedArgs<Query> | SkipToken),
  options: PaginatedQueryOptions,
): ConvexPaginatedQuery<PaginatedItem<Query>> {
  type Item = PaginatedItem<Query>;
  const injector = resolveInjector(options.injector);
  const client = injector.get(CONVEX_CLIENT);
  const state = signal<PaginatedState<Item>>(emptyState('LoadingFirstPage'));

  connectReactive(injector, targetSource(functionName(query), args), sameTarget, (target: Target) => {
    state.set(emptyState(target.skip ? 'Skipped' : 'LoadingFirstPage'));
    if (target.skip) return () => undefined;
    const request = { args: target.args, initialNumItems: options.initialNumItems };
    return subscribe<Item>(client, query, request, {
      success: ({ results, status, loadMore }) => state.set({ results, status, loadMore, error: undefined }),
      error: (error) => state.update((current) => ({ ...current, error })),
    });
  });

  return toPaginatedQuery(state, options.throwOnError);
}

function emptyState<Item>(status: PaginatedState<Item>['status']): PaginatedState<Item> {
  return { results: [], status, loadMore: () => false, error: undefined };
}

/** Opens the live subscription. */
function subscribe<Item>(
  client: ConvexClient,
  query: QueryReference,
  { args, initialNumItems }: { args: Target['args']; initialNumItems: number },
  on: { success: (pages: Pages<Item>) => void; error: (error: Error) => void },
): () => void {
  // The client calls back with `undefined` while the first page is loading.
  const success = (value: unknown) => {
    if (value) on.success(value as Pages<Item>);
  };
  const handle = client.onPaginatedUpdate_experimental(query, args, { initialNumItems }, success, on.error);
  deliverCached(handle, { success, error: on.error });
  return () => handle();
}

/** Exposes a state signal as the public `ConvexPaginatedQuery` shape. */
function toPaginatedQuery<Item>(state: Signal<PaginatedState<Item>>, throwOnError = false): ConvexPaginatedQuery<Item> {
  const error = computed(() => state().error);
  const status = computed(() => state().status);
  return {
    results: computed(() => {
      const { results, error } = state();
      if (throwOnError && error) throw error;
      return results;
    }),
    status,
    error,
    isLoading: computed(() => !error() && (status() === 'LoadingFirstPage' || status() === 'LoadingMore')),
    canLoadMore: computed(() => status() === 'CanLoadMore'),
    loadMore: (numItems) => untracked(state).loadMore(numItems),
  };
}
