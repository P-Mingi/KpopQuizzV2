// OTK3 placeholder fit (owner request of 2026-11-27): at each phone width, the width of the placeholder text (same font as the ::placeholder) against the content box of the input, step 1 and step 2, light and dark.
//   BASE=http://localhost:3115 WIDTHS=320,360,375,390,430 node e2e/o1/L1/otk3-measure.mjs
import { chromium } from '@playwright/test';

const BASE = process.env.BASE ?? 'http://localhost:3115';
const WIDTHS = (process.env.WIDTHS ?? '320,360,375,390,430').split(',').map(Number);
const LONG = process.env.LONG ?? 'Fullmetal Alchemist: Brotherhood';
const HIDE = 'nextjs-portal, [data-nextjs-toast], #__next-build-watcher { display: none !important }';

async function guess(page, name) {
  await page.fill('#dle-guess', name);
  await page.waitForSelector('#dle-sugg [role=option]', { timeout: 15000 });
  await page.keyboard.press('Enter');
  await page.waitForTimeout(800);
}
const measure = (extra) => ({ extra, fn: (long) => {
  const input = document.querySelector('#dle-guess');
  const cs = getComputedStyle(input);
  const ph = getComputedStyle(input, '::placeholder');
  const text = input.getAttribute('placeholder') ?? '';
  const s = document.createElement('span');
  s.style.cssText = `position:absolute;visibility:hidden;white-space:pre;font:${ph.fontStyle} ${ph.fontWeight} ${ph.fontSize} ${ph.fontFamily};letter-spacing:${ph.letterSpacing}`;
  const w = (t) => { s.textContent = t; document.body.appendChild(s); const r = s.getBoundingClientRect().width; s.remove(); return r; };
  const content = input.getBoundingClientRect().width - parseFloat(cs.borderLeftWidth) - parseFloat(cs.borderRightWidth) - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const btn = document.querySelector('.hub-dle-inputrow .hub-dle-go')?.getBoundingClientRect();
  const out = { text, font: ph.fontSize, textW: +w(text).toFixed(1), content: +content.toFixed(1), slack: +(content - w(text)).toFixed(1), btnH: btn ? Math.round(btn.height) : null, btnW: btn ? Math.round(btn.width) : null, inputW: +input.getBoundingClientRect().width.toFixed(1), pad: cs.paddingLeft + '/' + cs.paddingRight, docOverflow: document.documentElement.scrollWidth - innerWidth };
  if (long) { const t = text.replace(/ de .*$/, ' de ' + long); out.long = { text: t, textW: +w(t).toFixed(1), slack: +(content - w(t)).toFixed(1) }; }
  return out;
} });

const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined });
for (const scheme of ['light', 'dark']) for (const width of WIDTHS) {
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, colorScheme: scheme, reducedMotion: 'reduce', locale: 'fr-FR' });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/fr/otakudle`, { waitUntil: 'load', timeout: 120000 });
  await page.addStyleTag({ content: HIDE });
  await page.waitForSelector('#dle-guess:not([disabled])', { timeout: 60000 });
  await page.waitForTimeout(600);
  const m = measure();
  const s1 = await page.evaluate(m.fn, null);
  await guess(page, 'Ichigo');
  await guess(page, 'Sasuke');
  await page.waitForTimeout(500);
  const s2 = await page.evaluate(m.fn, LONG);
  const ok1 = s1.slack >= 0, ok2 = s2.slack >= 0;
  console.log(process.env.JSON ? JSON.stringify({ scheme, width, step1: s1, step2: s2 }) : `${scheme} ${width}px  font ${s1.font}  step1 ${s1.textW}/${s1.content} slack ${s1.slack} ${ok1 ? 'FIT' : 'CUT'}  step2 Naruto ${s2.textW}/${s2.content} slack ${s2.slack}  long(${LONG}) ${s2.long.textW} slack ${s2.long.slack}  btn ${s1.btnW}x${s1.btnH} input ${s1.inputW} pad ${s1.pad}`);
  await ctx.close();
}
await browser.close();
