import type { Signal } from '@angular/core';
import type { WithInjector } from 'ngx-convex';
import { createPending, createUserError } from './pending';
import { injectConvexAuthContext } from './provide-convex-auth-client';
import { foldSignInError, runSignIn } from './sign-in';
import type { AuthMutationReference, UserErrorOf } from './types';

/** Signals shared by every password flow (username or e-mail). */
export interface PasswordFlow<Result> {
  pending: Signal<boolean>;
  /** `userError` of the latest result, `null` after a success. */
  userError: Signal<UserErrorOf<Result> | null>;
}

/** Runs a password `mutation` that signs in; an unexpected failure becomes a result. */
export function passwordSignInFlow<Result>(
  mutation: AuthMutationReference,
  options?: WithInjector,
): PasswordFlow<Result> & { run: (credentials: Record<string, string>) => Promise<Result> } {
  const { client, signInApi } = injectConvexAuthContext(options);
  const { pending, track } = createPending();
  const { userError, record } = createUserError<UserErrorOf<Result>>();
  const run = (credentials: Record<string, string>): Promise<Result> =>
    track(async () => {
      try {
        return record((await runSignIn(signInApi, client, mutation, credentials)) as Result);
      } catch (cause) {
        return record(foldSignInError(cause) as Result);
      }
    });
  return { run, pending, userError };
}
