import { defineConfig, devices } from '@playwright/test';

/**
 * Runtime half of the server-rendering checks: starts every app built by
 * `compat/ssr/run.sh` and drives it against the convex-agl backend
 * (`npx convex dev` must be running; COMPAT_SSR_APPS must match run.sh).
 */
export default defineConfig({
  testDir: '.',
  testMatch: 'ssr.spec.ts',
  fullyParallel: true,
  workers: 4,
  timeout: 30_000,
  expect: { timeout: 5_000 },
  reporter: [['list']],
  projects: [{ name: 'chrome', use: { ...devices['Desktop Chrome'], channel: process.env['PW_CHANNEL'] ?? 'chrome' } }],
});
