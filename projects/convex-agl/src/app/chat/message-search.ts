import { Component, input, signal } from '@angular/core';
import { form, FormField } from '@angular/forms/signals';
import { injectQuery } from 'ngx-convex';
import { api } from '../convex';
import { ErrorMessage } from '../ui/error-message';

@Component({
  selector: 'app-message-search',
  imports: [FormField, ErrorMessage],
  template: `
    <h2>Search in #{{ channel() }}</h2>
    <label class="field">Search messages <input type="search" [formField]="form.text" data-testid="chat-search" /></label>
    <ul class="list" data-testid="chat-hits">
      @for (message of hits(); track message._id) {
        <li>{{ message.author?.name }}: {{ message.body }}</li>
      }
    </ul>
    <app-error-message [error]="hits.error()" />
  `,
})
export class MessageSearch {
  readonly channel = input.required<string>();
  private readonly model = signal({ text: '' });
  protected readonly form = form(this.model);
  protected readonly hits = injectQuery(api.messages.search, () => {
    const { text } = this.model();
    return text.trim() ? { channel: this.channel(), text } : 'skip';
  });
}
