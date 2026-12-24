import { defineConfig } from 'vitest/config';

/** Tests of the Convex functions, in memory (`npm run test:convex`). The Angular specs run through `ng test`. */
export default defineConfig({
  root: import.meta.dirname,
  cacheDir: '../../node_modules/.vite',
  test: {
    include: ['convex/**/*.test.ts'],
    environment: 'edge-runtime',
    // Set by Convex on a real deployment.
    env: { CONVEX_CLOUD_URL: 'https://demo.convex.cloud', CONVEX_SITE_URL: 'https://demo.convex.site' },
    server: { deps: { inline: ['convex-test'] } },
  },
});
