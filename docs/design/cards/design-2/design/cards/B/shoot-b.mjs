// Direction B screenshot set. Usage: node shoot-b.mjs [gallery|lights|binder|silhouette|strip|all] (run from anywhere)
// Serves the cards2 workspace root (the page fetches ../../../context/photos.json) with the preinstalled Chromium.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../../..');
const OUT = join(HERE, 'shots');
const PAGE = 'design/cards/B/index.html';
const what = process.argv[2] || 'all';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = createServer(async (req, res) => {
  const p = normalize(join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
  if (!p.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
  try { const body = await readFile(p); res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }); res.end(body); } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/${PAGE}`;
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch();
const open = async (query, w, h, dpr = 1) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
  const tab = await ctx.newPage();
  tab.on('pageerror', (e) => console.error('page error:', e.message));
  tab.on('console', (m) => { if (m.type() === 'error') console.error('console:', m.text()); });
  await tab.goto(`${base}${query}`);
  await tab.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
  await tab.waitForTimeout(400);
  return { ctx, tab };
};
try {
  if (what === 'gallery' || what === 'all') {
    const { ctx, tab } = await open('?still=1', 1440, 2200, 1);
    await tab.screenshot({ path: join(OUT, 'gallery-1440x2200.png') });
    await tab.screenshot({ path: join(OUT, 'gallery-full.png'), fullPage: true });
    await ctx.close();
    console.log('gallery ok');
  }
  if (what === 'lights' || what === 'all') {
    const LIGHTS = [['rest', 0, 0, 0], ['top-left', -0.85, -0.6, 1], ['centre', 0.05, 0.1, 1], ['bottom-right', 0.8, 0.55, 1]];
    for (const r of ['C', 'U', 'R', 'SR', 'UR', 'L']) {
      const { ctx, tab } = await open(`?solo=${r}`, 520, 720, 1);
      for (const [name, x, y, on] of LIGHTS) {
        await tab.evaluate(([x, y, on]) => { const c = document.querySelector('#solo .kb'); c.dataset.auto = '1'; window.__cards.setLight(c, x, y, on); }, [x, y, on]);
        await tab.waitForTimeout(250);
        await tab.screenshot({ path: join(OUT, `light-${r}-${name}.png`), clip: { x: 40, y: 60, width: 440, height: 600 } });
      }
      await ctx.close();
    }
    console.log('lights ok');
  }
  if (what === 'binder' || what === 'all') {
    const { ctx, tab } = await open('?view=binder&still=1', 390, 844, 2);
    await tab.screenshot({ path: join(OUT, 'binder-390x844-dpr2.png') });
    await ctx.close();
    console.log('binder ok');
  }
  if (what === 'silhouette' || what === 'all') {
    const { ctx, tab } = await open('?still=1', 1440, 2200, 2);
    const four = tab.locator('#four'), blur = tab.locator('#fourBlur'), ghosts = tab.locator('#ghosts');
    await four.scrollIntoViewIfNeeded();
    await four.screenshot({ path: join(OUT, 'silhouette-sharp.png') });
    await blur.screenshot({ path: join(OUT, 'silhouette-blur2px.png') });
    await ghosts.screenshot({ path: join(OUT, 'ghosts-105.png') });
    await tab.locator('#matrix').screenshot({ path: join(OUT, 'sizes-matrix.png') });
    await tab.locator('#backs').screenshot({ path: join(OUT, 'backs.png') });
    await tab.locator('#s287').screenshot({ path: join(OUT, 'reveal-287.png') });
    await ctx.close();
    console.log('silhouette ok');
  }
  if (what === 'strip' || what === 'all') {
    // six faces at 300 px leaning like the baseline (0.45, -0.3), plus the back, for the before/after strip
    const { ctx, tab } = await open('?still=1', 1440, 1100, 1);
    await tab.evaluate(async () => {
      const { cardEl, cardBackEl, setLight, rows } = window.__cards;
      document.body.innerHTML = '';
      document.body.style.cssText = 'margin:0;background:#120E1C';
      const s = document.createElement('div');
      s.style.cssText = 'display:grid;grid-template-columns:repeat(4,300px);gap:34px 30px;padding:40px;justify-content:center';
      document.body.append(s);
      for (const r of ['C', 'U', 'R', 'SR', 'UR', 'L']) { const c = cardEl(rows.find((x) => x.rarity === r), { w: 300 }); setLight(c, 0.45, -0.3, 1); const d = document.createElement('div'); d.append(c); s.append(d); }
      const b = cardBackEl({ w: 300 }); setLight(b, 0.45, -0.3, 1); const d = document.createElement('div'); d.append(b); s.append(d);
      await new Promise((r) => setTimeout(r, 300));
    });
    await tab.screenshot({ path: join(OUT, '_after-raw.png') });
    await ctx.close();
    console.log('strip ok');
  }
  if (what === 'blurtest' || what === 'all') {
    // the reviewer's sheet: Winter (lightest photo) and Felix, four same-photo editions and the full ladder, at 95 px, sharp and blurred 2 px
    const { ctx, tab } = await open('?still=1', 1300, 1500, 2);
    await tab.evaluate(async () => {
      const { cardEl, rows } = window.__cards;
      document.body.innerHTML = ''; document.body.style.cssText = 'margin:0;background:#15121D;font:600 13px system-ui;color:#A9A2BA';
      const wrap = document.createElement('div'); wrap.style.cssText = 'padding:20px;display:flex;flex-direction:column;gap:14px'; document.body.append(wrap);
      const row = (label, cards, blur) => { const r = document.createElement('div'); r.style.cssText = 'display:flex;gap:14px;align-items:center'; const l = document.createElement('div'); l.textContent = label; l.style.cssText = 'width:150px'; r.append(l); for (const c of cards) { if (blur) c.style.filter = 'blur(2px)'; r.append(c); } wrap.append(r); };
      for (const who of ['C', 'R']) {
        const base = rows.find((x) => x.rarity === who);
        row(`${base.name}: same photo`, ['C', 'U', 'R', 'UR'].map((r) => cardEl({ ...base, rarity: r }, { w: 95 })), false);
        row('blur 2 px', ['C', 'U', 'R', 'UR'].map((r) => cardEl({ ...base, rarity: r }, { w: 95 })), true);
        row('blur 2 px, shuffled', ['UR', 'C', 'R', 'U'].map((r) => cardEl({ ...base, rarity: r }, { w: 95 })), true);
        row('full ladder', ['C', 'U', 'R', 'SR', 'UR', 'L'].map((r) => cardEl({ ...base, rarity: r }, { w: 95 })), false);
        row('full ladder, blur', ['C', 'U', 'R', 'SR', 'UR', 'L'].map((r) => cardEl({ ...base, rarity: r }, { w: 95 })), true);
      }
      await window.__cards.ready?.(document.body);
      await new Promise((r) => setTimeout(r, 600));
    });
    await tab.screenshot({ path: join(OUT, 'same-photo-95-blur-winter-felix.png'), fullPage: true });
    await ctx.close();
    console.log('blurtest ok');
  }
  if (what === 'gems' || what === 'all') {
    // owner decision sheet: the crown (default) beside the proposed ingot, on the Gold card and in the ladder strip
    const { ctx, tab } = await open('?still=1', 1100, 700, 2);
    await tab.evaluate(async () => {
      const { cardEl, rows, ready, ladderEl } = window.__cards;
      document.body.innerHTML = ''; document.body.style.cssText = 'margin:0;background:#15121D;font:600 13px system-ui;color:#A9A2BA';
      const wrap = document.createElement('div'); wrap.style.cssText = 'padding:24px;display:grid;grid-template-columns:110px repeat(3,auto) 1fr;gap:18px 22px;align-items:end'; document.body.append(wrap);
      const yeji = rows.find((x) => x.rarity === 'UR');
      for (const [label, set] of [['Crown (today, default)', undefined], ['Ingot (?gem=new)', 'new']]) {
        const l = document.createElement('div'); l.textContent = label; l.style.alignSelf = 'center'; wrap.append(l);
        for (const w of [200, 105, 62]) wrap.append(cardEl(yeji, { w, gemSet: set }));
        const lad = ladderEl(['C', 'U', 'R', 'UR'], { name: 'Yeji', gemSet: set, size: 20 }); lad.style.alignSelf = 'center'; wrap.append(lad);
      }
      await ready(document.body); await new Promise((r) => setTimeout(r, 300));
    });
    await tab.screenshot({ path: join(OUT, 'gold-gem-crown-vs-ingot.png'), fullPage: true });
    await ctx.close();
    console.log('gems ok');
  }
  if (what === 'sequence' || what === 'all') {
    // a motion sequence of the live Holo and Full Art at 287 px (8 frames along the ?auto=1 light path), for reviewers without a phone
    for (const r of ['R', 'L']) {
      const { ctx, tab } = await open(`?solo=${r}`, 420, 560, 1);
      await tab.evaluate(async () => {
        const { cardEl, rows } = window.__cards; const old = document.querySelector('#solo .kb');
        const c = cardEl(rows.find((x) => x.rarity === old.dataset.rarity), { w: 287, live: true }); c.dataset.auto = '1'; old.replaceWith(c);
        await new Promise((res) => setTimeout(res, 300));
      });
      for (let i = 0; i < 8; i++) {
        const s = i * 0.9;
        await tab.evaluate((s) => { const c = document.querySelector('#solo .kb'); window.__cards.setLight(c, Math.sin(s * 0.62) * 0.95, Math.sin(s * 0.62 * 0.73 + 1.2) * 0.75, 0.95); }, s);
        await tab.waitForTimeout(120);
        await tab.screenshot({ path: join(OUT, `_seq-${r}-${i}.png`), clip: { x: 40, y: 45, width: 340, height: 470 } });
      }
      await ctx.close();
    }
    console.log('sequence ok');
  }
} finally { await browser.close(); server.close(); }
