import { computed, DestroyRef, effect, signal, untracked, type Signal, type WritableSignal } from '@angular/core';
import type { ConvexClient } from 'convex/browser';
import { CONVEX_CLIENT } from '../core/config';
import type { QueryReference, WithInjector } from '../core/types';
import { resolveInjector } from '../util/compat';
import { functionName, toTarget, type Target } from '../util/args';
import { deliverCached } from '../util/cached-result';

/** One entry of {@link injectQueries}. */
export interface QueryRequest {
  query: QueryReference;
  args?: Record<string, unknown> | 'skip';
}

/** `value`, `Error` when the query failed, `undefined` while loading or skipped. */
export type QueriesResult<R extends Record<string, QueryRequest>> = {
  [K in keyof R]: unknown | Error | undefined;
};

interface Wanted {
  query: QueryReference;
  target: Target;
}

interface Live {
  target: Target;
  unsubscribe: () => void;
}

/**
 * Subscribes to a dynamic set of queries at once (React `useQueries`).
 * Entries whose identity is unchanged keep their subscription and value.
 *
 * ```ts
 * readonly rows = injectQueries(() =>
 *   Object.fromEntries(this.ids().map((id) => [id, { query: api.items.get, args: { id } }])),
 * );
 * ```
 */
export function injectQueries<R extends Record<string, QueryRequest>>(
  requests: R | (() => R),
  options: WithInjector = {},
): Signal<QueriesResult<R>> {
  const injector = resolveInjector(options.injector);
  const client = injector.get(CONVEX_CLIENT);
  const values = signal<Record<string, unknown>>({});
  const subscriptions = subscriptionSet(client, values);

  if (typeof requests === 'function') {
    const ref = effect(() => {
      const next = requests();
      untracked(() => subscriptions.sync(next));
    }, { injector });
    injector.get(DestroyRef).onDestroy(() => ref.destroy());
  } else {
    untracked(() => subscriptions.sync(requests));
  }
  injector.get(DestroyRef).onDestroy(() => subscriptions.close());

  return computed(() => values() as QueriesResult<R>);
}

/** The live subscriptions behind `values`, one per entry. */
function subscriptionSet(client: ConvexClient, values: WritableSignal<Record<string, unknown>>) {
  const live = new Map<string, Live>();

  const release = (key: string, entry: Live) => {
    entry.unsubscribe();
    live.delete(key);
    values.update((v) => omit(v, key));
  };

  const open = (key: string, { query, target }: Wanted) => {
    const set = (value: unknown) => {
      if (live.get(key)?.target.key === target.key) values.update((v) => ({ ...v, [key]: value }));
    };
    const handle = client.onUpdate(query, target.args, set, set);
    live.set(key, { target, unsubscribe: () => handle() });
    deliverCached(handle, { success: set, error: set });
  };

  const sync = (next: Record<string, QueryRequest>) => {
    const wanted = wantedEntries(next);
    for (const [key, entry] of live) {
      if (wanted.get(key)?.target.key !== entry.target.key) release(key, entry);
    }
    for (const [key, entry] of wanted) {
      if (!live.has(key) && !entry.target.skip) open(key, entry);
    }
  };

  const close = () => {
    for (const entry of live.values()) entry.unsubscribe();
    live.clear();
  };

  return { sync, close };
}

function wantedEntries(requests: Record<string, QueryRequest>): Map<string, Wanted> {
  return new Map(
    Object.entries(requests).map(([key, { query, args }]) => [
      key,
      { query, target: toTarget(functionName(query), args ?? {}) },
    ]),
  );
}

function omit(record: Record<string, unknown>, key: string): Record<string, unknown> {
  const { [key]: _removed, ...rest } = record;
  return rest;
}
