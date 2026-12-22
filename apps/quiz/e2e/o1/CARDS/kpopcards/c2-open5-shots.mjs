// CARDS-DESIGN-2 C2: Open 5 captures (390x844, dpr 2, just before the tear and during it) and frame rate (CPU 4x, tear then deal), against the fixture dev server.
// Run from apps/quiz: KC_BASE_URL=http://localhost:3135 KC_CHROME=<headless shell> node e2e/o1/CARDS/kpopcards/c2-open5-shots.mjs <outdir> <before|after> [fps]
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const BASE = process.env.KC_BASE_URL || 'http://localhost:3135';
const [OUT, TAG, MODE] = [process.argv[2], process.argv[3] || 'after', process.argv[4] || 'shots'];
fs.mkdirSync(OUT, { recursive: true });
const W = 390, H = 844;

async function toOpen5(page, { golden, rate }) {
  await page.goto(`${BASE}/kpopcards`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => !!window.__kcMock);
  if (golden) await page.evaluate(() => window.__kcMock.forceGolden());
  await page.getByRole('button', { name: /Open 5/ }).first().click();
  await page.waitForSelector('.v7-mpk');
  if (process.env.KC_CSS) await page.addStyleTag({ content: process.env.KC_CSS });
  await page.waitForTimeout(1500);
  await page.evaluate(() => { window.__kcMarker = 1; });
  if (rate) { const cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate }); return cdp; }
  return null;
}
async function swipe(page) {
  const r = await page.evaluate(() => { const a = [...document.querySelectorAll('.v7-mpk')].map((p) => p.getBoundingClientRect()); return { l: a[0].left, r: a.at(-1).right, y: a[0].top + a[0].height * 0.2 }; });
  await page.mouse.move(Math.max(2, r.l - 14), r.y); await page.mouse.down();
  await page.mouse.move(Math.min(W - 2, r.r + 14), r.y, { steps: 14 });
  await page.mouse.up();
}

const browser = await chromium.launch(process.env.KC_CHROME ? { executablePath: process.env.KC_CHROME } : {});
const rows = [];
try {
  if (MODE === 'shots') {
    for (const golden of [false]) {
      const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
      const page = await ctx.newPage();
      await toOpen5(page, { golden, rate: 0 });
      const k = golden ? 'golden-' : '';
      await page.screenshot({ path: path.join(OUT, `open5-${TAG}-${k}pre.png`) });
      await page.evaluate(() => { const p = document.querySelector('.v7-mpacks'); window.__r = p.getBoundingClientRect(); });
      await swipe(page);
      await page.waitForTimeout(60);
      await page.screenshot({ path: path.join(OUT, `open5-${TAG}-${k}tear-a.png`) });
      await page.waitForTimeout(260);
      await page.screenshot({ path: path.join(OUT, `open5-${TAG}-${k}tear-b.png`) });
      await page.waitForTimeout(500);
      await page.screenshot({ path: path.join(OUT, `open5-${TAG}-${k}tear-c.png`) });
      await ctx.close();
    }
  } else {
    for (let run = 1; run <= 2; run++) {
      const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      const cdp = await toOpen5(page, { golden: false, rate: 4 });
      const f = page.evaluate(() => new Promise((res) => { const t = []; const end = performance.now() + 4500; const loop = (x) => { t.push(x); if (x < end) requestAnimationFrame(loop); else res(t); }; requestAnimationFrame(loop); }));
      await swipe(page);
      const t = await f;
      if (!(await page.evaluate(() => window.__kcMarker === 1))) { rows.push({ tag: TAG, run, reloaded: true }); await ctx.close(); run--; continue; }
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      const d = t.slice(1).map((x, i) => x - t[i]).sort((a, b) => a - b);
      rows.push({ tag: TAG, run, fps: +((t.length - 1) / ((t.at(-1) - t[0]) / 1000)).toFixed(1), p95ms: +d[Math.floor(d.length * 0.95)].toFixed(1), worstMs: +d.at(-1).toFixed(1) });
      await ctx.close();
    }
    fs.writeFileSync(path.join(OUT, `open5-fps-${TAG}.json`), JSON.stringify(rows, null, 2));
    console.log(JSON.stringify(rows));
  }
} finally { await browser.close(); }
