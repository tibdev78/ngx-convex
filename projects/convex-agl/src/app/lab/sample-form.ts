import { Component, signal } from '@angular/core';
import { form, FormField, FormRoot } from '@angular/forms/signals';
import { injectMutation } from 'ngx-convex';
import { api } from '../convex';
import { FormError } from '../ui/form-error';
import { submitCall } from '../ui/submit-call';

/** `a=1, b=2` → `{ a: 1, b: 2 }` for the `v.record()` field. */
function parseCounts(text: string): Record<string, number> {
  const entries = text.split(',').map((part) => part.split('=').map((side) => side.trim()));
  return Object.fromEntries(entries.filter(([key, count]) => key && count && !isNaN(Number(count))).map(([key, count]) => [key, Number(count)]));
}

@Component({
  selector: 'app-sample-form',
  imports: [FormField, FormRoot, FormError],
  template: `
    <form class="row" [formRoot]="form">
      <label class="field">Label <input [formField]="form.label" data-testid="lab-label" /></label>
      <label class="field">Record (a=1, b=2) <input [formField]="form.counts" data-testid="lab-counts" /></label>
      <label class="field">Bytes (text) <input [formField]="form.payload" data-testid="lab-payload" /></label>
      <label class="field">int64 <input [formField]="form.big" data-testid="lab-big" /></label>
      <label class="field">Any (JSON) <input [formField]="form.extra" data-testid="lab-extra" /></label>
      <label class="field">Note (empty = null) <input [formField]="form.note" data-testid="lab-note" /></label>
      <button type="submit" [disabled]="form().submitting()" data-testid="lab-create">Insert</button>
    </form>
    <app-form-error [form]="form" data-testid="lab-form-error" />
  `,
})
export class SampleForm {
  private readonly model = signal({
    label: 'first sample',
    counts: 'apples=3, pears=5',
    payload: 'hello bytes',
    big: '9007199254740993',
    extra: '{"nested":{"list":[1,"two",true]}}',
    note: '',
  });
  protected readonly form = form(this.model, { submission: { action: () => submitCall(this.createSample()) } });
  private readonly create = injectMutation(api.lab.create);

  /** Async, so that a text `BigInt` or `JSON.parse` refuses is a failed submission too. */
  private async createSample(): Promise<unknown> {
    const { label, counts, payload, big, extra, note } = this.model();
    return this.create({
      label,
      counts: parseCounts(counts),
      payload: new TextEncoder().encode(payload).buffer,
      big: BigInt(big),
      extra: extra ? JSON.parse(extra) : null,
      note: note || null,
    });
  }
}
