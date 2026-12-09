// CARDS-UPGRADE-1 lane I: captures at 390 and 1280, reduced motion, with axe (no serious or critical violation from the lane's markup).
//  1. The quiz shelf on the collection page, live, against the fixture dev server (port 3335, ?kcflags=types&kcstate=example, the shelf's own route answered by Playwright with invented cards).
//     Start from the worktree root:  scripts/o1/env.sh offline -- env CARDS_UI_FIXTURE=1 CARDS_UI_FIXTURE_PANO=1 npm --prefix apps/quiz exec -- next dev -p 3335   (then stop it, rm -rf apps/quiz/.next)
//  2. The binder with variant cards, a static page of the real BinderView (the fixture catalog has no variant card): copy render-proof.src.txt as the vitest file it names, write the HTML.
// From apps/quiz:  KC_BASE_URL=http://localhost:3335 node e2e/o1/CARDS/upgrade-1/lane-I/lane-i-shots.mjs <outdir> <binder.html>
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { chromium } from '@playwright/test';

const BASE = process.env.KC_BASE_URL || 'http://localhost:3335';
const [OUT, BINDER] = process.argv.slice(2);
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const note = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(ok ? 'PASS' : 'FAIL', name, detail); };
const cfg = fs.realpathSync(path.join(process.cwd(), 'node_modules/eslint-config-next'));
const AXE = createRequire(createRequire(path.join(cfg, 'index.js')).resolve('eslint-plugin-jsx-a11y')).resolve('axe-core');
const axe = async (page, name, scope) => {
  if (!(await page.evaluate(() => !!window.axe))) await page.addScriptTag({ path: AXE });
  const v = await page.evaluate(async (sel) => {
    const r = await window.axe.run(sel ? document.querySelector(sel) : document, { resultTypes: ['violations'] });
    return r.violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}/${x.impact} x${x.nodes.length} ${x.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(' | ')}`);
  }, scope ?? null);
  note(`axe ${name}: no serious or critical violation`, v.length === 0, v.join('; '));
};
const em = /[\u2014\u2013\u2026]/;
const QUIZ = [
  { n: 9001, entity: 'group:Qtest-1', name: 'Invented Group', question: 'Which season is the title of the first invented album?', unlocked: false, triesLeft: 3 },
  { n: 9002, entity: 'group:Qtest-2', name: 'Sample Crew', question: 'In which year did the made-up crew first stand on a stage?', unlocked: false, triesLeft: 1 },
];

const browser = await chromium.launch(process.env.KC_CHROMIUM ? { executablePath: process.env.KC_CHROMIUM } : {});
for (const [w, h] of [[390, 844], [1280, 860]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: 'reduce', timezoneId: 'America/Los_Angeles', locale: 'en-GB' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.route('**/api/cards/types/quiz', (r) => (r.request().method() === 'GET' ? r.fulfill({ json: { cards: QUIZ } }) : r.fulfill({ status: 200, json: { owned: false, triesLeft: 2 } })));
  // 1. shelf, flag on
  await page.goto(`${BASE}/kpopcards/collection?kcstate=example&kcflags=types`, { waitUntil: 'domcontentloaded', timeout: 180_000 });
  await page.waitForSelector('.kcu-types-ui', { timeout: 90_000 }).catch(() => {});
  await page.waitForTimeout(800);
  note(`shelf ${w}: mounted with the flag on`, (await page.locator('.kcu-types-ui .kcu-q').count()) === 2);
  note(`shelf ${w}: no horizontal scroll`, !(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)));
  note(`shelf ${w}: no em dash, en dash or ellipsis`, !em.test(await page.locator('.kcu-types-ui').innerText()));
  await axe(page, `shelf ${w}`, '.kcu-types-ui');
  await page.locator('.kcu-types-ui').scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(OUT, `shelf-${w}.png`), fullPage: true });
  // wrong answer counts a try (the route is answered by the capture)
  await page.locator('.kcu-q input').first().fill('Nothing');
  await page.locator('.kcu-q button[type=submit]').first().click();
  await page.waitForTimeout(500);
  note(`shelf ${w}: a wrong answer says the tries left`, /2 tries left today/.test(await page.locator('.kcu-q-msg').first().innerText()));
  // flag off: no shelf
  await page.goto(`${BASE}/kpopcards/collection?kcstate=example&kcflags=`, { waitUntil: 'domcontentloaded', timeout: 180_000 });
  await page.waitForSelector('.wallet .pill', { timeout: 90_000 }).catch(() => {});
  await page.waitForTimeout(800);
  note(`shelf ${w}: absent with the flag off`, (await page.locator('.kcu-types-ui').count()) === 0);
  // 2. binder with variant cards (static page)
  await page.goto('file://' + path.resolve(BINDER));
  note(`binder ${w}: variant labels in the pocket foot`, (await page.locator('.chip-var').count()) === 2, (await page.locator('.chip-var').allInnerTexts()).join(','));
  note(`binder ${w}: no horizontal scroll`, !(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)));
  note(`binder ${w}: no em dash, en dash or ellipsis`, !em.test(await page.locator('body').innerText()));
  await axe(page, `binder variant ${w}`, '.pw-foot');
  await page.screenshot({ path: path.join(OUT, `binder-variant-${w}.png`), fullPage: true });
  note(`page ${w}: no script error`, errors.length === 0, errors.join('; '));
  await ctx.close();
}
await browser.close();
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 1));
process.exit(results.some((r) => !r.ok) ? 1 : 0);
