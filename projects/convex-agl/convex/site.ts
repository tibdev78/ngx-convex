import { env } from "./_generated/server";

/** Public origin of the Angular demo. */
export const SITE_URL = env.SITE_URL ?? "http://localhost:4200";

/** The deployment's `.convex.site` origin, where HTTP routes are served. */
export function siteOrigin(): string {
  const url = process.env["CONVEX_SITE_URL"];
  if (!url) throw new Error("CONVEX_SITE_URL is not set");
  return url.replace(/\/$/, "");
}
