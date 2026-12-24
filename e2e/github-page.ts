import type { Page } from '@playwright/test';

/** Origin and path of an address: the query carries the OAuth code and state. */
export function withoutQuery(href: string): string {
  if (!URL.canParse(href)) return 'unknown';
  const { origin, pathname } = new URL(href);
  return origin + pathname;
}

/**
 * What a GitHub page shows, for an error message in a public log: its wording
 * only, without emails, digits, field values or the query of any address.
 */
export async function describePage(page: Page): Promise<string> {
  const controls = await page
    .locator('h1, h2, form, main a, main button, main summary, main input:not([type="hidden"])')
    .evaluateAll((elements) =>
      elements.slice(0, 40).map((el) => {
        const target = el.getAttribute('action') ?? el.getAttribute('href');
        const text = el.tagName === 'FORM' ? '' : (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
        return [
          el.tagName.toLowerCase(),
          el.getAttribute('type'),
          el.getAttribute('name'),
          text && `"${text}"`,
          target && new URL(target, location.origin).pathname,
          el.getClientRects().length ? '' : 'hidden',
        ]
          .filter(Boolean)
          .join(' ');
      }),
    );
  const wording = controls.join(' | ').replace(/\S+@\S+/g, '<email>').replace(/\d/g, '#');
  return `at=${withoutQuery(page.url())} title="${await page.title()}" page=[${wording}]`;
}
