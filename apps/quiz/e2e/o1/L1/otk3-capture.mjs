// Otakudle in two steps, the clear version (lane OTK3, owner design of 2026-11-27): the screenshots of a served hub build against the local stand-in (e2e/o1/L1/otk2-stub.mjs, started with STUB_PORT=4599),
// at 390 x 844 and 1440 x 900, light and dark in French, English at 1440 light. Every state: A first visit, B step 1 with 2 guesses, C the frame right after the find, C with "Voir l'étape 1" open,
// D step 2 with 2 guesses, E won, F gave up in step 2, F1 gave up in step 1, the first-try case, and a One Piece step 2 at 390 with the wide hint.
// In each 390 shot of a state with an input it saves the screen a player sees with the stepper at the top ("-fold") and checks that the first row of the active board is visible on it, right under the input (it prints the numbers).
//   MODE=main|op BASE=http://localhost:3090 OUT=../../docs/o1/reports/L1/otk3 node e2e/o1/L1/otk3-capture.mjs
import { mkdirSync } from 'node:fs';
import path from 'node:path';

import { chromium } from '@playwright/test';

const BASE = process.env.BASE ?? 'http://localhost:3090';
const OUT = path.resolve(process.env.OUT ?? '../../docs/o1/reports/L1/otk3');
mkdirSync(OUT, { recursive: true });
const HIDE = 'nextjs-portal, [data-nextjs-toast], #__next-build-watcher { display: none !important }';
const VIEWPORTS = {
  '390': { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true },
  '1440': { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};
const report = [];

async function guess(page, name) {
  await page.fill('#dle-guess', name);
  await page.waitForSelector('#dle-sugg [role=option]', { timeout: 15000 });
  await page.keyboard.press('Enter');
  await page.waitForFunction((n) => !document.querySelector('#dle-guess')?.value && document.body.innerText.includes(n), name.split(' ')[0], { timeout: 15000 }).catch(() => undefined);
  await page.waitForTimeout(500);
}

async function open(browser, vp, scheme, locale) {
  const context = await browser.newContext({ ...VIEWPORTS[vp], colorScheme: scheme, reducedMotion: 'reduce', locale: locale === 'fr' ? 'fr-FR' : 'en-US' });
  const page = await context.newPage();
  await page.goto(`${BASE}${locale === 'fr' ? '/fr' : ''}/otakudle`, { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: HIDE });
  await page.waitForSelector('#dle-guess:not([disabled])', { timeout: 30000 });
  await page.waitForTimeout(600);
  return { context, page };
}

function shooter(page, tag, vp) {
  return async (name, { check = false } = {}) => {
    await page.waitForTimeout(400);
    if (vp === '390') {
      // What a player sees at work: the page scrolled so that the stepper is at the top of the screen (the rule of the scroll on a find). The hero above it (banner, games switch, title) is the page's, 600 px and more at 390.
      const where = await page.evaluate(() => {
        const stp = document.querySelector('[data-testid=dle-stepper]');
        const y0 = window.scrollY;
        const top0 = stp ? Math.round(stp.getBoundingClientRect().top + y0) : null;
        if (stp) window.scrollTo(0, Math.max(0, Math.round(stp.getBoundingClientRect().top + y0 - 8)));
        return { stepperPageY: top0 };
      });
      await page.waitForTimeout(150);
      await page.screenshot({ path: path.join(OUT, `${tag}-${name}-fold.png`) });
      if (check) {
        const m = await page.evaluate(() => {
          const sec = document.querySelector('[data-testid=dle-step2]') ?? document.querySelector('[data-testid=dle-board1]');
          const row = sec?.querySelector('tbody tr');
          const input = document.querySelector('.hub-dle-inputrow')?.getBoundingClientRect();
          const r = row?.getBoundingClientRect();
          const tab = [...document.querySelectorAll('nav, [role=tablist]')].map((n) => n.getBoundingClientRect()).filter((b) => b.top > window.innerHeight / 2 && b.height < 120 && b.height > 30).map((b) => b.top)[0];
          return { rowTop: r ? Math.round(r.top) : null, rowBottom: r ? Math.round(r.bottom) : null, inputBottom: input ? Math.round(input.bottom) : null, vh: window.innerHeight, tabTop: tab ? Math.round(tab) : null };
        });
        const limit = m.tabTop ?? m.vh;
        const ok = m.rowBottom !== null && m.rowBottom <= limit;
        report.push(`${tag}-${name}: stepper at page y ${where.stepperPageY}; with the stepper at the top of the screen the first row is ${m.rowTop}-${m.rowBottom} (input ends ${m.inputBottom}, screen ${m.vh}, tab bar ${m.tabTop}): ${ok ? 'VISIBLE' : 'NOT VISIBLE'}`);
      }
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: path.join(OUT, `${tag}-${name}.png`), fullPage: true });
    console.log('saved', `${tag}-${name}`);
  };
}

async function main(browser, vp, scheme, locale) {
  const tag = `${locale}-${vp}-${scheme}`;
  const { context, page } = await open(browser, vp, scheme, locale);
  const shot = shooter(page, tag, vp);
  await shot('A-first-visit', { check: true });
  await guess(page, 'Ichigo');
  await guess(page, 'Loid');
  await shot('B-step1-two-guesses', { check: true });
  await guess(page, 'Sasuke');
  await shot('C-anime-found', { check: true });
  await page.click('.hub-dle-chipbtn');
  await shot('C-step1-open');
  await page.click('.hub-dle-chipbtn');
  await guess(page, 'Gaara');
  await shot('D-step2-two-guesses', { check: true });
  // The focus ring of the step 2 field (a keyboard focus), at 390 only.
  if (vp === '390') {
    await page.focus('#dle-guess');
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await shot('D-step2-input-focused');
  }
  await guess(page, 'Kakashi');
  await page.waitForSelector('#dle-win', { timeout: 15000 });
  await shot('E-won');
  const text = await page.locator('#dle-win').locator('xpath=ancestor::section').innerText();
  console.log(tag, JSON.stringify(text.split('\n').filter(Boolean).slice(0, 6)));
  await context.close();

  // F: gave up in step 2, then in step 1, and the first-try case: fresh plays.
  let c = await open(browser, vp, scheme, locale);
  const shotF = shooter(c.page, tag, vp);
  await guess(c.page, 'Ichigo');
  await guess(c.page, 'Sasuke');
  await c.page.click('.hub-dle-giveup');
  await c.page.waitForSelector('#dle-win', { timeout: 15000 });
  await shotF('F-gave-up-step2');
  await c.context.close();
  c = await open(browser, vp, scheme, locale);
  const shotF1 = shooter(c.page, tag, vp);
  await guess(c.page, 'Ichigo');
  await guess(c.page, 'Loid');
  await c.page.click('.hub-dle-giveup');
  await c.page.waitForSelector('#dle-win', { timeout: 15000 });
  await shotF1('F1-gave-up-step1');
  await c.context.close();
  c = await open(browser, vp, scheme, locale);
  const shotFirst = shooter(c.page, tag, vp);
  await guess(c.page, 'Sasuke');
  await shotFirst('C-first-try', { check: true });
  await c.page.click('.hub-dle-chipbtn');
  await shotFirst('C-first-try-step1-open');
  await c.context.close();
}

async function onePiece(browser, scheme, locale) {
  const tag = `${locale}-390-${scheme}`;
  const { context, page } = await open(browser, '390', scheme, locale);
  const shot = shooter(page, tag, '390');
  await guess(page, 'Nami');
  await shot('OP-step2-wide-hint', { check: true });
  const rowY = () => page.evaluate(() => Math.round(document.querySelector('[data-testid=dle-step2] tbody tr').getBoundingClientRect().top + window.scrollY));
  const before = await rowY();
  await page.evaluate(() => { const w = document.querySelector('[data-testid=dle-step2] .hub-dle-gridwrap'); w.scrollLeft = 120; });
  await page.waitForTimeout(500);
  report.push(`${tag}-OP: first row at page y ${before} before the sideways scroll, ${await rowY()} after (the board must not move)`);
  report.push(`${tag}-OP: hint after the first sideways scroll: ${(await page.locator('[data-testid=dle-wide-hint]').count()) === 0 ? 'GONE' : (await page.locator('[data-testid=dle-wide-hint].hub-dle-widehint-gone').evaluate((e) => `faded in place (opacity ${getComputedStyle(e).opacity}, visibility ${getComputedStyle(e).visibility}, ${e.textContent})`))}; stored: ${await page.evaluate(() => localStorage.getItem('bunnyverse:dle:wide-hint'))}`);
  await shot('OP-step2-after-scroll');
  await context.close();
}

// The pool of the page is read when the hub is built, so the One Piece day needs its own build against the stub in One Piece mode (STUB_SERIES=one-piece): MODE=op for that one, MODE=main for the rest.
const MODE = process.env.MODE ?? 'main';
const browser = await chromium.launch({ channel: 'chrome' });
if (MODE === 'main') {
  for (const vp of ['390', '1440']) for (const scheme of ['light', 'dark']) await main(browser, vp, scheme, 'fr');
  await main(browser, '1440', 'light', 'en');
} else {
  await onePiece(browser, 'light', 'fr');
  await onePiece(browser, 'dark', 'fr');
  await onePiece(browser, 'light', 'en');
}
await browser.close();
console.log(report.join('\n'));
