import { DatePipe } from '@angular/common';
import { Component, computed } from '@angular/core';
import { injectAuthState, injectAuthToken } from 'ngx-convex/convex-auth';

/** Expiry read from the payload of a JWT (`exp`, in seconds). */
function expiryOf(token: string | null | undefined): Date | undefined {
  const payload = token?.split('.')[1];
  if (!payload) return undefined;
  const { exp } = JSON.parse(atob(payload.replaceAll('-', '+').replaceAll('_', '/'))) as { exp?: number };
  return exp === undefined ? undefined : new Date(exp * 1000);
}

@Component({
  selector: 'app-session-info',
  imports: [DatePipe],
  template: `
    <h2>Session</h2>
    <p class="muted">
      <code>injectAuthState()</code>: authenticated {{ state().isAuthenticated }}, loading {{ state().isLoading }}.
      <code>injectAuthToken()</code>:
      @if (expiry(); as date) {
        JWT valid until <span data-testid="session-expiry">{{ date | date: 'HH:mm:ss' }}</span>
      } @else {
        no token
      }
    </p>
  `,
})
export class SessionInfo {
  protected readonly state = injectAuthState();
  private readonly token = injectAuthToken();
  protected readonly expiry = computed(() => expiryOf(this.token()));
}
