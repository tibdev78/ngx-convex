import { JsonPipe } from '@angular/common';
import { Component, signal } from '@angular/core';
import { injectAuthenticatedHttpClient } from 'ngx-convex';
import { api } from '../convex';
import { ErrorMessage } from '../ui/error-message';

@Component({
  selector: 'app-authenticated-client',
  imports: [ErrorMessage, JsonPipe],
  template: `
    <h2>Authenticated <code>ConvexHttpClient</code>: <code>query</code> and <code>consistentQuery</code></h2>
    <button type="button" (click)="runBoth()" data-testid="lab-consistent">Run both</button>
    <pre data-testid="lab-consistent-result">{{ result() | json }}</pre>
    <app-error-message [error]="error()" />
  `,
})
export class AuthenticatedClient {
  private readonly authenticatedHttp = injectAuthenticatedHttpClient();
  protected readonly result = signal<unknown>(null);
  protected readonly error = signal<unknown>(undefined);

  protected async runBoth(): Promise<void> {
    this.error.set(undefined);
    try {
      const client = await this.authenticatedHttp();
      const [plain, consistent] = await Promise.all([client.query(api.lab.overview, {}), client.consistentQuery(api.lab.list, {})]);
      this.result.set({ identitySubject: plain.identity?.subject ?? null, latest: plain.latestLabel, consistentCount: consistent.length });
    } catch (cause) {
      this.error.set(cause);
    }
  }
}
