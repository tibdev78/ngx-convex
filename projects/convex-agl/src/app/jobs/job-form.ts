import { Component, signal } from '@angular/core';
import { form, FormField, FormRoot, min, required } from '@angular/forms/signals';
import { injectMutation } from 'ngx-convex';
import { api } from '../convex';
import { FormError } from '../ui/form-error';
import { submitCall } from '../ui/submit-call';

interface NewJob {
  label: string;
  /** `null` while the box is empty. */
  delaySeconds: number | null;
}

@Component({
  selector: 'app-job-form',
  imports: [FormField, FormRoot, FormError],
  template: `
    <form class="row" [formRoot]="form">
      <label class="field grow">Label <input [formField]="form.label" data-testid="job-label" /></label>
      <label class="field">Delay (seconds) <input type="number" [formField]="form.delaySeconds" data-testid="job-delay" /></label>
      <button type="submit" [disabled]="form().submitting()" data-testid="job-schedule">Schedule</button>
    </form>
    <app-form-error [form]="form" data-testid="job-error" />
  `,
})
export class JobForm {
  private readonly model = signal<NewJob>({ label: 'Say hello', delaySeconds: 5 });
  protected readonly form = form(
    this.model,
    (job) => {
      required(job.label, { message: 'A job needs a label.' });
      required(job.delaySeconds, { message: 'A job needs a delay.' });
      min(job.delaySeconds, 0, { message: 'The delay cannot be negative.' });
    },
    { submission: { action: () => submitCall(this.scheduleJob()) } },
  );
  private readonly schedule = injectMutation(api.jobs.schedule);

  private scheduleJob(): Promise<unknown> {
    const { label, delaySeconds } = this.model();
    return this.schedule({ label, delayMs: Number(delaySeconds) * 1000 });
  }
}
