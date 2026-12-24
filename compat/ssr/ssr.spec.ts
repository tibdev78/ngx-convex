import { expect, test as base, type Page } from '@playwright/test';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createUser, startApp, startProxy, transferred, type App, type Proxy, type User } from './harness';

const apps = process.env['COMPAT_SSR_APPS'] ?? join(process.env['TMPDIR'] ?? '/tmp', 'ngx-convex-compat-ssr');
const built = (existsSync(apps) ? readdirSync(apps) : [])
  .map((name) => ({ name, dir: join(apps, name, 'dist', name) }))
  .filter(({ dir }) => existsSync(join(dir, 'server', 'server.mjs')));

/** Closing tag split over two text nodes, then markup: GHSA-c5gg-3qwv-2g5v. */
const HOSTILE = '<!--</nosc|ript <!--g><img src=x onerror=pwned=1>';

type Start = (dir: string, options?: { together?: number; env?: Record<string, string> }) => Promise<App & { proxy: Proxy }>;

/** Starts servers for one test and stops them with it. */
const test = base.extend<{ start: Start }>({
  // eslint-disable-next-line no-empty-pattern
  start: async ({}, use) => {
    const running: { close(): void }[] = [];
    await use(async (dir, { together, env } = {}) => {
      const proxy = await startProxy(together);
      running.push(proxy);
      const app = await startApp(dir, { CONVEX_SSR_URL: proxy.url, ...env });
      running.push(app);
      return { ...app, proxy };
    });
    running.forEach((server) => server.close());
  },
});

/** Opens the app as `user`, remembering the server-rendered name element. */
async function open(page: Page, url: string, user: User): Promise<string[]> {
  const problems: string[] = [];
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  page.on('pageerror', (error) => problems.push(error.message));
  await page.context().addCookies([{ name: 'token', value: user.token, url }]);
  await page.addInitScript(() => {
    document.addEventListener('readystatechange', () => {
      if (document.readyState === 'interactive') {
        Object.assign(window, { rendered: document.querySelector('[data-testid=name]') });
      }
    });
  });
  await page.goto(url);
  return problems;
}

/** Hydration keeps the server's elements; a client render replaces them. */
const reusedServerDom = (page: Page) =>
  page.evaluate(() => {
    const { rendered } = window as unknown as { rendered: Element | null };
    return rendered !== null && rendered === document.querySelector('[data-testid=name]');
  });

test('at least one server-rendered build exists', () => {
  expect(built.length, `no builds under ${apps}`).toBeGreaterThan(0);
});

for (const { name, dir } of built) {
  test.describe(name, () => {
    test('prefetches over HTTP and transfers the result, without the token', async ({ start }) => {
      const app = await start(dir);
      const user = await createUser('Ada');
      const html = await app.render(user);
      expect(html).toContain('data-testid="status">success<');
      expect(html).toMatch(/data-testid="name"[^>]*>Ada</);
      expect(Object.values(transferred(html))).toEqual([expect.objectContaining({ name: 'Ada' })]);
      expect(html).not.toContain(user.token);
      // `ssr: false` on a query: not fetched, rendered as pending.
      expect(html).toContain('data-testid="opted-out">pending<');
      expect(app.proxy.queries).toEqual(['users:me']);
    });

    test('renders untrusted data as text', async ({ start, page }) => {
      const app = await start(dir);
      const user = await createUser(HOSTILE);
      await open(page, app.url, user);
      await expect(page.getByTestId('ws')).toHaveText('connected');
      await expect(page.getByTestId('name')).toHaveText(HOSTILE);
      await expect(page.getByTestId('name')).toHaveAttribute('title', HOSTILE);
      await expect(page.locator('img')).toHaveCount(0);
      expect(await page.evaluate(() => 'pwned' in window)).toBe(false);
    });

    test('hydrates from the transferred value before any live result', async ({ start, page }) => {
      const app = await start(dir);
      const user = await createUser('Grace');
      // The socket opens and stays silent: only TransferState can give the name.
      await page.routeWebSocket(/.*/, () => undefined);
      const problems = await open(page, app.url, user);
      await expect(page.getByTestId('ws')).toHaveText('connected');
      await expect(page.getByTestId('status')).toHaveText('success');
      await expect(page.getByTestId('name')).toHaveText('Grace');
      await expect(page.getByTestId('opted-out')).toHaveText('pending');
      expect(await reusedServerDom(page)).toBe(true);
      expect(problems).toEqual([]);
    });

    test('resumes the live subscription after hydration', async ({ start, page }) => {
      const app = await start(dir);
      const user = await createUser('Before');
      const problems = await open(page, app.url, user);
      await expect(page.getByTestId('opted-out')).toHaveText('success');
      await expect(page.getByTestId('name')).toHaveText('Before');
      await user.rename('After');
      await expect(page.getByTestId('name')).toHaveText('After');
      expect(await reusedServerDom(page)).toBe(true);
      expect(problems).toEqual([]);
    });

    test('keeps simultaneous renders isolated', async ({ start }) => {
      const names = ['Tenant-A', 'Tenant-B'];
      const app = await start(dir, { together: names.length });
      const users = await Promise.all(names.map(createUser));
      const pages = await Promise.all(users.map((user) => app.render(user)));
      pages.forEach((html, i) => {
        expect(Object.values(transferred(html))).toEqual([expect.objectContaining({ name: names[i] })]);
        expect(html).toMatch(new RegExp(`data-testid="name"[^>]*>${names[i]}<`));
        expect(html).not.toContain(names[1 - i]);
      });
    });

    test('ends the render with the query, not with its timeout', async ({ start }) => {
      const app = await start(dir, { env: { CONVEX_SSR_TIMEOUT_MS: '8000' } });
      const before = Date.now();
      await app.render();
      expect(Date.now() - before).toBeLessThan(4000);
    });

    test('honours the prefetch and timeout options', async ({ start }) => {
      const user = await createUser('Ada');
      const off = await start(dir, { env: { CONVEX_SSR_PREFETCH: 'off' } });
      const without = await off.render(user);
      expect(without).toContain('data-testid="status">pending<');
      expect(transferred(without)).toEqual({});
      expect(off.proxy.queries).toEqual([]);

      const slow = await start(dir, { together: Infinity, env: { CONVEX_SSR_TIMEOUT_MS: '300' } });
      const late = await slow.render(user);
      expect(late).toContain('data-testid="status">error<');
      expect(transferred(late)).toEqual({});
    });
  });
}
