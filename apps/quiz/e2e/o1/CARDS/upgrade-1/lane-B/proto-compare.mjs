// CARDS-UPGRADE-1 lane B: the v7 opening against its prototype (pack-opening-v7.html, opened from disk with its own harness window.__kc), frame by frame, at 390x844 and
// 1440x900 under reduced motion. Per scenario and frame it writes both screenshots side by side and states two measured numbers: the geometry delta (the largest
// difference, in CSS px, between the same element boxes: pack, card, summary row) and the pixel difference (share of pixels whose largest channel differs by more than 24/255
// over the whole frame, and the same over the stage area only). The cards of the prototype are drawn samples and the app shows the real card art, so the pixel numbers of a
// card frame include that difference by design: the geometry numbers are the ones to hold to zero.
// Run from apps/quiz (the dev server of v7-shots.mjs on 3331 must be up): KC_PROTO=<path of pack-opening-v7.html> node e2e/o1/CARDS/upgrade-1/lane-B/proto-compare.mjs <outdir>
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const BASE = process.env.KC_BASE_URL || 'http://localhost:3331';
const PROTO = process.env.KC_PROTO;
const OUT = process.argv[2] || 'compare';
fs.mkdirSync(OUT, { recursive: true });
const FLAGS = 'v7,auto,invites,rhythm';
// prototype scenario key, app url
const PAIRS = [
  ['common', `/kpopcards/open/all?kcflags=${FLAGS}`],
  ['multi', `/kpopcards/open/all?packs=5&kcflags=${FLAGS}`],
  ['dups', `/kpopcards/open/all?kcflags=${FLAGS}&kcup=copies`],
];
const rep = [];
const browser = await chromium.launch(process.env.KC_CHROMIUM ? { executablePath: process.env.KC_CHROMIUM } : {});
const rect = (sel) => `(() => { const n = document.querySelector('${sel}'); if (!n) return null; const r = n.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()`;
const maxDelta = (a, b) => (a && b ? Math.max(...a.map((v, i) => Math.abs(v - b[i]))) : null);
async function diff(page, a, b, clip) {
  return page.evaluate(async ([a64, b64, clip]) => {
    const load = (s) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = 'data:image/png;base64,' + s; });
    const [ia, ib] = await Promise.all([load(a64), load(b64)]);
    const w = Math.min(ia.width, ib.width), h = Math.min(ia.height, ib.height);
    const get = (im) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.drawImage(im, 0, 0); return x.getImageData(0, 0, w, h).data; };
    const da = get(ia), db = get(ib);
    const x0 = clip ? clip[0] : 0, y0 = clip ? clip[1] : 0, x1 = clip ? clip[2] : w, y1 = clip ? clip[3] : h;
    let bad = 0, n = 0, sum = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const k = (y * w + x) * 4; const d = Math.max(Math.abs(da[k] - db[k]), Math.abs(da[k + 1] - db[k + 1]), Math.abs(da[k + 2] - db[k + 2])); n++; sum += d; if (d > 24) bad++; }
    return { share: +(bad / n * 100).toFixed(2), mean: +(sum / n).toFixed(2) };
  }, [a, b, clip]);
}
for (const [w, h] of [[390, 844], [1440, 900]]) {
  for (const [key, url] of PAIRS) {
    const ctxP = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: 'reduce' });
    const ctxA = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: 'reduce', locale: 'en-GB' });
    const P = await ctxP.newPage();
    const A = await ctxA.newPage();
    await P.goto('file://' + PROTO);
    await P.evaluate((k) => window.__kc.start(k), key);
    await A.goto(BASE + url, { waitUntil: 'domcontentloaded' });
    await A.waitForSelector('.v7-pk-front, .v7-mpk', { timeout: 120000 });
    await P.waitForTimeout(900); await A.waitForTimeout(900);
    const frames = [];
    // frame 1: the stage
    frames.push({ name: 'stage', pBox: await P.evaluate(rect('.pk-front, .mpk')), aBox: await A.evaluate(rect('.v7-pk-front, .v7-mpk')) });
    const shot1 = [await P.screenshot(), await A.screenshot()];
    frames[0].shots = shot1;
    // frame 2: the summary (Reveal all on both)
    await P.evaluate(() => window.__kc.revealAll());
    await A.locator('.v7-ghost').click();
    for (let i = 0; i < 4; i++) { await P.waitForTimeout(500); await A.waitForTimeout(500); }
    const sel = (pre) => `${pre}sc, ${pre}mc`;
    const rowBoxes = async (page, pre) => page.evaluate((s) => [...document.querySelectorAll(s)].map((n) => { const r = n.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }), sel(pre));
    const pRow = await rowBoxes(P, '.'); const aRow = await rowBoxes(A, '.v7-');
    const rowDelta = pRow.length === aRow.length && pRow.length ? Math.max(...pRow.map((b, i) => maxDelta(b, aRow[i]))) : null;
    const shot2 = [await P.screenshot(), await A.screenshot()];
    for (const f of frames) {
      const clip = [0, 60, w, Math.round(h * 0.78)];
      const d = await diff(P, f.shots[0].toString('base64'), f.shots[1].toString('base64'), null);
      const ds = await diff(P, f.shots[0].toString('base64'), f.shots[1].toString('base64'), clip);
      fs.writeFileSync(path.join(OUT, `${key}-${w}-${f.name}-proto.png`), f.shots[0]); fs.writeFileSync(path.join(OUT, `${key}-${w}-${f.name}-app.png`), f.shots[1]);
      rep.push({ scenario: key, width: w, frame: f.name, geometryDeltaPx: maxDelta(f.pBox, f.aBox), pixelShareFrame: d.share, pixelShareStage: ds.share, meanFrame: d.mean });
    }
    const d2 = await diff(P, shot2[0].toString('base64'), shot2[1].toString('base64'), null);
    fs.writeFileSync(path.join(OUT, `${key}-${w}-summary-proto.png`), shot2[0]); fs.writeFileSync(path.join(OUT, `${key}-${w}-summary-app.png`), shot2[1]);
    rep.push({ scenario: key, width: w, frame: 'summary', geometryDeltaPx: rowDelta, cardsProto: pRow.length, cardsApp: aRow.length, pixelShareFrame: d2.share, meanFrame: d2.mean });
    await ctxP.close(); await ctxA.close();
  }
}
await browser.close();
fs.writeFileSync(path.join(OUT, 'compare.json'), JSON.stringify(rep, null, 1));
for (const r of rep) console.log(JSON.stringify(r));
