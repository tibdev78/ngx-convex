import type { FunctionArgs } from 'convex/server';
import type { api, Doc, Id } from '../convex';

export type TodoFilter = 'all' | 'active' | 'done';
export type Priority = Doc<'todos'>['priority'];

/** What the server is about to store, for an optimistic update. */
export function optimisticTodo(args: FunctionArgs<typeof api.todos.add>): Doc<'todos'> {
  return {
    _id: crypto.randomUUID() as Id<'todos'>,
    _creationTime: Date.now(),
    ownerId: '' as Id<'users'>,
    text: args.text,
    done: false,
    priority: args.priority ?? 'medium',
    tags: args.tags ?? [],
    projectId: args.projectId,
    dueAt: args.dueAt,
  };
}
