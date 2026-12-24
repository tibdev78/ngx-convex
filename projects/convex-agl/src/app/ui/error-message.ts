import { Component, computed, input } from '@angular/core';
import { errorText } from './error-text';

/**
 * A failure, announced by screen readers. Leave it in the template all the
 * time: it is empty, and takes no room, while there is no error.
 */
@Component({
  selector: 'app-error-message',
  template: `{{ text() }}`,
  styles: `:host { display: block; }`,
  host: { class: 'error', role: 'alert' },
})
export class ErrorMessage {
  readonly error = input.required<unknown>();
  protected readonly text = computed(() => errorText(this.error()));
}
