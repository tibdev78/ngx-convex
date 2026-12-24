/*
 * Angular port of @convex-dev/auth 2.0.0 `src/methods/username-passkey/react_impl.tsx`
 * (conditional-mediation autofill loop).
 * Apache-2.0 © Convex, Inc.
 */
import { signal, type Signal } from '@angular/core';
import { interval } from 'rxjs';
import {
  foldClientError,
  type PasskeyAuthenticationResult,
  type PasskeyClientError,
  type ResolvedPasskeyCeremonies,
} from './ceremonies';
import type { WireAuthenticationResponse, WireRequestOptions } from './wire';

export type PasskeyAutofillStatus = 'idle' | 'waiting' | 'signingIn' | 'signedIn' | 'stopped';

/** Server challenges live 10 minutes; autofill asks for a fresh one 2 minutes before. */
const CHALLENGE_TTL_MS = 10 * 60 * 1000;
const AUTOFILL_REFRESH_MS = CHALLENGE_TTL_MS - 2 * 60 * 1000;
const AUTOFILL_STALENESS_CHECK_MS = 10 * 1000;
const MAX_AUTOFILL_FAILURES = 3;
const FOREIGN_CEREMONY_WARNING =
  '[convex-auth] The passkey autofill request was ended by another WebAuthn ceremony, so autofill has ' +
  'stopped. A page that runs passkey autofill must run every one of its modal ceremonies through the ' +
  'passkey inject functions, so that autofill yields the browser single ceremony slot.';

export interface PasskeyAutofillGates {
  pauseAutofillFlow: () => void;
  resumeAutofillFlow: () => void;
  isAutofillSigningIn: () => boolean;
}

export interface PasskeyAutofill<E> extends PasskeyAutofillGates {
  /** `null` until known. */
  available: Signal<boolean | null>;
  status: Signal<PasskeyAutofillStatus>;
  lastError: Signal<E | PasskeyClientError | null>;
  /** Stops the loop (called on destroy). */
  stop: () => void;
}

type AssertionOutcome<E> = { success: true } | { success: false; userError: E };

/** One autofill request, aborted when its challenge (asked at `requestedAt`) gets old. */
async function authenticateUntilStale(
  ceremonies: ResolvedPasskeyCeremonies,
  requestOptions: WireRequestOptions,
  requestedAt: number,
  controller: AbortController,
): Promise<PasskeyAuthenticationResult> {
  const abortIfStale = () => {
    if (Date.now() - requestedAt >= AUTOFILL_REFRESH_MS) controller.abort();
  };
  const checks = interval(AUTOFILL_STALENESS_CHECK_MS).subscribe(abortIfStale);
  const stopResumeChecks = ceremonies.onResume(abortIfStale);
  const result = await ceremonies.authenticateWithAutofill(requestOptions, controller.signal);
  checks.unsubscribe();
  stopResumeChecks();
  return result;
}

export interface PasskeyAutofillOptions<E> {
  ceremonies: ResolvedPasskeyCeremonies;
  /** Asks the server for a challenge. */
  start: () => Promise<WireRequestOptions>;
  /** Has the server verify the user's assertion. */
  onAssertion: (response: WireAuthenticationResponse) => Promise<AssertionOutcome<E>>;
}

/**
 * Keeps a conditional-mediation request open so the browser offers passkeys in
 * the username field's autofill; refreshes it before the challenge expires and
 * yields while a modal ceremony runs.
 */
export function startPasskeyAutofill<E>(options: PasskeyAutofillOptions<E>): PasskeyAutofill<E> {
  const loop = new AutofillLoop(options);
  void loop.run();
  return {
    available: loop.available.asReadonly(),
    status: loop.status.asReadonly(),
    lastError: loop.lastError.asReadonly(),
    pauseAutofillFlow: () => loop.pause(),
    resumeAutofillFlow: () => loop.resume(),
    isAutofillSigningIn: () => loop.signingIn,
    stop: () => loop.stop(),
  };
}

class AutofillLoop<E> {
  readonly available = signal<boolean | null>(null);
  readonly status = signal<PasskeyAutofillStatus>('idle');
  readonly lastError = signal<E | PasskeyClientError | null>(null);
  signingIn = false;
  private pauseCount = 0;
  private wake: (() => void) | null = null;
  private controller: AbortController | null = null;
  private alive = true;

  constructor(private readonly options: PasskeyAutofillOptions<E>) {}

  pause(): void {
    this.pauseCount += 1;
    this.controller?.abort();
  }

  resume(): void {
    this.pauseCount = Math.max(0, this.pauseCount - 1);
    if (this.pauseCount === 0) this.wake?.();
  }

  stop(): void {
    this.alive = false;
    this.controller?.abort();
    this.wake?.();
  }

  async run(): Promise<void> {
    if (!(await this.detectSupport())) return;
    let failures = 0;
    while (this.alive) {
      if (this.pauseCount > 0) {
        await this.waitForResume();
        continue;
      }
      const response = await this.requestAssertion();
      if (response === 'retry') continue;
      const outcome = response && (await this.verify(response));
      if (outcome === null) return;
      if (outcome.success) {
        this.lastError.set(null);
        this.status.set('signedIn');
        return;
      }
      failures += 1;
      if (failures >= MAX_AUTOFILL_FAILURES) {
        this.stopWith(outcome.userError);
        return;
      }
      this.lastError.set(outcome.userError);
    }
  }

  private async detectSupport(): Promise<boolean> {
    let supported = false;
    try {
      supported = await this.options.ceremonies.isAutofillAvailable();
    } catch {
      // Treated as unavailable.
    }
    if (!this.alive) return false;
    this.available.set(supported);
    if (!supported) this.status.set('stopped');
    return supported;
  }

  private waitForResume(): Promise<void> {
    return new Promise((resolve) => {
      this.wake = () => {
        this.wake = null;
        resolve();
      };
    });
  }

  /** The user's assertion; `'retry'` for a fresh request, `null` when the loop is over. */
  private async requestAssertion(): Promise<WireAuthenticationResponse | 'retry' | null> {
    this.status.set('waiting');
    const requestedAt = Date.now();
    let requestOptions: WireRequestOptions;
    try {
      requestOptions = await this.options.start();
    } catch (cause) {
      return this.stopWith(foldClientError(cause));
    }
    if (!this.alive) return null;
    if (this.pauseCount > 0) return 'retry';
    const controller = new AbortController();
    this.controller = controller;
    const result = await authenticateUntilStale(this.options.ceremonies, requestOptions, requestedAt, controller);
    this.controller = null;
    if (!this.alive) return null;
    if (result.success) return result.response;
    // Aborted by us (pause, refresh).
    if (controller.signal.aborted) return 'retry';
    if (result.userError.error === 'CEREMONY_ABORTED') console.warn(FOREIGN_CEREMONY_WARNING);
    return this.stopWith(result.userError);
  }

  /** What the server says of the assertion; `null` when the loop is over. */
  private async verify(response: WireAuthenticationResponse): Promise<AssertionOutcome<E> | null> {
    this.status.set('signingIn');
    this.signingIn = true;
    try {
      const outcome = await this.options.onAssertion(response);
      return this.alive ? outcome : null;
    } catch (cause) {
      return this.stopWith(foldClientError(cause));
    } finally {
      this.signingIn = false;
    }
  }

  /** Ends the loop on an error (silently once destroyed). */
  private stopWith(error: E | PasskeyClientError): null {
    if (!this.alive) return null;
    this.lastError.set(error);
    this.status.set('stopped');
    return null;
  }
}
