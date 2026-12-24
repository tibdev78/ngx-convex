import { Component, input, signal } from '@angular/core';
import { form, FormField, FormRoot } from '@angular/forms/signals';
import { injectMutation, injectQuery } from 'ngx-convex';
import { api, type Id } from '../convex';
import { FormError } from '../ui/form-error';
import { submitCall } from '../ui/submit-call';
import { optimisticTodo, type Priority, type TodoFilter } from './todo';

interface NewTodo {
  text: string;
  priority: Priority;
  /** Empty for a todo without a project. */
  projectId: Id<'projects'> | '';
}

@Component({
  selector: 'app-todo-form',
  imports: [FormField, FormRoot, FormError],
  template: `
    <form class="row" [formRoot]="form">
      <label class="field grow">
        New todo
        <input [formField]="form.text" placeholder="What needs to be done?" data-testid="todo-input" />
      </label>
      <label class="field">
        Priority
        <select [formField]="form.priority" data-testid="todo-priority">
          <option value="low">low</option>
          <option value="medium">medium</option>
          <option value="high">high</option>
        </select>
      </label>
      <label class="field">
        Project
        <select [formField]="form.projectId" data-testid="todo-project">
          <option value="">No project</option>
          @for (project of projects(); track project._id) {
            <option [value]="project._id">{{ project.name }}</option>
          }
        </select>
      </label>
      <button type="submit" [disabled]="!form.text().value().trim() || form().submitting()" data-testid="todo-add">Add</button>
    </form>
    <app-form-error [form]="form" data-testid="todo-error" />
  `,
})
export class TodoForm {
  /** The list on screen, where the new todo shows at once. */
  readonly filter = input.required<TodoFilter>();

  private readonly model = signal<NewTodo>({ text: '', priority: 'medium', projectId: '' });
  protected readonly form = form(this.model, { submission: { action: () => this.addTodo() } });
  protected readonly projects = injectQuery(api.projects.list);

  // Optimistic: the new todo shows instantly, before the server confirms.
  private readonly add = injectMutation(api.todos.add).withOptimisticUpdate((store, args) => {
    const filter = this.filter();
    const current = store.getQuery(api.todos.list, { filter });
    if (current === undefined || filter === 'done') return;
    store.setQuery(api.todos.list, { filter }, [optimisticTodo(args), ...current]);
  });

  /** Empties the text at once, like the list shows the todo; a failure gives it back. */
  private async addTodo() {
    const { text, priority, projectId } = this.model();
    this.form.text().value.set('');
    const error = await submitCall(this.add({ text, priority, projectId: projectId || undefined }));
    if (error) this.form.text().value.set(text);
    return error;
  }
}
