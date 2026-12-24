/** Anything can be thrown: keeps errors as they are and wraps the rest. */
export function toError(e: unknown): Error {
  return e instanceof Error ? e : new Error(String(e));
}
