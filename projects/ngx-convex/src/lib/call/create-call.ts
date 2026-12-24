import { computed, signal, type Signal } from '@angular/core';
import type { WithInjector } from '../core/types';
import { toError } from '../util/error';

export type CallStatus = 'idle' | 'pending' | 'success' | 'error';

export interface CallOptions<Args, Result> extends WithInjector {
  onSuccess?: (result: Result, args: Args) => void;
  onError?: (error: Error, args: Args) => void;
}

/** Shared state of an imperative Convex call (mutation or action). */
export interface CallState<Result> {
  readonly data: Signal<Result | undefined>;
  readonly error: Signal<Error | undefined>;
  readonly status: Signal<CallStatus>;
  readonly isPending: Signal<boolean>;
  /** Number of calls currently in flight. */
  readonly inFlight: Signal<number>;
  /** Back to `idle`, clearing data and error. */
  reset(): void;
}

/** State machine shared by mutations and actions. */
export function createCall<Args, Result>(
  options: CallOptions<Args, Result>,
  run: (args: Args) => Promise<unknown>,
): { invoke: (args?: Args) => Promise<Result>; state: CallState<Result> } {
  const data = signal<Result | undefined>(undefined);
  const error = signal<Error | undefined>(undefined);
  const status = signal<CallStatus>('idle');
  const inFlight = signal(0);
  let latest = 0;

  const invoke = async (args?: Args): Promise<Result> => {
    const id = ++latest;
    const callArgs = (args ?? {}) as Args;
    inFlight.update((n) => n + 1);
    status.set('pending');
    error.set(undefined);
    try {
      const result = (await run(callArgs)) as Result;
      if (id === latest) {
        data.set(result);
        status.set('success');
      }
      options.onSuccess?.(result, callArgs);
      return result;
    } catch (e) {
      const err = toError(e);
      if (id === latest) {
        error.set(err);
        status.set('error');
      }
      options.onError?.(err, callArgs);
      throw err;
    } finally {
      inFlight.update((n) => n - 1);
    }
  };

  return {
    invoke,
    state: {
      data: data.asReadonly(),
      error: error.asReadonly(),
      status: status.asReadonly(),
      isPending: computed(() => inFlight() > 0),
      inFlight: inFlight.asReadonly(),
      reset: () => {
        latest++;
        data.set(undefined);
        error.set(undefined);
        status.set('idle');
      },
    },
  };
}
