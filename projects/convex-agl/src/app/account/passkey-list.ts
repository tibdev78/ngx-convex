import { DatePipe } from '@angular/common';
import { Component, computed, signal } from '@angular/core';
import { injectQuery } from 'ngx-convex';
import { injectAddPasskey, injectRemovePasskey } from 'ngx-convex/convex-auth';
import { api } from '../convex';
import { ErrorMessage } from '../ui/error-message';
import { submitCall } from '../ui/submit-call';

@Component({
  selector: 'app-passkey-list',
  imports: [ErrorMessage, DatePipe],
  template: `
    <div class="row">
      <h2 class="grow">Passkeys</h2>
      <button type="button" (click)="addPasskey()" [disabled]="adding.pending()" data-testid="pk-add">Add a passkey</button>
    </div>
    <ul class="list" data-testid="pk-list">
      @for (passkey of passkeys(); track passkey.passkeyId) {
        <li data-testid="pk-item">
          <span class="grow">{{ passkey.name ?? 'Passkey' }} <span class="muted">{{ passkey.createdAt | date: 'short' }}</span></span>
          <button type="button" class="danger" (click)="removePasskey(passkey.passkeyId)" [disabled]="removing.pending()">Remove</button>
        </li>
      }
    </ul>
    <app-error-message [error]="error()" data-testid="pk-error" />
    @if (notice()) {
      <p class="notice" role="status" data-testid="account-message">{{ notice() }}</p>
    }
  `,
})
export class PasskeyList {
  private readonly list = injectQuery(api.auth.listPasskeys);
  protected readonly passkeys = computed(() => {
    const result = this.list();
    return result?.success ? result.passkeys : [];
  });
  protected readonly adding = injectAddPasskey(api.auth);
  protected readonly removing = injectRemovePasskey(api.auth);
  protected readonly error = signal<string | undefined>(undefined);
  protected readonly notice = signal('');

  protected addPasskey(): Promise<void> {
    return this.report(this.adding.addPasskey(), 'Passkey added.');
  }

  protected removePasskey(passkeyId: string): Promise<void> {
    return this.report(this.removing.removePasskey(passkeyId), 'Passkey removed.');
  }

  private async report(call: Promise<unknown>, success: string): Promise<void> {
    this.notice.set('');
    const failure = await submitCall(call);
    this.error.set(failure?.message);
    if (!failure) this.notice.set(success);
  }
}
