// NETLINKS-1 (lane SEO2): the touched pages of a local `next start`, at 390 and 1280 px, reduced motion, with axe (serious and critical).
// O1_NL_URL is the origin of the server (the hub build), O1_NL_PATHS a comma list of paths (default: the credits pages and the home).
// Offline the database answers nothing: a credits page with nothing to list is a 404, and that is reported, not failed. A page that renders must
// be noindex (credits), have one h1, no serious or critical axe finding, and its site switcher must follow the same-domain link.
import { expect, test } from '@playwright/test';

import { runAxe } from '../../ux-v1/helpers/a11y';

const BASE = process.env.O1_NL_URL ?? '';
const PATHS = (process.env.O1_NL_PATHS ?? '/credits,/fr/credits,/anime/credits,/').split(',');

for (const width of [390, 1280]) {
  test.describe(`netlinks ${width}`, () => {
    test.use({ viewport: { width, height: width === 390 ? 844 : 800 }, reducedMotion: 'reduce' });
    for (const p of PATHS) {
      test(`${p}`, async ({ page }, info) => {
        test.skip(!BASE, 'O1_NL_URL not set');
        const res = await page.goto(`${BASE}${p}`, { waitUntil: 'load' });
        const status = res?.status() ?? 0;
        const robots = await page.locator('meta[name="robots"]').first().getAttribute('content').catch(() => null);
        const h1 = await page.locator('h1').count();
        const noX = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
        const switchRel = await page.locator('.ux-sw-i[href]').evaluateAll((els) => els.map((e) => `${e.getAttribute('data-site')}:${e.getAttribute('rel') ?? ''}`));
        const axe = status === 200 ? await runAxe(page) : null;
        const line = { width, path: p, status, robots, h1, noSidewaysScroll: noX, switchRel, axe: axe === null ? 'not run' : axe.length };
        console.log(`NL ${JSON.stringify(line)}`);
        await info.attach(`nl-${width}${p.replace(/\//g, '_')}.json`, { body: JSON.stringify({ ...line, axeFindings: axe }, null, 1), contentType: 'application/json' });
        if (status === 200) {
          expect(axe ?? [], 'serious or critical axe findings').toEqual([]);
          expect(h1, 'one h1').toBe(1);
          expect(noX, 'no sideways scroll').toBe(true);
          if (p.endsWith('/credits')) expect(robots ?? '', 'credits is noindex').toMatch(/noindex/);
          for (const s of switchRel) if (s.startsWith('anime:') || s.startsWith('hub:')) expect(s, 'same-domain switcher link is followed').not.toMatch(/nofollow/);
        }
      });
    }
  });
}
