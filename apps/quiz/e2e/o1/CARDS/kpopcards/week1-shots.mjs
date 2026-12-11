// CARDS-WEEK1: captures and structural accessibility checks of the screens the lot touched, at 390 and 1280, reduced motion, against the fixture dev server
// (next dev with CARDS_UI_FIXTURE=1, the seeded mock). Run from apps/quiz: KC_BASE_URL=http://localhost:3320 node e2e/o1/CARDS/kpopcards/week1-shots.mjs <outdir>
// axe-core is resolved the way e2e/ux-v1/helpers/a11y.ts runAxe does (eslint-config-next -> eslint-plugin-jsx-a11y -> axe-core, no dependency added) and run on every
// screen; serious and critical violations are recorded per screen. The structural checks below are kept next to it.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { chromium } from '@playwright/test';

const BASE = process.env.KC_BASE_URL || 'http://localhost:3320';
const OUT = process.argv[2];
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const axeResults = [];
const axePath = () => {
  try {
    const cfg = fs.realpathSync(path.join(process.cwd(), 'node_modules/eslint-config-next'));
    const plugin = createRequire(path.join(cfg, 'index.js')).resolve('eslint-plugin-jsx-a11y');
    return createRequire(plugin).resolve('axe-core');
  } catch { return null; }
};
const AXE = axePath();
/** Serious and critical axe violations of the page as it is now: id, impact, node count and the first targets. */
const runAxe = async (page, screen, w) => {
  if (!AXE) { note(`axe ${screen} ${w}: axe-core resolved`, false); return; }
  if (!(await page.evaluate(() => !!window.axe))) await page.addScriptTag({ path: AXE });
  const v = await page.evaluate(async () => {
    const r = await window.axe.run(document, { resultTypes: ['violations'] });
    return r.violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => ({ id: x.id, impact: x.impact, count: x.nodes.length, targets: x.nodes.slice(0, 4).map((n) => n.target.join(' ')) }));
  });
  axeResults.push({ screen, width: w, violations: v });
  note(`axe ${screen} ${w}: no serious or critical violation`, v.length === 0, v.map((x) => `${x.id}/${x.impact} x${x.count} ${x.targets.join(' | ')}`).join('; '));
};
const note = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(ok === null ? 'SKIP' : ok ? 'PASS' : 'FAIL', name, detail); };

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
  for (const im of document.querySelectorAll('img:not([alt])')) bad.push('img without alt');
  for (const t of document.querySelectorAll('table')) if (!t.querySelector('th')) bad.push('table without th');
  const small = [...document.querySelectorAll('.bvc *')].filter((e) => e.childNodes.length && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12.5 && getComputedStyle(e).display !== 'none').map((e) => `${e.tagName.toLowerCase()}.${String(e.className).slice(0, 30)}:${getComputedStyle(e).fontSize}`);
  return { bad, small: small.slice(0, 8), hscroll: document.documentElement.scrollWidth > window.innerWidth + 1 };
};

const browser = await chromium.launch(process.env.KC_CHROMIUM ? { executablePath: process.env.KC_CHROMIUM } : {});
for (const [w, h] of [[390, 844], [1280, 860]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: 'reduce', timezoneId: 'America/Los_Angeles', locale: 'en-GB' });
  const page = await ctx.newPage();
  const shot = async (name) => { await page.waitForTimeout(500); await runAxe(page, name, w); await page.screenshot({ path: path.join(OUT, `${name}-${w}.png`), fullPage: true }); };
  const check = async (name, extra) => {
    const r = await page.evaluate(structural);
    note(`${name} ${w}: names, labels, alt, th`, r.bad.length === 0, r.bad.join('; '));
    note(`${name} ${w}: no horizontal scroll`, !r.hscroll);
    note(`${name} ${w}: no text under 12.5px`, r.small.length === 0, r.small.join('; '));
    if (extra) await extra();
  };
  const go = async (sub, state = 'example') => {
    await page.goto(`${BASE}/kpopcards${sub}${sub.includes('?') ? '&' : '?'}kcstate=${state}`, { waitUntil: 'domcontentloaded', timeout: 180_000 });
    if (state !== 'guest') await page.waitForSelector('.wallet .pill', { timeout: 90_000 }).catch(() => {});
    else await page.waitForTimeout(1500);
  };

  await go('', 'guest');
  await check('guest lobby', async () => {
    const t = await page.locator('body').innerText();
    note(`guest lobby ${w}: demo button text`, t.includes('Open a free pack, no account needed'));
    // the main button and Open all must not be clipped: the label fits its button and both sit inside the viewport
    const box = await page.evaluate(() => {
      const f = (id) => { const e = document.getElementById(id); if (!e) return null; const r = e.getBoundingClientRect(); return { sw: e.scrollWidth, cw: e.clientWidth, l: r.left, r: r.right, w: window.innerWidth }; };
      return { main: f('open-btn'), all: f('open5-btn'), label: document.getElementById('open-label')?.getBoundingClientRect() ? (() => { const r = document.getElementById('open-label').getBoundingClientRect(); const b = document.getElementById('open-btn').getBoundingClientRect(); return { l: r.left - b.left, r: b.right - r.right }; })() : null };
    });
    for (const k of ['main', 'all']) {
      const x = box[k];
      note(`guest lobby ${w}: ${k} button not clipped`, !!x && x.sw <= x.cw + 1 && x.l >= 0 && x.r <= x.w + 0.5, JSON.stringify(x));
    }
    note(`guest lobby ${w}: main label inside its button`, !!box.label && box.label.l >= -0.5 && box.label.r >= -0.5, JSON.stringify(box.label));
    note(`guest lobby ${w}: age line`, t.includes('KpopCards is for players aged 15 and up.'));
    note(`guest lobby ${w}: no banned words`, !/Paris time|passport|Something shines|timer packs today/i.test(t));
  });
  await shot('guest-lobby');

  await go('');
  await page.evaluate(() => window.__kcMock && window.__kcMock.addDleWin());
  await page.goto(`${BASE}/kpopcards?kcstate=example`, { waitUntil: 'domcontentloaded' }).catch(() => {});
  await go('');
  const hasBonus = await page.locator('#bonus-line').count();
  note(`lobby ${w}: bonus line NOT CAPTURED (the in-memory mock resets on reload; proven by week1-ui.test.ts)`, hasBonus === 0 ? null : true, `bonus-line count ${hasBonus}`);
  await check('lobby', async () => {
    const t = await page.locator('body').innerText();
    note(`lobby ${w}: local time sentence`, /Full again at \d\d:\d\d, your time\./.test(t) || /every \d+ minutes/.test(t), t.match(/A free pack every[^.]*\.[^.]*\./)?.[0] ?? '');
    note(`lobby ${w}: no Paris time, no timer counter`, !/Paris time|timer packs today/i.test(t));
  });
  await shot('lobby');

  for (const [sub, name] of [['/missions', 'missions'], ['/help', 'help'], ['/odds', 'odds'], ['/ranking', 'ranking']]) {
    await go(sub);
    await check(name, async () => {
      const t = await page.locator('body').innerText();
      note(`${name} ${w}: no banned words`, !/Paris time|passport/i.test(t));
      if (name === 'missions') note(`missions ${w}: reset line in local time`, /starts over (on \w+ at \d\d:\d\d, your time|every Monday)/.test(t), t.match(/The list starts over[^.]*/)?.[0] ?? '');
    });
    await shot(name);
  }

  // the opening summary: "Done", the Sound chip, no "Something shines"
  await go('/open/all');
  await page.waitForTimeout(1500);
  const chip = await page.locator('#sound-chip').count();
  note(`opening ${w}: Sound on chip present`, chip === 1, `count ${chip}`);
  const hint = (await page.locator('body').innerText());
  note(`opening ${w}: no Something shines`, !/Something shines/.test(hint));
  await shot('opening');
  const skip = page.locator('#ov-skip');
  if (await skip.count()) { await skip.click().catch(() => {}); await page.waitForTimeout(1500); }
  const done = await page.locator('#ov-add').first().innerText().catch(() => '');
  note(`opening summary ${w}: button reads Done`, done.trim() === 'Done', done);
  await shot('opening-summary');

  // the summary of a first pack for a new player: "New to you: meet {name}" links to the idol page
  await go('/open/all', 'empty');
  await page.waitForTimeout(1200);
  const sk = page.locator('#ov-skip');
  if (await sk.count()) { await sk.click().catch(() => {}); await page.waitForTimeout(1500); }
  const meet = page.locator('#meet-idol a');
  const mc = await meet.count();
  const mh = mc ? await meet.first().getAttribute('href') : null;
  note(`opening summary ${w}: New to you link`, mc > 0 && /^\/kpopcards\/idol\/[a-z0-9-]+$/.test(mh ?? ''), `${mc} ${mh} ${mc ? await meet.first().innerText() : ''}`);
  await shot('opening-summary-meet');

  // the idol page as a guest
  await go('/idol/jisoo', 'guest');
  const body = await page.locator('body').innerText();
  note(`idol page guest ${w}: facts and the quiz button are visible`, /Take the quiz/.test(body), body.slice(0, 120).replace(/\n/g, ' | '));
  await check('idol guest');
  await shot('idol-guest');

  // the friends panel: Tab loop, Escape, focus back
  await go('/ranking');
  const opener = page.locator('#friends-open');
  if (await opener.count()) {
    await opener.focus(); await opener.press('Enter');
    await page.waitForSelector('#friends-dt', { timeout: 10_000 }).catch(() => {});
    await shot('friends-panel');
    let stays = true;
    for (let i = 0; i < 14; i++) { await page.keyboard.press('Tab'); stays = stays && await page.evaluate(() => !!document.activeElement?.closest('#friends-dt')); }
    note(`friends panel ${w}: Tab stays inside`, stays);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    note(`friends panel ${w}: Escape closes`, (await page.locator('#friends-dt').count()) === 0);
    note(`friends panel ${w}: focus back on the opener`, await page.evaluate(() => document.activeElement?.id === 'friends-open'));
  } else note(`friends panel ${w}: opener found`, false);
  await ctx.close();
}
await browser.close();
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 1));
fs.writeFileSync(path.join(OUT, 'axe.json'), JSON.stringify(axeResults, null, 1));
console.log(`${results.filter((r) => r.ok).length} pass, ${results.filter((r) => r.ok === false).length} fail, ${results.filter((r) => r.ok === null).length} not captured`);
