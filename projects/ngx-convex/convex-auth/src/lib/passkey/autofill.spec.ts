import { flush } from '../../test/auth-test-helpers';
import { startPasskeyAutofill } from './autofill';
import type { PasskeyAuthenticationResult, ResolvedPasskeyCeremonies } from './ceremonies';
import type { WireAuthenticationResponse, WireRequestOptions } from './wire';

const requestOptions = { challenge: 'ch' } as WireRequestOptions;
const accepted: PasskeyAuthenticationResult = { success: true, response: { id: 'cred' } as WireAuthenticationResponse };
const refused = { success: false as const, userError: 'REFUSED' };

/** Ceremonies whose autofill request stays open until the test or an abort settles it. */
function openCeremonies(isAutofillAvailable: () => Promise<boolean> = async () => true) {
  const requests: { signal: AbortSignal; settle: (result: PasskeyAuthenticationResult) => void }[] = [];
  const resumeListeners = new Set<() => void>();
  const ceremonies: ResolvedPasskeyCeremonies = {
    isSupported: () => true,
    register: vi.fn(),
    authenticate: vi.fn(),
    isAutofillAvailable,
    authenticateWithAutofill: (_options, signal) =>
      new Promise((settle) => {
        requests.push({ signal, settle });
        signal.addEventListener('abort', () => settle({ success: false, userError: { error: 'CEREMONY_ABORTED' } }));
      }),
    onResume: (listener) => {
      resumeListeners.add(listener);
      return () => resumeListeners.delete(listener);
    },
  };
  return { ceremonies, requests, resumeListeners };
}

describe('startPasskeyAutofill', () => {
  afterEach(() => vi.useRealTimers());

  it('stops when the platform has no autofill, or fails to say', async () => {
    for (const isAvailable of [async () => false, () => Promise.reject(new Error('x'))]) {
      const start = vi.fn();
      const autofill = startPasskeyAutofill({ ceremonies: openCeremonies(isAvailable).ceremonies, start, onAssertion: vi.fn() });
      expect(autofill.available()).toBeNull();
      await flush();
      expect(autofill.available()).toBe(false);
      expect(autofill.status()).toBe('stopped');
      expect(start).not.toHaveBeenCalled();
    }
  });

  it('asks for a fresh challenge 2 minutes before the old one expires', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'], shouldAdvanceTime: true });
    const { ceremonies, requests, resumeListeners } = openCeremonies();
    const start = vi.fn(async () => requestOptions);
    const autofill = startPasskeyAutofill({ ceremonies, start, onAssertion: vi.fn() });
    await flush();
    vi.advanceTimersByTime(8 * 60_000 - 10_000);
    expect(requests[0].signal.aborted).toBe(false);
    vi.advanceTimersByTime(10_000);
    expect(requests[0].signal.aborted).toBe(true);
    await flush();
    expect(start).toHaveBeenCalledTimes(2);
    expect(autofill.status()).toBe('waiting');
    expect(autofill.lastError()).toBeNull();
    // The first request released its timer and its listener.
    expect(vi.getTimerCount()).toBe(1);
    expect(resumeListeners.size).toBe(1);
    autofill.stop();
    await flush();
    expect(vi.getTimerCount()).toBe(0);
    expect(resumeListeners.size).toBe(0);
  });

  it('checks the age of the challenge when the page resumes', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'], shouldAdvanceTime: true });
    const { ceremonies, requests, resumeListeners } = openCeremonies();
    startPasskeyAutofill({ ceremonies, start: async () => requestOptions, onAssertion: vi.fn() });
    await flush();
    vi.setSystemTime(Date.now() + 8 * 60_000);
    for (const listener of resumeListeners) listener();
    expect(requests[0].signal.aborted).toBe(true);
  });

  it('retries a refused assertion, and stops at the third refusal', async () => {
    const { ceremonies, requests } = openCeremonies();
    const autofill = startPasskeyAutofill({ ceremonies, start: async () => requestOptions, onAssertion: async () => refused });
    await flush();
    for (const [index, status] of (['waiting', 'waiting', 'stopped'] as const).entries()) {
      requests[index].settle(accepted);
      await flush();
      expect(autofill.status()).toBe(status);
      expect(autofill.lastError()).toBe('REFUSED');
    }
    expect(requests).toHaveLength(3);
  });

  it('stops on a failing start', async () => {
    const cause = new Error('offline');
    const autofill = startPasskeyAutofill({
      ceremonies: openCeremonies().ceremonies,
      start: () => Promise.reject(cause),
      onAssertion: vi.fn(),
    });
    await flush();
    expect(autofill.status()).toBe('stopped');
    expect(autofill.lastError()).toEqual({ error: 'OTHER_ERROR', cause });
  });

  it('stops on a failing verification, and is no longer signing in', async () => {
    const { ceremonies, requests } = openCeremonies();
    let fail!: (cause: Error) => void;
    const autofill = startPasskeyAutofill({
      ceremonies,
      start: async () => requestOptions,
      onAssertion: () => new Promise((_, reject) => (fail = reject)),
    });
    await flush();
    requests[0].settle(accepted);
    await flush();
    expect(autofill.status()).toBe('signingIn');
    expect(autofill.isAutofillSigningIn()).toBe(true);
    const cause = new Error('offline');
    fail(cause);
    await flush();
    expect(autofill.status()).toBe('stopped');
    expect(autofill.isAutofillSigningIn()).toBe(false);
    expect(autofill.lastError()).toEqual({ error: 'OTHER_ERROR', cause });
  });

  it('opens no request when paused while the server prepares the challenge', async () => {
    const { ceremonies, requests } = openCeremonies();
    let ready!: (options: WireRequestOptions) => void;
    const start = vi.fn(() => new Promise<WireRequestOptions>((resolve) => (ready = resolve)));
    const autofill = startPasskeyAutofill({ ceremonies, start, onAssertion: vi.fn() });
    await flush();
    autofill.pauseAutofillFlow();
    ready(requestOptions);
    await flush();
    expect(requests).toHaveLength(0);
    autofill.resumeAutofillFlow();
    await flush();
    expect(start).toHaveBeenCalledTimes(2);
    ready(requestOptions);
    await flush();
    expect(requests).toHaveLength(1);
  });
});
