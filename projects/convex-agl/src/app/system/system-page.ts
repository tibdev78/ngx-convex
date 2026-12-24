import { JsonPipe } from '@angular/common';
import { Component, computed, signal } from '@angular/core';
import { injectAction, injectConvexConnectionState, injectConvexHttpClient, injectMutation, injectQuery } from 'ngx-convex';
import { environment } from '../../environments/environment';
import { api } from '../convex';
import { ErrorMessage } from '../ui/error-message';

@Component({
  selector: 'app-system-page',
  imports: [ErrorMessage, JsonPipe],
  template: `
    <h1>System</h1>
    <section class="card">
      <h2>Connection state</h2>
      <pre data-testid="connection-state">{{ connection() | json }}</pre>
    </section>
    <section class="card">
      <h2><code>ctx.meta</code> (query)</h2>
      <pre data-testid="meta">{{ info() | json }}</pre>
    </section>
    <section class="card">
      <h2>Errors</h2>
      <button type="button" (click)="triggerError()" data-testid="trigger-error">Call a failing mutation</button>
      <app-error-message [error]="fail.error()" data-testid="error-text" />
    </section>
    <section class="card">
      <h2>Action calling an HTTP route · one-shot HTTP client</h2>
      <div class="row">
        <button type="button" (click)="ping()" data-testid="ping">Run action</button>
        <button class="ghost" type="button" (click)="queryOverHttp()" data-testid="http-query">ConvexHttpClient query</button>
      </div>
      <pre data-testid="ping-result">{{ ping.data() | json }}</pre>
      <pre data-testid="http-result">{{ httpResult() | json }}</pre>
      <app-error-message [error]="error()" />
      <p class="muted">HTTP route: <a [href]="healthUrl" target="_blank">{{ healthUrl }}</a></p>
    </section>
  `,
})
export class SystemPage {
  protected readonly healthUrl = `${environment.convexSiteUrl}/api/health`;
  protected readonly connection = injectConvexConnectionState();
  protected readonly info = injectQuery(api.system.info);
  protected readonly fail = injectMutation(api.system.fail);
  protected readonly ping = injectAction(api.system.ping);

  private readonly httpClient = injectConvexHttpClient();
  protected readonly httpResult = signal<unknown>(undefined);
  private readonly httpError = signal<unknown>(undefined);
  protected readonly error = computed(() => this.ping.error() ?? this.httpError());

  protected triggerError(): void {
    // The failure is the point: the template shows it from `fail.error()`.
    this.fail({ message: 'Intentional failure from the demo' }).catch(() => undefined);
  }

  protected async queryOverHttp(): Promise<void> {
    this.httpError.set(undefined);
    try {
      this.httpResult.set(await this.httpClient.query(api.system.cronStat, {}));
    } catch (cause) {
      this.httpError.set(cause);
    }
  }
}
