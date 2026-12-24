import { Component, computed, input } from '@angular/core';
import type { FieldTree } from '@angular/forms/signals';
import { ErrorMessage } from './error-message';

/**
 * Why a form cannot be sent: a field its schema refuses, or the failure of the
 * last submission, which Signal Forms clears on the next edit.
 */
@Component({
  selector: 'app-form-error',
  imports: [ErrorMessage],
  template: `<app-error-message [error]="message()" />`,
})
export class FormError {
  readonly form = input.required<FieldTree<unknown>>();
  protected readonly message = computed(() => this.form()().errorSummary()[0]?.message);
}
