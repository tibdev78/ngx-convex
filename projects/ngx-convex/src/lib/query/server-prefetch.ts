import { makeStateKey, NgZone, TransferState, type Injector } from '@angular/core';
import { convexToJson, jsonToConvex, type JSONValue, type Value } from 'convex/values';
import { CONVEX_CONFIG } from '../core/config';
import { CONVEX_HTTP_CLIENT } from '../core/provide-convex';
import type { QueryReference } from '../core/types';
import { toError, type Target } from '../util/args';
import { addPendingTask } from '../util/compat';
import { withTimeout } from '../util/timeout';

/** What a server render hands over to the browser for one query. */
export interface TransferredResult {
  /** The value the server rendered, or `undefined` if there is none. */
  read(): unknown;
  write(value: unknown): void;
  remove(): void;
}

/**
 * The slot of a query in Angular's `TransferState`. That state is JSON in the
 * page, so values go through Convex's own encoding: plain JSON throws on a
 * `bigint` and loses bytes, `NaN` and `Infinity`.
 */
export function transferredResult(injector: Injector, target: Target): TransferredResult {
  const transferState = injector.get(TransferState, null);
  const key = makeStateKey<JSONValue>(`convex:${target.key}`);
  return {
    read: () => (transferState?.hasKey(key) ? jsonToConvex(transferState.get(key, null)) : undefined),
    write: (value) => transferState?.set(key, convexToJson(value as Value)),
    remove: () => transferState?.remove(key),
  };
}

/**
 * Runs a query once over HTTP while the server renders, and holds the render
 * until it settles. Returns a function that drops the result.
 */
export function prefetchOnServer(
  injector: Injector,
  query: QueryReference,
  target: Target,
  on: { success: (value: unknown) => void; error: (error: Error) => void },
): () => void {
  const { timeoutMs } = injector.get(CONVEX_CONFIG).ssr;
  const http = injector.get(CONVEX_HTTP_CLIENT);
  const done = addPendingTask(injector);
  let cancelled = false;
  // zone.js counts pending timers and requests: inside the zone, they would
  // hold the render until they end, even once the query has settled.
  const request = injector
    .get(NgZone)
    .runOutsideAngular(() =>
      withTimeout(http.query(query, target.args), timeoutMs, `SSR prefetch timed out after ${timeoutMs}ms`),
    );
  request
    .then((value) => {
      if (!cancelled) on.success(value);
    })
    .catch((error: unknown) => {
      if (!cancelled) on.error(toError(error));
    })
    .finally(done);
  return () => {
    cancelled = true;
    done();
  };
}
