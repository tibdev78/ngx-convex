import { Component, signal } from '@angular/core';
import { form, FormField } from '@angular/forms/signals';
import { injectQuery } from 'ngx-convex';
import { api } from '../convex';
import { ErrorMessage } from '../ui/error-message';

@Component({
  selector: 'app-todo-search',
  imports: [FormField, ErrorMessage],
  template: `
    <h2>Full-text search</h2>
    <div class="row">
      <label class="field grow">
        Search todos
        <input type="search" [formField]="form.text" data-testid="todo-search" />
      </label>
      <label class="muted"><input type="checkbox" [formField]="form.onlyActive" /> open only</label>
    </div>
    <ul class="list" data-testid="search-results">
      @for (todo of results(); track todo._id) {
        <li><span [class.done]="todo.done">{{ todo.text }}</span></li>
      }
    </ul>
    <app-error-message [error]="results.error()" />
  `,
})
export class TodoSearch {
  private readonly model = signal({ text: '', onlyActive: false });
  protected readonly form = form(this.model);
  // `'skip'` disables the subscription while the box is empty.
  protected readonly results = injectQuery(api.todos.search, () => (this.model().text.trim() ? this.model() : 'skip'));
}
