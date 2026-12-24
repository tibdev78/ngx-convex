import { mergeApplicationConfig, type ApplicationConfig } from '@angular/core';
import { provideServerRendering, withRoutes } from '@angular/ssr';
import { ConvexHttpClient } from 'convex/browser';
import { CONVEX_HTTP_CLIENT, provideConvex } from 'ngx-convex';
import { requestContext } from '../request-context';
import { appConfig } from './app.config';
import { serverRoutes } from './app.routes.server';

const url = process.env['CONVEX_SSR_URL'] ?? 'http://127.0.0.1:3210';

/** An asynchronous resource shared by the requests in flight, such as a cache. */
let shared: Promise<void> | undefined;
const sharedResource = () =>
  (shared ??= new Promise<void>((resolve) => setTimeout(resolve, 50)).finally(() => (shared = undefined)));

/** Authenticates each call with the identity of the request being rendered. */
const fetchAsRequestUser: typeof fetch = async (input, init) => {
  await sharedResource();
  const token = requestContext.getStore()?.token;
  const headers = new Headers(init?.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  return fetch(input, { ...init, headers });
};

const serverConfig: ApplicationConfig = {
  providers: [
    provideServerRendering(withRoutes(serverRoutes)),
    provideConvex({
      url,
      ssr: {
        prefetch: process.env['CONVEX_SSR_PREFETCH'] !== 'off',
        timeoutMs: Number(process.env['CONVEX_SSR_TIMEOUT_MS'] ?? 5000),
      },
    }),
    { provide: CONVEX_HTTP_CLIENT, useFactory: () => new ConvexHttpClient(url, { fetch: fetchAsRequestUser }) },
  ],
};

export const config = mergeApplicationConfig(appConfig, serverConfig);
