import { Component, signal } from '@angular/core';
import { ChannelPresence } from './channel-presence';
import { MessageForm } from './message-form';
import { MessageList } from './message-list';
import { MessageSearch } from './message-search';

@Component({
  selector: 'app-chat-page',
  imports: [ChannelPresence, MessageForm, MessageList, MessageSearch],
  template: `
    <h1>Real-time chat</h1>
    <div class="tabs" role="group" aria-label="Channel">
      @for (name of channels; track name) {
        <button type="button" [attr.aria-pressed]="channel() === name" (click)="channel.set(name)" [attr.data-testid]="'channel-' + name">
          #{{ name }}
        </button>
      }
      <span class="grow"></span>
      <app-channel-presence [channel]="channel()" />
    </div>
    <section class="card"><app-message-form [channel]="channel()" /></section>
    <section class="card"><app-message-list [channel]="channel()" /></section>
    <section class="card"><app-message-search [channel]="channel()" /></section>
  `,
})
export class ChatPage {
  protected readonly channels = ['general', 'random'];
  protected readonly channel = signal('general');
}
