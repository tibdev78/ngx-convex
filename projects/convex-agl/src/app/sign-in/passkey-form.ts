import { Component, input, signal } from '@angular/core';
import { form, FormField, FormRoot } from '@angular/forms/signals';
import { type injectSignInWithUsernamePasskey, supportsWebAuthn } from 'ngx-convex/convex-auth';
import { FormError } from '../ui/form-error';
import { submitCall } from '../ui/submit-call';

@Component({
  selector: 'app-passkey-form',
  imports: [FormField, FormRoot, FormError],
  template: `
    <form class="stack" [formRoot]="form">
      <label class="field">Username <input [formField]="form.username" autocomplete="username webauthn" data-testid="pk-username" /></label>
      <button type="submit" [disabled]="!webauthn || form().submitting()" data-testid="pk-continue">Continue with a passkey</button>
      <p class="muted">
        New username → a passkey is created; known username → you sign in with it. Autofill: {{ passkey().autofill.status() }}
        {{ webauthn ? '' : '(WebAuthn unavailable)' }}
      </p>
      <app-form-error [form]="form" data-testid="login-error" />
    </form>
  `,
})
export class PasskeyForm {
  /** Created by the page: its autofill must listen whichever method is displayed. */
  readonly passkey = input.required<ReturnType<typeof injectSignInWithUsernamePasskey>>();

  protected readonly webauthn = supportsWebAuthn();
  private readonly model = signal({ username: '' });
  protected readonly form = form(this.model, { submission: { action: () => submitCall(this.passkey().signIn(this.model())) } });
}
