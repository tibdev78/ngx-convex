import { NgZone, PLATFORM_ID, TransferState, makeStateKey } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { injectConvex, provideConvex } from '../core/provide-convex';
import { injectConvexConnectionState } from '../connection/inject-connection-state';
import { CONVEX_HTTP_CLIENT, type ConvexSsrOptions } from '../core/config';
import { flush, setup } from '../../test/helpers';
import { listTodos, type Todo } from '../../test/refs';
import { injectQuery, type QueryOptions } from './inject-query';
import { prewarmQuery } from './prewarm';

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

  it('keeps `initialValue` when the prefetch fails, like the browser does', async () => {
    const { todos } = setupServer(() => Promise.reject(new Error('boom')));
    const query = todos({ initialValue: SAMPLE });
    await flush();
    expect(query.status()).toBe('error');
    expect(query()).toEqual(SAMPLE);
  });

  it('gives up after `timeoutMs`, with an error', async () => {
    const { todos, transfer } = setupServer(() => new Promise(() => undefined), { timeoutMs: 5 });
    const query = todos();
    await flush();
    await vi.waitFor(() => expect(query.status()).toBe('error'));
    expect(query.error()?.message).toContain('timed out after 5ms');
    expect(transfer.isEmpty).toBe(true);
  });

  // Under zone.js a pending timer or request keeps the application unstable,
  // so the render would last until both end, whatever the query's result.
  it('leaves no timer behind and does not hold the zone', async () => {
    // RxJS schedules its timers with `setInterval`.
    const setTimer = vi.spyOn(globalThis, 'setInterval');
    const clearTimer = vi.spyOn(globalThis, 'clearInterval');
    const { http, todos } = setupServer(() => Promise.resolve(SAMPLE), { timeoutMs: 4321 });
    let outside = false;
    vi.spyOn(TestBed.inject(NgZone), 'runOutsideAngular').mockImplementation((run) => {
      outside = true;
      try {
        return run();
      } finally {
        outside = false;
      }
    });
    http.query.mockImplementation(() => (outside ? Promise.resolve(SAMPLE) : Promise.reject(new Error('in the zone'))));
    const query = todos();
    await flush();
    expect(query.status()).toBe('success');
    const timer = setTimer.mock.results[setTimer.mock.calls.findIndex(([, ms]) => ms === 4321)];
    expect(clearTimer).toHaveBeenCalledWith(timer.value);
  });

  it('prewarms nothing, so no timer holds the render', () => {
    setupServer(() => Promise.resolve(SAMPLE));
    const client = TestBed.runInInjectionContext(() => injectConvex());
    const subscribe = vi.spyOn(client, 'onUpdate');
    const setTimer = vi.spyOn(globalThis, 'setInterval');
    prewarmQuery(listTodos, {}, { client, extendSubscriptionFor: 4322 });
    expect(subscribe).not.toHaveBeenCalled();
    expect(setTimer.mock.calls.some(([, ms]) => ms === 4322)).toBe(false);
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

  // TransferState is JSON in the page: plain JSON has no bigint, bytes or NaN.
  it('restores Convex values that JSON cannot hold', async () => {
    const values = { count: 12n, bytes: new Uint8Array([1, 2, 3]).buffer, ratio: NaN };
    const { todos: prefetch, transfer } = setupServer(() => Promise.resolve(values));
    prefetch();
    await flush();
    const page = JSON.parse(transfer.toJson()) as Record<string, unknown>;

    TestBed.resetTestingModule();
    const { injector } = setup();
    for (const [key, value] of Object.entries(page)) {
      TestBed.inject(TransferState).set(makeStateKey<unknown>(key), value);
    }
    const hydrated = injectQuery(listTodos, {}, { injector });
    expect(hydrated.status()).toBe('success');
    expect(hydrated()).toEqual(values);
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
