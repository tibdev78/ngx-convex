import { Component, input } from '@angular/core';
import { injectPaginatedQuery } from 'ngx-convex';
import { api } from '../convex';
import { ErrorMessage } from '../ui/error-message';

@Component({
  selector: 'app-message-list',
  imports: [ErrorMessage],
  template: `
    <ul class="list" data-testid="chat-messages">
      @for (message of messages.results(); track message._id) {
        <li data-testid="chat-message" [class.muted]="message._id.startsWith('optimistic:')">
          <strong>{{ message.author?.name ?? '?' }}</strong>
          <span class="grow">{{ message.body }}</span>
          @if (message.imageUrl) {
            <img [src]="message.imageUrl" [alt]="'Picture from ' + (message.author?.name ?? 'someone')" />
          }
        </li>
      } @empty {
        <li class="muted">No messages yet.</li>
      }
    </ul>
    <div class="row">
      <span class="muted" data-testid="chat-status">{{ messages.status() }} · {{ messages.results().length }} loaded</span>
      <button class="ghost" type="button" [disabled]="!messages.canLoadMore()" (click)="messages.loadMore(10)" data-testid="chat-more">
        Load older
      </button>
    </div>
    <app-error-message [error]="messages.error()" />
  `,
  styles: `img { width: var(--thumbnail-size); }`,
})
export class MessageList {
  readonly channel = input.required<string>();
  protected readonly messages = injectPaginatedQuery(api.messages.list, () => ({ channel: this.channel() }), { initialNumItems: 10 });
}
