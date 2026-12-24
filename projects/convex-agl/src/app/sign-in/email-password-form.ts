import { Component, signal } from '@angular/core';
import { form, FormField, FormRoot, submit } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { injectSignInWithEmailPassword, injectSignUpWithEmailPassword, injectStartPasswordRecovery } from 'ngx-convex/convex-auth';
import { api } from '../convex';
import { FormError } from '../ui/form-error';
import { submitCall } from '../ui/submit-call';

@Component({
  selector: 'app-email-password-form',
  imports: [FormField, FormRoot, FormError, RouterLink],
  template: `
    <form class="stack" [formRoot]="form">
      <label class="field">Email <input type="email" [formField]="form.email" autocomplete="email" data-testid="ep-email" /></label>
      <label class="field">
        Password (8+ characters)
        <input type="password" [formField]="form.password" autocomplete="current-password" data-testid="ep-password" />
      </label>
      <div class="row">
        <button type="submit" [disabled]="form().submitting()" data-testid="ep-signin">Sign in</button>
        <button type="button" class="ghost" [disabled]="form().submitting()" (click)="createAccount()" data-testid="ep-signup">Create account</button>
        <button type="button" class="ghost" [disabled]="form().submitting()" (click)="recoverPassword()" data-testid="ep-forgot">Forgot password</button>
      </div>
      <app-form-error [form]="form" data-testid="login-error" />
      @if (notice()) {
        <p class="notice" role="status" data-testid="login-notice">{{ notice() }} <a routerLink="/mail">Open the fake mailbox</a></p>
      }
    </form>
  `,
})
export class EmailPasswordForm {
  private readonly signIn = injectSignInWithEmailPassword(api.auth);
  private readonly signUp = injectSignUpWithEmailPassword(api.auth);
  private readonly recovery = injectStartPasswordRecovery(api.auth);
  private readonly model = signal({ email: '', password: '' });
  protected readonly form = form(this.model, { submission: { action: () => this.send(this.signIn.signIn(this.model())) } });
  protected readonly notice = signal('');

  protected createAccount(): Promise<boolean> {
    const { email } = this.model();
    return submit(this.form, () => this.send(this.signUp.signUp(this.model()), `Confirmation link sent to ${email}.`));
  }

  protected recoverPassword(): Promise<boolean> {
    const { email } = this.model();
    return submit(this.form, () =>
      this.send(this.recovery.startPasswordRecovery({ email }), `If ${email} has an account, a reset link was sent.`),
    );
  }

  private async send(call: Promise<unknown>, success = '') {
    this.notice.set('');
    const error = await submitCall(call);
    if (!error) this.notice.set(success);
    return error;
  }
}
