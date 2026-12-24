import { type EnvironmentProviders } from '@angular/core';
import type { ConnectionState, ConvexClient, OptimisticLocalStore } from 'convex/browser';
import { getFunctionName, makeFunctionReference, type DefaultFunctionArgs, type FunctionReference, type FunctionType } from 'convex/server';
import { provideConvex } from 'ngx-convex';
import { keyOf, QueryStore, type QueryResult } from './query-store';

type Ref = Parameters<typeof getFunctionName>[0];
type Handler = (args: Record<string, unknown>) => unknown;

interface Listener {
  key: string;
  notify: (result: QueryResult) => void;
}

type Callbacks = [callback: (value: unknown) => void, onError?: (error: Error) => void];

/** All the items of a paginated query are stored as its single page. */
const withPage = (args: Record<string, unknown>) => ({ ...args, paginationOpts: { cursor: null, id: 0 } });

/**
 * In-memory stand-in for `ConvexClient`, for unit tests of components and
 * services that use ngx-convex. No network, fully synchronous. Optimistic
 * updates show while the mutation's handler runs, and go away when it ends.
 *
 * ```ts
 * const convex = new FakeConvexClient();
 * convex.setQuery(api.todos.list, {}, [{ _id: '1', text: 'a' }]);
 * convex.onMutation(api.todos.add, ({ text }) => 'new-id');
 * TestBed.configureTestingModule({ providers: [provideConvexTesting(convex)] });
 * ```
 */
export class FakeConvexClient {
  private readonly listeners = new Set<Listener>();
  private readonly paginated = new Set<Listener>();
  private readonly queries = new QueryStore((key) => this.publish(key));
  private readonly handlers = new Map<string, Handler>();
  private readonly connectionListeners = new Set<(s: ConnectionState) => void>();
  private connection: ConnectionState = {
    hasInflightRequests: false,
    isWebSocketConnected: true,
    timeOfOldestInflightRequest: null,
    hasEverConnected: true,
    connectionCount: 1,
    connectionRetries: 0,
    inflightMutations: 0,
    inflightActions: 0,
  };
  /** Every mutation/action call, in order: `{ name, args }`. */
  readonly calls: { type: 'mutation' | 'action' | 'query'; name: string; args: Record<string, unknown> }[] = [];
  /** Auth hooks used by `provideConvexAuth` (mirrors `BaseConvexClient`). */
  readonly client = {
    url: 'https://fake.convex.cloud',
    fetchToken: undefined as undefined | ((a: { forceRefreshToken: boolean }) => Promise<string | null | undefined>),
    onAuthChange: undefined as undefined | ((isAuthenticated: boolean) => void),
    setAuth: (fetchToken: (a: { forceRefreshToken: boolean }) => Promise<string | null | undefined>, onChange: (auth: boolean) => void) => {
      this.client.fetchToken = fetchToken;
      this.client.onAuthChange = onChange;
    },
    clearAuth: () => {
      this.client.fetchToken = undefined;
      this.client.onAuthChange = undefined;
    },
  };

  /** Number of live (non-paginated) subscriptions. */
  get subscriptionCount(): number {
    return this.listeners.size;
  }

  /** Sets (and pushes to subscribers) the result of a query. */
  setQuery(ref: unknown, args: Record<string, unknown>, value: unknown): void {
    this.queries.set(getFunctionName(ref as Ref), args, { value });
  }

  /** Makes a query fail for its subscribers. */
  setQueryError(ref: unknown, args: Record<string, unknown>, error: Error): void {
    this.queries.set(getFunctionName(ref as Ref), args, { error });
  }

  /** Backing items of a paginated query (args without `paginationOpts`). */
  setPaginatedItems(ref: unknown, args: Record<string, unknown>, items: unknown[]): void {
    this.setQuery(ref, withPage(args), { page: items, isDone: true, continueCursor: '' });
  }

  /** Makes a paginated query fail (args without `paginationOpts`), until items are set. */
  setPaginatedError(ref: unknown, args: Record<string, unknown>, error: Error): void {
    this.setQueryError(ref, withPage(args), error);
  }

  /** Registers the implementation of a mutation or action. */
  onMutation(ref: unknown, handler: Handler): void {
    this.handlers.set(getFunctionName(ref as Ref), handler);
  }

  onAction(ref: unknown, handler: Handler): void {
    this.onMutation(ref, handler);
  }

  setConnectionState(patch: Partial<ConnectionState>): void {
    this.connection = { ...this.connection, ...patch };
    for (const l of this.connectionListeners) l(this.connection);
  }

  /** Simulates the backend accepting / rejecting the auth token. */
  async resolveAuth(isAuthenticated: boolean): Promise<void> {
    await this.client.fetchToken?.({ forceRefreshToken: false });
    this.client.onAuthChange?.(isAuthenticated);
  }

  // --- ConvexClient surface used by ngx-convex ---------------------------

  onUpdate(ref: unknown, args: Record<string, unknown>, ...[callback, onError]: Callbacks) {
    const key = keyOf(getFunctionName(ref as Ref), args);
    const notify = (result: QueryResult) => (result.error ? onError?.(result.error) : callback(result.value));
    return this.listen(this.listeners, { key, notify }, () => this.currentValue(key));
  }

  onPaginatedUpdate_experimental(
    ref: unknown,
    args: Record<string, unknown>,
    options: { initialNumItems: number },
    ...[callback, onError]: Callbacks
  ) {
    const key = keyOf(getFunctionName(ref as Ref), withPage(args));
    let loaded = options.initialNumItems;
    const currentPages = () => {
      const stored = this.currentValue(key) as { page: unknown[] } | undefined;
      if (!stored) return undefined;
      const canLoadMore = loaded < stored.page.length;
      const loadMore = (count: number): boolean => {
        if (canLoadMore) {
          loaded += count;
          this.publish(key, [listener]);
        }
        return canLoadMore;
      };
      return { results: stored.page.slice(0, loaded), status: canLoadMore ? 'CanLoadMore' : 'Exhausted', loadMore };
    };
    const notify = (result: QueryResult) => (result.error ? onError?.(result.error) : callback(currentPages()));
    const listener: Listener = { key, notify };
    return this.listen(this.paginated, listener, currentPages);
  }

  async query(ref: unknown, args: Record<string, unknown> = {}): Promise<unknown> {
    const name = getFunctionName(ref as Ref);
    this.calls.push({ type: 'query', name, args });
    return this.currentValue(keyOf(name, args));
  }

  async mutation(
    ref: unknown,
    args: Record<string, unknown> = {},
    options?: { optimisticUpdate?: (store: OptimisticLocalStore, args: never) => void },
  ): Promise<unknown> {
    const update = options?.optimisticUpdate as ((store: OptimisticLocalStore, args: unknown) => void) | undefined;
    const rollback = update && this.queries.apply((store) => update(store, args));
    try {
      return await this.run('mutation', ref, args);
    } finally {
      rollback?.();
    }
  }

  async action(ref: unknown, args: Record<string, unknown> = {}): Promise<unknown> {
    return this.run('action', ref, args);
  }

  connectionState(): ConnectionState {
    return this.connection;
  }

  subscribeToConnectionState(cb: (s: ConnectionState) => void): () => void {
    this.connectionListeners.add(cb);
    return () => void this.connectionListeners.delete(cb);
  }

  setAuth(fetchToken: never, onChange?: (auth: boolean) => void): void {
    this.client.setAuth(fetchToken, onChange ?? (() => undefined));
  }

  getAuth(): undefined {
    return undefined;
  }

  async close(): Promise<void> {
    this.listeners.clear();
    this.paginated.clear();
  }

  /** Typed view for `provideConvex({ client })`. */
  asConvexClient(): ConvexClient {
    return this as unknown as ConvexClient;
  }

  private async run(type: 'mutation' | 'action', ref: unknown, args: Record<string, unknown>): Promise<unknown> {
    const name = getFunctionName(ref as Ref);
    this.calls.push({ type, name, args });
    const handler = this.handlers.get(name);
    if (!handler) throw new Error(`FakeConvexClient: no handler for ${type} ${name}`);
    return handler(args);
  }

  private listen(to: Set<Listener>, listener: Listener, getCurrentValue: () => unknown) {
    to.add(listener);
    const unsubscribe = () => void to.delete(listener);
    return Object.assign(unsubscribe, { unsubscribe, getCurrentValue, getQueryLogs: () => [] });
  }

  private publish(key: string, listeners: Iterable<Listener> = [...this.listeners, ...this.paginated]): void {
    const result = this.queries.get(key);
    // An optimistic update may drop a result: the real client says nothing then.
    if (!result) return;
    for (const listener of listeners) if (listener.key === key) listener.notify(result);
  }

  /** The last result of a query; throws if it is an error. */
  private currentValue(key: string): unknown {
    const result = this.queries.get(key);
    if (result?.error) throw result.error;
    return result?.value;
  }
}

/** `provideConvex` wired to a {@link FakeConvexClient}. */
export function provideConvexTesting(fake: FakeConvexClient = new FakeConvexClient()): EnvironmentProviders {
  return provideConvex({ url: fake.client.url, client: fake.asConvexClient() });
}

/**
 * Builds a function reference usable with the fake client without generated
 * code, e.g. `const list = fakeQuery<Todo[]>('todos:list')`.
 */
export function fakeRef<Type extends FunctionType, Args extends DefaultFunctionArgs = DefaultFunctionArgs, Return = unknown>(
  type: Type,
  name: string,
): FunctionReference<Type, 'public', Args, Return> {
  void type;
  return makeFunctionReference<Type, Args, Return>(name);
}

export const fakeQuery = <Return = unknown, Args extends DefaultFunctionArgs = DefaultFunctionArgs>(name: string) => fakeRef<'query', Args, Return>('query', name);
export const fakeMutation = <Return = unknown, Args extends DefaultFunctionArgs = DefaultFunctionArgs>(name: string) => fakeRef<'mutation', Args, Return>('mutation', name);
export const fakeAction = <Return = unknown, Args extends DefaultFunctionArgs = DefaultFunctionArgs>(name: string) => fakeRef<'action', Args, Return>('action', name);
