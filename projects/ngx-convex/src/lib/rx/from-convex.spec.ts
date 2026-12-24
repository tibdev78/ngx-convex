import type { Signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import type { ConvexClient } from 'convex/browser';
import { childInjector } from '../../test/helpers';
import { listTodos, type Todo } from '../../test/refs';
import { fromConvexQuery } from './from-convex';

const SAMPLE: Todo[] = [{ _id: '1', text: 'a' }];

type Next = (value: Todo[]) => void;
type Fail = (error: Error) => void;

/** A client whose `onUpdate` is driven by the test and counts its teardowns. */
function setupClient(onSubscribe: (next: Next) => void = () => undefined) {
  const unsubscribe = vi.fn();
  const live: { next?: Next; fail?: Fail } = {};
  const onUpdate = vi.fn((_query: unknown, _args: unknown, next: Next, fail: Fail) => {
    Object.assign(live, { next, fail });
    onSubscribe(next);
    return unsubscribe;
  });
  const client = { onUpdate } as unknown as ConvexClient;
  return { live, unsubscribe, onUpdate, todos$: fromConvexQuery(client, listTodos, {}) };
}

describe('fromConvexQuery with toSignal', () => {
  it('follows the query and unsubscribes once, with the injector', () => {
    const { live, unsubscribe, onUpdate, todos$ } = setupClient();
    const injector = childInjector();
    const todos: Signal<Todo[] | undefined> = toSignal(todos$, { injector });
    expect(todos()).toBeUndefined();
    live.next?.(SAMPLE);
    expect(todos()).toEqual(SAMPLE);
    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(unsubscribe).not.toHaveBeenCalled();
    injector.destroy();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });

  it('throws the error of the query and unsubscribes once', () => {
    const { live, unsubscribe, todos$ } = setupClient();
    const injector = childInjector();
    const todos = toSignal(todos$, { injector });
    live.fail?.(new Error('boom'));
    expect(() => todos()).toThrow('boom');
    expect(unsubscribe).toHaveBeenCalledTimes(1);
    injector.destroy();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });

  describe('requireSync', () => {
    it('accepts a client that emits while subscribing', () => {
      const { unsubscribe, todos$ } = setupClient((next) => next(SAMPLE));
      const injector = childInjector();
      const todos: Signal<Todo[]> = toSignal(todos$, { injector, requireSync: true });
      expect(todos()).toEqual(SAMPLE);
      injector.destroy();
      expect(unsubscribe).toHaveBeenCalledTimes(1);
    });

    // Angular before 22.3.4 throws too, but leaves the subscription open until
    // the injector is destroyed.
    it('releases the query at once when nothing was emitted', () => {
      const { unsubscribe, todos$ } = setupClient();
      const injector = childInjector();
      expect(() => toSignal(todos$, { injector, requireSync: true })).toThrow(/NG0?601/);
      expect(unsubscribe).toHaveBeenCalledTimes(1);
      injector.destroy();
      expect(unsubscribe).toHaveBeenCalledTimes(1);
    });
  });
});
