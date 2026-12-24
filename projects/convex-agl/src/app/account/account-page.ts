import { Component } from '@angular/core';
import { injectQuery } from 'ngx-convex';
import { api } from '../convex';
import { ChangeEmailForm } from './change-email-form';
import { ChangePasswordForm } from './change-password-form';
import { PasskeyList } from './passkey-list';
import { Profile } from './profile';
import { SessionInfo } from './session-info';

/** Profile and the account-management flows of each sign-in method. */
@Component({
  selector: 'app-account-page',
  imports: [Profile, SessionInfo, ChangePasswordForm, ChangeEmailForm, PasskeyList],
  template: `
    <h1>Account</h1>
    @if (me(); as user) {
      <section class="card" data-testid="account"><app-profile [user]="user" /></section>
      <section class="card" data-testid="session"><app-session-info /></section>
      @switch (user.method) {
        @case ('usernamePassword') {
          <section class="card"><app-change-password-form [method]="user.method" /></section>
        }
        @case ('emailPassword') {
          <section class="card"><app-change-password-form [method]="user.method" /></section>
          <section class="card"><app-change-email-form /></section>
        }
        @case ('usernamePasskey') {
          <section class="card"><app-passkey-list /></section>
        }
      }
    } @else {
      <p class="muted">Loading…</p>
    }
  `,
})
export class AccountPage {
  protected readonly me = injectQuery(api.users.me);
}
