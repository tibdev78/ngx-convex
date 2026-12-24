import { ConvexError } from 'convex/values';

/** What the code of an error reads like: `INVALID_CREDENTIALS` → `invalid credentials`. */
const readable = (code: string) => code.replaceAll('_', ' ').toLowerCase();

function convexErrorText(data: unknown): string {
  if (typeof data === 'string') return data;
  const { message, code } = (data ?? {}) as { message?: string; code?: string };
  return message ?? code ?? 'Error';
}

/**
 * Readable text for a failure: a `ConvexError` (its data first), any other
 * error, or a Convex Auth `userError` (`{ error: 'CODE', cause? }`). Empty when
 * there is none.
 */
export function errorText(error: unknown): string {
  if (error === null || error === undefined) return '';
  if (error instanceof ConvexError) return convexErrorText(error.data);
  if (error instanceof Error) return error.message;
  if (typeof error !== 'object') return String(error);
  const { error: code, cause } = error as { error?: string; cause?: unknown };
  return cause instanceof Error ? cause.message : readable(code ?? 'ERROR');
}
