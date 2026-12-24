/*
 * Angular port of @convex-dev/auth 2.0.0 `src/methods/email-password/react.tsx`
 * (password recovery completed from the link).
 * Apache-2.0 © Convex, Inc.
 */
import { computed, effect, signal, untracked, type Injector, type Signal } from '@angular/core';
import { injectQuery, type QueryReference, type ReturnOf } from 'ngx-convex';
import { resolveInjector } from '../injector';
import { createPending } from '../pending';
import { injectConvexAuthContext, type ConvexAuthContext } from '../provide-convex-auth-client';
import { foldSignInError, otherError, runSignIn } from '../sign-in';
import {
  authClientStorage,
  type AuthMutationReference,
  type OtherError,
  type SignInEnvelope,
  type SignInUnexpectedFailure,
  type UserErrorOf,
} from '../types';
import {
  EMAIL_PASSWORD_SECRET_STORAGE_KEYS,
  readCode,
  type EmailCodeInput,
  type EmailCodeOptions,
  type MissingSecretError,
} from './shared';

const PASSWORD_RECOVERY_LINK_ERRORS: Readonly<Record<string, true>> = { INVALID_CHALLENGE: true, INCORRECT_CODE: true };

/** The link itself is dead (`INVALID_CHALLENGE`, `INCORRECT_CODE`). */
const isRecoveryLinkError = (userError: unknown): boolean =>
  typeof userError === 'object' &&
  userError !== null &&
  'error' in userError &&
  typeof userError.error === 'string' &&
  userError.error in PASSWORD_RECOVERY_LINK_ERRORS;

export interface PasswordRecoveryApi {
  checkPasswordRecovery: QueryReference;
  completePasswordRecovery: AuthMutationReference;
}

export type CompletePasswordRecoveryResult<Api extends PasswordRecoveryApi> =
  | ReturnOf<Api['completePasswordRecovery']>
  | SignInUnexpectedFailure;

export type PasswordRecoveryLinkError<Api extends PasswordRecoveryApi> = UserErrorOf<
  Extract<ReturnOf<Api['checkPasswordRecovery']>, { success: false }>
>;

export type CompletePasswordRecoveryState<Api extends PasswordRecoveryApi> =
  | { status: 'loading' }
  | {
      status: 'ready';
      completePasswordRecovery: (args: { newPassword: string }) => Promise<CompletePasswordRecoveryResult<Api>>;
      pending: boolean;
    }
  | { status: 'complete' }
  | { status: 'error'; userError: PasswordRecoveryLinkError<Api> | MissingSecretError | OtherError };

/**
 * The secret this browser kept when the recovery started, read once the session
 * is restored: `undefined` until then, `null` when there is none.
 */
function storedBrowserSecret(
  injector: Injector,
  { client, state }: ConvexAuthContext,
  onError: (cause: unknown) => void,
): Signal<string | null | undefined> {
  const browserSecret = signal<string | null | undefined>(undefined);
  const isLoading = computed(() => state().isLoading);
  effect(
    () => {
      if (isLoading()) return;
      untracked(() => {
        // The storage may answer synchronously or throw: one promise covers both.
        Promise.resolve()
          .then(() => authClientStorage(client).get(EMAIL_PASSWORD_SECRET_STORAGE_KEYS.passwordRecovery))
          .then((secret) => browserSecret.set(secret ?? null), onError);
      });
    },
    { injector },
  );
  return browserSecret.asReadonly();
}

/**
 * React `useCompletePasswordRecovery`: checks the link (live query), then lets
 * the user choose a new password; signs in on success.
 */
export function injectCompletePasswordRecovery<Api extends PasswordRecoveryApi>(
  recoveryApi: Api,
  options: EmailCodeOptions,
): Signal<CompletePasswordRecoveryState<Api>> {
  type State = CompletePasswordRecoveryState<Api>;
  const injector = resolveInjector(options.injector);
  const context = injectConvexAuthContext({ injector });
  const { pending, track } = createPending();
  const outcome = signal<Extract<State, { status: 'complete' | 'error' }> | undefined>(undefined);
  const browserSecret = storedBrowserSecret(injector, context, (cause) =>
    outcome.set({ status: 'error', userError: otherError(cause) }),
  );

  const checkArgs = () => {
    const secret = browserSecret();
    return typeof secret === 'string' ? { emailCode: readCode(options.emailCode), browserSecret: secret } : 'skip';
  };
  const check = injectQuery(recoveryApi.checkPasswordRecovery, checkArgs, { injector });

  const completePasswordRecovery = ({ newPassword }: { newPassword: string }) =>
    track(async () => {
      const secret = browserSecret();
      if (typeof secret !== 'string') throw new Error('completePasswordRecovery was called before the flow was ready');
      const args = { emailCode: options.emailCode, browserSecret: secret, newPassword };
      const result = await submitNewPassword(context, recoveryApi, args);
      if (result.status === 'complete') {
        outcome.set({ status: 'complete' });
      } else if (isRecoveryLinkError(result.userError)) {
        // The link itself is dead: retrying with another password cannot help.
        outcome.set({ status: 'error', userError: result.userError as PasswordRecoveryLinkError<Api> });
      }
      return result as CompletePasswordRecoveryResult<Api>;
    });

  return computed((): State => {
    const problem = linkProblem<Api>(browserSecret(), check() as LinkCheck | undefined, pending());
    return outcome() ?? problem ?? { status: 'ready', completePasswordRecovery, pending: pending() };
  });
}

/** What `checkPasswordRecovery` answers. */
type LinkCheck = { success: boolean; userError?: unknown };

/** Why the form cannot be shown (yet); `undefined` when it can. */
function linkProblem<Api extends PasswordRecoveryApi>(
  secret: string | null | undefined,
  checked: LinkCheck | undefined,
  pending: boolean,
): Extract<CompletePasswordRecoveryState<Api>, { status: 'loading' | 'error' }> | undefined {
  if (secret === null) return { status: 'error', userError: { error: 'MISSING_SECRET' } };
  if (secret === undefined || checked === undefined) return { status: 'loading' };
  // The submission in progress consumes the link: its own result decides.
  if (checked.success || pending) return undefined;
  return { status: 'error', userError: checked.userError as PasswordRecoveryLinkError<Api> };
}

/** Sends the new password, signs in, and forgets the secret that served. */
async function submitNewPassword(
  { client, signInApi }: ConvexAuthContext,
  api: PasswordRecoveryApi,
  { emailCode, ...rest }: { emailCode: EmailCodeInput; browserSecret: string; newPassword: string },
): Promise<SignInEnvelope | SignInUnexpectedFailure> {
  try {
    // Reading the code may throw: it is folded like the rest.
    const args = { emailCode: readCode(emailCode), ...rest };
    const result = await runSignIn(signInApi, client, api.completePasswordRecovery, args);
    if (result.status === 'complete') {
      await authClientStorage(client).remove(EMAIL_PASSWORD_SECRET_STORAGE_KEYS.passwordRecovery);
    }
    return result;
  } catch (cause) {
    return foldSignInError(cause);
  }
}
