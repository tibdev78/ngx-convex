import { Component, computed, model } from '@angular/core';
import { injectMutation, injectQueries, injectQuery } from 'ngx-convex';
import { api, type Id } from '../convex';
import { ErrorMessage } from '../ui/error-message';
import type { TodoFilter } from './todo';

@Component({
  selector: 'app-todo-list',
  imports: [ErrorMessage],
  template: `
    <div class="tabs" role="group" aria-label="Filter">
      @for (name of filters; track name) {
        <button type="button" [attr.aria-pressed]="filter() === name" (click)="filter.set(name)" [attr.data-testid]="'filter-' + name">
          {{ name }} <small [attr.data-testid]="'count-' + name">{{ counts()[name] }}</small>
        </button>
      }
      <span class="grow"></span>
      @if (stats(); as s) {
        <span class="muted" data-testid="todo-stats">{{ s.done }}/{{ s.total }} done · high {{ s.byPriority.high }}</span>
      }
    </div>

    @if (todos.isLoading()) {
      <p class="muted">Loading…</p>
    } @else {
      <ul class="list" data-testid="todo-list">
        @for (todo of todos(); track todo._id) {
          <li data-testid="todo-item">
            <label class="row grow">
              <input type="checkbox" [checked]="todo.done" (change)="toggle({ id: todo._id })" />
              <span [class.done]="todo.done">{{ todo.text }}</span>
            </label>
            <span class="badge" [class]="todo.priority">{{ todo.priority }}</span>
            @if (projectName(todo.projectId); as name) {
              <span class="badge">{{ name }}</span>
            }
            <button class="danger" type="button" (click)="remove({ id: todo._id })" [attr.aria-label]="'Delete ' + todo.text">✕</button>
          </li>
        } @empty {
          <li class="muted">Nothing here.</li>
        }
      </ul>
      <button class="ghost" type="button" (click)="clearCompleted()" data-testid="clear-completed">Clear completed</button>
    }
    <app-error-message [error]="error()" data-testid="todo-list-error" />
  `,
})
export class TodoList {
  readonly filter = model.required<TodoFilter>();
  protected readonly filters: TodoFilter[] = ['all', 'active', 'done'];

  // Re-subscribes automatically when `filter` changes.
  protected readonly todos = injectQuery(api.todos.list, () => ({ filter: this.filter() }), { keepPreviousData: true });
  protected readonly stats = injectQuery(api.todos.stats);
  private readonly projects = injectQuery(api.projects.list);

  // One subscription per filter at once (React `useQueries`), for the tab counts.
  private readonly perFilter = injectQueries(() =>
    Object.fromEntries(this.filters.map((filter) => [filter, { query: api.todos.list, args: { filter } }])),
  );
  protected readonly counts = computed(() => ({ all: this.countOf('all'), active: this.countOf('active'), done: this.countOf('done') }));
  private readonly projectNames = computed(() => new Map(this.projects()?.map(({ _id, name }) => [_id, name])));

  // Optimistic: a refused change also puts the checkbox back.
  protected readonly toggle = injectMutation(api.todos.toggle).withOptimisticUpdate((store, { id }) => {
    const args = { filter: this.filter() };
    const current = store.getQuery(api.todos.list, args);
    if (current) store.setQuery(api.todos.list, args, current.map((todo) => (todo._id === id ? { ...todo, done: !todo.done } : todo)));
  });
  protected readonly remove = injectMutation(api.todos.remove);
  protected readonly clearCompleted = injectMutation(api.todos.clearCompleted);

  protected readonly error = computed(
    () => this.todos.error() ?? this.toggle.error() ?? this.remove.error() ?? this.clearCompleted.error(),
  );

  protected projectName(id: Id<'projects'> | undefined): string | undefined {
    return id && this.projectNames().get(id);
  }

  private countOf(filter: TodoFilter): string {
    const list: unknown = this.perFilter()[filter];
    return Array.isArray(list) ? String(list.length) : '…';
  }
}
