/*
 * Angular port of @convex-dev/auth 2.0.0 `src/methods/email-password/react.tsx`
 * (sign-in with e-mail and password).
 * Apache-2.0 © Convex, Inc.
 */
import type { ReturnOf, WithInjector } from 'ngx-convex';
import { passwordSignInFlow, type PasswordFlow } from '../password-flow';
import type { AuthMutationReference, SignInUnexpectedFailure } from '../types';

export type SignInWithEmailPasswordResult<Api extends { signInWithEmailPassword: AuthMutationReference }> =
  | ReturnOf<Api['signInWithEmailPassword']>
  | SignInUnexpectedFailure;

/** React `useSignInWithEmailPassword`. */
export function injectSignInWithEmailPassword<Api extends { signInWithEmailPassword: AuthMutationReference }>(
  api: Api,
  options?: WithInjector,
): PasswordFlow<SignInWithEmailPasswordResult<Api>> & {
  signIn: (credentials: { email: string; password: string }) => Promise<SignInWithEmailPasswordResult<Api>>;
} {
  const { run, pending, userError } = passwordSignInFlow<SignInWithEmailPasswordResult<Api>>(
    api.signInWithEmailPassword,
    options,
  );
  return { signIn: run, pending, userError };
}
