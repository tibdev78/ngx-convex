import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { injectConvexAuth } from 'ngx-convex';
import { injectOauth, injectSignInWithUsernamePasskey } from 'ngx-convex/convex-auth';
import { api } from '../convex';
import { errorText } from '../ui/error-text';
import { AnonymousButton } from './anonymous-button';
import { EmailPasswordForm } from './email-password-form';
import { OauthButtons } from './oauth-buttons';
import { PasskeyForm } from './passkey-form';
import { UsernamePasswordForm } from './username-password-form';

const METHODS = [
  { id: 'username', label: 'Username + password' },
  { id: 'email', label: 'Email + password' },
  { id: 'passkey', label: 'Passkey' },
  { id: 'oauth', label: 'OAuth' },
  { id: 'anonymous', label: 'Anonymous' },
] as const;

@Component({
  selector: 'app-login-page',
  imports: [UsernamePasswordForm, EmailPasswordForm, PasskeyForm, OauthButtons, AnonymousButton],
  template: `
    <h1>Sign in</h1>
    <p class="muted">Eight Convex Auth methods, all handled by <code>ngx-convex/convex-auth</code>.</p>
    <div class="tabs" role="group" aria-label="Sign-in method" data-testid="login-tabs">
      @for (choice of methods; track choice.id) {
        <button type="button" [attr.aria-pressed]="method() === choice.id" (click)="method.set(choice.id)" [attr.data-testid]="'tab-' + choice.id">
          {{ choice.label }}
        </button>
      }
    </div>

    <section class="card">
      @switch (method()) {
        @case ('username') {
          <app-username-password-form />
        }
        @case ('email') {
          <app-email-password-form />
        }
        @case ('passkey') {
          <app-passkey-form [passkey]="passkey" />
        }
        @case ('oauth') {
          <app-oauth-buttons [next]="destination()" />
        }
        @case ('anonymous') {
          <app-anonymous-button />
        }
      }
      @if (oauth.flowError(); as error) {
        <p class="error" role="alert" data-testid="oauth-error">OAuth sign-in failed: {{ errorText(error) }}</p>
      }
    </section>
  `,
})
export class LoginPage {
  /** Page to open after signing in (query param, set by the guard). */
  readonly next = input<string>();
  protected readonly destination = computed(() => this.next() || '/todos');

  protected readonly methods = METHODS;
  protected readonly method = signal<(typeof METHODS)[number]['id']>('username');
  protected readonly passkey = injectSignInWithUsernamePasskey(api.auth);
  protected readonly oauth = injectOauth();
  protected readonly errorText = errorText;

  constructor() {
    const auth = injectConvexAuth();
    const router = inject(Router);
    effect(() => {
      if (!auth.isLoading() && auth.isAuthenticated()) void router.navigateByUrl(this.destination());
    });
  }
}
