// The rabbit of the share images "Big mark" (BRAND-OG.md 2.3 and 4.1, lot BRAND-OG-1): the white rabbit of the icons of kpopquiz.org and bunnyverse.org
// (gen-kpop-icons.mjs: the same mask of public/rabbit-source.webp, its largest piece, the cream cleared from the border, the two loose sparkles gone)
// cropped to its box, 576 x 667, white on transparent, with its two stars made opaque pink (#F78DB2) so they stay pink on any ground (the icons tint them
// by the pink under them). The star weight of a pixel is how red it is over its green and blue (r - (g + b) / 2): 0 at 30, 1 at 70.
// public/brand/og/rabbit-white.png is read by src/lib/og/assets.ts (rabbitDataUri) and by e2e/o1/H1/H2a/brand-marks.mjs.
//   node apps/quiz/scripts/gen-og-rabbit.mjs           writes the file
//   node apps/quiz/scripts/gen-og-rabbit.mjs --check   exit 1 when the file differs from a fresh render
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const QUIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const sharp = createRequire(join(QUIZ, 'package.json'))('sharp');
const OUT = join(QUIZ, 'public', 'brand', 'og', 'rabbit-white.png');

const STAR = [0xf7, 0x8d, 0xb2];
const STAR_FROM = 30;
const STAR_SPAN = 40;

/** The rabbit of the source as a coverage mask (the same as gen-kpop-icons.mjs), and the source pixels. */
async function rabbitMask() {
  const { data, info } = await sharp(join(QUIZ, 'public', 'rabbit-source.webp')).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h, channels: ch } = info;
  const mask = Buffer.alloc(w * h);
  for (let i = 0; i < w * h; i++) {
    const lum = (0.2126 * data[i * ch] + 0.7152 * data[i * ch + 1] + 0.0722 * data[i * ch + 2]) / 255;
    mask[i] = Math.round(255 * Math.min(1, Math.max(0, (0.62 - lum) / 0.5)));
  }
  const label = new Int32Array(w * h);
  let best = 0, bestSize = 0, next = 0;
  for (let s = 0; s < w * h; s++) {
    if (mask[s] === 0 || label[s] !== 0) continue;
    next++;
    let size = 0;
    const stack = [s];
    label[s] = next;
    while (stack.length > 0) {
      const p = stack.pop();
      size++;
      const x = p % w;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) {
        if (q >= 0 && q < w * h && mask[q] !== 0 && label[q] === 0) { label[q] = next; stack.push(q); }
      }
    }
    if (size > bestSize) { best = next; bestSize = size; }
  }
  const reached = new Uint8Array(w * h);
  const stack = [];
  const push = (p) => { if (label[p] !== best && reached[p] === 0) { reached[p] = 1; stack.push(p); } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (stack.length > 0) {
    const p = stack.pop();
    const x = p % w;
    if (x > 0) push(p - 1);
    if (x < w - 1) push(p + 1);
    if (p >= w) push(p - w);
    if (p < w * (h - 1)) push(p + w);
  }
  for (let i = 0; i < w * h; i++) if (reached[i] === 1) mask[i] = 0;
  return { mask, w, h, src: data, ch };
}

async function render() {
  const { mask, w, h, src, ch } = await rabbitMask();
  let x0 = w, x1 = 0, y0 = h, y1 = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (mask[y * w + x] === 0) continue;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
  }
  const W = x1 - x0 + 1, H = y1 - y0 + 1;
  const out = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const p = (y + y0) * w + (x + x0);
      const m = mask[p];
      const o = (y * W + x) * 4;
      if (m === 0) { out.fill(255, o, o + 3); continue; }
      const red = src[p * ch] - (src[p * ch + 1] + src[p * ch + 2]) / 2;
      const f = Math.min(1, Math.max(0, (red - STAR_FROM) / STAR_SPAN));
      for (let c = 0; c < 3; c++) out[o + c] = Math.round(255 - f * (255 - STAR[c]));
      out[o + 3] = Math.round(Math.max(m, f * 255));
    }
  }
  return sharp(out, { raw: { width: W, height: H, channels: 4 } }).png({ compressionLevel: 9, adaptiveFiltering: true }).toBuffer();
}

const bytes = await render();
if (process.argv.includes('--check')) {
  let same = false;
  try { same = readFileSync(OUT).equals(bytes); } catch { /* missing */ }
  if (!same) console.error('differs: public/brand/og/rabbit-white.png');
  process.exit(same ? 0 : 1);
}
writeFileSync(OUT, bytes);
console.log('public/brand/og/rabbit-white.png', bytes.length);
