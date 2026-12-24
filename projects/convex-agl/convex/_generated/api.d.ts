/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as audit from "../audit.js";
import type * as auth from "../auth.js";
import type * as cleanup from "../cleanup.js";
import type * as crons from "../crons.js";
import type * as events from "../events.js";
import type * as files from "../files.js";
import type * as http from "../http.js";
import type * as idp_client from "../idp/client.js";
import type * as idp_consentPage from "../idp/consentPage.js";
import type * as idp_crypto from "../idp/crypto.js";
import type * as idp_idToken from "../idp/idToken.js";
import type * as idp_provider from "../idp/provider.js";
import type * as idp_responses from "../idp/responses.js";
import type * as idp_settings from "../idp/settings.js";
import type * as jobs from "../jobs.js";
import type * as lab from "../lab.js";
import type * as lib from "../lib.js";
import type * as mail from "../mail.js";
import type * as messages from "../messages.js";
import type * as node from "../node.js";
import type * as notes from "../notes.js";
import type * as platform from "../platform.js";
import type * as presence from "../presence.js";
import type * as projects from "../projects.js";
import type * as site from "../site.js";
import type * as stats from "../stats.js";
import type * as system from "../system.js";
import type * as todos from "../todos.js";
import type * as uploads from "../uploads.js";
import type * as users from "../users.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  audit: typeof audit;
  auth: typeof auth;
  cleanup: typeof cleanup;
  crons: typeof crons;
  events: typeof events;
  files: typeof files;
  http: typeof http;
  "idp/client": typeof idp_client;
  "idp/consentPage": typeof idp_consentPage;
  "idp/crypto": typeof idp_crypto;
  "idp/idToken": typeof idp_idToken;
  "idp/provider": typeof idp_provider;
  "idp/responses": typeof idp_responses;
  "idp/settings": typeof idp_settings;
  jobs: typeof jobs;
  lab: typeof lab;
  lib: typeof lib;
  mail: typeof mail;
  messages: typeof messages;
  node: typeof node;
  notes: typeof notes;
  platform: typeof platform;
  presence: typeof presence;
  projects: typeof projects;
  site: typeof site;
  stats: typeof stats;
  system: typeof system;
  todos: typeof todos;
  uploads: typeof uploads;
  users: typeof users;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  auth: import("@convex-dev/auth/_generated/component.js").ComponentApi<"auth">;
  authPassword: import("@convex-dev/auth/components/password/_generated/component.js").ComponentApi<"authPassword">;
  authUsername: import("@convex-dev/auth/components/username/_generated/component.js").ComponentApi<"authUsername">;
  authEmail: import("@convex-dev/auth/components/email/_generated/component.js").ComponentApi<"authEmail">;
  authPasskey: import("@convex-dev/auth/components/passkey/_generated/component.js").ComponentApi<"authPasskey">;
  authGithub: import("@convex-dev/auth/components/github/_generated/component.js").ComponentApi<"authGithub">;
  authGoogle: import("@convex-dev/auth/components/google/_generated/component.js").ComponentApi<"authGoogle">;
  authApple: import("@convex-dev/auth/components/apple/_generated/component.js").ComponentApi<"authApple">;
  resend: import("../resend/_generated/component.js").ComponentApi<"resend">;
  demoAuth: import("../demoAuth/_generated/component.js").ComponentApi<"demoAuth">;
};
