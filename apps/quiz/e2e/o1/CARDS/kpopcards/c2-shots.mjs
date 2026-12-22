// CARDS-DESIGN-2 C2: before and after captures of the Full Art moment (the Spotlight world), and its frame rate with the CPU 4x slower,
// against the fixture dev server (next dev with NET_CARDS=1 CARDS_UI_FIXTURE=1 CARDS_UI_FIXTURE_FULL=1, the seeded mock, silhouettes only).
// "Before" is the same build with the world held off (a MutationObserver drops .v7-world-on): the world is display:none then, so the
// frame is the one main draws. Run from apps/quiz: KC_BASE_URL=http://localhost:3135 node e2e/o1/CARDS/kpopcards/c2-shots.mjs <outdir>
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const BASE = process.env.KC_BASE_URL || 'http://localhost:3135';
const OUT = process.argv[2];
fs.mkdirSync(OUT, { recursive: true });
const W = 390, H = 844;

async function fullArt(page, { world, rate }) {
  await page.goto(`${BASE}/kpopcards`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => !!window.__kcMock);
  if (!world) {
    await page.evaluate(() => {
      const hold = () => document.querySelectorAll('.v7-takeover.v7-world-on').forEach((n) => n.classList.remove('v7-world-on'));
      new MutationObserver(hold).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'], childList: true });
    });
  }
  await page.evaluate(() => window.__kcMock.forceFullArt());
  await page.getByRole('button', { name: 'Open a pack', exact: true }).first().click();
  const pz = page.locator('.v7-packzone');
  await pz.waitFor();
  await page.waitForTimeout(600);
  await pz.focus();
  await page.keyboard.press('Enter');
  let cdp = null;
  if (rate) { cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate }); }
  const t0 = Date.now();
  // Turn and send away cards until the Full Art takeover is on: a tap turns the top card, a swipe sends a turned card away.
  while (!(await page.evaluate(() => document.querySelector('.v7-takeover')?.classList.contains('v7-on'))) && Date.now() - t0 < 60_000) {
    await page.mouse.click(W / 2, H * 0.45);
    await page.waitForTimeout(rate ? 2600 : 1700);
    if (await page.evaluate(() => document.querySelector('.v7-takeover')?.classList.contains('v7-on'))) break;
    await page.mouse.move(W / 2, H * 0.45); await page.mouse.down(); await page.mouse.move(W * 0.05, H * 0.4, { steps: 8 }); await page.mouse.up();
    await page.waitForTimeout(rate ? 1200 : 800);
  }
  return cdp;
}

const browser = await chromium.launch(process.env.KC_CHROME ? { executablePath: process.env.KC_CHROME } : {});
const rows = [];
try {
  for (const world of [false, true]) {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    await fullArt(page, { world, rate: 0 });
    for (const ms of [300, 1300, 2600]) {
      await page.waitForTimeout(ms === 300 ? 300 : ms - (ms === 1300 ? 300 : 1300));
      await page.screenshot({ path: path.join(OUT, `fullart-${world ? 'after' : 'before'}-${ms}ms-390.png`) });
    }
    rows.push({ world, worldOn: await page.evaluate(() => document.querySelector('.v7-takeover')?.classList.contains('v7-world-on') ?? false) });
    await ctx.close();
  }
  // Frame rate of the Full Art moment, CPU 4x slower, world on and off: frames over the 3 s after the takeover starts.
  for (const world of [false, true]) {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const cdp = await fullArt(page, { world, rate: 4 });
    const f = await page.evaluate(() => new Promise((res) => { const t = []; const end = performance.now() + 3000; const loop = (x) => { t.push(x); if (x < end) requestAnimationFrame(loop); else res(t); }; requestAnimationFrame(loop); }));
    await cdp?.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    const d = f.slice(1).map((x, i) => x - f[i]).sort((a, b) => a - b);
    rows.push({ fps: world ? 'after' : 'before', cpu: 4, fps3s: +((f.length - 1) / ((f.at(-1) - f[0]) / 1000)).toFixed(1), p95ms: +d[Math.floor(d.length * 0.95)].toFixed(1), worstMs: +d.at(-1).toFixed(1) });
    await ctx.close();
  }
} finally {
  await browser.close();
}
fs.writeFileSync(path.join(OUT, 'c2-shots.json'), JSON.stringify(rows, null, 2));
console.log(JSON.stringify(rows));
