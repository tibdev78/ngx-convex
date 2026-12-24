import { DecimalPipe } from '@angular/common';
import { Component, signal } from '@angular/core';
import { form, FormField, FormRoot } from '@angular/forms/signals';
import { injectAction } from 'ngx-convex';
import { api } from '../convex';
import { FormError } from '../ui/form-error';
import { submitCall } from '../ui/submit-call';

@Component({
  selector: 'app-note-search',
  imports: [FormField, FormRoot, FormError, DecimalPipe],
  template: `
    <h2>Find similar notes (action + <code>ctx.vectorSearch</code>)</h2>
    <form class="row" [formRoot]="form">
      <label class="field grow">Describe what you look for <input [formField]="form.text" data-testid="note-query" /></label>
      <button type="submit" [disabled]="form().submitting()" data-testid="note-search">Search</button>
    </form>
    <app-form-error [form]="form" />
    <ul class="list" data-testid="note-hits">
      @for (hit of similar.data(); track hit._id) {
        <li>
          <strong>{{ hit.title }}</strong>
          <span class="grow muted">{{ hit.body }}</span>
          <code>{{ hit.score | number: '1.2-2' }}</code>
        </li>
      }
    </ul>
  `,
})
export class NoteSearch {
  private readonly model = signal({ text: '' });
  protected readonly form = form(this.model, { submission: { action: () => submitCall(this.similar(this.model())) } });
  protected readonly similar = injectAction(api.notes.similar);
}
