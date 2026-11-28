// COMMUNITY-1 lane B (plan 11.16): layout shift of the community pages, 390 and 1440, light and dark, budget 0.05. Measured with a
// PerformanceObserver on `layout-shift` entries without recent input, from the first byte to 2 s after the page settled and was
// scrolled to its end (lazy still images included). The numbers are printed as `CLS <page> <size> <theme> <value>` for the S3 report.
// Signed in as fan A (COMMUNITY_E2E_STATE_A): the chat room needs a member.

import { expect, FLAGS_OFF, openRoom, STATES, test } from './chat-helpers';

import type { Page } from '@playwright/test';

const SPACE = process.env.COMMUNITY_E2E_SPACE?.replace(/^\/?community\//, '') ?? 'stray-kids';
const SIZES = { phone: { width: 390, height: 844 }, desktop: { width: 1440, height: 900 } } as const;
const BUDGET = 0.05;

test.use({ storageState: STATES.a || undefined });
test.skip(FLAGS_OFF || !STATES.a, 'needs the flags on and COMMUNITY_E2E_STATE_A');

// A browser launch plus two contexts took 25 s each at load 27 and the config gives a test 30 s: the flows of this file get 90 s (the assertions keep their own budgets).
test.describe.configure({ timeout: 90_000 });

async function measure(page: Page, go: () => Promise<void>): Promise<number> {
  await page.addInitScript(() => {
    const w = window as unknown as { __cls: number };
    w.__cls = 0;
    new PerformanceObserver((l) => { for (const e of l.getEntries() as unknown as Array<{ value: number; hadRecentInput: boolean }>) if (!e.hadRecentInput) w.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
  });
  await go();
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 80)); } window.scrollTo(0, 0); });
  await page.waitForTimeout(2000);
  return page.evaluate(() => (window as unknown as { __cls: number }).__cls);
}

for (const [size, vp] of Object.entries(SIZES)) {
  for (const theme of ['light', 'dark'] as const) {
    test.describe(`${size} ${theme}`, () => {
      test.use({ viewport: vp, colorScheme: theme });
      const pages: Array<[string, (p: Page) => Promise<void>]> = [
        ['home', async (p) => { await p.goto('/community'); }],
        ['space', async (p) => { await p.goto(`/community/${SPACE}`); }],
        ['board', async (p) => { await p.goto(`/community/${SPACE}/posts`); }],
        ['post', async (p) => {
          await p.goto(`/community/${SPACE}/posts`);
          const href = await p.locator('a[href*="/p/"]').first().getAttribute('href');
          test.skip(!href, 'no post on the board');
          await p.goto(href!);
        }],
        ['chat', async (p) => { await openRoom(p); }],
      ];
      for (const [name, go] of pages) {
        test(`CLS of ${name} stays under ${BUDGET}`, async ({ page }) => {
          const cls = await measure(page, () => go(page));
          console.log(`CLS ${name} ${size} ${theme} ${cls.toFixed(4)}`);
          expect(cls).toBeLessThan(BUDGET);
        });
      }
    });
  }
}
