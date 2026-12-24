import { isPlatformServer } from '@angular/common';
import {
  DestroyRef,
  inject,
  makeEnvironmentProviders,
  PLATFORM_ID,
  type EnvironmentProviders,
} from '@angular/core';
import { ConvexClient, ConvexHttpClient } from 'convex/browser';
import {
  CONVEX_CLIENT,
  CONVEX_CONFIG,
  CONVEX_HTTP_CLIENT,
  type ConvexConfig,
  type ResolvedConvexConfig,
} from './config';

/**
 * Registers Convex for the application (or for a lazy route's environment).
 *
 * ```ts
 * bootstrapApplication(App, {
 *   providers: [provideConvex(environment.convexUrl)],
 * });
 * ```
 *
 * One WebSocket client is created per environment injector and closed when
 * that injector is destroyed. On the server, no WebSocket is opened.
 */
export function provideConvex(
  urlOrConfig: string | ConvexConfig,
): EnvironmentProviders {
  const config: ConvexConfig =
    typeof urlOrConfig === 'string' ? { url: urlOrConfig } : urlOrConfig;
  if (!config.url && !config.client) {
    throw new Error(
      'ngx-convex: provideConvex() needs a deployment URL (e.g. https://<name>.convex.cloud).',
    );
  }
  return makeEnvironmentProviders([
    { provide: CONVEX_CONFIG, useFactory: () => resolveConfig(config) },
    { provide: CONVEX_CLIENT, useFactory: () => config.client ?? createClient(config) },
    {
      provide: CONVEX_HTTP_CLIENT,
      useFactory: () => new ConvexHttpClient(inject(CONVEX_CONFIG).url),
    },
  ]);
}

/** Fills in the defaults. Needs an injection context. */
function resolveConfig({ url, client, ssr }: ConvexConfig): ResolvedConvexConfig {
  return {
    url: url || (client?.client.url ?? ''),
    isServer: isPlatformServer(inject(PLATFORM_ID)),
    ssr: { prefetch: ssr?.prefetch ?? true, timeoutMs: ssr?.timeoutMs ?? 5000 },
  };
}

/** The WebSocket client, closed with the current injector. */
function createClient({ options }: ConvexConfig): ConvexClient {
  const { isServer, url } = inject(CONVEX_CONFIG);
  // A disabled client never opens a socket: subscriptions are inert and
  // the SSR prefetch path uses the HTTP client instead.
  const client = new ConvexClient(url, { ...options, disabled: isServer || options?.disabled });
  inject(DestroyRef).onDestroy(() => void client.close());
  return client;
}

/** The `ConvexClient` of the current injector, for anything not wrapped here. */
export function injectConvex(): ConvexClient {
  return inject(CONVEX_CLIENT);
}

/** The `ConvexHttpClient` of the current injector. */
export function injectConvexHttpClient(): ConvexHttpClient {
  return inject(CONVEX_HTTP_CLIENT);
}
