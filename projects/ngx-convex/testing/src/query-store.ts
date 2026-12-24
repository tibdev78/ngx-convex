import type { OptimisticLocalStore } from 'convex/browser';
import { getFunctionName, type FunctionReference } from 'convex/server';
import { convexToJson, type Value } from 'convex/values';

export type QueryArgs = Record<string, unknown>;
export type QueryResult = { value: unknown; error?: undefined } | { error: Error };
type OptimisticUpdate = (store: OptimisticLocalStore) => void;

interface StoredQuery {
  name: string;
  args: QueryArgs;
  result: QueryResult;
}

/** Identifies a query by its name and serialized arguments. */
export const keyOf = (name: string, args: unknown): string =>
  `${name}:${JSON.stringify(convexToJson((args ?? {}) as Value))}`;

/**
 * The query results of the fake client: what the server holds, with the
 * optimistic updates of the running mutations replayed on top, as the real
 * client does.
 */
export class QueryStore {
  private readonly server = new Map<string, StoredQuery>();
  private shown = new Map<string, StoredQuery>();
  private readonly updates = new Set<OptimisticUpdate>();

  /** `onChange` receives the key of each query whose result changed. */
  constructor(private readonly onChange: (key: string) => void) {}

  get(key: string): QueryResult | undefined {
    return this.shown.get(key)?.result;
  }

  /** Sets what the server holds. Always notifies, even for the same value. */
  set(name: string, args: QueryArgs, result: QueryResult): void {
    const key = keyOf(name, args);
    this.server.set(key, { name, args, result });
    this.replay(key);
  }

  /** Shows an optimistic update until the returned function is called. */
  apply(update: OptimisticUpdate): () => void {
    const rollback = () => {
      this.updates.delete(update);
      this.replay();
    };
    this.updates.add(update);
    try {
      this.replay();
    } catch (error) {
      rollback();
      throw error;
    }
    return rollback;
  }

  private replay(changed?: string): void {
    const before = this.shown;
    const next = new Map(this.server);
    for (const update of this.updates) update(localStore(next));
    this.shown = next;
    for (const key of new Set([...before.keys(), ...next.keys()])) {
      if (key === changed || before.get(key)?.result !== next.get(key)?.result) this.onChange(key);
    }
  }
}

/** The view of the results that an optimistic update reads and writes. */
function localStore(queries: Map<string, StoredQuery>): OptimisticLocalStore {
  const valueOf = (query: StoredQuery | undefined) => (query && !query.result.error ? query.result.value : undefined);
  const store = {
    getQuery: (query: FunctionReference<'query'>, args: QueryArgs = {}) =>
      valueOf(queries.get(keyOf(getFunctionName(query), args))),
    getAllQueries: (query: FunctionReference<'query'>) => {
      const name = getFunctionName(query);
      return [...queries.values()].filter((q) => q.name === name).map((q) => ({ args: q.args, value: valueOf(q) }));
    },
    setQuery: (query: FunctionReference<'query'>, args: QueryArgs, value: unknown) => {
      const name = getFunctionName(query);
      if (value === undefined) queries.delete(keyOf(name, args));
      else queries.set(keyOf(name, args), { name, args, result: { value } });
    },
  };
  return store as OptimisticLocalStore;
}
