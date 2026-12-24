import { TestBed } from '@angular/core/testing';
import { ConvexError } from 'convex/values';
import { FakeConvexClient, provideConvexTesting } from 'ngx-convex/testing';
import { api } from '../convex';
import { TodosPage } from './todos-page';

const todo = (text: string, done = false) => ({ _id: text, _creationTime: 0, ownerId: 'me', text, done, priority: 'medium', tags: [] });

async function render(todos = [todo('Buy milk'), todo('Call Ada', true)]) {
  const convex = new FakeConvexClient();
  convex.setQuery(api.todos.list, { filter: 'all' }, todos);
  convex.setQuery(api.todos.list, { filter: 'active' }, todos.filter(({ done }) => !done));
  convex.setQuery(api.todos.list, { filter: 'done' }, todos.filter(({ done }) => done));
  convex.setQuery(api.todos.stats, {}, { total: 2, done: 1, active: 1, byPriority: { low: 0, medium: 2, high: 0 } });
  convex.setQuery(api.projects.list, {}, [{ _id: 'p1', name: 'Garden', color: 'red', todoCount: 0, doneCount: 0 }]);
  TestBed.configureTestingModule({ providers: [provideConvexTesting(convex)] });
  const fixture = TestBed.createComponent(TodosPage);
  await fixture.whenStable();
  const get = <T extends HTMLElement>(id: string) => (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${id}"]`)!;
  const type = async (id: string, value: string) => {
    get<HTMLInputElement>(id).value = value;
    get(id).dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };
  return { convex, fixture, get, type };
}

describe('TodosPage', () => {
  it('counts the todos of every filter and lists the chosen one', async () => {
    const { fixture, get } = await render();
    expect(['all', 'active', 'done'].map((name) => get(`count-${name}`).textContent)).toEqual(['2', '1', '1']);
    get('filter-done').click();
    await fixture.whenStable();
    expect(get('filter-done').getAttribute('aria-pressed')).toBe('true');
    expect(get('todo-list').textContent).toContain('Call Ada');
    expect(get('todo-list').textContent).not.toContain('Buy milk');
  });

  it('adds a todo without a project, then empties the text', async () => {
    const { convex, fixture, get, type } = await render();
    convex.onMutation(api.todos.add, () => 'new');
    expect(get<HTMLButtonElement>('todo-add').disabled).toBe(true);
    await type('todo-input', 'Water the plants');
    get('todo-add').click();
    await fixture.whenStable();
    expect(convex.calls.at(-1)?.args).toEqual({ text: 'Water the plants', priority: 'medium', projectId: undefined });
    expect(get<HTMLInputElement>('todo-input').value).toBe('');
  });

  it('gives the text back and says why when the server refuses it', async () => {
    const { convex, fixture, get, type } = await render();
    convex.onMutation(api.todos.add, () => {
      throw new ConvexError({ code: 'EMPTY_TEXT', message: 'A todo needs some text.' });
    });
    await type('todo-input', 'Refused');
    get('todo-add').click();
    await fixture.whenStable();
    expect(get<HTMLInputElement>('todo-input').value).toBe('Refused');
    expect(get('todo-error').textContent).toContain('A todo needs some text.');
    await type('todo-input', 'Refused again');
    expect(get('todo-error').textContent.trim()).toBe('');
  });

  it('searches only when there is something to look for', async () => {
    const { convex, get, type } = await render();
    convex.setQuery(api.todos.search, { text: 'milk', onlyActive: false }, [todo('Buy milk')]);
    expect(get('search-results').children.length).toBe(0);
    await type('todo-search', 'milk');
    expect(get('search-results').textContent).toContain('Buy milk');
  });
});
