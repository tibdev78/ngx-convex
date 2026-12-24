/*
 * Angular port of @convex-dev/auth 2.0.0 `src/methods/username-password/react.tsx`.
 * Apache-2.0 © Convex, Inc.
 */
import type { ReturnOf, WithInjector } from 'ngx-convex';
import { passwordSignInFlow, type PasswordFlow } from './password-flow';
import type { AuthMutationReference, SignInUnexpectedFailure } from './types';

export interface UsernamePasswordCredentials {
  username: string;
  password: string;
}

export type SignInWithUsernamePasswordResult<Api extends { signInWithUsernamePassword: AuthMutationReference }> =
  | ReturnOf<Api['signInWithUsernamePassword']>
  | SignInUnexpectedFailure;

export type SignUpWithUsernamePasswordResult<Api extends { signUpWithUsernamePassword: AuthMutationReference }> =
  | ReturnOf<Api['signUpWithUsernamePassword']>
  | SignInUnexpectedFailure;

/** React `useSignInWithUsernamePassword`. */
export function injectSignInWithUsernamePassword<Api extends { signInWithUsernamePassword: AuthMutationReference }>(
  api: Api,
  options?: WithInjector,
): PasswordFlow<SignInWithUsernamePasswordResult<Api>> & {
  signIn: (credentials: UsernamePasswordCredentials) => Promise<SignInWithUsernamePasswordResult<Api>>;
} {
  const { run, pending, userError } = passwordSignInFlow<SignInWithUsernamePasswordResult<Api>>(api.signInWithUsernamePassword, options);
  return { signIn: ({ username, password }) => run({ username, password }), pending, userError };
}

/** React `useSignUpWithUsernamePassword`. */
export function injectSignUpWithUsernamePassword<Api extends { signUpWithUsernamePassword: AuthMutationReference }>(
  api: Api,
  options?: WithInjector,
): PasswordFlow<SignUpWithUsernamePasswordResult<Api>> & {
  signUp: (credentials: UsernamePasswordCredentials) => Promise<SignUpWithUsernamePasswordResult<Api>>;
} {
  const { run, pending, userError } = passwordSignInFlow<SignUpWithUsernamePasswordResult<Api>>(api.signUpWithUsernamePassword, options);
  return { signUp: ({ username, password }) => run({ username, password }), pending, userError };
}
