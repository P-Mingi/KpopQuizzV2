// Run O1, INSTA-1 lane C: the /admin/insta panel.
//
//   scripts/o1/env.sh offline -- npx next start -p <port>      (a kpop build, apps/quiz)
//   O1_INSTA_URL=http://127.0.0.1:<port> npx playwright test -c playwright.o1.config.ts e2e/o1/INSTA/panel/panel.o1.ts --project=lanes
//
// Door (needs only O1_INSTA_URL): a visitor gets the same 404 on every page and route of the panel, with the admin headers; the upload route
// refuses a cross-origin or anonymous POST. Works offline: the session cannot be verified, so the answer is the one of the admin lock. A control page of
// another admin tree (/admin/songs) gives the expected status: 404 online, and the same 500 on an offline server whose middleware cannot reach its 404 rewrite.
// Panel (also needs O1_INSTA_COOKIE, the cookie header of a signed-in aal2 admin on a server whose INSTA_ENABLED is on and whose store answers):
// every page at 390 and 1280 with reduced motion, axe (serious and critical), no sideways scroll, captures to O1_INSTA_CAPTURES.
// Prints nothing but outcomes. Never reads or prints a cookie value.
import fs from 'node:fs';

import { expect, test } from '@playwright/test';

import { runAxe } from '../../../ux-v1/helpers/a11y';

const BASE = (process.env.O1_INSTA_URL ?? '').replace(/\/+$/, '');
const COOKIE = process.env.O1_INSTA_COOKIE ?? '';
const CAPTURES = process.env.O1_INSTA_CAPTURES ?? '';

const PAGES: ReadonlyArray<[string, string]> = [
  ['calendrier', '/admin/insta'],
  ['file', '/admin/insta/file'],
  ['idees', '/admin/insta/idees'],
  ['anniversaires', '/admin/insta/anniversaires'],
  ['reglages', '/admin/insta/reglages'],
  ['journal', '/admin/insta/journal'],
];

test.describe('door', () => {
  test.skip(!BASE, 'needs O1_INSTA_URL');
  let control = 404;
  test.beforeAll(async ({ request }) => { control = (await request.get(`${BASE}/admin/songs`, { maxRedirects: 0 })).status(); expect(control).not.toBe(200); });
  for (const [name, path] of [...PAGES, ['fiche', '/admin/insta/p/1']] as ReadonlyArray<[string, string]>) {
    test(`a visitor gets a 404 on ${name}`, async ({ request }) => {
      const res = await request.get(`${BASE}${path}`, { maxRedirects: 0 });
      expect(res.status()).toBe(control);
      expect(res.headers()['x-robots-tag'] ?? '').toContain('noindex');
    });
  }
  test('routes answer 404 to a visitor', async ({ request }) => {
    for (const path of ['/admin/insta/p/1/slide/1', '/admin/insta/p/1/zip?kind=kit', '/admin/insta/upload']) {
      expect((await request.get(`${BASE}${path}`, { maxRedirects: 0 })).status(), path).toBe(control);
    }
    const post = await request.post(`${BASE}/admin/insta/upload`, { multipart: { kind: 'owner_upload', author: 'x' }, maxRedirects: 0 });
    expect(post.status()).toBe(control);
    const cross = await request.post(`${BASE}/admin/insta/upload`, { headers: { origin: 'https://evil.example' }, multipart: { kind: 'owner_upload', author: 'x' }, maxRedirects: 0 });
    expect(cross.status()).toBe(control);
  });
});

test.describe('panel', () => {
  test.skip(!BASE || !COOKIE, 'needs O1_INSTA_URL and O1_INSTA_COOKIE (a signed-in admin)');
  test.use({ reducedMotion: 'reduce' });
  for (const [width, height] of [[390, 844], [1280, 900]] as const) {
    for (const [name, path] of PAGES) {
      test(`${name} at ${width}: axe, no sideways scroll`, async ({ browser }) => {
        const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', extraHTTPHeaders: { cookie: COOKIE } });
        const page = await ctx.newPage();
        try {
          const res = await page.goto(`${BASE}${path}`, { waitUntil: 'domcontentloaded' });
          expect(res?.status()).toBe(200);
          await expect(page.locator('h1')).toHaveText('Instagram kpopVerse');
          await page.waitForLoadState('networkidle');
          const found = await runAxe(page);
          expect(found, 'axe-core resolved').not.toBeNull();
          expect(found).toEqual([]);
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
          expect(overflow, 'no sideways scroll').toBeLessThanOrEqual(0);
          if (CAPTURES) {
            fs.mkdirSync(CAPTURES, { recursive: true });
            await page.screenshot({ path: `${CAPTURES}/${name}-${width}.png`, fullPage: true });
          }
        } finally {
          await ctx.close();
        }
      });
    }
  }
});
