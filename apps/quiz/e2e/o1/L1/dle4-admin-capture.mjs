// DLE4 (owner, 2026-11-27): the screenshots of the tab "Jeux du jour" of /admin. The admin gate needs a signed-in admin, so the capture draws the very same
// component (DleStatsView) with the invented answer of lib/dle/admin-stats-fixture.ts on a temporary page of the anime build that is never committed.
//   BASE=http://localhost:3115 OUT=../../docs/o1/reports/L1/dle4 node e2e/o1/L1/dle4-admin-capture.mjs
import { mkdirSync } from 'node:fs';
import path from 'node:path';

import { chromium } from '@playwright/test';

const BASE = process.env.BASE ?? 'http://localhost:3115';
const OUT = path.resolve(process.env.OUT ?? '../../docs/o1/reports/L1/dle4');
mkdirSync(OUT, { recursive: true });
const HIDE = 'nextjs-portal, [data-nextjs-toast], #__next-build-watcher, [data-nextjs-dev-tools-button] { display: none !important }';
const VIEWPORTS = {
  '390': { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true },
  '1440': { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};
const SHOTS = [
  ['admin-dle-stats-1440-light', '1440', 'light', '?p=7d'],
  ['admin-dle-stats-390-light', '390', 'light', '?p=7d'],
  ['admin-dle-stats-1440-dark', '1440', 'dark', '?p=7d'],
  ['admin-dle-stats-1440-light-one-game', '1440', 'light', '?p=7d&g=otakudle'],
  ['admin-dle-stats-missing-1440-light', '1440', 'light', '?state=missing'],
  ['admin-dle-stats-missing-390-light', '390', 'light', '?state=missing'],
];
// The two main light shots open one day's disclosure (Otakudle, so the two steps show too). ONLY=tag1,tag2 retakes just those.
const OPEN = new Set(['admin-dle-stats-1440-light', 'admin-dle-stats-390-light']);
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
try {
  for (const [tag, vp, scheme, qs] of SHOTS) {
    if (ONLY && !ONLY.includes(tag)) continue;
    const context = await browser.newContext({ ...VIEWPORTS[vp], colorScheme: scheme, reducedMotion: 'reduce', locale: 'fr-FR' });
    const page = await context.newPage();
    await page.goto(`${BASE}/anime/zz-dle4-preview${qs}`, { waitUntil: 'networkidle', timeout: 120000 });
    await page.addStyleTag({ content: HIDE });
    await page.waitForSelector('[data-testid^="dle-stats"]', { timeout: 60000 });
    if (OPEN.has(tag)) {
      await page.click('[data-testid="dle-day-2026-03-10-otakudle"] > summary');
      await page.locator('[data-testid="dle-day-2026-03-10-otakudle"]').scrollIntoViewIfNeeded();
    }
    await page.waitForTimeout(500);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    await page.screenshot({ path: path.join(OUT, `${tag}.png`), fullPage: true });
    console.log(`${tag}: horizontal overflow ${overflow}px`);
    await context.close();
  }
} finally {
  await browser.close();
}
