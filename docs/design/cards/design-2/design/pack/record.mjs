// Records a scenario played hands-free with Playwright's recordVideo at 390 x 844, then converts it to H.264 mp4 with ffmpeg.
// node tools/record.mjs --scenario fullart --out clips/fullart.mp4 [--hold 1800] [--q "cards=F"]
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { serve } from './serve.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const scen = arg('scenario', 'everyday'), out = arg('out', `clips/${scen}.mp4`), hold = +arg('hold', 1800), extra = arg('q', '');
const tmp = mkdtempSync('/tmp/claude-0/s/312728239571/scratchpad/rec-');
const srv = await serve(new URL('../../..', import.meta.url).pathname);
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, recordVideo: { dir: tmp, size: { width: 390, height: 844 } } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.error('page error:', e.message));
  const t0 = Date.now();
  await page.goto(`${srv.url}/design/pack/index.html?scenario=${scen}&autoplay=1${extra ? `&${extra}` : ''}`);
  await page.waitForFunction(() => window.__autoDone === true, null, { timeout: 90000, polling: 100 });
  await page.waitForTimeout(hold);
  console.log('played', ((Date.now() - t0) / 1000).toFixed(1), 's');
  await ctx.close();
  const webm = readdirSync(tmp).find((f) => f.endsWith('.webm'));
  // trim the blank first frames (page load), constant 30 fps, H.264 for every player
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', '0.4', '-i', join(tmp, webm), '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-movflags', '+faststart', out]);
  console.log('saved', out);
} finally { await browser.close(); srv.close(); rmSync(tmp, { recursive: true, force: true }); }
