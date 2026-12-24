import { DatePipe } from '@angular/common';
import { Component, computed, signal } from '@angular/core';
import { injectMutation, injectQuery } from 'ngx-convex';
import { api } from '../convex';
import { ErrorMessage } from '../ui/error-message';
import { MailForm } from './mail-form';

@Component({
  selector: 'app-mail-page',
  imports: [MailForm, ErrorMessage, DatePipe],
  template: `
    <h1>Fake mailbox</h1>
    <p class="muted">
      Every email of the deployment — including Convex Auth verification and recovery links — lands here. Nothing is really sent.
    </p>
    <section class="card"><app-mail-form /></section>
    <section class="card">
      <div class="row">
        <h2 class="grow">Inbox ({{ inbox()?.length ?? 0 }})</h2>
        <button class="danger" type="button" (click)="clear()" data-testid="mail-clear">Empty inbox</button>
      </div>
      <app-error-message [error]="error()" />
      <ul class="list" data-testid="mail-list">
        @for (mail of inbox(); track mail._id) {
          <li>
            <button type="button" [attr.aria-expanded]="openId() === mail._id" (click)="toggle(mail._id)" data-testid="mail-item">
              <span class="grow"><strong>{{ mail.subject }}</strong> <span class="muted">→ {{ mail.to.join(', ') }}</span></span>
              <span class="muted">{{ mail._creationTime | date: 'HH:mm:ss' }}</span>
            </button>
            @if (openId() === mail._id) {
              <div data-testid="mail-body" [innerHTML]="mail.html ?? mail.text"></div>
            }
          </li>
        } @empty {
          <li class="muted">Empty.</li>
        }
      </ul>
    </section>
  `,
  styles: `
    .list > li { flex-direction: column; align-items: stretch; }
    .list button { display: flex; gap: var(--space-2); padding: 0; border: none; background: none; color: inherit; text-align: start; }
  `,
})
export class MailPage {
  protected readonly openId = signal<string | undefined>(undefined);
  protected readonly inbox = injectQuery(api.mail.inbox, {});
  protected readonly clear = injectMutation(api.mail.clear);
  protected readonly error = computed(() => this.inbox.error() ?? this.clear.error());

  protected toggle(id: string): void {
    this.openId.update((open) => (open === id ? undefined : id));
  }
}
