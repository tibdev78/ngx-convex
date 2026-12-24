import { computed, ErrorHandler, signal, type Injector, type Signal } from '@angular/core';
import type { WithInjector } from '../core/types';
import { toError } from '../util/error';

export type CallStatus = 'idle' | 'pending' | 'success' | 'error';

export interface CallOptions<Args, Result> extends WithInjector {
  /** An error it throws goes to Angular's `ErrorHandler`: the call stays successful. */
  onSuccess?: (result: Result, args: Args) => void;
  /** An error it throws goes to Angular's `ErrorHandler`: the call rejects with its own. */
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

interface CallSnapshot<Result> {
  status: CallStatus;
  data: Result | undefined;
  error: Error | undefined;
}

/** What one call reports of its progress. */
interface CallProgress<Result> {
  succeed(result: Result): void;
  fail(error: Error): void;
  end(): void;
}

/** An imperative call shared by mutations and actions. */
export function createCall<Args, Result>(
  injector: Injector,
  options: CallOptions<Args, Result>,
  run: (args: Args) => Promise<unknown>,
): { invoke: (args?: Args) => Promise<Result>; state: CallState<Result> } {
  const { state, start } = createCallState<Result>();

  const invoke = async (args?: Args): Promise<Result> => {
    const callArgs = (args ?? {}) as Args;
    const call = start();
    try {
      const result = (await run(callArgs)) as Result;
      call.succeed(result);
      runCallback(injector, () => options.onSuccess?.(result, callArgs));
      return result;
    } catch (cause) {
      const error = toError(cause);
      call.fail(error);
      runCallback(injector, () => options.onError?.(error, callArgs));
      throw error;
    } finally {
      call.end();
    }
  };

  return { invoke, state };
}

/** The signals of a call. They follow the latest one; `inFlight` counts them all. */
function createCallState<Result>(): { state: CallState<Result>; start: () => CallProgress<Result> } {
  const idle: CallSnapshot<Result> = { status: 'idle', data: undefined, error: undefined };
  const current = signal(idle);
  const inFlight = signal(0);
  let latest = 0;

  const start = (): CallProgress<Result> => {
    const id = ++latest;
    const patch = (next: Partial<CallSnapshot<Result>>) => {
      if (id === latest) current.update((snapshot) => ({ ...snapshot, ...next }));
    };
    inFlight.update((n) => n + 1);
    patch({ status: 'pending', error: undefined });
    return {
      succeed: (data) => patch({ status: 'success', data }),
      fail: (error) => patch({ status: 'error', error }),
      end: () => inFlight.update((n) => n - 1),
    };
  };

  return {
    start,
    state: {
      data: computed(() => current().data),
      error: computed(() => current().error),
      status: computed(() => current().status),
      isPending: computed(() => inFlight() > 0),
      inFlight: inFlight.asReadonly(),
      reset: () => {
        latest++;
        current.set(idle);
      },
    },
  };
}

/**
 * Runs a callback of the application. Its error is not the one of the call, so
 * it goes to the `ErrorHandler`. That one is looked up only now: a handler that
 * reports through a mutation would otherwise depend on itself.
 */
function runCallback(injector: Injector, callback: () => void): void {
  try {
    callback();
  } catch (error) {
    try {
      injector.get(ErrorHandler).handleError(error);
    } catch {
      // The injector is destroyed, or the handler itself failed.
      console.error(error);
    }
  }
}
