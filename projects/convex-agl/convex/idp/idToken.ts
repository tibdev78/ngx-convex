import { siteOrigin } from "../site";
import { base64url, encoder, fromBase64url } from "./crypto";
import { DEMO_IDP_CLIENT_ID, DEMO_IDP_CLIENT_SECRET } from "./settings";

async function hmacKey(): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", encoder.encode(DEMO_IDP_CLIENT_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

const b64urlJson = (value: unknown) => base64url(encoder.encode(JSON.stringify(value)));

/**
 * The provider's `id_token`: an HS256 JWT signed with the client secret, as
 * OIDC allows for confidential clients, checked by `verifyIdToken` below.
 *
 * Unrelated to Convex's `signJwt` (`convex/server`, and the deprecated
 * `ctx.auth.signJwt`), which signs ES256 tokens with the deployment's key and
 * issuer. Swapping it in would break this provider's contract.
 */
export async function signIdToken(claims: Record<string, unknown>): Promise<string> {
  const input = `${b64urlJson({ alg: "HS256", typ: "JWT" })}.${b64urlJson(claims)}`;
  const signature = await crypto.subtle.sign("HMAC", await hmacKey(), encoder.encode(input));
  return `${input}.${base64url(signature)}`;
}

/** Whether `signature` is the HMAC of `input`; false when it is not even base64url. */
async function isSigned(input: string, signature: string): Promise<boolean> {
  let bytes: Uint8Array<ArrayBuffer>;
  try {
    bytes = fromBase64url(signature);
  } catch {
    return false;
  }
  return crypto.subtle.verify("HMAC", await hmacKey(), bytes, encoder.encode(input));
}

type IdTokenClaims = { iss?: unknown; aud?: unknown; sub?: unknown; exp?: unknown };

/** Verifies the signature and the standard claims; returns the claims or null. */
export async function verifyIdToken(token: string): Promise<IdTokenClaims | null> {
  const [header, payload, signature] = token.split(".");
  if (!header || !payload || !signature) return null;
  if (!(await isSigned(`${header}.${payload}`, signature))) return null;
  const claims = JSON.parse(new TextDecoder().decode(fromBase64url(payload))) as IdTokenClaims;
  const now = Math.floor(Date.now() / 1000);
  if (claims.iss !== siteOrigin() || claims.aud !== DEMO_IDP_CLIENT_ID || typeof claims.exp !== "number" || claims.exp < now) return null;
  return claims;
}
