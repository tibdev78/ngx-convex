import { insertAtTop } from '../../src/lib/optimistic/paginated';
import { injectMutation } from '../../src/lib/mutation/inject-mutation';
import { injectPaginatedQuery } from '../../src/lib/query/inject-paginated-query';
import { injectQuery } from '../../src/lib/query/inject-query';
import { flush, setup } from '../../src/test/helpers';
import { addTodo, listTodos, pageTodos, type Todo } from '../../src/test/refs';

const saved: Todo = { _id: '1', text: 'saved' };
const draft = (text: string): Todo => ({ _id: 'draft', text });

/** A mutation whose end the test decides. */
function pendingAdd({ convex }: ReturnType<typeof setup>) {
  let end!: { resolve: (id: string) => void; reject: (error: Error) => void };
  convex.onMutation(addTodo, () => new Promise<string>((resolve, reject) => (end = { resolve, reject })));
  return { resolve: () => end.resolve('2'), reject: () => end.reject(new Error('refused')) };
}

describe('FakeConvexClient: optimistic updates', () => {
  const optimisticAdd = (injector: ReturnType<typeof setup>['injector']) =>
    injectMutation(addTodo, { injector }).withOptimisticUpdate((store, { text }) => {
      const list = store.getQuery(listTodos, {});
      if (list) store.setQuery(listTodos, {}, [...list, draft(text)]);
    });

  it('shows the update while the mutation runs, then what the server holds', async () => {
    const context = setup();
    const { convex, injector } = context;
    const server = pendingAdd(context);
    convex.setQuery(listTodos, {}, [saved]);
    const list = injectQuery(listTodos, {}, { injector });
    await flush();

    const call = optimisticAdd(injector)({ text: 'new' });
    expect(list()).toEqual([saved, draft('new')]);

    // Fresh data while the mutation runs: the update is replayed on top.
    const other = { _id: '3', text: 'other' };
    convex.setQuery(listTodos, {}, [saved, other]);
    expect(list()).toEqual([saved, other, draft('new')]);

    convex.setQuery(listTodos, {}, [saved, other, { _id: '2', text: 'new' }]);
    server.resolve();
    await call;
    expect(list()).toEqual([saved, other, { _id: '2', text: 'new' }]);
  });

  it('rolls the update back when the mutation fails', async () => {
    const context = setup();
    const { convex, injector } = context;
    const server = pendingAdd(context);
    convex.setQuery(listTodos, {}, [saved]);
    const list = injectQuery(listTodos, {}, { injector });
    await flush();

    const call = optimisticAdd(injector)({ text: 'new' });
    expect(list()).toHaveLength(2);
    server.reject();
    await expect(call).rejects.toThrow('refused');
    expect(list()).toEqual([saved]);
  });

  it('drives the paginated helpers', async () => {
    const context = setup();
    const { convex, injector } = context;
    const server = pendingAdd(context);
    convex.setPaginatedItems(pageTodos, { tag: 'a' }, [saved]);
    const page = injectPaginatedQuery(pageTodos, { tag: 'a' }, { injector, initialNumItems: 5 });
    await flush();

    const add = injectMutation(addTodo, { injector }).withOptimisticUpdate((localQueryStore, { text }) =>
      insertAtTop({ paginatedQuery: pageTodos, argsToMatch: { tag: 'a' }, localQueryStore, item: draft(text) }),
    );
    const call = add({ text: 'new' });
    expect(page.results()).toEqual([draft('new'), saved]);
    server.resolve();
    await call;
    expect(page.results()).toEqual([saved]);
  });
});

describe('FakeConvexClient: setPaginatedError', () => {
  it('also fails a subscriber that comes later, until items are set', async () => {
    const { convex, injector } = setup();
    convex.setPaginatedError(pageTodos, {}, new Error('boom'));
    const page = injectPaginatedQuery(pageTodos, {}, { injector, initialNumItems: 5 });
    await flush();
    expect(page.error()?.message).toBe('boom');

    convex.setPaginatedItems(pageTodos, {}, [saved]);
    expect(page.error()).toBeUndefined();
    expect(page.results()).toEqual([saved]);
  });
});
