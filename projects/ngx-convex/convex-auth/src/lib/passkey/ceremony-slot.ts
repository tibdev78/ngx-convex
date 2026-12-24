/*
 * Angular port of @convex-dev/auth 2.0.0 `src/methods/username-passkey/react_impl.tsx`
 * (the single WebAuthn ceremony slot).
 * Apache-2.0 © Convex, Inc.
 */
import { signal, type Signal } from '@angular/core';
import type { PasskeyAutofillGates } from './autofill';
import { foldClientError, type PasskeyClientFailure } from './ceremonies';

export type AlreadyPendingError = { error: 'ALREADY_PENDING' };
export interface AlreadyPendingFailure {
  success: false;
  userError: AlreadyPendingError;
}

/** Only one modal ceremony at a time; pauses autofill while it runs. */
export function createPasskeyCeremonySlot(autofill: PasskeyAutofillGates | null): {
  pending: Signal<boolean>;
  run: <T>(fn: () => Promise<T>) => Promise<T | PasskeyClientFailure | AlreadyPendingFailure>;
} {
  const pending = signal(false);
  let busy = false;
  const run = async <T>(fn: () => Promise<T>): Promise<T | PasskeyClientFailure | AlreadyPendingFailure> => {
    if (busy || autofill?.isAutofillSigningIn()) {
      return { success: false, userError: { error: 'ALREADY_PENDING' } };
    }
    busy = true;
    pending.set(true);
    autofill?.pauseAutofillFlow();
    try {
      return await fn();
    } catch (cause) {
      return { success: false, userError: foldClientError(cause) };
    } finally {
      autofill?.resumeAutofillFlow();
      busy = false;
      pending.set(false);
    }
  };
  return { pending: pending.asReadonly(), run };
}
