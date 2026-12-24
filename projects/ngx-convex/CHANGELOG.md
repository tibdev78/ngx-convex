# Changelog

## 0.1.1

Bug fixes, mostly for server rendering. No breaking change for app code, and the peer ranges are the same. Specs that use `ngx-convex/testing` may need a small change: see `FakeConvexClient` and the timers below.

### Fixed

- `injectConvexConnectionState()` no longer throws "ConvexClient is disabled" during server rendering: it returns a disconnected state.
- With zone.js, the SSR prefetch no longer holds the server render until `ssr.timeoutMs` (5 seconds by default) once the query has answered, nor past it when the query never answers.
- `prewarmQuery()` and `injectPrewarmQuery()` do nothing during server rendering. With zone.js, their timer held the render for `extendSubscriptionFor` (5 seconds by default).
- SSR prefetch: query results holding a `bigint` (`v.int64()`), bytes (`v.bytes()`), `NaN` or `Infinity` now reach the browser intact. They went through plain JSON, which throws on the first and loses the others.
- SSR prefetch: when it fails, the query keeps its `initialValue` (or its previous data), as it does in the browser.
- `injectPaginatedQuery()`: `error()` is cleared by the next successful result (with `throwOnError`, `results()` kept throwing), and `isLoading()` is `false` while the query is in error.
- `provideConvexAuth()` no longer throws "ConvexClient is disabled" during server rendering when the identity provider is already signed in: the state stays `isLoading`.
- `injectFileUpload()`: a signal aborted before the upload, or while its URL is requested, now stops it; the signal's listener is removed once the upload ends; when two uploads overlap, the signals follow the latest one.
- `injectMutation()` and `injectAction()`: an error thrown by `onSuccess` no longer turns a successful call into a failed one (users could retry a mutation that had gone through), and one thrown by `onError` no longer replaces the error of the call. Both go to Angular's `ErrorHandler`.
- `FakeConvexClient`: optimistic updates are applied while the mutation's handler runs, then rolled back (they were ignored); `setPaginatedError()` also reaches the subscribers that come later. The type of `getCurrentValue()` on a paginated subscription is now `unknown`, as it already was for a query: a spec that reads it must cast it.

### Documentation

- README: the Angular and zone.js security advisories that concern server-rendered apps, with the fixed versions; why `toSignal(fromConvexQuery(…), { requireSync: true })` throws.
- `ssr.timeoutMs`: a query that times out renders in its error state, not in its loading state as the comment said.
- README: the entry points for a custom sign-in method or passkey bridge, which were exported but not listed.

### Internal

- Tested on Angular 22.3.4 and `convex` 1.52.0; peer ranges are unchanged. Server rendering is now tested in real `ng new --ssr` apps (`compat/ssr`).
- Built with Angular's own `@angular/build:library` instead of `ng-packagr`: same bundles and entry points; `package.json` also gets `main` and `types`.
- Timers use RxJS (`timer`, `interval`), already required by `@angular/core`, and so does `flushEffects()`: a spec that fakes `setInterval` must let the fake time advance (Vitest: `shouldAdvanceTime`).

## 0.1.0

Clean-code pass on the whole library. Nothing changes at runtime for an app that only uses the documented API; the breaking changes below touch exports that were internal or loosely typed.

### Breaking

- **Explicit public API.** The three entry points now list every export by name. Internal helpers that leaked through `export *` are gone:
  - `ngx-convex`: `toConvexQuery`, `postFile`, `createCall`, `CONVEX_AUTH_PROVIDER` (use `provideConvexAuth`).
  - `ngx-convex/convex-auth`: `authClientStorage`, `AuthClientStorage`, `EMAIL_PASSWORD_SECRET_STORAGE_KEYS`, `OAUTH_SETUP_ID`, `OAUTH_ACTIONS_KEY`, `OAUTH_FLOW_ERROR_KEY`.
- **`SignInEnvelopeLike` is replaced by `SignInEnvelope`**, the type of `@convex-dev/auth` itself, re-exported.
- **Function references are Convex's own types.** `QueryReference`, `MutationReference` and `ActionReference` accept both `FunctionReference` and `FunctionReference_future`; `ArgsOf` and `ReturnOf` are `FunctionArgs` and `FunctionReturnType` from `convex/server`. Convex Auth methods take `AuthMutationReference` (`FunctionReference<'mutation', 'public'>`), which is what `@convex-dev/auth` accepts.

### Fixed

- `injectQuery(api.x.y)` on a query declared without arguments no longer requires an argument object: the rule is Convex's (`EmptyArgs`).
- `injectCompletePasswordRecovery` no longer stays `loading` forever when the token storage fails: the state becomes an `OTHER_ERROR` (added to its error union).
- A failing `AuthClient.init()` (storage) or sign-out of a revoked session is reported to Angular's `ErrorHandler` instead of an unhandled rejection.
- Server answers are checked before use, with a clear error: the OAuth `startSignIn` result (`{ redirect, state }`), the upload response (`storageId`), the passkey autofill options, and the `browserSecret` of the email-password sign-up, password recovery and email change starts.
- `injectOauthSignIn(...).signIn()` throws the "No OAuth setup" error instead of failing on an undefined value.

### Added

- `flushEffects(rounds?)` in `ngx-convex/testing`: runs effects and change detection, then lets pending promises settle, on Angular 17 to latest.
- `EmptyArgs`, `AuthMutationReference` and `ConvexMutationApi` are exported.

### Internal

- No `as never` left in the library or its tests (50 before); `npm run typecheck:lib` checks the specs in CI, since the unit-test builder does not type-check.
- Sign-in flows share one `runSignIn` (no `tokens!` assertion); `email-password` and the passkey ceremonies are split by responsibility.
- ESLint with typed rules runs in CI: no `any`, no non-null assertion, no floating promise, no `as never`, and size budgets.

## 0.0.1

First release.
