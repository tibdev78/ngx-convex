import { timer } from 'rxjs';

/** `promise`, or a rejection after `ms`. The timer is released once it settles. */
export function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timeout = timer(ms).subscribe(() => reject(new Error(message)));
    promise.then(resolve, reject).finally(() => timeout.unsubscribe());
  });
}
