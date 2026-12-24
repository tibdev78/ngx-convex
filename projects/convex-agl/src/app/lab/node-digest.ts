import { JsonPipe } from '@angular/common';
import { Component, signal } from '@angular/core';
import { form, FormField, FormRoot } from '@angular/forms/signals';
import { injectAction } from 'ngx-convex';
import { api } from '../convex';
import { FormError } from '../ui/form-error';
import { submitCall } from '../ui/submit-call';

@Component({
  selector: 'app-node-digest',
  imports: [FormField, FormRoot, FormError, JsonPipe],
  template: `
    <h2>Action → Node runtime (<code>"use node"</code>) → <code>ctx.storage.store</code></h2>
    <form class="row" [formRoot]="form">
      <label class="field">Text to hash <input [formField]="form.text" data-testid="lab-digest-text" /></label>
      <button type="submit" [disabled]="form().submitting()" data-testid="lab-digest">Hash and store</button>
    </form>
    <app-form-error [form]="form" />
    @if (digest.data(); as result) {
      <pre data-testid="lab-digest-result">{{ result | json }}</pre>
      @if (result.url; as url) {
        <a [href]="url" target="_blank" data-testid="lab-digest-link">stored file</a>
      }
    }
  `,
})
export class NodeDigest {
  private readonly model = signal({ text: 'ngx-convex' });
  protected readonly form = form(this.model, { submission: { action: () => submitCall(this.digest(this.model())) } });
  protected readonly digest = injectAction(api.lab.digest);
}
