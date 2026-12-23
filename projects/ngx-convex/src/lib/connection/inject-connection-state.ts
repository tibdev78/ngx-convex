import { DestroyRef, signal, type Signal } from '@angular/core';
import type { ConnectionState } from 'convex/browser';
import { CONVEX_CLIENT } from '../core/config';
import type { WithInjector } from '../core/types';
import { resolveInjector } from '../util/compat';

/** State of a client that never opened its WebSocket. */
const DISCONNECTED: ConnectionState = {
  hasInflightRequests: false,
  isWebSocketConnected: false,
  timeOfOldestInflightRequest: null,
  hasEverConnected: false,
  connectionCount: 0,
  connectionRetries: 0,
  inflightMutations: 0,
  inflightActions: 0,
};

/**
 * WebSocket / in-flight state of the client (React `useConvexConnectionState`).
 * On the server the client is disabled: the state stays disconnected.
 */
export function injectConvexConnectionState(options: WithInjector = {}): Signal<ConnectionState> {
  const injector = resolveInjector(options.injector);
  const client = injector.get(CONVEX_CLIENT);
  const state = signal<ConnectionState>(client.disabled ? DISCONNECTED : client.connectionState());
  const unsubscribe = client.subscribeToConnectionState((next) => state.set(next));
  injector.get(DestroyRef).onDestroy(() => unsubscribe());
  return state.asReadonly();
}
