import { Component, input, signal } from '@angular/core';
import { form, FormField, FormRoot } from '@angular/forms/signals';
import { injectMutation } from 'ngx-convex';
import { api } from '../convex';
import { FormError } from '../ui/form-error';
import { submitCall } from '../ui/submit-call';

const EMPTY = { currentPassword: '', newPassword: '' };

@Component({
  selector: 'app-change-password-form',
  imports: [FormField, FormRoot, FormError],
  template: `
    <h2>Change password</h2>
    <form class="row" [formRoot]="form">
      <label class="field">
        Current password
        <input type="password" [formField]="form.currentPassword" autocomplete="current-password" data-testid="cp-current" />
      </label>
      <label class="field">
        New password
        <input type="password" [formField]="form.newPassword" autocomplete="new-password" data-testid="cp-new" />
      </label>
      <button type="submit" [disabled]="form().submitting()" data-testid="cp-save">Change</button>
    </form>
    <app-form-error [form]="form" data-testid="cp-error" />
    @if (notice()) {
      <p class="notice" role="status" data-testid="account-message">{{ notice() }}</p>
    }
  `,
})
export class ChangePasswordForm {
  readonly method = input.required<'usernamePassword' | 'emailPassword'>();

  private readonly changeWithUsername = injectMutation(api.auth.changeUsernamePassword);
  private readonly changeWithEmail = injectMutation(api.auth.changePassword);
  private readonly model = signal(EMPTY);
  protected readonly form = form(this.model, { submission: { action: () => this.changePassword() } });
  protected readonly notice = signal('');

  private async changePassword() {
    this.notice.set('');
    const change = this.method() === 'emailPassword' ? this.changeWithEmail : this.changeWithUsername;
    const error = await submitCall(change(this.model()));
    if (error) return error;
    this.form().reset(EMPTY);
    this.notice.set('Password changed.');
    return undefined;
  }
}
