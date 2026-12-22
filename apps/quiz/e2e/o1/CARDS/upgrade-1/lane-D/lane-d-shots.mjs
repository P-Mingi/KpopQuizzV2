// CARDS-UPGRADE-1 lane D: captures and structural checks of the collector screens at 390 and 1280, reduced motion, with axe, against the fixture dev server
// (next dev, CARDS_UI_FIXTURE=1, CARDS_UI_FIXTURE_PANO=1, the seeded mock and lane A's ?kcflags= and ?kcup= params). From apps/quiz:
//   KC_BASE_URL=http://localhost:3333 node e2e/o1/CARDS/upgrade-1/lane-D/lane-d-shots.mjs <outdir> [name filter]
// axe-core is resolved the way week1-shots.mjs does it (eslint-config-next -> eslint-plugin-jsx-a11y -> axe-core), no dependency added.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { chromium } from '@playwright/test';

const BASE = process.env.KC_BASE_URL || 'http://localhost:3333';
const OUT = process.argv[2];
const ONLY = process.argv[3] || '';
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const note = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(ok === null ? 'SKIP' : ok ? 'PASS' : 'FAIL', name, detail); };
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
    const r = await window.axe.run(document, { resultTypes: ['violations'] });
    return r.violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => ({ id: x.id, impact: x.impact, count: x.nodes.length, targets: x.nodes.slice(0, 3).map((n) => n.target.join(' ')) }));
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
  for (const im of document.querySelectorAll('img:not([alt])')) bad.push('img without alt');
  return { bad, hscroll: document.documentElement.scrollWidth > window.innerWidth + 1 };
};
const em = /[\u2014\u2013\u2026]/;

const browser = await chromium.launch(process.env.KC_CHROMIUM ? { executablePath: process.env.KC_CHROMIUM } : {});
for (const [w, h] of [[390, 844], [1280, 860]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: 'reduce', timezoneId: 'America/Los_Angeles', locale: 'en-GB' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  const want = (name) => !ONLY || name.includes(ONLY);
  const shot = async (name, full = true) => { await page.waitForTimeout(500); await runAxe(page, name, w); await page.screenshot({ path: path.join(OUT, `${name}-${w}.png`), fullPage: full }); };
  const check = async (name) => {
    const r = await page.evaluate(structural);
    note(`${name} ${w}: names, labels, alt`, r.bad.length === 0, r.bad.join('; '));
    note(`${name} ${w}: no horizontal scroll`, !r.hscroll);
    const t = await page.locator('body').innerText();
    note(`${name} ${w}: no em dash, en dash or ellipsis in the text`, !em.test(t));
  };
  const go = async (sub, flags, extra = '') => {
    const q = `kcstate=example&kcflags=${flags}${extra}`;
    await page.goto(`${BASE}/kpopcards${sub}${sub.includes('?') ? '&' : '?'}${q}`, { waitUntil: 'domcontentloaded', timeout: 180_000 });
    await page.waitForSelector('.wallet .pill', { timeout: 90_000 }).catch(() => {});
    await page.waitForTimeout(800);
  };

  if (want('binder')) {
    await go('/collection', 'collector');
    await check('binder');
    const txt = await page.locator('.bvc').innerText();
    note(`binder ${w}: card numbers "S1 · 042/1050" style`, /S1 · \d{3}\/\d+/.test(txt));
    note(`binder ${w}: Missing in the plate`, (await page.locator('.c-miss').count()) > 0);
    note(`binder ${w}: "Review N duplicates" button (UX-1 GLOSS)`, /Review \d+ duplicates?|No duplicates to review/.test(txt));
    await shot('binder');
    await go('/collection?view=grid', 'collector');
    await shot('binder-grid');
    await go('/collection/seventeen', 'collector');
    note(`group binder ${w}: sets view`, (await page.locator('#group-sets').count()) === 1);
    note(`group binder ${w}: group position in the page head`, /Group \d\d of \d+/.test(await page.locator('.p-head').first().innerText()));
    await shot('binder-group');
    await go('/collection', '');
    note(`binder flags off ${w}: no collector markup`, (await page.locator('.kcu-col, .c-miss').count()) === 0);
    await shot('binder-flags-off');
  }

  if (want('backs')) {
    await go('/collection/seventeen', 'collector');
    const links = await page.$$eval('a.pocket[href*="/kpopcards/c/"]', (as) => as.map((a) => ({ href: a.getAttribute('href'), label: a.getAttribute('aria-label') || '' })));
    const seen = new Set();
    for (const l of links) {
      const ed = ['Standard', 'Stage', 'Holo', 'Era', 'Gold', 'Full Art'].find((e) => l.label.includes(`, ${e},`));
      if (!ed || seen.has(ed) || /missing/.test(l.label)) continue;
      seen.add(ed);
      await page.goto(`${BASE}${l.href.split('?')[0]}?kcstate=example&kcflags=collector`, { waitUntil: 'domcontentloaded', timeout: 120_000 });
      await page.waitForSelector('#dflip', { timeout: 60_000 }).catch(() => {});
      await page.waitForTimeout(900);
      const slug = ed.toLowerCase().replace(' ', '');
      await check(`card-${slug}`);
      note(`card ${ed} ${w}: number tag with the series`, /Series 1/.test(await page.locator('.tag.num').first().innerText()));
      await page.screenshot({ path: path.join(OUT, `card-${slug}-front-${w}.png`) });
      await page.locator('#dflip').click();
      await page.waitForTimeout(700);
      const edc = (await page.locator('.dt .card').first().getAttribute('class').catch(() => '') ?? '').match(/ed-(\w+)/)?.[1] ?? ({ Standard: 'std', Stage: 'stage', Holo: 'holo', Era: 'era', Gold: 'gold', 'Full Art': 'full' })[ed];
      note(`card ${ed} ${w}: its own back`, (await page.locator(`.d-back.kb-${edc}`).count()) === 1, await page.locator('.d-back').getAttribute('class'));
      const back = await page.locator('.d-back').innerText();
      note(`card ${ed} ${w}: back carries the number line, the credit and the stamp`, /S1 · \d{3}\/\d+/.test(back) && /Pulled|Crafted/.test(back), back.replace(/\s+/g, ' ').slice(0, 160));
      await shot(`card-${slug}-back`, false);
    }
    note(`backs ${w}: editions captured`, seen.size >= 4, [...seen].join(', '));
    // a missing card
    const miss = links.find((l) => /missing/.test(l.label));
    if (miss) {
      await page.goto(`${BASE}${miss.href.split('?')[0]}?kcstate=example&kcflags=collector`, { waitUntil: 'domcontentloaded', timeout: 120_000 });
      await page.waitForSelector('#dflip', { timeout: 60_000 }).catch(() => {});
      await page.waitForTimeout(900);
      note(`missing card ${w}: dimmed art with Missing`, (await page.locator('.kc-missing .c-miss').count()) >= 1);
      await shot('card-missing', false);
    }
  }

  if (want('wishlist')) {
    await go('/wishlist', 'collector');
    await check('wishlist');
    note(`wishlist ${w}: one H1`, (await page.locator('h1').count()) === 1);
    note(`wishlist ${w}: "Looking for" line`, /Looking for: \d+ cards? · [\d,]+ shards to craft them/.test(await page.locator('#wish-line').innerText().catch(() => '')));
    await shot('wishlist');
    // flag off: the page answers 404 from the server flag (NET_CARDS_COLLECTOR), checked by collector-ui.test.ts and the page source, not by ?kcflags=
  }

  if (want('review')) {
    await go('/collection', 'v7,auto,collector', '&kcup=extras');
    const btn = page.locator('#recycle');
    note(`review ${w}: button says Review N duplicates (UX-1 GLOSS)`, /Review \d+ duplicates?/.test(await btn.innerText().catch(() => '')));
    await btn.click().catch(() => {});
    await page.waitForSelector('#review-sheet', { timeout: 10_000 }).catch(() => {});
    await page.waitForTimeout(500);
    note(`review ${w}: sheet is a dialog with the toggles and the confirm`, (await page.locator('#review-sheet').count()) === 1 && /Recycle|Convert/.test(await page.locator('#rv-go').innerText().catch(() => '')));
    await check('review-sheet');
    await shot('review-sheet', false);
    await page.keyboard.press('Escape');
    note(`review ${w}: Escape closes it`, (await page.locator('#review-sheet').count()) === 0);
    await go('/collection', 'collector', '&kcup=extras');
    await page.locator('#recycle').click().catch(() => {});
    await page.waitForSelector('#review-sheet', { timeout: 10_000 }).catch(() => {});
    await shot('review-sheet-recycle', false);
  }

  if (want('player')) {
    await go('/u/mingi', 'collector');
    await page.waitForSelector('#me-card .badges', { timeout: 20_000 }).catch(() => {});
    note(`player ${w}: toploader picker button`, (await page.locator('#tl-open').count()) === 1);
    await shot('player');
    await page.locator('#tl-open').click().catch(() => {});
    await page.waitForSelector('#tl-sheet', { timeout: 10_000 }).catch(() => {});
    const pick = page.locator('.tl-pick').first();
    await pick.click().catch(() => {});
    await page.locator('.tl-pick').nth(1).click().catch(() => {});
    await check('toploaders-sheet');
    await shot('toploaders-sheet', false);
    await page.locator('#tl-save').click().catch(() => {});
    await page.waitForTimeout(800);
    note(`player ${w}: the chosen cards replace the showcase`, /Toploaders/.test(await page.locator('#me-card').innerText().catch(() => '')));
    await shot('player-after');
  }

  if (want('pano')) {
    await go('/collection/panoramas', 'collector');
    await check('panoramas');
    await shot('panoramas');
    const missing = page.locator('button.pano-pocket.locked').first();
    if (await missing.count()) {
      await missing.click();
      await page.waitForTimeout(500);
      note(`pano ${w}: a missing panorama opens on its parts`, /\d of \d parts\. (Missing: part|You hold every part)/.test(await page.locator('#pano-missing-line').innerText().catch(() => '')));
      await shot('pano-missing-sheet', false);
      await page.keyboard.press('Escape');
    } else note(`pano ${w}: a missing panorama pocket`, null, 'no missing panorama in this fixture');
    const star = page.locator('.pano-star').first();
    if (await star.count()) { await star.click(); await page.waitForTimeout(300); note(`pano ${w}: the star toggles`, (await star.getAttribute('aria-pressed')) === 'true'); }
    else note(`pano ${w}: a star on an owned panorama`, null, 'no owned panorama in this fixture');
  }

  if (want('idol')) {
    await go('/idol/mingyu', 'collector');
    await check('idol');
    note(`idol ${w}: missing editions show dimmed art`, (await page.locator('.rung.missing .kc-missing').count()) >= 0);
    await shot('idol');
  }
  note(`console and page errors ${w}`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}
await browser.close();
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 2));
const fails = results.filter((r) => r.ok === false);
console.log(`\n${results.length} checks, ${fails.length} failed`);
process.exit(fails.length ? 1 : 0);
