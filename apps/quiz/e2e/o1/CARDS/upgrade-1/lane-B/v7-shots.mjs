// CARDS-UPGRADE-1 lane B: captures of the v7 opening on the fixture dev server (next dev, CARDS_UI_FIXTURE=1, port 3331), scenario by scenario, at 390x844 and 1440x900,
// reduced motion for the still frames, axe on the summary. Run from apps/quiz: KC_BASE_URL=http://localhost:3331 node e2e/o1/CARDS/upgrade-1/lane-B/v7-shots.mjs <outdir>
// axe-core is resolved the way e2e/ux-v1/helpers/a11y.ts does (eslint-config-next -> eslint-plugin-jsx-a11y -> axe-core): no dependency added.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { chromium } from '@playwright/test';

const BASE = process.env.KC_BASE_URL || 'http://localhost:3331';
const OUT = process.argv[2] || 'shots';
fs.mkdirSync(OUT, { recursive: true });
const axePath = () => {
  try {
    const cfg = fs.realpathSync(path.join(process.cwd(), 'node_modules/eslint-config-next'));
    const plugin = createRequire(path.join(cfg, 'index.js')).resolve('eslint-plugin-jsx-a11y');
    return createRequire(plugin).resolve('axe-core');
  } catch { return null; }
};
const AXE = axePath();
const results = [];
const note = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(ok ? 'PASS' : 'FAIL', name, detail); };
const FLAGS = 'v7,auto,invites,rhythm';
const SCEN = [
  ['one', `/kpopcards/open/all?kcflags=${FLAGS}`],
  ['five', `/kpopcards/open/all?packs=5&kcflags=${FLAGS}`],
  ['copies', `/kpopcards/open/all?kcflags=${FLAGS}&kcup=copies`],
  ['wished', `/kpopcards/open/all?kcflags=${FLAGS}&kcup=wished`],
  ['fa99', `/kpopcards/open/all?kcflags=${FLAGS}&kcup=fa99`],
];
const only = process.env.KC_ONLY ? process.env.KC_ONLY.split(',') : null;
const browser = await chromium.launch(process.env.KC_CHROMIUM ? { executablePath: process.env.KC_CHROMIUM } : {});
for (const [w, h] of [[390, 844], [1440, 900]]) {
  for (const [name, url] of SCEN) {
    if (only && !only.includes(name)) continue;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: 'reduce', locale: 'en-GB' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('response', (r) => { if (r.status() >= 400 && !r.url().includes('/_next/static/chunks/')) errors.push(r.status() + ' ' + r.url().replace(BASE, '')); });
    await page.goto(BASE + url, { waitUntil: 'domcontentloaded' });
    const ok = await page.waitForSelector('.kcu-v7', { timeout: 20000 }).then(() => true).catch(() => false);
    note(`${name} ${w}: the v7 opening mounts`, ok);
    if (!ok) { await page.screenshot({ path: path.join(OUT, `${name}-${w}-nomount.png`) }); await ctx.close(); continue; }
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(OUT, `${name}-${w}-1-stage.png`) });
    note(`${name} ${w}: no URL path and no "Something shines" on screen`, !(await page.evaluate(() => /kpopcards\/open|Something shines/.test(document.querySelector('.kcu-v7').innerText))));
    // tear: a tap on the pack (reduced motion: fade), then tap through the cards
    if (name === 'five') { await page.mouse.click(w / 2, h / 2); } else { await page.locator('.v7-packzone').first().focus(); await page.keyboard.press('Enter'); }
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(OUT, `${name}-${w}-2-card1.png`) });
    let wishToast = '';
    if (name === 'wished') note(`wished ${w}: the Wished! ribbon is on exactly one card of the pile`, (await page.locator('.v7-pile .v7-ribbon').count()) === 1);
    if (name !== 'five') {
      for (let i = 0; i < 5; i++) {
        await page.waitForTimeout(700);
        if (name === 'wished') { const t = await page.locator('.v7-toast').first().textContent(); if (/Wishlist card/.test(t || '')) wishToast = t; }
        const pile = page.locator('.v7-pile').first();
        if (await pile.count()) { await pile.focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(250); await page.keyboard.press('Enter'); }
        if (i === 1) await page.screenshot({ path: path.join(OUT, `${name}-${w}-3-card${i + 2}.png`) });
      }
    }
    if (name === 'wished') note(`wished ${w}: the toast says the card is off the list`, /Wishlist card: .*\. Off your list\./.test(wishToast), wishToast);
    await page.waitForSelector('.v7-sum-text', { timeout: 15000 }).then(() => note(`${name} ${w}: reaches the summary`, true)).catch(() => note(`${name} ${w}: reaches the summary`, false));
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(OUT, `${name}-${w}-4-summary.png`) });
    const txt = await page.evaluate(() => document.querySelector('.v7-sum-text')?.innerText ?? '');
    console.log('  summary:', txt.replace(/\n+/g, ' | ').slice(0, 220));
    if (AXE) {
      await page.addScriptTag({ path: AXE });
      const v = await page.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}/${x.impact} x${x.nodes.length}`));
      note(`${name} ${w}: axe no serious or critical`, v.length === 0, v.join('; '));
    }
    note(`${name} ${w}: no page error`, errors.length === 0, errors.slice(0, 3).join(' || ').slice(0, 300));
    await ctx.close();
  }
}
await browser.close();
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 1));
process.exitCode = results.some((r) => !r.ok) ? 1 : 0;
