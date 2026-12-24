import type { Injector } from '@angular/core';
import type { OptimisticLocalStore } from 'convex/browser';
import { createCall, type CallOptions, type CallState } from '../call/create-call';
import { CONVEX_CLIENT } from '../core/config';
import type { ArgsOf, MutationReference, OptionalArgs, ReturnOf } from '../core/types';
import { resolveInjector } from '../util/compat';

/** Optimistic update, same contract as Convex React's `withOptimisticUpdate`. */
export type OptimisticUpdate<Args> = (localStore: OptimisticLocalStore, args: Args) => void;

export interface MutationOptions<Args, Result> extends CallOptions<Args, Result> {
  optimisticUpdate?: OptimisticUpdate<Args>;
}

/**
 * A callable mutation: `await addTodo({ text })`. The returned promise rejects
 * on failure; the signals reflect the latest call.
 */
export interface ConvexMutation<Ref extends MutationReference> extends CallState<ReturnOf<Ref>> {
  (...args: OptionalArgs<Ref>): Promise<ReturnOf<Ref>>;
  /** Same as calling the mutation. */
  mutate(...args: OptionalArgs<Ref>): Promise<ReturnOf<Ref>>;
  /** New mutation with an optimistic update (React `withOptimisticUpdate`). */
  withOptimisticUpdate(update: OptimisticUpdate<ArgsOf<Ref>>): ConvexMutation<Ref>;
}

/**
 * ```ts
 * readonly addTodo = injectMutation(api.todos.add).withOptimisticUpdate((store, { text }) => {
 *   const list = store.getQuery(api.todos.list, {});
 *   if (list) store.setQuery(api.todos.list, {}, [...list, { _id: 'tmp', text }]);
 * });
 * ```
 */
export function injectMutation<Ref extends MutationReference>(
  mutation: Ref,
  options: MutationOptions<ArgsOf<Ref>, ReturnOf<Ref>> = {},
): ConvexMutation<Ref> {
  const injector = resolveInjector(options.injector);
  const client = injector.get(CONVEX_CLIENT);
  return buildMutation(injector, options, (args, optimisticUpdate) =>
    client.mutation(mutation, args, optimisticUpdate ? { optimisticUpdate } : undefined),
  );
}

function buildMutation<Ref extends MutationReference>(
  injector: Injector,
  options: MutationOptions<ArgsOf<Ref>, ReturnOf<Ref>>,
  run: (args: ArgsOf<Ref>, update?: OptimisticUpdate<ArgsOf<Ref>>) => Promise<unknown>,
): ConvexMutation<Ref> {
  const call = createCall<ArgsOf<Ref>, ReturnOf<Ref>>(injector, options, (args) => run(args, options.optimisticUpdate));
  return Object.assign(call.invoke, {
    ...call.state,
    mutate: call.invoke,
    withOptimisticUpdate: (optimisticUpdate: OptimisticUpdate<ArgsOf<Ref>>) =>
      buildMutation(injector, { ...options, optimisticUpdate }, run),
  }) as unknown as ConvexMutation<Ref>;
}
