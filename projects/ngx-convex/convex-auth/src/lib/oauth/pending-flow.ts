/*
 * Ported from @convex-dev/auth 2.0.0 `src/methods/oauth/client.ts`
 * (the flow kept in the browser between the redirect and the callback).
 * Apache-2.0 © Convex, Inc.
 */
import type { AmbientSignInContext } from '../types';

const OAUTH_FLOW_STORAGE_KEY = 'flow';

export interface PendingFlow {
  providerName: string;
  state: string;
  /** Name of the mutation that redeems the code. */
  completeSignIn: string;
}

type SignInStorage = AmbientSignInContext['storage'];

export async function storePendingFlow(storage: SignInStorage, flow: PendingFlow): Promise<void> {
  await storage.set(OAUTH_FLOW_STORAGE_KEY, JSON.stringify(flow));
}

/** Reads the stored flow and forgets it: a flow serves once. */
export async function takePendingFlow(storage: SignInStorage): Promise<PendingFlow | null> {
  const raw = await storage.get(OAUTH_FLOW_STORAGE_KEY);
  await storage.remove(OAUTH_FLOW_STORAGE_KEY);
  if (raw === null || raw === undefined) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<Record<keyof PendingFlow, unknown>>;
    if (
      typeof parsed.providerName !== 'string' ||
      typeof parsed.state !== 'string' ||
      typeof parsed.completeSignIn !== 'string'
    ) {
      return null;
    }
    return { providerName: parsed.providerName, state: parsed.state, completeSignIn: parsed.completeSignIn };
  } catch {
    return null;
  }
}

/** Forgets the stored flow, without failing. */
export async function dropPendingFlow(storage: SignInStorage): Promise<void> {
  try {
    await storage.remove(OAUTH_FLOW_STORAGE_KEY);
  } catch {
    // The flow was already over.
  }
}
