import { registerCore, sessionIdentity } from "@convex-dev/auth/test";
import { convexTest } from "convex-test";
import { api } from "./_generated/api";
import demoAuthSchema from "./demoAuth/schema";
import schema from "./schema";

/** The demo backend in memory: its functions, the Convex Auth core and the demo sign-in component. */
export function startBackend() {
  const t = convexTest(schema, import.meta.glob(["./**/*.{ts,js}", "!./**/*.d.ts", "!./**/*.test.ts", "!./test.setup.ts"]));
  registerCore(t);
  t.registerComponent("demoAuth", demoAuthSchema, import.meta.glob("./demoAuth/**/*.ts"));
  return t;
}

export type Backend = ReturnType<typeof startBackend>;

/** Signs a new user in for real and returns the backend as that user sees it. */
export async function signIn(t: Backend) {
  const result = await t.mutation(api.auth.signInAnonymously, {});
  if (result.status !== "complete") throw new Error("Sign-in failed");
  return t.withIdentity(sessionIdentity(result.tokens));
}

/** Uploads a blob as the browser does, before any document points at it. */
export const upload = (t: Backend, content = "pixels", type = "image/png") =>
  t.run((ctx) => ctx.storage.store(new Blob([content], { type })));
