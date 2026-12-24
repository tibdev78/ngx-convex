import { JsonPipe } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { injectFetchAccessToken } from 'ngx-convex';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';

/** What the page shows of an answer. */
interface Answer {
  status: number;
  body: unknown;
}

@Component({
  selector: 'app-http-route',
  imports: [JsonPipe],
  template: `
    <h2>HTTP action with CORS: bearer token, <code>storage.store</code>, <code>storage.get</code></h2>
    <div class="row">
      <button type="button" (click)="uploadSignedIn()" data-testid="lab-http-upload">POST a blob to {{ site }}/api/lab/upload</button>
      <button class="ghost" type="button" (click)="upload()" data-testid="lab-http-anon">Same without a token</button>
    </div>
    <pre data-testid="lab-http-result">{{ answer() | json }}</pre>
    @if (storedText(); as text) {
      <p data-testid="lab-http-readback">GET /api/lab/file → “{{ text }}”</p>
    }
  `,
})
export class HttpRoute {
  private readonly http = inject(HttpClient);
  private readonly fetchToken = injectFetchAccessToken();
  protected readonly site = environment.convexSiteUrl;
  protected readonly answer = signal<Answer | null>(null);
  protected readonly storedText = signal('');

  protected async uploadSignedIn(): Promise<void> {
    const token = await this.fetchToken();
    await this.upload(token ? { Authorization: `Bearer ${token}` } : {});
  }

  /** Without a token the route answers 401, which is an answer to show like any other. */
  protected async upload(authorization: Record<string, string> = {}): Promise<void> {
    this.storedText.set('');
    try {
      const { status, body } = await firstValueFrom(
        this.http.post<{ storageId: string }>(`${this.site}/api/lab/upload`, `uploaded over HTTP at ${new Date().toISOString()}`, {
          headers: { 'Content-Type': 'text/plain', ...authorization },
          observe: 'response',
        }),
      );
      this.answer.set({ status, body });
      if (body) this.storedText.set(await this.readBack(body.storageId));
    } catch (cause) {
      if (!(cause instanceof HttpErrorResponse)) throw cause;
      this.answer.set({ status: cause.status, body: cause.status ? cause.error : cause.message });
    }
  }

  private readBack(id: string): Promise<string> {
    return firstValueFrom(this.http.get(`${this.site}/api/lab/file`, { params: { id }, responseType: 'text' }));
  }
}
