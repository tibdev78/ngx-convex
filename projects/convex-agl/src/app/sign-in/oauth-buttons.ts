import { Component, DOCUMENT, inject, input, signal } from '@angular/core';
import { injectQuery } from 'ngx-convex';
import {
  injectOauthSignIn,
  injectSignInWithApple,
  injectSignInWithGithub,
  injectSignInWithGoogle,
  type InjectOauthSignInReturn,
} from 'ngx-convex/convex-auth';
import { api } from '../convex';
import { ErrorMessage } from '../ui/error-message';
import { submitCall } from '../ui/submit-call';

@Component({
  selector: 'app-oauth-buttons',
  imports: [ErrorMessage],
  template: `
    <button type="button" (click)="signIn(github)" data-testid="gh-signin">Continue with GitHub</button>
    <p class="muted">
      Redirects to GitHub, back to the deployment's <code>/oauth/github/callback</code>, then here with a one-time code.
    </p>

    <button type="button" (click)="signIn(google)" [disabled]="providers()?.google === false" data-testid="google-signin">Continue with Google</button>
    <p class="muted">
      OpenID Connect: Google's signed <code>id_token</code> is checked by the deployment's <code>/oauth/google/callback</code>.
      @if (providers()?.google === false) {
        <span data-testid="google-unconfigured">Not configured on this deployment (<code>AUTH_GOOGLE_*</code>).</span>
      }
    </p>

    <button type="button" (click)="signIn(apple)" [disabled]="providers()?.apple === false" data-testid="apple-signin">Continue with Apple</button>
    <p class="muted">
      Sign in with Apple, via the deployment's <code>/oauth/apple/callback</code> (a public HTTPS deployment: Apple refuses localhost).
      @if (providers()?.apple === false) {
        <span data-testid="apple-unconfigured">
          Not configured on this deployment: set the four <code>AUTH_APPLE_*</code> variables (Apple Developer account).
        </span>
      }
    </p>

    <button type="button" (click)="signIn(demoIdp)" data-testid="idp-signin">Continue with the demo OIDC provider</button>
    <p class="muted">
      An OpenID Connect provider served by the backend itself (<code>/idp/*</code>): consent page, PKCE, signed <code>id_token</code>, then
      the same one-time code protocol. A custom method built with <code>bindMethod</code>.
    </p>
    <app-error-message [error]="error()" data-testid="login-error" />
  `,
  host: { class: 'stack' },
})
export class OauthButtons {
  /** Page to open once signed in. */
  readonly next = input.required<string>();

  protected readonly github = injectSignInWithGithub(api.auth);
  protected readonly google = injectSignInWithGoogle(api.auth);
  protected readonly apple = injectSignInWithApple(api.auth);
  /** Any provider exporting the two OAuth mutations works with the generic function. */
  protected readonly demoIdp = injectOauthSignIn({
    providerName: 'demoIdp',
    startSignIn: api.auth.startSignInWithDemoIdp,
    completeSignIn: api.auth.completeSignInWithDemoIdp,
  });
  /** Which providers have credentials on this deployment. */
  protected readonly providers = injectQuery(api.auth.oauthProviders);
  protected readonly error = signal<string | undefined>(undefined);
  private readonly origin = inject(DOCUMENT).location.origin;

  /** Leaves for the provider, which sends the user back to the sign-in page. */
  protected async signIn(provider: InjectOauthSignInReturn): Promise<void> {
    const back = new URL('/login', this.origin);
    back.searchParams.set('next', this.next());
    const failure = await submitCall(provider.signIn({ redirectTo: back.toString() }));
    this.error.set(failure?.message);
  }
}
