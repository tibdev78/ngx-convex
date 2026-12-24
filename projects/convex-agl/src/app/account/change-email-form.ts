import { Component, signal } from '@angular/core';
import { form, FormField, FormRoot } from '@angular/forms/signals';
import { injectStartChangeEmail } from 'ngx-convex/convex-auth';
import { api } from '../convex';
import { FormError } from '../ui/form-error';
import { submitCall } from '../ui/submit-call';

const EMPTY = { newEmail: '', currentPassword: '' };

@Component({
  selector: 'app-change-email-form',
  imports: [FormField, FormRoot, FormError],
  template: `
    <h2>Change email</h2>
    <form class="row" [formRoot]="form">
      <label class="field">New email <input type="email" [formField]="form.newEmail" autocomplete="email" data-testid="ce-email" /></label>
      <label class="field">
        Current password
        <input type="password" [formField]="form.currentPassword" autocomplete="current-password" data-testid="ce-password" />
      </label>
      <button type="submit" [disabled]="form().submitting()" data-testid="ce-send">Send confirmation</button>
    </form>
    <app-form-error [form]="form" data-testid="ce-error" />
    @if (notice()) {
      <p class="notice" role="status" data-testid="account-message">{{ notice() }}</p>
    }
  `,
})
export class ChangeEmailForm {
  private readonly startChangeEmail = injectStartChangeEmail(api.auth);
  private readonly model = signal(EMPTY);
  protected readonly form = form(this.model, { submission: { action: () => this.changeEmail() } });
  protected readonly notice = signal('');

  private async changeEmail() {
    this.notice.set('');
    const { newEmail } = this.model();
    const error = await submitCall(this.startChangeEmail.startChangeEmail(this.model()));
    if (error) return error;
    this.form().reset(EMPTY);
    this.notice.set(`Confirmation sent to ${newEmail} — see the fake mailbox.`);
    return undefined;
  }
}
