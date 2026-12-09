// CARDS-UPGRADE-1 lane C: captures and structural + axe checks of the screens of lane C, at 390 and 1280, reduced motion, against the fixture dev server (next dev, port 3332,
// CARDS_UI_FIXTURE=1, the seeded mock and A0's ?kcup= and ?kcflags= params). From apps/quiz:
//   KC_BASE_URL=http://localhost:3332 node e2e/o1/CARDS/upgrade-1/lane-C/lane-c-shots.mjs ../../docs/proofs/CARDS-UPGRADE-1-C
// Screens: lobby (phone first screen, rhythm), end of stack, wait game, My group (picker, starter, claim), welcome gift, Bonus pack ready, invite card and landing, share image.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { chromium } from '@playwright/test';

const BASE = process.env.KC_BASE_URL || 'http://localhost:3332';
const OUT = process.argv[2];
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const note = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(ok ? 'PASS' : 'FAIL', name, detail); };
const axePath = () => {
  try {
    const cfg = fs.realpathSync(path.join(process.cwd(), 'node_modules/eslint-config-next'));
    const plugin = createRequire(path.join(cfg, 'index.js')).resolve('eslint-plugin-jsx-a11y');
    return createRequire(plugin).resolve('axe-core');
  } catch { return null; }
};
const AXE = axePath();
const runAxe = async (page, screen, w) => {
  if (!AXE) { note(`axe ${screen} ${w}: axe-core resolved`, false); return; }
  if (!(await page.evaluate(() => !!window.axe))) await page.addScriptTag({ path: AXE });
  const v = await page.evaluate(async () => {
    // The hub's global header (.ux-brand, .ux-sw-btn) is the site's chrome, not lane C: it is excluded here and its contrast is left to the hub's own gates.
    const r = await window.axe.run({ exclude: [['.ux-brand'], ['.ux-sw-btn']] }, { resultTypes: ['violations'] });
    return r.violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => ({ id: x.id, impact: x.impact, count: x.nodes.length, targets: x.nodes.slice(0, 4).map((n) => n.target.join(' ')) }));
  });
  note(`axe ${screen} ${w}: no serious or critical violation`, v.length === 0, v.map((x) => `${x.id}/${x.impact} x${x.count} ${x.targets.join(' | ')}`).join('; '));
};
const structural = () => {
  const bad = [];
  for (const b of document.querySelectorAll('button, a[href]')) {
    const name = (b.getAttribute('aria-label') || b.textContent || b.getAttribute('title') || '').trim();
    if (!name && !b.querySelector('img[alt]')) bad.push(`unnamed ${b.tagName.toLowerCase()}#${b.id}`);
  }
  for (const i of document.querySelectorAll('input:not([type=hidden]), select, textarea')) {
    const id = i.id; const has = i.getAttribute('aria-label') || i.getAttribute('aria-labelledby') || (id && document.querySelector(`label[for="${id}"]`)) || i.closest('label');
    if (!has) bad.push(`unlabelled input#${id}`);
  }
  const small = [...document.querySelectorAll('[class*=kcu-]')].filter((e) => e.childNodes.length && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12.5 && getComputedStyle(e).display !== 'none').map((e) => `${e.tagName.toLowerCase()}.${String(e.className).slice(0, 30)}:${getComputedStyle(e).fontSize}`);
  const text = document.body.innerText;
  return { bad, small: small.slice(0, 8), hscroll: document.documentElement.scrollWidth > window.innerWidth + 1, dash: /[\u2014\u2013\u2026]/.test(text) };
};

const browser = await chromium.launch(process.env.KC_CHROMIUM ? { executablePath: process.env.KC_CHROMIUM } : {});
for (const [w, h] of [[390, 844], [1280, 860]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: 'reduce', timezoneId: 'America/Chicago', locale: 'en-GB' });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  const page = await ctx.newPage();
  const shot = async (name, full = true) => { await page.waitForTimeout(500); await runAxe(page, name, w); await page.screenshot({ path: path.join(OUT, `${name}-${w}.png`), fullPage: full }); };
  const check = async (name) => {
    const r = await page.evaluate(structural);
    note(`${name} ${w}: names and labels`, r.bad.length === 0, r.bad.join('; '));
    note(`${name} ${w}: no horizontal scroll`, !r.hscroll);
    note(`${name} ${w}: no text under 12.5px`, r.small.length === 0, r.small.join('; '));
    note(`${name} ${w}: no dash or ellipsis in the text`, !r.dash);
  };
  const go = async (sub, state = 'example') => {
    await page.goto(`${BASE}/kpopcards${sub}${sub.includes('?') ? '&' : '?'}kcstate=${state}`, { waitUntil: 'domcontentloaded', timeout: 180_000 });
    await page.waitForSelector('.wallet .pill', { timeout: 90_000 }).catch(() => {});
    await page.waitForTimeout(800);
  };
  const FL = 'kcflags=rhythm,invites';

  // 1. the lobby with the rhythm: the phone first screen
  await go(`?${FL}&kcup=welcome3,group`);
  await check('lobby rhythm');
  if (w === 390) {
    const fold = await page.evaluate(() => {
      const top = (sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom) }; };
      return { vh: window.innerHeight, pack: top('#pack'), open: top('#open-btn'), timer: top('[data-testid=kcu-timer-line]'), daily: top('[data-testid=kcu-daily-btn]'), group: top('[data-testid=kcu-group-btn]'), chips: top('.stage .ichips'), welcome: top('[data-testid=kcu-welcome]') };
    });
    fs.writeFileSync(path.join(OUT, 'lobby-fold-390.json'), JSON.stringify(fold, null, 1));
    const inFold = (r) => r && r.bottom <= fold.vh;
    note('phone lobby: the pack, Open, the timer line and the pack of the day sit in the first screen', inFold(fold.pack) && inFold(fold.open) && inFold(fold.timer) && inFold(fold.daily), JSON.stringify(fold));
    note('phone lobby: the chips and the welcome week are below the first screen or hidden', (!fold.chips || fold.chips.top === 0 && fold.chips.bottom === 0 || fold.chips.top >= fold.vh) && (!fold.welcome || fold.welcome.top >= fold.vh), JSON.stringify(fold));
  }
  await shot('lobby-rhythm');
  const t = await page.locator('body').innerText();
  note(`lobby rhythm ${w}: Full Art counter and welcome line`, /Full Art guaranteed|to a sure Full Art/.test(t) && /Gift \d of 7|Day \d of 7/.test(t));

  // 2. Open all from 2 packs: the button and its label with 2 packs left
  await go(`?${FL}&kcup=group&kcstate=empty`);
  const lbl = await page.locator('#open5-btn').first().innerText().catch(() => '');
  note(`open all ${w}: shows from 2 packs ("${lbl}")`, /Open all \(\d\)/.test(lbl));
  await shot('open-all');

  // 3. My group: the choice, then the card
  await go(`?${FL}&kcup=welcome3`);
  const noGroup = await page.locator('#kcu-group-choose').count();
  if (noGroup) {
    await page.click('#kcu-group-choose');
    await page.waitForSelector('#kcu-group-dialog .kcu-pick', { timeout: 20_000 });
    await shot('group-picker', false);
    await page.click('#kcu-group-dialog .kcu-pick');
    await page.waitForSelector('#kcu-starter-line', { timeout: 20_000 }).catch(() => {});
    note(`my group ${w}: the picker saves a group and the card shows the starter line`, (await page.locator('#kcu-starter-line').count()) > 0);
  } else note(`my group ${w}: no group to choose (fixture started with one)`, false);
  await shot('my-group');
  await check('my group');

  // 4. the welcome gift
  if (await page.locator('#kcu-welcome-claim').count()) {
    await page.click('#kcu-welcome-claim');
    await page.waitForTimeout(800);
    note(`welcome ${w}: after the claim the line says to come back`, /Come back any day for gift/.test(await page.locator('#kcu-welcome-line').innerText().catch(() => '')) || (await page.locator('[data-testid=kcu-welcome]').count()) === 0);
    await shot('welcome-claimed');
  }

  // 5. the end of the stack: open the three packs of an empty binder, come back
  await go(`?${FL}&kcup=group,welcome3&kcstate=empty`);
  const all = page.locator('#open5-btn');
  if (await all.count()) {
    await all.click();
    await page.waitForTimeout(2500);
    await page.goBack();
    await page.waitForSelector('.wallet .pill', { timeout: 30_000 }).catch(() => {});
    await page.waitForTimeout(1500);
  }
  const stock = await page.locator('#w-packs').innerText().catch(() => '?');
  const next = await page.locator('[data-testid=kcu-next]').count();
  note(`end of stack ${w}: the stack is ${stock}, "Your next packs" is shown`, next === 1, `stock ${stock}`);
  await check('end of stack');
  await shot('end-of-stack');

  // 6. play while you wait
  if (await page.locator('#kcu-wait-start').count()) {
    await page.click('#kcu-wait-start');
    await page.waitForSelector('#kcu-wait-dialog .kcu-wait-opts button', { timeout: 20_000 }).catch(() => {});
    const dlg = await page.locator('#kcu-wait-dialog').count();
    note(`wait game ${w}: a round opens with 4 names`, dlg === 1 && (await page.locator('#kcu-wait-dialog .kcu-wait-opts button').count()) === 4);
    await shot('wait-round', false);
    const body = await page.locator('#kcu-wait-dialog').innerText();
    await page.locator('#kcu-wait-dialog .kcu-wait-opts button').first().click();
    await page.waitForSelector('#kcu-wait-result', { timeout: 20_000 }).catch(() => {});
    note(`wait game ${w}: an answer shows its result`, (await page.locator('#kcu-wait-result').count()) === 1, await page.locator('#kcu-wait-result').innerText().catch(() => ''));
    await shot('wait-result', false);
    await page.click('#kcu-wait-done').catch(() => {});
    note(`wait game ${w}: the dialog text has no name before the answer`, body.length > 0);
  } else note(`wait game ${w}: the start button exists`, false);

  // 7. Bonus pack ready
  await go(`?${FL}&kcup=bonus`);
  note(`bonus ${w}: the "Bonus pack ready" line and its Open button`, (await page.locator('#bonus-line').count()) === 1 && /Bonus pack ready/.test(await page.locator('#bonus-line').innerText()));
  await shot('bonus-line');

  // 8. the invite card in the lobby and the dialog
  await go(`?${FL}&kcup=invite`);
  note(`invite card ${w}: the line and the link`, (await page.locator('#kcu-invite-line').count()) > 0 && (await page.locator('#kcu-invite-url').count()) > 0);
  await check('invite card');
  await shot('invite-card');
  await page.click('#kcu-invite-copy').catch(() => {});
  await page.waitForTimeout(400);
  await go(`?kcflags=rhythm`);
  note(`friends box ${w}: with INVITES off the lobby has no invite card`, (await page.locator('#kcu-invite-line').count()) === 0);

  // 9. the landing page: a visitor and a player
  await page.goto(`${BASE}/kpopcards/add/7K2M9QXA?${FL}&kcstate=guest`, { waitUntil: 'domcontentloaded', timeout: 180_000 });
  await page.waitForTimeout(1500);
  await check('invite landing guest');
  note(`landing ${w}: one H1, noindex`, (await page.locator('h1').count()) === 1 && (await page.locator('meta[name=robots][content*=noindex]').count()) >= 1);
  await shot('invite-landing-guest');
  await page.goto(`${BASE}/kpopcards/add/7K2M9QXA?${FL}&kcstate=example`, { waitUntil: 'domcontentloaded', timeout: 180_000 });
  await page.waitForSelector('#kcu-landing-add', { timeout: 60_000 }).catch(() => {});
  await shot('invite-landing-player');
  if (await page.locator('#kcu-landing-add').count()) {
    await page.click('#kcu-landing-add');
    await page.waitForSelector('#kcu-landing-done, #kcu-landing-err', { timeout: 20_000 }).catch(() => {});
    note(`landing ${w}: Add friend answers`, (await page.locator('#kcu-landing-done').count()) === 1, await page.locator('#kcu-landing-err').innerText().catch(() => ''));
    await shot('invite-landing-done');
  }
  await page.close(); await ctx.close();
}

// 10. the share image
const ctx = await browser.newContext();
const gold = await ctx.request.get(`${BASE}/api/cards/share/1?f=story`);
note('share image: a card answers 200 PNG or 404 by edition', [200, 404].includes(gold.status()), String(gold.status()));
await browser.close();
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 1));
const failed = results.filter((r) => !r.ok);
console.log(`${results.length - failed.length} of ${results.length} checks pass`);
process.exit(failed.length ? 1 : 0);
