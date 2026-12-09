// ADS-READY-1 part B (lane C): measures the real quiz column of a served kpop build, per phase and per window width, and the right gutter beside it.
//   node e2e/o1/ADS/measure-column.mjs http://127.0.0.1:3175 [chromium path]
import { chromium } from '@playwright/test';

const base = process.argv[2] || 'http://127.0.0.1:3175';
const exec = process.argv[3] || process.env.ADS_CHROMIUM || undefined;
const QUESTIONS = [1, 2, 3].map((i) => ({ question: `Which answer is right in question ${i}?`, options: ['Alpha', 'Beta', 'Gamma', 'Delta'], correct: 0, fun_fact: 'A plain test fact.' }));
const browser = await chromium.launch(exec ? { executablePath: exec } : {});
const out = [];
for (const width of [1280, 1440, 1536, 1680, 1920]) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 1 });
  await ctx.route('**/api/quiz/*/questions', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ questions: QUESTIONS, settings: { timer: false, timer_seconds: 15, shuffle: false, show_answers: true }, quiz_type: 'multiple_choice' }) }));
  const page = await ctx.newPage();
  await page.goto(`${base}/q/bts-quiz-1`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Start quiz' }).first().waitFor();
  await page.waitForTimeout(800);
  const snap = (sel) => page.evaluate((s) => {
    const run = document.querySelector('[data-p4-quiz]');
    const cw = document.documentElement.clientWidth;
    let maxRight = 0; let widest = '';
    for (const e of run.querySelectorAll(s)) {
      const r = e.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (getComputedStyle(e).position === 'fixed') continue;
      if (r.right > maxRight) { maxRight = r.right; widest = e.className || e.tagName; }
    }
    const rr = run.getBoundingClientRect();
    return { cw, runLeft: rr.left, runRight: rr.right, center: rr.left + rr.width / 2, maxRight: Math.round(maxRight * 10) / 10, widest: String(widest).slice(0, 40), gutter: Math.round((cw - maxRight) * 10) / 10 };
  }, sel);
  const row = { width, intro: await snap('*') };
  await page.getByRole('button', { name: 'Start quiz' }).first().click();
  await page.locator('.p4-qq').waitFor();
  await page.waitForTimeout(500);
  row.play = await snap('.p4-ans, .p4-answers, .p4-qq, .p4-gbar-in, .p4-play-in');
  row.playButtons = await snap('.p4-ans');
  for (let i = 0; i < 3; i++) {
    await page.locator('.p4-ans').first().click();
    row.playAnswered = await snap('.p4-ans, .p4-nextrow button, .p4-fact');
    await page.locator('.p4-nextrow button').click();
    if (i < 2) await page.locator('.p4-qq').filter({ hasText: `question ${i + 2}` }).waitFor();
  }
  await page.locator('[data-phase="result"]').waitFor();
  await page.waitForTimeout(800);
  row.result = await snap('*');
  out.push(row);
  await ctx.close();
}
await browser.close();
console.log(JSON.stringify(out, null, 1));
