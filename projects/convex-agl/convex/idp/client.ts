/** The OAuth client of the demo provider: its callback route. See ./provider.ts. */
import type { HttpRouter } from "convex/server";
import { components } from "../_generated/api";
import { httpAction, type ActionCtx } from "../_generated/server";
import { SITE_URL, siteOrigin } from "../site";
import { randomToken, sha256Hex } from "./crypto";
import { verifyIdToken } from "./idToken";
import { redirect, withParams } from "./responses";
import { DEMO_IDP_CLIENT_ID, DEMO_IDP_CLIENT_SECRET, callbackUrl } from "./settings";

/** Adds the client callback to the app's router. */
export function registerDemoClient(http: HttpRouter): void {
  http.route({ path: "/oauth/demo/callback", method: "GET", handler: httpAction(callback) });
}

/**
 * Exchanges the code, checks the id_token, and hands the app a one-time ticket
 * (`?convexAuthCode=`) it redeems with `completeSignInWithDemoIdp`.
 */
async function callback(ctx: ActionCtx, request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const state = params.get("state") ?? "";
  const stateHash = await sha256Hex(state);
  const pending = state ? await ctx.runMutation(components.demoAuth.lib.claimRequest, { stateHash }) : null;
  // Without a pending request there is no trusted redirectTo: go home.
  if (!pending) return redirect(withParams(`${SITE_URL}/login`, { convexAuthError: "invalid_request" }));
  const fail = (error: string) => redirect(withParams(pending.redirectTo, { convexAuthError: error }));
  const error = params.get("error");
  if (error) return fail(error);

  const tokens = await fetchTokens(params.get("code") ?? "", pending.codeVerifier);
  const profile = tokens && (await fetchProfile(tokens));
  if (!profile) return fail("server_error");

  const ticket = randomToken();
  await ctx.runMutation(components.demoAuth.lib.createTicket, { ticketHash: await sha256Hex(ticket), stateHash, profile });
  return redirect(withParams(pending.redirectTo, { convexAuthCode: ticket }));
}

type Tokens = { access_token: string; id_token: string };

/** Redeems the code at the token endpoint; null when it is refused. */
async function fetchTokens(code: string, codeVerifier: string): Promise<Tokens | null> {
  const response = await fetch(`${siteOrigin()}/idp/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: callbackUrl(),
      client_id: DEMO_IDP_CLIENT_ID,
      client_secret: DEMO_IDP_CLIENT_SECRET,
      code_verifier: codeVerifier,
    }),
  });
  return response.ok ? ((await response.json()) as Tokens) : null;
}

/** The user's profile; null unless the id_token is valid and userinfo is about the same subject. */
async function fetchProfile({ access_token, id_token }: Tokens) {
  const claims = await verifyIdToken(id_token);
  if (!claims) return null;
  const response = await fetch(`${siteOrigin()}/idp/userinfo`, { headers: { Authorization: `Bearer ${access_token}` } });
  if (!response.ok) return null;
  const info = (await response.json()) as { sub: string; name: string; email: string; email_verified: boolean };
  if (info.sub !== claims.sub) return null;
  return { sub: info.sub, name: info.name, email: info.email, emailVerified: info.email_verified };
}
