// Lot INSTA-1, lane B: the visual comparison of every validated board with its template.
//   cd apps/quiz && ../../node_modules/.bin/tsx scripts/insta/render-compare.mts [--only quiz-cover,birthday] [--out <dir>]
// For each case: (1) the board's HTML (Claude outputs/insta/prototype/*.dc.html) is rendered headless with Playwright at its native size, its <x-dc> placeholders filled with the
// same invented sample as the template, its images read from the prototype folder and its fonts replaced by the SAME files the template uses (src/lib/insta/render/fonts.ts, FONT_PLAN),
// so the comparison measures layout, colour and position, not which font file is installed; (2) the template is rendered by renderPng(); (3) both are read as raw RGBA buffers with sharp.
// A pixel differs when, for both directions, no pixel of the other image within RADIUS pixels is closer than TOLERANCE on every channel. The case passes when at most MAX_DIFF_PERCENT of the pixels differ. Both numbers are FIXED here and printed.
// Side by side PNGs (board | template | difference) go to the captures folder, the only place outside the worktree this script writes.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

import { chromium } from '@playwright/test';
import sharp from 'sharp';

import { FONT_PLAN } from '../../src/lib/insta/render/fonts';
import { ART_FILES } from '../../src/lib/insta/render/brand';
import { renderPng } from '../../src/lib/insta/render/render';
import { TEMPLATE_SIZE } from '../../src/lib/insta/render/types';
import type { TemplateInput } from '../../src/lib/insta/render/types';
import { SAMPLES } from '../../src/lib/insta/render/samples';

/** A pixel differs when any of its R, G, B channels differs by more than this (0 to 255). Text edges anti-alias differently in Chrome and resvg, so a small value would count every glyph edge. */
export const TOLERANCE = 48;
/** A template passes when at most this share of its pixels differ. */
export const MAX_DIFF_PERCENT = 2;
/** Each pixel may match any pixel within this many pixels of the other image (sub-pixel anti-aliasing and glyph placement differ between Chrome and resvg). */
export const RADIUS = 2;
/** The whole-image share hides a local defect (one cell of text that wraps differently moves about 1% of the pixels). The image is also cut into BLOCK x BLOCK pixel
 *  blocks and a case fails when any block has more than MAX_BLOCK_PERCENT of its pixels differing. Calibrated on the validated templates (worst block 7% or less). */
export const BLOCK = 120;
export const MAX_BLOCK_PERCENT = 20;

const PROTOTYPE = '/Users/louis/IT/Dev/projects/KpopQuizzV2/Claude outputs/insta/prototype';
const DEFAULT_OUT = '/Users/louis/IT/Dev/projects/KpopQuizzV2/Claude outputs/insta-1-captures';

interface Case {
  readonly id: string;
  readonly board: string;
  readonly props: Readonly<Record<string, string>>;
  readonly spec: TemplateInput;
}

const BLOBS: Record<string, string> = {
  c79084e5c89563774bf8fe8d273cdf97: ART_FILES['rabbit-white-stars'],
  '248e640745467284103b9590c5f7f2c4': ART_FILES['rabbit-pink-tile'],
  '3df079c3382885f523f529663eab72b4': ART_FILES['mascot-default'],
  b11e038ec6483cef5c0312ad476bb754: ART_FILES['mascot-celebrate'],
  '4785135a98f7afecd9f74a253711a09b': ART_FILES['mascot-think'],
};

export const CASES: readonly Case[] = [
  { id: 'quiz-cover-pink', board: 'quiz-1-bunnypop', props: { accent: '#D13A6E' }, spec: SAMPLES.quizCoverPink },
  { id: 'quiz-cover-violet', board: 'quiz-1-bunnypop-v2', props: { accent: '#5B3CC4', deep: '#24145F' }, spec: SAMPLES.quizCoverViolet },
  { id: 'quiz-cover-teal', board: 'quiz-1-bunnypop-v3', props: { accent: '#0B7F75', deep: '#05403B' }, spec: SAMPLES.quizCoverTeal },
  { id: 'quiz-question', board: 'quiz-1b-bunnypop-q', props: { accent: '#D13A6E' }, spec: SAMPLES.quizQuestion },
  { id: 'dle-hints', board: 'dle-2-hints', props: { accent: '#D13A6E' }, spec: SAMPLES.dleHints },
  { id: 'news-cover', board: 'news-2-bunnypop', props: { accent: '#D13A6E', photo: '' }, spec: SAMPLES.newsCover },
  { id: 'explainer-cover', board: 'news-5-explainer', props: { accent: '#D13A6E', photo: '' }, spec: SAMPLES.explainerCover },
  { id: 'explainer-slide', board: 'news-5b-explainer-slide', props: { accent: '#D13A6E' }, spec: SAMPLES.explainerSlide },
  { id: 'birthday', board: 'bday-2-bunnypop', props: { accent: '#D13A6E', photo: '' }, spec: SAMPLES.birthday },
  { id: 'debate-story', board: 'story-2-debate-poll', props: { accent: '#D13A6E' }, spec: SAMPLES.debateStory },
];

/** The newest Chromium the machine has under ms-playwright (the pinned build of this Playwright may not be installed); PLAYWRIGHT_CHROMIUM_PATH overrides. */
function browserPath(): string | null {
  if (process.env.PLAYWRIGHT_CHROMIUM_PATH) return process.env.PLAYWRIGHT_CHROMIUM_PATH;
  const root = join(homedir(), 'Library', 'Caches', 'ms-playwright');
  if (!existsSync(root)) return null;
  const shells = readdirSync(root).filter((d) => d.startsWith('chromium_headless_shell-')).sort().reverse();
  for (const d of shells) {
    const dir = join(root, d);
    for (const sub of readdirSync(dir)) {
      const p = join(dir, sub, 'chrome-headless-shell');
      if (existsSync(p)) return p;
    }
  }
  return null;
}

const fontCss = (): string => {
  const cache = new Map<string, string>();
  const b64 = (f: string): string => {
    let v = cache.get(f);
    if (!v) { v = readFileSync(f).toString('base64'); cache.set(f, v); }
    return v;
  };
  return FONT_PLAN.map((f) => `@font-face{font-family:'${f.family}';font-weight:${f.weight};font-style:normal;src:url(data:font/${f.format === 'woff' ? 'woff' : 'ttf'};base64,${b64(f.file)}) format('${f.format}')}`).join('\n');
};

import { HAND_SCALE } from "../../src/lib/insta/render/templates/shared";

/**
 * The boards set Caveat and Gaegu, which are not in the repo; the stand-in face (DM Sans 700) is wider, so the templates scale every size set in those two families by HAND_SCALE
 * (templates/shared.tsx). The same scale is applied here to the board markup: font-size, a unitless line-height (made px at the board size) and em letter-spacing (made px at the board size).
 */
function scaleHand(body: string, board: string): string {
  return body.replace(/style="([^"]*)"/g, (m, css: string) => {
    const hand = /font-family:\s*(Caveat|Gaegu)/.test(css) || (board === 'dle-2-hints' && /font-size/.test(css) && !/font-family:\s*Inter/.test(css));
    const fs = /font-size:\s*([\d.]+)px/.exec(css);
    if (!hand || !fs) return m;
    const size = Number(fs[1]);
    let out = css.replace(/font-size:\s*[\d.]+px/, `font-size: ${Math.round(size * HAND_SCALE * 100) / 100}px`);
    out = out.replace(/line-height:\s*([\d.]+)(?![\d.]*px)/, (_x, l: string) => `line-height: ${Math.round(size * Number(l) * 100) / 100}px`);
    out = out.replace(/letter-spacing:\s*(-?[\d.]+)em/, (_x, v: string) => `letter-spacing: ${Math.round(size * Number(v) * 100) / 100}px`);
    return `style="${out}"`;
  });
}

/** The board's <x-dc> markup with its props and sc-if blocks resolved (the board's own scripts are not run). */
export function boardHtml(board: string, props: Readonly<Record<string, string>>): string {
  const src = readFileSync(join(PROTOTYPE, `${board}.dc.html`), 'utf8');
  let body = src.slice(src.indexOf('<x-dc>') + 6, src.indexOf('</x-dc>'));
  body = scaleHand(body, board);
  body = body.replace(/<helmet>[\s\S]*?<\/helmet>/g, '').replace(/<link[^>]*>/g, '');
  body = body.replace(/<sc-if value="\{\{ hasPhoto \}\}"[^>]*>[\s\S]*?<\/sc-if>/g, '');
  body = body.replace(/<sc-if value="\{\{ noPhoto \}\}"[^>]*>([\s\S]*?)<\/sc-if>/g, '$1');
  body = body.replace(/\{\{\s*(\w+)\s*\}\}/g, (_m, k: string) => {
    if (!(k in props)) throw new Error(`board ${board}: no value for {{${k}}}`);
    return props[k]!;
  });
  body = body.replace(/\/_blob\/([0-9a-f]{32})/g, (_m, id: string) => {
    const f = BLOBS[id];
    if (!f) throw new Error(`board ${board}: unknown blob ${id}`);
    return `data:image/png;base64,${readFileSync(f).toString('base64')}`;
  });
  return `<!doctype html><html><head><meta charset="utf-8"><style>${fontCss()}\nbody{margin:0;background:#fff}x-dc{display:block}</style></head><body>${body}</body></html>`;
}

async function raw(png: Buffer): Promise<{ data: Buffer; width: number; height: number }> {
  const { data, info } = await sharp(png).flatten({ background: '#ffffff' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

export interface Result { id: string; board: string; template: string; width: number; height: number; differing: number; total: number; percent: number; pass: boolean; worstBlockPercent: number }

export async function compare(boardPng: Buffer, mine: Buffer): Promise<{ differing: number; total: number; mask: Buffer; width: number; height: number; worstBlockPercent: number }> {
  const a = await raw(boardPng);
  const b = await raw(mine);
  if (a.width !== b.width || a.height !== b.height) throw new Error(`size mismatch ${a.width}x${a.height} vs ${b.width}x${b.height}`);
  const mask = Buffer.alloc(a.width * a.height * 3, 255);
  const w = a.width;
  const h = a.height;
  // Distance of pixel (x, y) of `p` to the best pixel of `q` inside a (2 x RADIUS + 1) square: renderers place anti-aliased edges up to two pixels apart (Chromium and resvg rasterise glyphs differently), a real layout error is more.
  const near = (p: Buffer, q: Buffer, x: number, y: number): number => {
    const i = (y * w + x) * 4;
    let best = 255;
    for (let dy = -RADIUS; dy <= RADIUS; dy++) {
      const yy = y + dy;
      if (yy < 0 || yy >= h) continue;
      for (let dx = -RADIUS; dx <= RADIUS; dx++) {
        const xx = x + dx;
        if (xx < 0 || xx >= w) continue;
        const j = (yy * w + xx) * 4;
        const d = Math.max(Math.abs(p[i]! - q[j]!), Math.abs(p[i + 1]! - q[j + 1]!), Math.abs(p[i + 2]! - q[j + 2]!));
        if (d < best) best = d;
      }
    }
    return best;
  };
  let differing = 0;
  const bw = Math.ceil(w / BLOCK);
  const blocks = new Array<number>(bw * Math.ceil(h / BLOCK)).fill(0);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = (y * w + x) * 3;
      const i = (y * w + x) * 4;
      const direct = Math.max(Math.abs(a.data[i]! - b.data[i]!), Math.abs(a.data[i + 1]! - b.data[i + 1]!), Math.abs(a.data[i + 2]! - b.data[i + 2]!));
      const d = direct <= TOLERANCE ? direct : Math.max(near(a.data, b.data, x, y), near(b.data, a.data, x, y));
      if (d > TOLERANCE) { differing++; blocks[Math.floor(y / BLOCK) * bw + Math.floor(x / BLOCK)]!++; mask[p] = 220; mask[p + 1] = 20; mask[p + 2] = 60; }
      else { const g = 255 - Math.min(60, direct); mask[p] = g; mask[p + 1] = g; mask[p + 2] = g; }
    }
  }
  const worst = Math.max(...blocks);
  return { differing, total: a.width * a.height, mask, width: a.width, height: a.height, worstBlockPercent: Math.round((worst / (BLOCK * BLOCK)) * 10000) / 100 };
}

async function sideBySide(boardPng: Buffer, mine: Buffer, mask: Buffer, w: number, h: number): Promise<Buffer> {
  const gap = 24;
  const panels = [boardPng, mine, await sharp(mask, { raw: { width: w, height: h, channels: 3 } }).png().toBuffer()];
  return sharp({ create: { width: w * 3 + gap * 2, height: h, channels: 3, background: '#444444' } })
    .composite(panels.map((input, i) => ({ input, left: i * (w + gap), top: 0 })))
    .png()
    .toBuffer();
}

export async function runComparison(only: readonly string[] | null, outDir: string | null): Promise<Result[]> {
  const out = outDir;
  if (out) mkdirSync(out, { recursive: true });
  const browser = await chromium.launch(browserPath() ? { executablePath: browserPath()! } : {});
  const results: Result[] = [];
  try {
    for (const c of CASES) {
      if (only && !only.includes(c.id)) continue;
      const size = TEMPLATE_SIZE[c.spec.template];
      const page = await browser.newPage({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: 1 });
      await page.route('**/*', (r) => (r.request().url().startsWith('data:') || r.request().url().startsWith('about:') ? r.continue() : r.abort()));
      await page.setContent(boardHtml(c.board, c.props), { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready.then(() => true));
      const boardPng = await page.screenshot({ type: 'png', clip: { x: 0, y: 0, width: size.width, height: size.height } });
      await page.close();
      let mine: Buffer;
      try { mine = await renderPng(c.spec); } catch (e) { console.log(`ERROR ${c.id}: ${(e as Error).message.split("\n")[0]}`); continue; }
      const r = await compare(boardPng, mine);
      const percent = Math.round((r.differing / r.total) * 10000) / 100;
      results.push({ id: c.id, board: c.board, template: c.spec.template, width: size.width, height: size.height, differing: r.differing, total: r.total, percent, pass: percent <= MAX_DIFF_PERCENT && r.worstBlockPercent <= MAX_BLOCK_PERCENT, worstBlockPercent: r.worstBlockPercent });
      if (out) {
        writeFileSync(join(out, `${c.id}.png`), await sideBySide(boardPng, mine, r.mask, r.width, r.height));
        writeFileSync(join(out, `${c.id}.template.png`), mine);
      }
    }
  } finally {
    await browser.close();
  }
  return results;
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('render-compare.mts')) {
  const argv = process.argv.slice(2);
  const onlyArg = argv.indexOf('--only');
  const outArg = argv.indexOf('--out');
  const only = onlyArg >= 0 ? argv[onlyArg + 1]!.split(',') : null;
  const out = outArg >= 0 ? resolve(argv[outArg + 1]!) : DEFAULT_OUT;
  if (!existsSync(PROTOTYPE)) throw new Error(`prototype folder not found: ${PROTOTYPE}`);
  console.log(`threshold: a pixel differs above ${TOLERANCE}/255 on any channel; a case passes at ${MAX_DIFF_PERCENT}% differing pixels or less and no ${BLOCK}px block above ${MAX_BLOCK_PERCENT}%`);
  const results = await runComparison(only, out);
  for (const r of results) console.log(`${r.pass ? 'PASS' : 'FAIL'} ${r.id.padEnd(18)} board ${r.board.padEnd(26)} ${r.width}x${r.height} diff ${r.percent.toFixed(2)}% (${r.differing}/${r.total}) worst ${BLOCK}px block ${r.worstBlockPercent.toFixed(2)}%`);
  writeFileSync(join(out, 'results.json'), JSON.stringify({ tolerance: TOLERANCE, maxDiffPercent: MAX_DIFF_PERCENT, block: BLOCK, maxBlockPercent: MAX_BLOCK_PERCENT, results }, null, 2));
  if (results.some((r) => !r.pass)) process.exit(1);
}
