import { errorText } from './error-text';

export interface ServerError {
  kind: 'server';
  message: string;
}

const serverError = (cause: unknown): ServerError => ({ kind: 'server', message: errorText(cause) });

/**
 * Waits for the call a form makes and returns its failure as Signal Forms
 * expects it from a submission `action`: thrown, or returned as `userError` by
 * the Convex Auth functions. `undefined` when it succeeded.
 */
export async function submitCall(call: Promise<unknown>): Promise<ServerError | undefined> {
  try {
    const result = (await call) as { userError?: unknown } | null | undefined;
    return result?.userError ? serverError(result.userError) : undefined;
  } catch (cause) {
    return serverError(cause);
  }
}
