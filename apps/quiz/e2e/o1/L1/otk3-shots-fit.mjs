// OTK3 placeholder fit: the first-visit screens at 390 and 360 (light), the same framing as otk3-capture.mjs (stepper 8 px under the top of the screen).
//   BASE=http://localhost:3115 OUT=../../docs/o1/reports/L1/otk3 node e2e/o1/L1/otk3-shots-fit.mjs
import path from 'node:path';
import { chromium } from '@playwright/test';

const BASE = process.env.BASE ?? 'http://localhost:3115';
const OUT = path.resolve(process.env.OUT ?? '../../docs/o1/reports/L1/otk3');
const HIDE = 'nextjs-portal, [data-nextjs-toast], #__next-build-watcher { display: none !important }';
const browser = await chromium.launch({ channel: 'chrome' });
for (const width of [390, 360]) {
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, colorScheme: 'light', reducedMotion: 'reduce', locale: 'fr-FR' });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/fr/otakudle`, { waitUntil: 'load', timeout: 120000 });
  await page.addStyleTag({ content: HIDE });
  await page.waitForSelector('#dle-guess:not([disabled])', { timeout: 60000 });
  await page.waitForTimeout(800);
  await page.evaluate(() => { const s = document.querySelector('[data-testid=dle-stepper]'); if (s) window.scrollTo(0, Math.max(0, Math.round(s.getBoundingClientRect().top + scrollY - 8))); });
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(OUT, `fr-${width}-light-A-first-visit-fold.png`) });
  if (width === 390) { await page.evaluate(() => scrollTo(0, 0)); await page.screenshot({ path: path.join(OUT, 'fr-390-light-A-first-visit.png'), fullPage: true }); }
  await ctx.close();
}
await browser.close();
