import { expect, test, type Page } from '@playwright/test';
import { describePage, withoutQuery } from './github-page';
import { shot } from './helpers';

// Full round trip with a dedicated GitHub test account, signed in with a
// passkey kept for CI (E2E_GITHUB_PASSKEY_ID / _KEY / _USER, see the README).
// A passkey satisfies both the password and 2FA, and spares the emailed
// device check. The backend must run a real GitHub OAuth app whose callback is
// this backend's /oauth/github/callback. Without the secrets the test is skipped.
//
// The private key must never reach a trace or a report: this file records no
// trace, failure screenshot or video, and CI runs it apart (tag @secrets) with
// the list reporter only, so nothing it produces is uploaded.
test.use({ trace: 'off', screenshot: 'off', video: 'off' });

interface Passkey {
  id: string;
  key: string;
  user: string;
}

function passkeyFromEnv(): Passkey | undefined {
  const { E2E_GITHUB_PASSKEY_ID: id, E2E_GITHUB_PASSKEY_KEY: key, E2E_GITHUB_PASSKEY_USER: user } = process.env;
  return id && key && user ? { id, key, user } : undefined;
}

/** Gives the browser the passkey of the test account, in a virtual authenticator. */
async function installPasskey(page: Page, passkey: Passkey): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
  });
  await cdp.send('WebAuthn.addCredential', {
    authenticatorId,
    credential: {
      credentialId: passkey.id,
      isResidentCredential: true,
      rpId: 'github.com',
      privateKey: passkey.key,
      userHandle: passkey.user,
      // GitHub may refuse a counter that does not grow: seconds since the
      // epoch always exceed the previous run's.
      signCount: Math.floor(Date.now() / 1000),
    },
  });
}

test('GitHub OAuth: full round trip with the test account @secrets', async ({ page }, info) => {
  const passkey = passkeyFromEnv();
  test.skip(!passkey, 'E2E_GITHUB_PASSKEY_ID / _KEY / _USER are not set');
  test.setTimeout(90_000);
  // CI artifacts of a public repository are public: no screenshot of the
  // test account's pages there.
  const proof = async (step: string): Promise<void> => {
    if (!process.env['CI']) await shot(page, info, step);
  };

  await installPasskey(page, passkey!);

  // Navigations the browser itself refuses, for the error below.
  const failed: string[] = [];
  page.on('requestfailed', (request) => {
    if (request.isNavigationRequest()) failed.push(`${withoutQuery(request.url())} (${request.failure()?.errorText})`);
  });

  const startSignIn = async () => {
    await page.goto('/login');
    await page.getByTestId('tab-oauth').click();
    await page.getByTestId('gh-signin').click();
  };
  await startSignIn();
  await page.waitForURL(/github\.com\/login/);
  await page.getByRole('button', { name: /sign in with a passkey/i }).click();

  // A refused sign-in stays on /login or /session: report GitHub's own message
  // (or its CAPTCHA) instead of a bare timeout.
  const app = /localhost:4200\/todos/;
  await page.waitForURL((url) => app.test(url.href) || url.pathname !== '/login', { timeout: 30_000 }).catch(() => undefined);
  if (['/login', '/session'].includes(new URL(page.url()).pathname)) {
    const flash = (await page.locator('.flash-error, .js-flash-alert').allInnerTexts()).join(' ').trim();
    const captcha = await page.locator('iframe[src*="captcha"], #octocaptcha-token, [data-octocaptcha]').count();
    throw new Error(`GitHub refused the passkey sign-in: flash="${flash}" captcha=${captcha > 0}`);
  }

  // GitHub may show the authorization screen (first sign-in to the app), or
  // go straight back to the app.
  for (let step = 0; step < 3 && !app.test(page.url()); step++) {
    await page.waitForURL((url) => app.test(url.href) || /two-factor|oauth\/authorize|verified-device/.test(url.pathname), { timeout: 30_000 });
    const path = new URL(page.url()).pathname;
    if (/two-factor|verified-device/.test(path)) {
      throw new Error(`GitHub asks for a second factor after the passkey (${path}): the passkey was not accepted as one`);
    }
    if (path.includes('oauth/authorize')) {
      // Once the app is authorized, GitHub only passes through this URL on its
      // way back to the app: click Authorize only if the screen really shows.
      const authorize = page.locator('button[name="authorize"][value="1"]');
      // 28 days after 2FA is set up, GitHub shows its "Verify your 2FA settings"
      // check-up at this same URL, with a button to postpone it.
      const postpone = page.locator('form[action$="/two_factor_checkup/delay"] [type="submit"]');
      const next = await Promise.race([
        page.waitForURL(app, { timeout: 30_000 }).then(() => 'app' as const, () => undefined),
        authorize.waitFor({ timeout: 30_000 }).then(() => 'authorize' as const, () => undefined),
        postpone.waitFor({ timeout: 30_000 }).then(() => 'checkup' as const, () => undefined),
      ]);
      if (next === 'authorize') {
        await proof('github-authorize');
        await authorize.click();
        await page.waitForURL((url) => !url.pathname.includes('oauth/authorize'), { timeout: 30_000 });
      } else if (next === 'checkup') {
        // Said out loud: a green run would otherwise hide that the delay runs out.
        console.log('GitHub asked to verify the 2FA settings of the test account: postponed.');
        await postpone.click();
        // GitHub may drop the pending authorization: the session is open now, so ask again.
        await page.waitForURL(app, { timeout: 15_000 }).catch(startSignIn);
      } else if (!next && page.url().includes('oauth/authorize')) {
        // Neither the app nor the button: say what the page is, not a bare timeout.
        throw new Error(`GitHub stays on its authorization page: ${await describePage(page)} refused navigations=[${failed.join(', ')}]`);
      }
    }
  }
  await expect(page).toHaveURL(app);
  await page.goto('/account');
  await expect(page.getByTestId('account-method')).toHaveText('github');
  await proof('github-signed-in');
});
