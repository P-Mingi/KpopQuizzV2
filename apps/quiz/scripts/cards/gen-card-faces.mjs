// CARDS B1: the face boxes of the card photos and the face-clear zone of each V4 frame, as data the card face reads (card-design3-fit.ts).
// No photo goes into git: only numbers. Faces come from scripts/cards/holo-focal/faces.swift (macOS Vision, local) run on the card files:
//   faces <card files> > faces.jsonl
//   node scripts/cards/gen-card-faces.mjs <faces.jsonl> [more.jsonl ...]
// Without arguments only the frame zones are written again. Boxes already in the file and not in the input are kept.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import sharp from 'sharp';

const QUIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DIR = path.join(QUIZ, 'src/components/cards');
const FACES = path.join(DIR, 'card-design3-faces.json');
const ZONES = path.join(DIR, 'card-design3-zones.json');

/** Faces Vision did not find (profile, raised head, dark stage, very close portrait), read by eye on the card file: x, y, w, h as fractions. */
export const MANUAL = {
  'jihyo-twice-s3-50-30': [0.42, 0.12, 0.11, 0.09],
  'joohoney-monsta-x-s2-50-30': [0.23, 0.3, 0.35, 0.32],
  'kai-exo-50-30': [0.45, 0.05, 0.15, 0.09],
  'keeho-p1harmony-s4-50-30-z114': [0.34, 0.12, 0.22, 0.15],
  'key-shinee-s4-50-30': [0, 0.36, 0.18, 0.22],
  'lay-exo-s2-50-30': [0.03, 0.17, 0.24, 0.27],
  'megan-katseye-s5-50-15': [0.4, 0.09, 0.18, 0.12],
  'onew-shinee-s5-50-30': [0.1, 0.18, 0.42, 0.3],
  'psy-50-30': [0.43, 0.12, 0.19, 0.14],
  'taeyang-51-30-z114': [0.2, 0.26, 0.23, 0.17],
  'taeyang-s3-50-22': [0.22, 0.26, 0.27, 0.17],
  'yeri-red-velvet-s2-50-30': [0, 0.3, 1, 0.62],
  'zico-50-30': [0.4, 0.09, 0.18, 0.12],
  'zico-s3-50-30-z114': [0.4, 0.09, 0.18, 0.12],
};

/** A file name without its size: the key of a card photo (slug, slot, focal point, zoom, half). */
export const stemOf = (file) => file.replace(/-(1x|2x)\.(webp|png)$/, '').replace(/\.(webp|png)$/, '');

const thousandths = ([x, y, w, h]) => {
  const c = (v) => Math.min(1000, Math.max(0, Math.round(v * 1000)));
  return [c(x), c(y), c(x + w) - c(x), c(y + h) - c(y)];
};

/** Boxes of the input lines: the largest face of a file (a card shows one idol; smaller boxes are prints on clothes, posters, neighbours). */
export function boxesOf(lines) {
  const out = {};
  for (const l of lines) {
    const f = [...(l.faces ?? [])].sort((a, b) => b.w * b.h - a.w * a.h)[0];
    if (f) out[stemOf(l.file)] = thousandths([f.x, f.y, f.w, f.h]);
  }
  return out;
}

/** Step of the columns of a zone, in units of the card (1000 wide). */
export const STEP = 10;

const inPoly = (p, x, y) => {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i], [xj, yj] = p[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};

/** For each column of a window: the longest run of y where the photo shows (inside the window outline, frame less than half opaque). [0,0]: none. */
export async function zoneOf(r, hole, win) {
  const { data, info } = await sharp(path.join(QUIZ, `public/cards-d3/frames/${r}-360.webp`)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const u = 1000 / info.width, [x0, y0, x1, y1] = hole;
  const poly = win.split(',').map((s) => s.split(' ').map((v) => parseFloat(v))).map(([a, b]) => [x0 + (a / 100) * (x1 - x0), y0 + (b / 100) * (y1 - y0)]);
  const cols = [];
  for (let cx = x0 + STEP / 2; cx < x1; cx += STEP) {
    let best = [0, 0], from = null;
    for (let y = Math.ceil(y0); y <= y1 + 2; y += 1) {
      const px = Math.min(info.width - 1, Math.round(cx / u)), py = Math.min(info.height - 1, Math.round(y / u));
      const seen = y <= y1 && inPoly(poly, cx, y) && data[(py * info.width + px) * 4 + 3] < 128;
      if (seen && from === null) from = y;
      if (!seen && from !== null) {
        if (y - from > best[1] - best[0]) best = [from, y - 1];
        from = null;
      }
    }
    cols.push(best);
  }
  return cols;
}

/** The window boxes and outlines of card-design3-metrics.ts, read from its text (a plain script cannot import the TypeScript). */
export function windowsOf(source) {
  const block = (name, next) => source.slice(source.indexOf(`export const ${name}`), next ? source.indexOf(`export const ${next}`) : undefined);
  const hole = Object.fromEntries([...block('HOLE', 'WIN').matchAll(/^ {2}(C|U|R|SR|UR|L): \[([^\]]+)\]/gm)].map((m) => [m[1], m[2].split(',').map(Number)]));
  const win = Object.fromEntries([...block('WIN', 'ADVANCE').matchAll(/^ {2}(C|U|R|SR|UR|L): '([^']+)'/gm)].map((m) => [m[1], m[2]]));
  return { hole, win };
}

export async function zones() {
  const { hole, win } = windowsOf(readFileSync(path.join(DIR, 'card-design3-metrics.ts'), 'utf8'));
  const out = {};
  for (const r of ['C', 'U', 'R', 'SR', 'UR', 'L']) out[r] = await zoneOf(r, hole[r], win[r]);
  return out;
}

const sorted = (o) => Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]));
const oneLine = (o) => `{\n${Object.entries(o).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(',\n')}\n}\n`;

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const files = process.argv.slice(2);
  if (files.length) {
    const before = existsSync(FACES) ? JSON.parse(readFileSync(FACES, 'utf8')) : {};
    const lines = files.flatMap((f) => readFileSync(f, 'utf8').split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l)));
    const manual = Object.fromEntries(Object.entries(MANUAL).map(([k, v]) => [k, thousandths(v)]));
    writeFileSync(FACES, oneLine(sorted({ ...before, ...boxesOf(lines), ...manual })));
  }
  writeFileSync(ZONES, oneLine(await zones()));
  console.log('faces', existsSync(FACES) ? Object.keys(JSON.parse(readFileSync(FACES, 'utf8'))).length : 0);
}
