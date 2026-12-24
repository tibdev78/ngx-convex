import { Component, signal } from '@angular/core';
import { form, FormField, FormRoot, min, required } from '@angular/forms/signals';
import { injectMutation } from 'ngx-convex';
import { api } from '../convex';
import { FormError } from '../ui/form-error';
import { submitCall } from '../ui/submit-call';

interface NewMail {
  to: string;
  subject: string;
  text: string;
  /** `null` while the box is empty. */
  delaySeconds: number | null;
}

@Component({
  selector: 'app-mail-form',
  imports: [FormField, FormRoot, FormError],
  template: `
    <form [formRoot]="form">
      <div class="row">
        <label class="field">To <input [formField]="form.to" data-testid="mail-to" /></label>
        <label class="field grow">Subject <input [formField]="form.subject" data-testid="mail-subject" /></label>
        <label class="field">Delay (seconds) <input type="number" [formField]="form.delaySeconds" /></label>
      </div>
      <label class="field">Text <textarea [formField]="form.text" rows="2"></textarea></label>
      <button type="submit" [disabled]="form().submitting()" data-testid="mail-send">Send</button>
    </form>
    <app-form-error [form]="form" data-testid="mail-error" />
  `,
  styles: `form { display: grid; gap: var(--space-2); justify-items: start; } .row, .field:has(textarea) { width: 100%; }`,
})
export class MailForm {
  private readonly model = signal<NewMail>({
    to: 'friend@example.com',
    subject: 'Hello from Convex',
    text: 'This email went through a scheduled mutation and the fake Resend component.',
    delaySeconds: 0,
  });
  protected readonly form = form(
    this.model,
    (mail) => {
      required(mail.to, { message: 'An email needs a recipient.' });
      required(mail.delaySeconds, { message: 'An email needs a delay.' });
      min(mail.delaySeconds, 0, { message: 'The delay cannot be negative.' });
    },
    { submission: { action: () => submitCall(this.sendMail()) } },
  );
  private readonly send = injectMutation(api.mail.send);

  private sendMail(): Promise<unknown> {
    const { delaySeconds, ...mail } = this.model();
    return this.send({ ...mail, delayMs: Number(delaySeconds) * 1000 });
  }
}
