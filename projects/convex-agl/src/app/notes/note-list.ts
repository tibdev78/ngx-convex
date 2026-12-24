import { Component, computed, signal } from '@angular/core';
import { form, FormField, FormRoot } from '@angular/forms/signals';
import { injectMutation, injectQuery } from 'ngx-convex';
import { api } from '../convex';
import { ErrorMessage } from '../ui/error-message';
import { FormError } from '../ui/form-error';
import { submitCall } from '../ui/submit-call';

const EMPTY_NOTE = { title: '', body: '' };

@Component({
  selector: 'app-note-list',
  imports: [FormField, FormRoot, FormError, ErrorMessage],
  template: `
    <form class="row" [formRoot]="form">
      <label class="field">Title <input [formField]="form.title" data-testid="note-title" /></label>
      <label class="field grow">Body <input [formField]="form.body" data-testid="note-body" /></label>
      <button type="submit" [disabled]="!form.title().value().trim() || form().submitting()" data-testid="note-add">Add note</button>
    </form>
    <app-form-error [form]="form" data-testid="note-error" />
    <ul class="list" data-testid="note-list">
      @for (note of notes(); track note._id) {
        <li>
          <strong>{{ note.title }}</strong>
          <span class="grow muted">{{ note.body }}</span>
          <button class="danger" type="button" (click)="remove({ id: note._id })" [attr.aria-label]="'Delete ' + note.title">✕</button>
        </li>
      }
    </ul>
    <app-error-message [error]="error()" />
  `,
})
export class NoteList {
  private readonly model = signal(EMPTY_NOTE);
  protected readonly form = form(this.model, { submission: { action: () => this.addNote() } });
  protected readonly notes = injectQuery(api.notes.list);
  private readonly add = injectMutation(api.notes.add);
  protected readonly remove = injectMutation(api.notes.remove);
  protected readonly error = computed(() => this.notes.error() ?? this.remove.error());

  private async addNote() {
    const error = await submitCall(this.add(this.model()));
    if (!error) this.form().reset(EMPTY_NOTE);
    return error;
  }
}
