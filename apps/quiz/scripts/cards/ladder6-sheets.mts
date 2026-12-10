// Bunnyverse Cards, lot CARDS-LADDER-6 (phase 1, item 4): the contact sheets for the eye review. Reads out/ladder6/screened/*.json (the files that
// passed the automatic checks AND the age rule on their date), downloads the 600 px thumbnail of each file to look at (upload.wikimedia.org, one
// request a second, the User-Agent of commons-io.mts), and draws one PNG per subject (up to eight files each): the card window as it is cut at a
// focal point of 50/30 (a person) or 50/50 (a group), the part lines of a group (2 parts red, 3 parts blue), a ruler of the focal point.
// Everything lands in out/ladder6/sheets (git-ignored). A sheet never carries a birth date or an age.
//   tsx scripts/cards/ladder6-sheets.mts [--only a,b] [--reserve]
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

import { REPO, UA, arg } from './commons-io.mts';
import { cardBox, groupBox, splitParts } from './card-geometry.mjs';
import { slugOf } from '../../src/lib/cards/ladder6';

const require = createRequire(import.meta.url);
const sharp = require(path.join(REPO, 'node_modules/sharp')) as typeof import('sharp');
const OUT = path.resolve(REPO, 'out/ladder6');
const THUMBS = path.join(OUT, 'thumbs');
const SHEETS = path.join(OUT, 'sheets');
const only = (arg('--only') ?? '').split(',').filter(Boolean);
const reserve = process.argv.includes('--reserve');
const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const esc = (s: string): string => s.replace(/[^\u0020-\u024F]/g, '?').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

interface Pick {
  key: string; title: string; page: string; thumb: string | null; url: string; w: number; h: number; date: string | null; licence: string | null; author: string | null;
  score: number; stagey: boolean; posed: boolean; crowdy: boolean; still: boolean; doubts: string[]; november: string | null; cardPx: number; desc: string;
}
interface Screened { entity: string; kind: 'idol' | 'group'; need: number; missing: string[]; numbered: string[]; fixedParts: number | null; picks: Pick[]; reserve: Pick[] }

let last = 0;
async function download(p: Pick): Promise<string | null> {
  const f = path.join(THUMBS, `${p.key}.jpg`);
  if (existsSync(f)) return f;
  if (!p.thumb) return null;
  mkdirSync(THUMBS, { recursive: true });
  for (let attempt = 0; attempt < 4; attempt++) {
    const wait = last + 1000 - Date.now();
    if (wait > 0) await sleep(wait);
    last = Date.now();
    const r = await fetch(p.thumb, { headers: { 'User-Agent': UA } });
    if (r.status === 429 || r.status >= 500) { await sleep(4000 * (attempt + 1)); continue; }
    if (!r.ok || !/^image\//.test(r.headers.get('content-type') ?? '')) return null;
    const jpg = await sharp(Buffer.from(await r.arrayBuffer()), { failOn: 'none' }).rotate().jpeg({ quality: 88 }).toBuffer();
    writeFileSync(f, jpg);
    return f;
  }
  return null;
}

const CELL_W = 380, IMG_H = 470, LABEL_H = 118, COLS = 4;

async function cell(s: Screened, p: Pick, n: number): Promise<Buffer> {
  const f = await download(p);
  const base = sharp({ create: { width: CELL_W, height: IMG_H + LABEL_H, channels: 4, background: '#f4f4f6' } });
  const layers: import('sharp').OverlayOptions[] = [];
  let w = p.w, h = p.h;
  if (f) {
    const img = await sharp(f).resize(CELL_W - 12, IMG_H - 24, { fit: 'inside', withoutEnlargement: false }).toBuffer({ resolveWithObject: true });
    const iw = img.info.width, ih = img.info.height, ox = Math.round((CELL_W - iw) / 2), oy = 6;
    layers.push({ input: img.data, left: ox, top: oy });
    const sx = iw / w, sy = ih / h;
    const rect = (b: { left: number; top: number; width: number; height: number }, colour: string, dash = ''): string =>
      `<rect x="${ox + b.left * sx}" y="${oy + b.top * sy}" width="${b.width * sx}" height="${b.height * sy}" fill="none" stroke="${colour}" stroke-width="2" ${dash}/>`;
    const line = (x: number, b: { top: number; height: number }, colour: string): string => `<line x1="${ox + x * sx}" x2="${ox + x * sx}" y1="${oy + b.top * sy}" y2="${oy + (b.top + b.height) * sy}" stroke="${colour}" stroke-width="2" stroke-dasharray="5 3"/>`;
    const shapes: string[] = [];
    if (s.kind === 'idol') {
      const b = cardBox(w, h, 50, 30);
      shapes.push(rect(b, '#e5173f'));
      // the ruler: where the window sits for a focal point of 0, 25, 50, 75 and 100 (its centre), on the bottom edge
      if (b.width < w) for (const fx of [0, 25, 50, 75, 100]) { const cx = Math.round(((w - b.width) * fx) / 100) + b.width / 2; shapes.push(`<path d="M${ox + cx * sx - 4} ${oy + ih} l4 -7 l4 7z" fill="#e5173f"/><text x="${ox + cx * sx}" y="${oy + ih - 9}" font-size="9" text-anchor="middle" fill="#e5173f" font-family="Helvetica,Arial,sans-serif">${fx}</text>`); }
      if (b.height < h) for (const fy of [0, 30, 60, 100]) { const cy = Math.round(((h - b.height) * fy) / 100) + b.height / 2; shapes.push(`<path d="M${ox + iw} ${oy + cy * sy - 4} l-7 4 l7 4z" fill="#e5173f"/><text x="${ox + iw - 10}" y="${oy + cy * sy + 3}" font-size="9" text-anchor="end" fill="#e5173f" font-family="Helvetica,Arial,sans-serif">${fy}</text>`); }
    } else {
      const sets = s.fixedParts ? [s.fixedParts] : [2, 3];
      for (const parts of sets) {
        const b = groupBox(w, h, parts, 50, 50);
        const colour = parts === 3 ? '#1b6ef3' : '#e5173f';
        shapes.push(rect(b, colour, parts === 3 ? 'stroke-dasharray="6 3"' : ''));
        for (const q of splitParts(b, parts).slice(1)) shapes.push(line(q.left, b, colour));
      }
    }
    layers.push({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${CELL_W}" height="${IMG_H + LABEL_H}">${shapes.join('')}</svg>`), left: 0, top: 0 });
  }
  const lines = [
    `#${n} ${p.key}  ${p.date ?? ''}  ${w}x${h}  card ${p.cardPx}px`,
    `${p.stagey ? 'stage ' : ''}${p.posed ? 'posed ' : ''}${p.crowdy ? 'CROWDY? ' : ''}${p.still ? 'STILL ' : ''}score ${p.score.toFixed(2)}`,
    p.title.replace(/^File:/, '').slice(0, 58),
    `${(p.licence ?? '').slice(0, 20)}  ${(p.author ?? '').slice(0, 30)}`,
    ...(p.november ? [`Nov: ${p.november.slice(0, 56)}`] : []),
    ...p.doubts.map((d) => `? ${d.slice(0, 56)}`),
  ].slice(0, 8);
  const text = lines.map((l, i) => `<text x="8" y="${IMG_H + 14 + i * 13}" font-size="11" font-family="Helvetica,Arial,sans-serif" fill="${i === 0 ? '#111' : l.startsWith('?') ? '#a05a00' : '#444'}"${i === 0 ? ' font-weight="bold"' : ''}>${esc(l)}</text>`).join('');
  layers.push({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${CELL_W}" height="${IMG_H + LABEL_H}">${text}</svg>`), left: 0, top: 0 });
  return base.composite(layers).png().toBuffer();
}

async function main(): Promise<void> {
  mkdirSync(SHEETS, { recursive: true });
  const census = JSON.parse(readFileSync(path.join(OUT, 'census.json'), 'utf8')) as { subjects: Array<{ entity: string; plays: number }> };
  const index: Array<{ n: number; entity: string; need: number; shown: number; files: string[] }> = [];
  const verdicts: Record<string, null> = {};
  let n = 0;
  for (const s of census.subjects) {
    n++;
    if (only.length && !only.includes(slugOf(s.entity))) continue;
    const f = path.join(OUT, 'screened', `${s.entity.replace(':', '-')}.json`);
    if (!existsSync(f)) continue;
    const sc = JSON.parse(readFileSync(f, 'utf8')) as Screened;
    const list = reserve ? sc.reserve : sc.picks;
    if (list.length === 0) { index.push({ n, entity: s.entity, need: sc.need, shown: 0, files: [] }); continue; }
    const files: string[] = [];
    for (let i = 0; i < list.length; i += 8) {
      const chunk = list.slice(i, i + 8);
      const cells = await Promise.all(chunk.map((p, k) => cell(sc, p, i + k + 1)));
      const rows = Math.ceil(cells.length / COLS);
      const comp = sharp({ create: { width: COLS * CELL_W, height: rows * (IMG_H + LABEL_H), channels: 4, background: '#ffffff' } })
        .composite(cells.map((c, k) => ({ input: c, left: (k % COLS) * CELL_W, top: Math.floor(k / COLS) * (IMG_H + LABEL_H) })));
      const name = `${String(n).padStart(3, '0')}-${slugOf(s.entity)}${reserve ? '-reserve' : ''}${list.length > 8 ? `-${String.fromCharCode(97 + i / 8)}` : ''}.png`;
      await comp.png({ compressionLevel: 7 }).toFile(path.join(SHEETS, name));
      files.push(name);
      for (const p of chunk) verdicts[p.key] = null;
    }
    index.push({ n, entity: s.entity, need: sc.need, shown: list.length, files });
    console.log(`#${n} ${s.entity}: need ${sc.need}, ${list.length} shown -> ${files.join(', ')}`);
  }
  const old = existsSync(path.join(SHEETS, 'index.json')) ? (JSON.parse(readFileSync(path.join(SHEETS, 'index.json'), 'utf8')) as typeof index) : [];
  const merged = [...old.filter((o) => !index.some((x) => x.entity === o.entity && x.files.join() !== '')), ...index].sort((a, b) => a.n - b.n);
  writeFileSync(path.join(SHEETS, 'index.json'), JSON.stringify(merged, null, 1));
  const html = ['<!doctype html><meta charset="utf-8"><title>Ladder 6 contact sheets</title><style>body{font:14px Helvetica,Arial,sans-serif;margin:24px}td,th{padding:3px 10px;text-align:left}</style><h1>Ladder 6: contact sheets for the eye review</h1><table><tr><th>#</th><th>subject</th><th>editions needed</th><th>files shown</th><th>sheets</th></tr>',
    ...merged.map((r) => `<tr><td>${r.n}</td><td>${esc(r.entity)}</td><td>${r.need}</td><td>${r.shown}</td><td>${r.files.map((x) => `<a href="${x}">${x}</a>`).join(' ')}</td></tr>`), '</table>'].join('\n');
  writeFileSync(path.join(SHEETS, 'index.html'), html);
  console.log(`sheets: ${merged.filter((r) => r.shown > 0).length} subjects with a sheet, ${merged.reduce((a, r) => a + r.shown, 0)} files shown`);
}

await main();
