/*
 * Ported from @convex-dev/auth 2.0.0 `src/methods/oauth/client.ts`.
 * The package only exposes `oauth()` through `@convex-dev/auth/methods/oauth/react`,
 * which imports React; this is the same ambient sign-in without React.
 * Apache-2.0 © Convex, Inc.
 */
import { getFunctionName, makeFunctionReference } from 'convex/server';
import { retryOnNetworkError } from '../retry';
import type {
  AmbientSignInClient,
  AmbientSignInContext,
  AuthMutationReference,
  OtherError,
  SignInEnvelope,
} from '../types';
import { otherError } from '../sign-in';
import { OAUTH_CODE_PARAM, OAUTH_ERROR_PARAM } from './oauth-params';
import { dropPendingFlow, storePendingFlow, takePendingFlow } from './pending-flow';

/** The two mutations a provider exports (`startSignInWith…`, `completeSignInWith…`). */
export interface OauthProviderApi {
  startSignIn: AuthMutationReference;
  completeSignIn: AuthMutationReference;
}

export type OauthProviderRefs = { providerName: string } & OauthProviderApi;

/** Why the OAuth flow of this page load failed. */
export type OauthFlowError =
  | { error: 'ACCESS_DENIED' }
  | { error: 'EXPIRED' }
  | { error: 'INVALID_FLOW' }
  | OtherError;

export type OauthStartResult =
  | { status: 'redirect'; redirect: URL }
  | { status: 'error'; userError: OtherError };

export type OauthCompleteResult = { status: 'complete' } | { status: 'error'; userError: OauthFlowError };

export interface SignInOptions {
  /** Where the provider sends the user back. Defaults to the current URL. */
  redirectTo?: string;
  /** Finish a flow with a code obtained elsewhere (no redirect). */
  code?: string;
}

export interface OauthActions {
  signIn: (refs: OauthProviderRefs, options?: SignInOptions) => Promise<OauthStartResult | OauthCompleteResult>;
}

export const OAUTH_SETUP_ID = 'oauth';
export const OAUTH_ACTIONS_KEY = 'actions';
export const OAUTH_FLOW_ERROR_KEY = 'flowError';

function callbackFlowError(param: string): OauthFlowError {
  switch (param) {
    case 'access_denied':
      return { error: 'ACCESS_DENIED' };
    case 'expired':
      return { error: 'EXPIRED' };
    default:
      return otherError(param);
  }
}

function currentHref(): string | null {
  if (typeof window === 'undefined' || window.location === undefined) return null;
  return window.location.href;
}

/** What a provider's `startSignIn` mutation returns. */
function isOauthStart(value: unknown): value is { redirect: string; state: string } {
  return (
    typeof value === 'object' &&
    value !== null &&
    'redirect' in value &&
    typeof value.redirect === 'string' &&
    'state' in value &&
    typeof value.state === 'string'
  );
}

/** Removes the callback parameters from `href`; `null` when it has none. */
function readCallback(href: string): { cleanUrl: string; code: string | null; errorParam: string | null } | null {
  const url = new URL(href);
  const code = url.searchParams.get(OAUTH_CODE_PARAM);
  const errorParam = url.searchParams.get(OAUTH_ERROR_PARAM);
  if (code === null && errorParam === null) return null;
  url.searchParams.delete(OAUTH_CODE_PARAM);
  url.searchParams.delete(OAUTH_ERROR_PARAM);
  return { cleanUrl: url.toString(), code, errorParam };
}

/** Exchanges the one-time code for a session. */
async function redeem({ client, storage, signInApi }: AmbientSignInContext, code: string): Promise<OauthCompleteResult> {
  try {
    const pending = await takePendingFlow(storage);
    if (pending === null) return { status: 'error', userError: { error: 'INVALID_FLOW' } };
    const completeSignIn = makeFunctionReference<'mutation'>(pending.completeSignIn);
    const result: SignInEnvelope = await retryOnNetworkError(() =>
      signInApi.mutation(completeSignIn, { code, state: pending.state }),
    );
    // Unknown, already redeemed, expired and mismatched state all land here.
    if (result.status === 'error') return { status: 'error', userError: { error: 'EXPIRED' } };
    await client.setSession(result.tokens);
    return { status: 'complete' };
  } catch (error) {
    return { status: 'error', userError: otherError(error) };
  }
}

/** Asks the backend for the provider's page, remembers the flow and goes there. */
async function startFlow(
  { convex, storage }: AmbientSignInContext,
  refs: OauthProviderRefs,
  redirectTo: string,
): Promise<OauthStartResult> {
  try {
    const started: unknown = await convex.mutation(refs.startSignIn, { redirectTo });
    if (!isOauthStart(started)) {
      throw new Error(`${getFunctionName(refs.startSignIn)} did not return { redirect, state }.`);
    }
    await storePendingFlow(storage, {
      providerName: refs.providerName,
      state: started.state,
      completeSignIn: getFunctionName(refs.completeSignIn),
    });
    const redirect = new URL(started.redirect);
    if (currentHref() !== null) window.location.href = redirect.toString();
    return { status: 'redirect', redirect };
  } catch (cause) {
    return { status: 'error', userError: otherError(cause) };
  }
}

function setupOauth(context: AmbientSignInContext): ReturnType<AmbientSignInClient['setup']> {
  const { client, values, storage, replaceUrl } = context;
  const setFlowError = (flowError: OauthFlowError | null): void => values.set(OAUTH_FLOW_ERROR_KEY, flowError);

  const handleCallback = (): void => {
    const href = currentHref();
    const callback = href === null ? null : readCallback(href);
    if (callback === null) return;
    const { cleanUrl, code, errorParam } = callback;
    replaceUrl(cleanUrl);
    if (errorParam !== null) {
      void dropPendingFlow(storage);
      setFlowError(callbackFlowError(errorParam));
      return;
    }
    if (code === null) return;
    // Published before the pending sign-in ends, so the state never reads
    // "signed out, done loading" without the error that explains it.
    void client.withSignInPending(async () => {
      const result = await redeem(context, code);
      if (result.status === 'error') setFlowError(result.userError);
    });
  };

  const signIn: OauthActions['signIn'] = async (refs, options) => {
    const code = options?.code;
    if (code !== undefined) {
      setFlowError(null);
      return await client.withSignInPending(() => redeem(context, code));
    }
    const redirectTo = options?.redirectTo ?? currentHref();
    if (redirectTo === null) {
      throw new Error('`redirectTo` is required where there is no current page URL.');
    }
    setFlowError(null);
    return await startFlow(context, refs, redirectTo);
  };

  values.set(OAUTH_ACTIONS_KEY, { signIn } satisfies OauthActions);
  setFlowError(null);
  return { onInit: handleCallback };
}

/**
 * The OAuth ambient sign-in: redeems `?convexAuthCode=` on page load and
 * publishes `signIn` / `flowError` for {@link injectOauth} and
 * {@link injectOauthSignIn}. Registered by default by `provideConvexAuthClient`.
 */
export function oauth(): AmbientSignInClient {
  return { id: OAUTH_SETUP_ID, setup: setupOauth };
}
