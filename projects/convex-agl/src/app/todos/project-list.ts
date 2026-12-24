import { Component, computed, signal } from '@angular/core';
import { form, FormField, FormRoot } from '@angular/forms/signals';
import { injectMutation, injectQuery } from 'ngx-convex';
import { api } from '../convex';
import { ErrorMessage } from '../ui/error-message';
import { FormError } from '../ui/form-error';
import { submitCall } from '../ui/submit-call';

/** Stored with each project: data, not the theme of the page. */
const PROJECT_COLORS = ['#4f46e5', '#0891b2', '#db2777', '#65a30d', '#ea580c'];

@Component({
  selector: 'app-project-list',
  imports: [FormField, FormRoot, FormError, ErrorMessage],
  template: `
    <h2>Projects (one-to-many relation)</h2>
    <form class="row" [formRoot]="form">
      <label class="field grow">
        New project
        <input [formField]="form.name" data-testid="project-input" />
      </label>
      <button type="submit" [disabled]="!form.name().value().trim() || form().submitting()">Create</button>
    </form>
    <app-form-error [form]="form" data-testid="project-error" />
    <ul class="list" data-testid="project-list">
      @for (project of projects(); track project._id) {
        <li>
          <span [style.color]="project.color" aria-hidden="true">●</span>
          <span class="grow">{{ project.name }}</span>
          <span class="muted">{{ project.doneCount }}/{{ project.todoCount }} done</span>
          <button class="danger" type="button" (click)="remove({ id: project._id })">Delete (cascade)</button>
        </li>
      }
    </ul>
    <app-error-message [error]="error()" />
  `,
})
export class ProjectList {
  private readonly model = signal({ name: '' });
  protected readonly form = form(this.model, { submission: { action: () => this.createProject() } });
  protected readonly projects = injectQuery(api.projects.list);
  private readonly create = injectMutation(api.projects.create);
  protected readonly remove = injectMutation(api.projects.remove);
  protected readonly error = computed(() => this.projects.error() ?? this.remove.error());

  private async createProject() {
    const count = this.projects()?.length ?? 0;
    const error = await submitCall(this.create({ ...this.model(), color: PROJECT_COLORS[count % PROJECT_COLORS.length] }));
    if (!error) this.form().reset({ name: '' });
    return error;
  }
}
