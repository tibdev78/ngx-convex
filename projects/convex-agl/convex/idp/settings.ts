import { siteOrigin } from "../site";

export const DEMO_IDP_CLIENT_ID = "convex-agl";
/** Public on purpose: the provider and the client are the same demo. */
export const DEMO_IDP_CLIENT_SECRET = "convex-agl-demo-secret";
export const callbackUrl = () => `${siteOrigin()}/oauth/demo/callback`;
