import { Component, computed, input } from '@angular/core';
import { errorText } from '../ui/error-text';

/** What an emailed link shows while it is checked, and when it is refused. */
@Component({
  selector: 'app-link-status',
  template: `
    @switch (state().status) {
      @case ('loading') {
        <p class="muted">Checking the link…</p>
      }
      @case ('error') {
        <p class="error" role="alert">This link cannot be used: {{ reason() }}</p>
      }
    }
  `,
})
export class LinkStatus {
  readonly state = input.required<{ status: string; userError?: unknown }>();
  protected readonly reason = computed(() => errorText(this.state().userError));
}
