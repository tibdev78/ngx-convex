import { toError } from './error';

/** Delivers at once what the Convex client already holds for a subscription that just opened. */
export function deliverCached(
  subscription: { getCurrentValue(): unknown },
  on: { success: (value: unknown) => void; error: (error: Error) => void },
): void {
  try {
    const cached = subscription.getCurrentValue();
    if (cached !== undefined) on.success(cached);
  } catch (error) {
    on.error(toError(error));
  }
}
