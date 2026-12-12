// Lot BRAND-OG-1 (lane BOG1): pixel fidelity of the Big mark family against the owner-validated mockups.
// For every family of BRAND-OG.md 2.3 it renders (1) the matching mockups/new-*.html of "Claude outputs/brand-og/" with Playwright chromium at 1200 x 630, deviceScaleFactor 1
// (the reference) and (2) the satori render of the same data, with the renderer of the og routes (next/og) or, with --renderer vercel, the one of brand-marks.mjs (@vercel/og);
// then compares them pixel by pixel (sharp, raw RGBA) and prints, per family, the share of pixels that differ by more than 24 in any channel and the bounding box of the
// differences, and writes a side-by-side PNG (reference | satori) and a diff PNG into docs/o1/reports/BRAND-OG/pixel/.
//   pnpm tsx e2e/o1/BOG/pixel-compare.mjs [--renderer next|vercel] [--only <name>] [--mockups <dir>]
// Not a test of the build: a tool of the lot, run by hand (it needs chromium and the mockups folder, which is outside git).
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const QUIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const require = createRequire(join(QUIZ, 'package.json'));
const sharp = require('sharp');
const { chromium } = require('@playwright/test');

const arg = (k, d) => { const i = process.argv.indexOf(k); return i < 0 ? d : process.argv[i + 1]; };
const RENDERER = arg('--renderer', 'next');
const ONLY = arg('--only', null);
const MOCKUPS = arg('--mockups', '/Users/louis/IT/Dev/projects/KpopQuizzV2/Claude outputs/brand-og/mockups');
const REPORT = join(QUIZ, '..', '..', 'docs', 'o1', 'reports', 'BRAND-OG', 'pixel');
const THRESHOLD = 24;

const { ogFamily, dleFamily } = await import(pathToFileURL(join(QUIZ, 'src/lib/og/families.ts')).href);
const { bigMarkTree } = await import(pathToFileURL(join(QUIZ, 'src/lib/og/big-mark.ts')).href);
const { ogFonts, rabbitDataUri } = await import(pathToFileURL(join(QUIZ, 'src/lib/og/assets.ts')).href);
const { ImageResponse } = RENDERER === 'vercel' ? await import('@vercel/og') : await import(pathToFileURL(require.resolve('next/og')).href);

// name, mockup, family spec. The numbers are the examples of the mockups (#214, 12 quizzes, 10 questions).
const OTAKUDLE_ONE_PIECE = { id: 'otakudle-one-piece', brand: 'Otakudle', guess: { en: 'One Piece character of the day', fr: '' }, series: { name: 'One Piece' } };
const CASES = [
  ['hub', 'new-hub', () => ogFamily('hub')],
  ['otakuquiz-home', 'new-otakuquiz', () => ogFamily('anime')],
  ['otakuquiz-series', 'new-otakuquiz-series', () => ogFamily('anime-series', { name: 'One Piece', quizCount: 12 })],
  ['otakuquiz-quiz', 'new-otakuquiz-quiz', () => ogFamily('anime-quiz', { title: 'Who said it? Naruto edition', questionCount: 10 })],
  ['otakudle', 'new-otakudle', () => dleFamily({ id: 'otakudle', brand: 'Otakudle', guess: { en: 'Character of the day', fr: '' } }, 'en', 214, [])],
  ['otakudle-one-piece', 'new-otakudle-one-piece', () => dleFamily(OTAKUDLE_ONE_PIECE, 'en', 214, [])],
  ['kpopdle', 'new-kpopdle', () => dleFamily({ id: 'kpopdle-idol', brand: 'Kpopdle', guess: { en: 'Idol of the day', fr: '' } }, 'en', 214, [])],
  ['daily', 'new-daily', () => ogFamily('daily')],
  ['kpopcards', 'new-kpopcards', () => ogFamily('kpopcards')],
  ['gamers-indigo', 'new-gamers-indigo', () => ogFamily('gamers', { accent: '#4F46E5' })],
  ['gamers-teal', 'new-gamers-teal', () => ogFamily('gamers', { accent: '#0F766E' })],
  ['gamers-lime', 'new-gamers-lime', () => ogFamily('gamers', { accent: '#3F7D17' })],
].filter(([n]) => !ONLY || n === ONLY);

async function satori(spec) {
  const fonts = ogFonts(QUIZ).map((f) => ({ ...f }));
  const res = new ImageResponse(bigMarkTree(spec, { rabbit: rabbitDataUri(QUIZ) }), { width: 1200, height: 630, fonts });
  return sharp(Buffer.from(await res.arrayBuffer())).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
}

mkdirSync(REPORT, { recursive: true });
// The chromium the installed playwright wants, else the newest headless shell of the cache (no download from here).
let executablePath;
try { await chromium.launch().then((b) => b.close()); } catch {
  const { readdirSync, existsSync } = await import('node:fs');
  const cache = join(process.env.HOME ?? '', 'Library', 'Caches', 'ms-playwright');
  const dirs = existsSync(cache) ? readdirSync(cache).filter((d) => d.startsWith('chromium_headless_shell-')).sort() : [];
  const last = dirs[dirs.length - 1];
  if (!last) throw new Error('no chromium found: run npx playwright install chromium');
  executablePath = join(cache, last, 'chrome-headless-shell-mac-arm64', 'chrome-headless-shell');
}
const browser = await chromium.launch(executablePath ? { executablePath } : {});
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
const rows = [];
let failed = 0;
for (const [name, mockup, make] of CASES) {
  await page.goto(pathToFileURL(join(MOCKUPS, `${mockup}.html`)).href);
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(async () => { await Promise.all([...document.images].map((i) => i.decode().catch(() => {}))); });
  const ref = await sharp(await page.screenshot({ type: 'png' })).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const mine = await satori(make());
  if (ref.info.width !== 1200 || ref.info.height !== 630 || mine.info.width !== 1200 || mine.info.height !== 630) throw new Error(`${name}: size ${ref.info.width}x${ref.info.height} vs ${mine.info.width}x${mine.info.height}`);
  const diff = Buffer.alloc(1200 * 630 * 4);
  let n = 0, x0 = 1200, y0 = 630, x1 = -1, y1 = -1, sum = 0;
  for (let p = 0; p < 1200 * 630; p++) {
    let d = 0;
    for (let c = 0; c < 3; c++) d = Math.max(d, Math.abs(ref.data[p * 4 + c] - mine.data[p * 4 + c]));
    sum += d;
    if (d > THRESHOLD) {
      n++;
      const x = p % 1200, y = (p / 1200) | 0;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      diff[p * 4] = 255; diff[p * 4 + 1] = 0; diff[p * 4 + 2] = 80; diff[p * 4 + 3] = 255;
    } else {
      const g = Math.round(ref.data[p * 4] * 0.25 + 40);
      diff[p * 4] = g; diff[p * 4 + 1] = g; diff[p * 4 + 2] = g; diff[p * 4 + 3] = 255;
    }
  }
  const side = await sharp({ create: { width: 2410, height: 630, channels: 4, background: '#808080' } })
    .composite([{ input: ref.data, raw: { width: 1200, height: 630, channels: 4 }, left: 0, top: 0 }, { input: mine.data, raw: { width: 1200, height: 630, channels: 4 }, left: 1210, top: 0 }]).png().toBuffer();
  writeFileSync(join(REPORT, `${name}-side.png`), side);
  writeFileSync(join(REPORT, `${name}-diff.png`), await sharp(diff, { raw: { width: 1200, height: 630, channels: 4 } }).png().toBuffer());
  const share = (100 * n) / (1200 * 630);
  rows.push({ name, share, bbox: n ? `${x0},${y0}..${x1},${y1}` : 'none', mean: sum / (1200 * 630) });
  console.log(`${name.padEnd(20)} differ>${THRESHOLD}: ${share.toFixed(3)}%  (${n} px)  bbox ${n ? `x ${x0}-${x1}, y ${y0}-${y1}` : 'none'}  mean ${(sum / (1200 * 630)).toFixed(3)}`);
  if (share > 3) failed++;
}
await browser.close();
console.log(`renderer ${RENDERER}; families over 3 %: ${failed}`);
process.exit(0);
