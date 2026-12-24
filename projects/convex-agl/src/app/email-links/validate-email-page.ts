import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { injectCompleteSignUpWithEmailPassword } from 'ngx-convex/convex-auth';
import { api } from '../convex';
import { LinkStatus } from './link-status';

/** `/auth/validate-email?code=…` — finishes the email + password sign-up. */
@Component({
  selector: 'app-validate-email-page',
  imports: [LinkStatus, RouterLink],
  template: `
    <h1>Confirm your email</h1>
    <section class="card" data-testid="link-state">
      <app-link-status [state]="state()" />
      @if (state().status === 'complete') {
        <p class="notice">Email confirmed — you are signed in. <a routerLink="/account">Go to your account</a></p>
      }
    </section>
  `,
})
export class ValidateEmailPage {
  readonly code = input<string>();
  protected readonly state = injectCompleteSignUpWithEmailPassword(api.auth, { emailCode: () => this.code() ?? '' });
}
