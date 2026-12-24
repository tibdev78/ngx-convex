import { isPlatformBrowser } from '@angular/common';
import { Component, computed, inject, input, PLATFORM_ID, VERSION } from '@angular/core';
import { makeFunctionReference } from 'convex/server';
import { injectConvex, injectConvexConnectionState, injectQuery } from 'ngx-convex';

type None = Record<string, never>;
const me = makeFunctionReference<'query', None, { name: string } | null>('users:me');
const info = makeFunctionReference<'query', None, unknown>('system:info');

/**
 * Adjacent text nodes in a `<noscript>`, as in GHSA-c5gg-3qwv-2g5v. A browser
 * running scripts parses its content as raw text, which Angular cannot hydrate.
 */
@Component({
  selector: 'app-fallback',
  template: `<noscript>@for (part of parts(); track $index) {{{ part }}}</noscript>`,
})
export class Fallback {
  readonly parts = input.required<string[]>();
}

/**
 * Renders the signed-in user's name, which the user chooses: untrusted text,
 * in the contexts Angular serializes differently on the server.
 */
@Component({
  selector: 'app-root',
  imports: [Fallback],
  template: `
    <p>Angular <span data-testid="ng-version">{{ version }}</span></p>
    <p>WebSocket: <span data-testid="ws">{{ connection().isWebSocketConnected ? 'connected' : 'down' }}</span></p>
    <p>Query: <span data-testid="status">{{ user.status() }}</span></p>
    <p data-testid="name" [title]="name()">{{ name() }}</p>
    <p>Opted out of the prefetch: <span data-testid="opted-out">{{ optedOut.status() }}</span></p>
    <app-fallback ngSkipHydration [parts]="parts()" />
  `,
})
export class App {
  protected readonly version = VERSION.full;
  protected readonly connection = injectConvexConnectionState();
  protected readonly user;
  protected readonly optedOut;
  protected readonly name = computed(() => this.user()?.name ?? '');
  protected readonly parts = computed(() => this.name().split('|'));

  constructor() {
    const convex = injectConvex();
    if (isPlatformBrowser(inject(PLATFORM_ID))) {
      const token = /(?:^|; )token=([^;]+)/.exec(document.cookie)?.[1];
      if (token) convex.setAuth(() => Promise.resolve(token));
    }
    this.user = injectQuery(me);
    this.optedOut = injectQuery(info, {}, { ssr: false });
  }
}
