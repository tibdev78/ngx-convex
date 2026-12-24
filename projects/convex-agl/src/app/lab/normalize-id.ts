import { JsonPipe } from '@angular/common';
import { Component, signal } from '@angular/core';
import { form, FormField } from '@angular/forms/signals';
import { injectQuery } from 'ngx-convex';
import { api } from '../convex';

@Component({
  selector: 'app-normalize-id',
  imports: [FormField, JsonPipe],
  template: `
    <h2><code>db.normalizeId</code></h2>
    <label class="field">Any string or id <input [formField]="form.id" data-testid="lab-raw-id" /></label>
    <pre data-testid="lab-normalized">{{ normalized() | json }}</pre>
  `,
})
export class NormalizeId {
  private readonly model = signal({ id: '' });
  protected readonly form = form(this.model);
  protected readonly normalized = injectQuery(api.lab.normalize, () => (this.model().id ? this.model() : 'skip'));
}
