/**
 * A small OpenID Connect provider served by the demo's own HTTP routes.
 *
 * With the client of ./client.ts, it lets the demo run, and test end to end,
 * the whole authorization-code flow (consent page, PKCE, code → token
 * exchange, signed `id_token`, userinfo, one-time ticket handed back to the
 * app) without a third-party account. The sign-in method that consumes it is
 * `demoIdp` in ../auth.ts.
 *
 * It is a demo: the client secret is public and the consent page accepts any
 * name and email. Do not use it to protect real data.
 */
import type { HttpRouter } from "convex/server";
import { components } from "../_generated/api";
import { httpAction, type ActionCtx } from "../_generated/server";
import { siteOrigin } from "../site";
import { consentPage } from "./consentPage";
import { pkceChallenge, randomToken, sha256Hex } from "./crypto";
import { signIdToken } from "./idToken";
import { redirect, withParams } from "./responses";
import { DEMO_IDP_CLIENT_ID, DEMO_IDP_CLIENT_SECRET, callbackUrl } from "./settings";

const oauthError = (error: string, status = 400) => Response.json({ error }, { status });

/** Adds the provider's routes to the app's router. */
export function registerDemoProvider(http: HttpRouter): void {
  http.route({ path: "/.well-known/openid-configuration", method: "GET", handler: httpAction(async () => discovery()) });
  http.route({ path: "/idp/authorize", method: "GET", handler: httpAction(async (_ctx, request) => askConsent(request)) });
  http.route({ path: "/idp/authorize", method: "POST", handler: httpAction(answerConsent) });
  http.route({ path: "/idp/token", method: "POST", handler: httpAction(exchangeCode) });
  http.route({ path: "/idp/userinfo", method: "GET", handler: httpAction(userInfo) });
}

/** Discovery document. */
function discovery(): Response {
  const issuer = siteOrigin();
  return Response.json({
    issuer,
    authorization_endpoint: `${issuer}/idp/authorize`,
    token_endpoint: `${issuer}/idp/token`,
    userinfo_endpoint: `${issuer}/idp/userinfo`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code"],
    code_challenge_methods_supported: ["S256"],
    id_token_signing_alg_values_supported: ["HS256"],
    token_endpoint_auth_methods_supported: ["client_secret_post"],
    scopes_supported: ["openid", "profile", "email"],
  });
}

/** Authorization endpoint: the consent page... */
function askConsent(request: Request): Response {
  const params = new URL(request.url).searchParams;
  if (params.get("client_id") !== DEMO_IDP_CLIENT_ID || params.get("redirect_uri") !== callbackUrl()) {
    return new Response("Unknown client or redirect_uri", { status: 400 });
  }
  if (params.get("response_type") !== "code" || params.get("code_challenge_method") !== "S256" || !params.get("code_challenge")) {
    return redirect(withParams(callbackUrl(), { error: "invalid_request", state: params.get("state") ?? "" }));
  }
  return new Response(consentPage(params), { headers: { "Content-Type": "text/html; charset=utf-8" } });
}

/** ...and its answer: back to the client with a code, or with access_denied. */
async function answerConsent(ctx: ActionCtx, request: Request): Promise<Response> {
  const form = await request.formData();
  const field = (name: string) => String(form.get(name) ?? "").trim();
  if (field("client_id") !== DEMO_IDP_CLIENT_ID || field("redirect_uri") !== callbackUrl()) {
    return new Response("Unknown client or redirect_uri", { status: 400 });
  }
  const state = field("state");
  if (field("decision") !== "allow") return redirect(withParams(callbackUrl(), { error: "access_denied", state }));
  const email = field("email").toLowerCase();
  if (!/^[^@\s]+@[^@\s]+$/.test(email)) return redirect(withParams(callbackUrl(), { error: "invalid_request", state }));
  const code = randomToken();
  await ctx.runMutation(components.demoAuth.lib.createCode, {
    codeHash: await sha256Hex(code),
    clientId: DEMO_IDP_CLIENT_ID,
    redirectUri: callbackUrl(),
    codeChallenge: field("code_challenge"),
    // The subject is stable per email, so signing in again finds the same account.
    profile: { sub: `demo|${await sha256Hex(email)}`.slice(0, 37), name: field("name") || email, email, emailVerified: true },
  });
  return redirect(withParams(callbackUrl(), { code, state }));
}

/** Token endpoint: code + PKCE verifier + client secret → tokens. */
async function exchangeCode(ctx: ActionCtx, request: Request): Promise<Response> {
  const form = await request.formData();
  const field = (name: string) => String(form.get(name) ?? "");
  if (field("grant_type") !== "authorization_code") return oauthError("unsupported_grant_type");
  if (field("client_id") !== DEMO_IDP_CLIENT_ID || field("client_secret") !== DEMO_IDP_CLIENT_SECRET) return oauthError("invalid_client", 401);
  const grant = await ctx.runMutation(components.demoAuth.lib.redeemCode, { codeHash: await sha256Hex(field("code")) });
  if (!grant || grant.clientId !== DEMO_IDP_CLIENT_ID || grant.redirectUri !== field("redirect_uri")) return oauthError("invalid_grant");
  if ((await pkceChallenge(field("code_verifier"))) !== grant.codeChallenge) return oauthError("invalid_grant");
  const accessToken = randomToken();
  await ctx.runMutation(components.demoAuth.lib.createAccessToken, { tokenHash: await sha256Hex(accessToken), profile: grant.profile });
  const now = Math.floor(Date.now() / 1000);
  const idToken = await signIdToken({
    iss: siteOrigin(),
    aud: DEMO_IDP_CLIENT_ID,
    sub: grant.profile.sub,
    iat: now,
    exp: now + 300,
    name: grant.profile.name,
    email: grant.profile.email,
    email_verified: grant.profile.emailVerified,
  });
  return Response.json(
    { access_token: accessToken, token_type: "Bearer", expires_in: 600, id_token: idToken, scope: "openid profile email" },
    { headers: { "Cache-Control": "no-store" } },
  );
}

/** Userinfo endpoint. */
async function userInfo(ctx: ActionCtx, request: Request): Promise<Response> {
  const token = request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const profile = await ctx.runQuery(components.demoAuth.lib.userInfo, { tokenHash: await sha256Hex(token) });
  if (!profile) return oauthError("invalid_token", 401);
  return Response.json({ sub: profile.sub, name: profile.name, email: profile.email, email_verified: profile.emailVerified });
}
