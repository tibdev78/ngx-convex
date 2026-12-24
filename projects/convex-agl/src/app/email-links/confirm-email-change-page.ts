import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { injectCompleteChangeEmail } from 'ngx-convex/convex-auth';
import { api } from '../convex';
import { LinkStatus } from './link-status';

/** `/auth/confirm-email-change?code=…` — switches the account to the new address. */
@Component({
  selector: 'app-confirm-email-change-page',
  imports: [LinkStatus, RouterLink],
  template: `
    <h1>Confirm the new email</h1>
    <section class="card" data-testid="link-state">
      <app-link-status [state]="state()" />
      @if (state().status === 'complete') {
        <p class="notice">Your email address was changed. <a routerLink="/account">Back to your account</a></p>
      }
    </section>
  `,
})
export class ConfirmEmailChangePage {
  readonly code = input<string>();
  protected readonly state = injectCompleteChangeEmail(api.auth, { emailCode: () => this.code() ?? '' });
}
