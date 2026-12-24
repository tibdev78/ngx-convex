import { Component, signal } from '@angular/core';
import { injectSignInAnonymously } from 'ngx-convex/convex-auth';
import { api } from '../convex';
import { ErrorMessage } from '../ui/error-message';
import { submitCall } from '../ui/submit-call';

@Component({
  selector: 'app-anonymous-button',
  imports: [ErrorMessage],
  template: `
    <button type="button" (click)="signIn()" [disabled]="anonymous.pending()" data-testid="anon-signin">Continue anonymously</button>
    <p class="muted">A new account with no credentials, every time. Sign out and it is gone for good.</p>
    <app-error-message [error]="error()" data-testid="login-error" />
  `,
  host: { class: 'stack' },
})
export class AnonymousButton {
  protected readonly anonymous = injectSignInAnonymously(api.auth);
  protected readonly error = signal<string | undefined>(undefined);

  protected async signIn(): Promise<void> {
    const failure = await submitCall(this.anonymous.signIn());
    this.error.set(failure?.message);
  }
}
