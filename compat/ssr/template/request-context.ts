import { AsyncLocalStorage } from 'node:async_hooks';

interface RequestIdentity {
  token: string | undefined;
}

/**
 * Per-request identity, the way server middleware usually carries it. Held on
 * `globalThis`: `ng build` bundles server.ts and the application separately, so
 * a module-level instance would exist twice.
 */
const holder = globalThis as { requestContext?: AsyncLocalStorage<RequestIdentity> };
export const requestContext = (holder.requestContext ??= new AsyncLocalStorage<RequestIdentity>());
