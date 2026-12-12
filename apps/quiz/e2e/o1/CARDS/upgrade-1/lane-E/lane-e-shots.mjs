// CARDS-UPGRADE-1 lane E: screenshots and axe of the four new faces plus the quiz shelf, at 390 and 1280, from a static page of invented fixtures (no server, no network).
// 1. Copy render-proof.src.txt to apps/quiz/src/lib/kpopcards/zz-render-proof.test.ts and run:
//      PROOF_HTML=<file.html> node_modules/.bin/vitest run src/lib/kpopcards/zz-render-proof.test.ts   (then delete the copy)
// 2. From apps/quiz: node e2e/o1/CARDS/upgrade-1/lane-E/lane-e-shots.mjs <file.html> <outdir>
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { chromium } from '@playwright/test';

const [HTML, OUT] = process.argv.slice(2);
fs.mkdirSync(OUT, { recursive: true });
const cfg = fs.realpathSync(path.join(process.cwd(), 'node_modules/eslint-config-next'));
const AXE = createRequire(createRequire(path.join(cfg, 'index.js')).resolve('eslint-plugin-jsx-a11y')).resolve('axe-core');
const browser = await chromium.launch({ channel: 'chrome' });
let bad = 0;
for (const w of [390, 1280]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: w === 390 ? 900 : 800 }, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.goto('file://' + path.resolve(HTML));
  await page.addScriptTag({ path: AXE });
  const v = await page.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}/${x.impact} x${x.nodes.length}`));
  const over = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  console.log(v.length === 0 && !over ? 'PASS' : 'FAIL', `faces ${w}: axe serious/critical=${v.length} ${v.join('; ')} horizontalOverflow=${over}`);
  if (v.length || over) bad++;
  await page.screenshot({ path: path.join(OUT, `faces-${w}.png`), fullPage: true });
  await ctx.close();
}
await browser.close();
process.exit(bad ? 1 : 0);
