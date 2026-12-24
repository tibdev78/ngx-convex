import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, type TestInfo } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const SHOTS = join(__dirname, 'screenshots', process.env['E2E_CONFIG'] === 'cloud' ? 'cloud' : '');
mkdirSync(SHOTS, { recursive: true });

/** A run-unique suffix, so tests never collide with data from earlier runs. */
export const unique = (prefix: string): string => `${prefix}${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;

/** The pages this repository writes: the app, and the consent page of the demo identity provider. */
const isOurs = (url: string): boolean => new URL(url).hostname === 'localhost' || new URL(url).pathname.startsWith('/idp/');

/** WCAG 2.2 A and AA, as far as axe can tell. */
async function expectAccessible(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ target }) => target.join(' ')).join(', ')}`)).toEqual([]);
}

/**
 * Full-page screenshot named after the spec file and step:
 * `e2e/screenshots/<spec>-<NN>-<step>.png`. Also attached to the HTML report.
 * A page of ours is checked for accessibility at the same time.
 */
export async function shot(page: Page, info: TestInfo, step: string): Promise<void> {
  const counter = ((info as unknown as { __shots?: number }).__shots ?? 0) + 1;
  (info as unknown as { __shots?: number }).__shots = counter;
  const spec = info.titlePath[0].replace(/\.spec\.ts$/, '').replace(/[\\/]/g, '-');
  const test = info.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const file = join(SHOTS, `${spec}-${test}-${String(counter).padStart(2, '0')}-${step}.png`);
  await page.screenshot({ path: file, fullPage: true });
  await info.attach(step, { path: file, contentType: 'image/png' });
  if (isOurs(page.url())) await expectAccessible(page);
}

/** Creates a username + password account and lands on the todos page. */
export async function signUpWithPassword(page: Page, username = unique('user'), password = 'correct-horse-42'): Promise<string> {
  await page.goto('/login');
  await page.getByTestId('up-username').fill(username);
  await page.getByTestId('up-password').fill(password);
  await page.getByTestId('up-signup').click();
  await expect(page).toHaveURL(/\/todos/);
  await expect(page.getByTestId('me')).toBeVisible();
  return username;
}

/** Opens the newest fake email whose subject matches and returns the first link to the app. */
export async function linkFromInbox(page: Page, to: string): Promise<string> {
  await page.goto('/mail');
  const item = page.getByTestId('mail-item').filter({ hasText: to }).first();
  await expect(item).toBeVisible();
  await item.click();
  const html = await page.getByTestId('mail-body').first().innerHTML();
  const match = html.match(/https?:\/\/[^"'<\s]+\/auth\/[a-z-]+\?code=[^"'<\s]+/);
  expect(match, 'auth link in the email').not.toBeNull();
  return match![0].replaceAll('&amp;', '&');
}

