import { PLATFORM_ID, TransferState, makeStateKey } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideConvex, CONVEX_HTTP_CLIENT, injectConvex } from '../core/provide-convex';
import { injectConvexConnectionState } from '../connection/inject-connection-state';
import type { ConvexSsrOptions } from '../core/config';
import { flush, setup } from '../../test/helpers';
import { listTodos, type Todo } from '../../test/refs';
import { injectQuery, type QueryOptions } from './inject-query';

const SAMPLE: Todo[] = [{ _id: '1', text: 'a' }];
const DEPLOYMENT_URL = 'https://happy-otter-123.convex.cloud';

/** The library as a server render sees it: real disabled client, fake HTTP. */
function setupServer(query: () => Promise<unknown>, ssr?: ConvexSsrOptions) {
  const http = { query: vi.fn(query) };
  TestBed.configureTestingModule({
    providers: [
      { provide: PLATFORM_ID, useValue: 'server' },
      provideConvex({ url: DEPLOYMENT_URL, ssr }),
      { provide: CONVEX_HTTP_CLIENT, useValue: http },
    ],
  });
  const todos = (options: QueryOptions<Todo[]> = {}) =>
    TestBed.runInInjectionContext(() => injectQuery(listTodos, {}, options));
  return { http, todos, transfer: TestBed.inject(TransferState) };
}

describe('server rendering', () => {
  it('opens no WebSocket client', () => {
    setupServer(() => Promise.resolve(SAMPLE));
    expect(TestBed.runInInjectionContext(() => injectConvex()).disabled).toBe(true);
  });

  it('fetches a query once over HTTP and ships it through TransferState', async () => {
    const { http, todos, transfer } = setupServer(() => Promise.resolve(SAMPLE));
    const query = todos();
    await flush();
    expect(query.status()).toBe('success');
    expect(query()).toEqual(SAMPLE);
    expect(http.query).toHaveBeenCalledTimes(1);
    expect(transfer.toJson()).toContain('todos:list');
  });

  it('does not fetch when the prefetch is off, globally or for one query', async () => {
    const { http, todos } = setupServer(() => Promise.resolve(SAMPLE), { prefetch: false });
    expect(todos().status()).toBe('pending');
    await flush();
    expect(http.query).not.toHaveBeenCalled();

    TestBed.resetTestingModule();
    const other = setupServer(() => Promise.resolve(SAMPLE));
    other.todos({ ssr: false });
    await flush();
    expect(other.http.query).not.toHaveBeenCalled();
  });

  it('renders the error of a failed prefetch and transfers nothing', async () => {
    const { todos, transfer } = setupServer(() => Promise.reject(new Error('boom')));
    const query = todos();
    await flush();
    expect(query.error()?.message).toBe('boom');
    expect(transfer.isEmpty).toBe(true);
  });

  it('exposes a disconnected state instead of throwing', () => {
    setupServer(() => Promise.resolve(SAMPLE));
    const state = TestBed.runInInjectionContext(() => injectConvexConnectionState());
    expect(state().isWebSocketConnected).toBe(false);
    expect(state().hasEverConnected).toBe(false);
    expect(state().hasInflightRequests).toBe(false);
  });
});

describe('hydration', () => {
  it('starts from the transferred value, then follows the live query', async () => {
    // Same key as the server render: taken from a real server prefetch.
    const key = await serverKey();
    TestBed.resetTestingModule();
    const { convex, injector } = setup();
    TestBed.inject(TransferState).set(makeStateKey<Todo[]>(key), SAMPLE);
    const todos = injectQuery(listTodos, {}, { injector });
    expect(todos.status()).toBe('success');
    expect(todos()).toEqual(SAMPLE);

    convex.setQuery(listTodos, {}, []);
    expect(todos()).toEqual([]);
  });
});

/** The TransferState key a server render writes for `listTodos`. */
async function serverKey(): Promise<string> {
  TestBed.resetTestingModule();
  const { todos, transfer } = setupServer(() => Promise.resolve(SAMPLE));
  todos();
  await flush();
  return Object.keys(JSON.parse(transfer.toJson()) as Record<string, unknown>)[0];
}
