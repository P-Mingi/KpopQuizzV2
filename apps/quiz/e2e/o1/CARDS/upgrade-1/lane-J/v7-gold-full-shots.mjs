// CARDS-UPGRADE-1 lane J (review fix R1-3): captures of the v7 opening for a Gold reveal, a Full Art reveal (the fa99 scenario) and the two summaries with their share button
// (invites on), at 390x844 and 1440x900, reduced motion, axe on the summaries. Lane B's v7-shots.mjs has no Gold scenario, so this is a script of its own (B's is untouched).
// Server (from apps/quiz, the hub build and the fixture on, nothing else):
//   ../../scripts/o1/env.sh offline -- env NEXT_PUBLIC_SITE_ID=hub NET_CARDS=1 CARDS_UI_FIXTURE=1 CARDS_UI_FIXTURE_UPGRADE=1 NEXT_PUBLIC_CARDS_UI_FIXTURE_UPGRADE=1 node_modules/.bin/next dev -p 3336
// Run: KC_BASE_URL=http://localhost:3336 KC_CHROMIUM=<headless shell> node e2e/o1/CARDS/upgrade-1/lane-J/v7-gold-full-shots.mjs <outdir>
// Gold: ?kcpack=C:n,U:n,R:n,SR:n,UR:n (the mock's own pattern parameter, the fifth card is a Gold). Full Art: ?kcup=fa99 (the guarantee fires in the next pack).
// axe-core is resolved the way e2e/ux-v1/helpers/a11y.ts does (eslint-config-next -> eslint-plugin-jsx-a11y -> axe-core): no dependency added. The Next dev overlay is out of the audit.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { chromium } from '@playwright/test';

const BASE = process.env.KC_BASE_URL || 'http://localhost:3336';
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
const FLAGS = 'v7,invites';
const SCEN = [
  ['gold', `/kpopcards/open/all?kcflags=${FLAGS}&kcpack=C:n,U:n,R:n,SR:n,UR:n`, 'Gold'],
  ['fullart', `/kpopcards/open/all?kcflags=${FLAGS}&kcup=fa99`, 'Full Art'],
];
const only = process.env.KC_ONLY ? process.env.KC_ONLY.split(',') : null;
const browser = await chromium.launch(process.env.KC_CHROMIUM ? { executablePath: process.env.KC_CHROMIUM } : {});
for (const [w, h] of [[390, 844], [1440, 900]]) {
  for (const [name, url, best] of SCEN) {
    if (only && !only.includes(name)) continue;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: 'reduce', locale: 'en-GB' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('response', (r) => { if (r.status() >= 400 && !r.url().includes('/_next/static/chunks/')) errors.push(r.status() + ' ' + r.url().replace(BASE, '')); });
    await page.goto(BASE + url, { waitUntil: 'domcontentloaded' });
    const ok = await page.waitForSelector('.kcu-v7', { timeout: 30000 }).then(() => true).catch(() => false);
    note(`${name} ${w}: the v7 opening mounts`, ok);
    if (!ok) { await page.screenshot({ path: path.join(OUT, `${name}-${w}-nomount.png`) }); await ctx.close(); continue; }
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(OUT, `${name}-${w}-1-stage.png`) });
    await page.locator('.v7-packzone').first().focus(); await page.keyboard.press('Enter');
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(OUT, `${name}-${w}-2-card1.png`) });
    let shotBest = false;
    for (let i = 0; i < 5; i++) {
      await page.waitForTimeout(700);
      if (await page.locator('.v7-sum-text').count()) break; // the summary is up: another Enter would press its Done
      // the reveal of the best card: the fifth card (Gold or Full Art) is on the pile when four are gone
      if (i === 3 && !shotBest) { await page.screenshot({ path: path.join(OUT, `${name}-${w}-3-best-reveal.png`) }); shotBest = true; }
      const pile = page.locator('.v7-pile').first();
      // The summary takes the focus on its Done button: the second Enter goes only while the summary is not up (final gates, ORCH: a race at 1440).
      if (await pile.count()) { await pile.focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(250); if (!(await page.locator('.v7-sum-text').count())) await page.keyboard.press('Enter'); }
    }
    await page.waitForSelector('.v7-sum-text', { timeout: 20000 }).then(() => note(`${name} ${w}: reaches the summary`, true)).catch(() => note(`${name} ${w}: reaches the summary`, false));
    await page.waitForFunction(() => (document.querySelector('.v7-sum-text')?.innerText ?? '').trim().length > 0 && /Share /.test(document.querySelector('.kcu-v7')?.innerText ?? ''), null, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(OUT, `${name}-${w}-4-summary.png`) });
    const txt = await page.evaluate(() => document.querySelector('.v7-sum-text')?.innerText ?? '');
    console.log('  summary:', txt.replace(/\n+/g, ' | ').slice(0, 220));
    note(`${name} ${w}: the summary names the best card, ${best}`, new RegExp(`Best:\\s*\\|?\\s*${best}`).test(txt.replace(/\n+/g, ' | ')) || txt.includes(best), txt.replace(/\n+/g, ' | ').slice(0, 120));
    const shareLabel = await page.evaluate(() => [...document.querySelectorAll('.kcu-v7 button, .kcu-v7 a')].map((b) => b.textContent.trim()).find((t) => /^Share /.test(t)) ?? '');
    note(`${name} ${w}: the share button is on the summary`, shareLabel === `Share ${best}`, shareLabel);
    if (AXE) {
      await page.addScriptTag({ path: AXE });
      const run = (ctxArg) => page.evaluate(async (c) => (await window.axe.run(c, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}/${x.impact} x${x.nodes.length}: ${x.nodes.slice(0, 2).map((nd) => nd.target.join(' ')).join(' ; ')}`), ctxArg);
      // The opening itself (the lane's markup), then the whole document without the Next dev overlay as information: the site footer under the full-screen opening is not the lane's.
      const v = await run({ include: [['.kcu-v7']] });
      note(`${name} ${w}: axe on the opening, no serious or critical`, v.length === 0, v.join(' | '));
      const vAll = await run({ include: [['body']], exclude: [['nextjs-portal']] });
      console.log(`  info ${name} ${w}: axe on the whole page (site footer included): ${vAll.length ? vAll.join(' | ') : 'none'}`);
      results.push({ name: `${name} ${w}: info, axe on the whole page`, ok: true, detail: vAll.join(' | ') });
    }
    // The nav's Sign in island of the site layout (TopNavProfile) can hydrate differently on a dev server whose auth route is offline: it is outside the opening, so it is told apart.
    const nav = errors.filter((e) => /TopNavProfile|Hydration failed/.test(e));
    const other = errors.filter((e) => !nav.includes(e));
    note(`${name} ${w}: no page error from the opening`, other.length === 0, other.slice(0, 3).join(' || ').slice(0, 300));
    if (nav.length) console.log(`  info ${name} ${w}: ${nav.length} dev hydration warning(s) of the site nav (not the opening)`);
    await ctx.close();
  }
}
await browser.close();
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 1));
process.exitCode = results.some((r) => !r.ok) ? 1 : 0;
