import { Component, input, signal } from '@angular/core';
import { form, FormField, FormRoot } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { injectCompletePasswordRecovery } from 'ngx-convex/convex-auth';
import { api } from '../convex';
import { FormError } from '../ui/form-error';
import { submitCall } from '../ui/submit-call';
import { LinkStatus } from './link-status';

/** `/auth/reset-password?code=…` — checks the link, then sets a new password. */
@Component({
  selector: 'app-reset-password-page',
  imports: [FormField, FormRoot, FormError, LinkStatus, RouterLink],
  template: `
    <h1>Choose a new password</h1>
    <section class="card" data-testid="link-state">
      <app-link-status [state]="state()" />
      @switch (state().status) {
        @case ('ready') {
          <form class="stack" [formRoot]="form">
            <label class="field">
              New password (8+ characters)
              <input type="password" [formField]="form.newPassword" autocomplete="new-password" data-testid="reset-password" />
            </label>
            <button type="submit" [disabled]="form().submitting()" data-testid="reset-submit">Save and sign in</button>
            <app-form-error [form]="form" data-testid="reset-error" />
          </form>
        }
        @case ('complete') {
          <p class="notice">Password changed — you are signed in. <a routerLink="/account">Go to your account</a></p>
        }
      }
    </section>
  `,
})
export class ResetPasswordPage {
  readonly code = input<string>();
  protected readonly state = injectCompletePasswordRecovery(api.auth, { emailCode: () => this.code() ?? '' });
  private readonly model = signal({ newPassword: '' });
  protected readonly form = form(this.model, { submission: { action: () => submitCall(this.savePassword()) } });

  private async savePassword(): Promise<unknown> {
    const state = this.state();
    return state.status === 'ready' ? state.completePasswordRecovery(this.model()) : undefined;
  }
}
