import { Component, signal } from '@angular/core';
import { form, FormField, FormRoot, submit } from '@angular/forms/signals';
import { injectSignInWithUsernamePassword, injectSignUpWithUsernamePassword } from 'ngx-convex/convex-auth';
import { api } from '../convex';
import { FormError } from '../ui/form-error';
import { submitCall } from '../ui/submit-call';

@Component({
  selector: 'app-username-password-form',
  imports: [FormField, FormRoot, FormError],
  template: `
    <form class="stack" [formRoot]="form">
      <label class="field">Username <input [formField]="form.username" autocomplete="username" data-testid="up-username" /></label>
      <label class="field">
        Password (8+ characters)
        <input type="password" [formField]="form.password" autocomplete="current-password" data-testid="up-password" />
      </label>
      <div class="row">
        <button type="submit" [disabled]="form().submitting()" data-testid="up-signin">Sign in</button>
        <button type="button" class="ghost" [disabled]="form().submitting()" (click)="createAccount()" data-testid="up-signup">Create account</button>
      </div>
      <app-form-error [form]="form" data-testid="login-error" />
    </form>
  `,
})
export class UsernamePasswordForm {
  private readonly signIn = injectSignInWithUsernamePassword(api.auth);
  private readonly signUp = injectSignUpWithUsernamePassword(api.auth);
  private readonly model = signal({ username: '', password: '' });
  protected readonly form = form(this.model, { submission: { action: () => submitCall(this.signIn.signIn(this.model())) } });

  protected createAccount(): Promise<boolean> {
    return submit(this.form, () => submitCall(this.signUp.signUp(this.model())));
  }
}
