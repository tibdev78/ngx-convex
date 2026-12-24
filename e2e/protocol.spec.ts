import { expect, test, type APIRequestContext } from '@playwright/test';
import { ConvexHttpClient } from 'convex/browser';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { api } from '../projects/convex-agl/convex/_generated/api';
import { verifyIdToken } from '../projects/convex-agl/convex/idp/idToken';
import { environment as local } from '../projects/convex-agl/src/environments/environment';
import { environment as cloud } from '../projects/convex-agl/src/environments/environment.cloud';
import { unique } from './helpers';

/**
 * What the demo OIDC provider and the Convex Auth session refuse, over plain
 * HTTP: the browser tests of auth.spec.ts only follow the paths a user can.
 */
const { convexUrl, convexSiteUrl: site } = process.env['E2E_CONFIG'] === 'cloud' ? cloud : local;
const CLIENT = { client_id: 'convex-agl', client_secret: 'convex-agl-demo-secret' };
const redirect_uri = `${site}/oauth/demo/callback`;

const encode = (claims: object) => Buffer.from(JSON.stringify(claims)).toString('base64url');
const decode = (part: string) => JSON.parse(Buffer.from(part, 'base64url').toString()) as Record<string, unknown>;
const hmac = (input: string, secret = CLIENT.client_secret) => createHmac('sha256', secret).update(input).digest('base64url');

type Grant = { code: string; verifier: string };

/** Accepts the consent page over HTTP; returns the code and its PKCE verifier. */
async function authorize(request: APIRequestContext, email: string): Promise<Grant> {
  const verifier = randomBytes(32).toString('base64url');
  const code_challenge = createHash('sha256').update(verifier).digest('base64url');
  const response = await request.post(`${site}/idp/authorize`, {
    form: { client_id: CLIENT.client_id, redirect_uri, state: 'xyz', code_challenge, name: 'Ada', email, decision: 'allow' },
    maxRedirects: 0,
  });
  expect(response.status()).toBe(302);
  const target = new URL(response.headers()['location']);
  expect(target.origin + target.pathname).toBe(redirect_uri);
  expect(target.searchParams.get('state')).toBe('xyz');
  return { code: target.searchParams.get('code') ?? '', verifier };
}

/** The token endpoint's answer to a valid request with some fields replaced. */
async function exchange(request: APIRequestContext, { code, verifier }: Grant, replaced: Record<string, string> = {}) {
  const response = await request.post(`${site}/idp/token`, {
    form: { grant_type: 'authorization_code', code, code_verifier: verifier, redirect_uri, ...CLIENT, ...replaced },
  });
  return { status: response.status(), body: (await response.json()) as Record<string, string> };
}

test.describe('demo OIDC provider protocol', () => {
  test('refuses an unknown client, a foreign redirect_uri and a request without PKCE', async ({ request }) => {
    const get = (params: Record<string, string>) => request.get(`${site}/idp/authorize`, { params, maxRedirects: 0 });
    const valid = { client_id: CLIENT.client_id, redirect_uri, response_type: 'code', code_challenge: 'x', code_challenge_method: 'S256' };
    expect((await get(valid)).status()).toBe(200);
    expect((await get({ ...valid, client_id: 'other' })).status()).toBe(400);
    expect((await get({ ...valid, redirect_uri: 'https://evil.example/callback' })).status()).toBe(400);
    for (const missing of [{ code_challenge: '' }, { code_challenge_method: 'plain' }]) {
      const response = await get({ ...valid, ...missing });
      expect(response.status()).toBe(302);
      expect(new URL(response.headers()['location']).searchParams.get('error')).toBe('invalid_request');
    }
  });

  test('exchanges a code once, for the right client, redirect_uri and verifier only', async ({ request }) => {
    const email = `${unique('ada')}@example.test`;
    const invalidGrant = { status: 400, body: { error: 'invalid_grant' } };
    expect(await exchange(request, await authorize(request, email), { client_secret: 'wrong' })).toEqual({ status: 401, body: { error: 'invalid_client' } });
    const foreign: Record<string, string>[] = [{ code: 'unknown' }, { redirect_uri: 'https://evil.example/callback' }];
    for (const replaced of foreign) {
      expect(await exchange(request, await authorize(request, email), replaced)).toEqual(invalidGrant);
    }

    const grant = await authorize(request, email);
    expect((await exchange(request, grant)).status).toBe(200);
    expect(await exchange(request, grant)).toEqual(invalidGrant);

    // A wrong verifier burns the code: the right one comes too late.
    const guessed = await authorize(request, email);
    expect(await exchange(request, guessed, { code_verifier: 'wrong' })).toEqual(invalidGrant);
    expect(await exchange(request, guessed)).toEqual(invalidGrant);
  });

  test('signs the id_token with the expected claims, and serves userinfo to its bearer only', async ({ request }) => {
    const email = `${unique('ada')}@example.test`;
    const { body } = await exchange(request, await authorize(request, email));
    const [header, payload, signature] = body['id_token'].split('.');
    expect(decode(header)).toEqual({ alg: 'HS256', typ: 'JWT' });
    expect(signature).toBe(hmac(`${header}.${payload}`));
    const claims = decode(payload);
    expect(claims).toMatchObject({ iss: site, aud: CLIENT.client_id, email, email_verified: true });
    expect(Number(claims['exp']) - Number(claims['iat'])).toBe(300);
    expect(Math.abs(Number(claims['iat']) - Date.now() / 1000)).toBeLessThan(30);

    const userinfo = (token: string) => request.get(`${site}/idp/userinfo`, { headers: { Authorization: `Bearer ${token}` } });
    expect(await (await userinfo(body['access_token'])).json()).toMatchObject({ sub: claims['sub'], email });
    for (const token of ['unknown', body['id_token']]) expect((await userinfo(token)).status()).toBe(401);
  });

  test('rejects an id_token with a wrong issuer, audience, expiry or signature', async () => {
    process.env['CONVEX_SITE_URL'] = site; // What the backend sets for siteOrigin().
    const now = Math.floor(Date.now() / 1000);
    const valid = { iss: site, aud: CLIENT.client_id, sub: 'demo|1', exp: now + 300 };
    const sign = (claims: object, secret?: string) => {
      const input = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(claims)}`;
      return `${input}.${hmac(input, secret)}`;
    };
    expect(await verifyIdToken(sign(valid))).toMatchObject({ sub: 'demo|1' });

    const [header, payload, signature] = sign(valid).split('.');
    const rejected = {
      issuer: sign({ ...valid, iss: 'https://evil.example' }),
      audience: sign({ ...valid, aud: 'other' }),
      expired: sign({ ...valid, exp: now - 1 }),
      'no expiry': sign({ ...valid, exp: undefined }),
      'other secret': sign(valid, 'wrong'),
      'changed claims': `${header}.${encode({ ...valid, sub: 'demo|2' })}.${signature}`,
      unsigned: `${encode({ alg: 'none' })}.${payload}.`,
      malformed: 'not-a-jwt',
      'invalid base64': `${header}.${payload}.!`,
    };
    for (const [why, token] of Object.entries(rejected)) expect(await verifyIdToken(token), why).toBeNull();
  });
});

test.describe('Convex Auth session protocol', () => {
  const http = new ConvexHttpClient(convexUrl);
  const refresh = (refreshToken: string) => http.mutation(api.auth.refreshSession, { refreshToken });

  async function signUp() {
    const result = await http.mutation(api.auth.signUpWithUsernamePassword, { username: unique('session'), password: 'correct-horse-42' });
    if (result.status !== 'complete') throw new Error(`Sign-up failed: ${JSON.stringify(result)}`);
    return result.tokens;
  }

  async function rotate(refreshToken: string) {
    const result = await refresh(refreshToken);
    if (result.kind !== 'rotated') throw new Error('The session was not refreshed');
    return result.tokens;
  }

  /** Status of an HTTP action that requires a signed-in user. */
  async function upload(request: APIRequestContext, token?: string): Promise<number> {
    const headers = { 'Content-Type': 'text/plain', ...(token ? { Authorization: `Bearer ${token}` } : {}) };
    return (await request.post(`${site}/api/lab/upload`, { headers, data: 'hello' })).status();
  }

  test('refreshes a session, and revokes it when a superseded token comes back', async ({ request }) => {
    const first = await signUp();
    const second = await rotate(first.refreshToken);
    expect(second.userId).toBe(first.userId);
    expect(await upload(request, second.accessToken)).toBe(200);
    expect(await upload(request)).toBe(401);
    expect(await upload(request, 'not-a-token')).toBe(401);

    const third = await rotate(second.refreshToken);
    expect(await refresh(first.refreshToken)).toEqual({ kind: 'noSession' });
    expect(await refresh(third.refreshToken)).toEqual({ kind: 'noSession' });
  });

  test('cannot be refreshed after sign-out', async () => {
    const { refreshToken } = await signUp();
    await http.mutation(api.auth.signOut, { refreshToken });
    expect(await refresh(refreshToken)).toEqual({ kind: 'noSession' });
  });
});
