// DLE4 (owner rule of 2026-11-27, live numbers from the 1st player): the screenshots of Part 1 against the local stand-in (e2e/o1/L1/otk2-stub.mjs, STUB_PORT=4599).
//   meta line of the One Piece page with 3 players today (fr 390 and 1440, en 1440);
//   result card with K = 0, 1 and 4 players before (rank 1, 2, 5) on One Piece: fr 390 and 1440 light and dark, en 1440 light;
//   Kpopdle and Dragon Ball once each (the same line, K = 1).
// It prints the text of each line it shoots. The stand-in is told the numbers with GET /__live?players=N&rank=R, which also forgets every play.
//   BASE=http://localhost:3115 STUB=http://127.0.0.1:4599 OUT=../../docs/o1/reports/L1/dle4 node e2e/o1/L1/dle4-capture.mjs
import { mkdirSync } from 'node:fs';
import path from 'node:path';

import { chromium } from '@playwright/test';

const BASE = process.env.BASE ?? 'http://localhost:3115';
const STUB = process.env.STUB ?? 'http://127.0.0.1:4599';
const OUT = path.resolve(process.env.OUT ?? '../../docs/o1/reports/L1/dle4');
mkdirSync(OUT, { recursive: true });
const HIDE = 'nextjs-portal, [data-nextjs-toast], #__next-build-watcher, [data-nextjs-dev-tools-button] { display: none !important }';
const VIEWPORTS = {
  '390': { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true },
  '1440': { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};

const live = (players, rank) => fetch(`${STUB}/__live?players=${players}&rank=${rank}`).then((r) => r.json());

async function guess(page, name) {
  await page.fill('#dle-guess', name);
  await page.waitForSelector('#dle-sugg [role=option]', { timeout: 30000 });
  await page.keyboard.press('Enter');
  await page.waitForTimeout(700);
}

async function open(browser, vp, scheme, locale, route) {
  const context = await browser.newContext({ ...VIEWPORTS[vp], colorScheme: scheme, reducedMotion: 'reduce', locale: locale === 'fr' ? 'fr-FR' : 'en-US' });
  const page = await context.newPage();
  await page.goto(`${BASE}${locale === 'fr' ? '/fr' : ''}${route}`, { waitUntil: 'networkidle', timeout: 120000 });
  await page.addStyleTag({ content: HIDE });
  await page.waitForSelector('#dle-guess:not([disabled])', { timeout: 60000 });
  await page.waitForTimeout(800);
  return { context, page };
}

async function metaShot(browser, vp, scheme, locale, route, tag) {
  const { context, page } = await open(browser, vp, scheme, locale, route);
  const meta = page.locator('.hub-dle-meta');
  const text = (await meta.innerText()).replace(/\s+/g, ' ');
  const box = await page.locator('.hub-dle-head').first().boundingBox().catch(() => null);
  await page.evaluate(() => window.scrollTo(0, 0));
  await meta.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  const mb = await meta.boundingBox();
  await page.screenshot({ path: path.join(OUT, `${tag}.png`), clip: { x: 0, y: Math.max(0, mb.y - 140), width: VIEWPORTS[vp].viewport.width, height: 260 } });
  console.log(`${tag}: ${JSON.stringify(text)}`);
  void box;
  await context.close();
}

async function resultShot(browser, vp, scheme, locale, route, win, tag) {
  const { context, page } = await open(browser, vp, scheme, locale, route);
  await guess(page, win);
  await page.waitForSelector('#dle-win', { timeout: 30000 });
  await page.waitForTimeout(800);
  const section = page.locator('#dle-win').locator('xpath=ancestor::section[1]');
  const line = (await page.locator('.hub-dle-rank').innerText()).replace(/\s+/g, ' ');
  await section.screenshot({ path: path.join(OUT, `${tag}.png`) });
  console.log(`${tag}: ${JSON.stringify(line)}`);
  await context.close();
}

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
try {
  // 1. The meta line, 3 players today.
  await live(3, 1);
  await metaShot(browser, '390', 'light', 'fr', '/otakudle/one-piece', 'meta-one-piece-fr-390-light');
  await metaShot(browser, '1440', 'light', 'fr', '/otakudle/one-piece', 'meta-one-piece-fr-1440-light');
  await metaShot(browser, '1440', 'light', 'en', '/otakudle/one-piece', 'meta-one-piece-en-1440-light');
  await live(1, 1);
  await metaShot(browser, '1440', 'light', 'fr', '/otakudle/one-piece', 'meta-one-piece-fr-1440-light-1-player');

  // 2. The result card on One Piece: K = 0, 1 and 4.
  const CASES = [['K0', 3, 1], ['K1', 3, 2], ['K4', 12, 5]];
  for (const [name, players, rank] of CASES) {
    for (const [locale, vp, scheme] of [['fr', '390', 'light'], ['fr', '390', 'dark'], ['fr', '1440', 'light'], ['fr', '1440', 'dark'], ['en', '1440', 'light']]) {
      await live(players, rank);
      await resultShot(browser, vp, scheme, locale, '/otakudle/one-piece', 'Roronoa Zoro', `result-one-piece-${name}-${locale}-${vp}-${scheme}`);
    }
  }

  // 3. Kpopdle and Dragon Ball once each.
  await live(3, 2);
  await resultShot(browser, '1440', 'light', 'fr', '/kpopdle', 'Yuri Han', 'result-kpopdle-K1-fr-1440-light');
  await live(3, 2);
  await resultShot(browser, '1440', 'light', 'fr', '/otakudle/dragon-ball', 'Bulma', 'result-dragon-ball-K1-fr-1440-light');
} finally {
  await browser.close();
}
