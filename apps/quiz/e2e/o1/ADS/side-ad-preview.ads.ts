// ADS-3 (owner, 2026-12-15): the owner's preview, ?adpreview=1, at the four widths of the brief (390, 820, 1280, 1440), on the ON server (README-RUN.txt).
// The preview forces the eligibility and the ad arm, keeps the real region (Google's consent message in Europe, the GB case), picks the format of the width,
// and asks for test ads (data-adtest="on") with no event at all. The browser
// stays an automated one (navigator.webdriver is true here): the preview does not need the robot check, and no Math.random is faked (the arm is forced).
// Each case plays four quizzes through the "Next quiz" link (a client navigation, as a player does): an ad at the 2nd and the 3rd, none at the 1st and the 4th,
// none during a question for the banner, no horizontal scroll, no layout shift.
import { expect, test } from '@playwright/test';

import type { Page } from '@playwright/test';

const ON = process.env.ADS_ON_URL || 'http://127.0.0.1:3176';
const QUESTIONS = [1, 2, 3].map((i) => ({ question: `Which answer is right in question ${i}?`, options: ['Alpha', 'Beta', 'Gamma', 'Delta'], correct: 0, fun_fact: 'A plain test fact.' }));

/** The fake ad script (as in side-ad.ads.ts): fills every unit pushed, with an iframe of the unit's size. */
const STUB_AD = `
(function () {
  var q = window.adsbygoogle = window.adsbygoogle || [];
  function serve() {
    document.querySelectorAll('ins.adsbygoogle:not([data-ad-status])').forEach(function (u) {
      var f = document.createElement('iframe');
      f.setAttribute('data-stub-ad', '1');
      f.style.cssText = 'width:' + u.style.width + ';height:' + u.style.height + ';border:0;display:block';
      u.appendChild(f);
      u.setAttribute('data-ad-status', 'filled');
    });
  }
  q.loaded = true;
  var n = q.length;
  q.push = function () { n++; setTimeout(serve, 50); return n; };
  if (q.length) setTimeout(serve, 50);
})();
`;

const WIDTHS = [
  { w: 390, h: 844, touch: true, format: '320x100' },
  { w: 820, h: 1180, touch: true, format: '320x100' },
  { w: 1280, h: 800, touch: false, format: '160x600' },
  { w: 1440, h: 900, touch: false, format: '300x600' },
] as const;

async function start(page: Page): Promise<void> {
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: 'Start quiz' }).first().click();
  await page.locator('.p4-qq').waitFor();
}

async function finish(page: Page): Promise<void> {
  for (let i = 0; i < QUESTIONS.length; i++) {
    await page.locator('.p4-ans').first().click();
    await page.locator('.p4-nextrow button').click();
    if (i < QUESTIONS.length - 1) await page.locator('.p4-qq').filter({ hasText: `question ${i + 2}` }).waitFor();
  }
  await page.locator('[data-phase="result"]').waitFor();
}

/** From the end screen, the first link of "Keep playing" to a quiz not played yet in this visit (a client navigation, as a player does), then Start. The
 *  fake data's "Next quiz" of quiz 2 is quiz 1 again, so the first new quiz is followed, not the first link. Returns its number. */
async function next(page: Page, played: number[]): Promise<number> {
  const fresh = async (scope: string): Promise<number | undefined> => {
    const hrefs = await page.locator(`${scope} a[href^="/q/bts-quiz-"]`).evaluateAll((els) => els.map((e) => e.getAttribute('href') ?? ''));
    return hrefs.map((h) => Number(/bts-quiz-(\d+)$/.exec(h)?.[1] ?? 0)).find((x) => x > 0 && !played.includes(x));
  };
  let n = await fresh('.p4-keep');
  let scope = '.p4-keep';
  if (!n) {
    // Nothing new in "Keep playing": the group page ("All BTS quizzes"), still a client navigation.
    await page.locator('.p4-keep a[href="/bts-quiz"]').first().click();
    await page.waitForURL(/\/bts-quiz$/);
    scope = 'main';
    await page.locator(`${scope} a[href^="/q/bts-quiz-"]`).first().waitFor();
    n = await fresh(scope);
  }
  if (!n) throw new Error('no new quiz to play');
  const link = page.locator(`${scope} a[href="/q/bts-quiz-${n}"]`).first();
  await link.scrollIntoViewIfNeeded();
  await link.click();
  await page.waitForURL(new RegExp(`/q/bts-quiz-${n}$`));
  await page.getByText(`BTS quiz number ${n}`).first().waitFor();
  await start(page);
  played.push(n);
  return n;
}

const noHScroll = (page: Page): Promise<boolean> => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
/** The layout shifts with no recent input since `t` (performance.now() of this page): from the moment the ad may come, as side-ad.ads.ts measures it. */
const shifts = (page: Page, t: number): Promise<Array<{ value: number; nodes: string[] }>> =>
  page.evaluate((from) => ((window as unknown as { __shifts: Array<{ value: number; input: boolean; t: number; nodes: string[] }> }).__shifts).filter((s) => !s.input && s.t >= from), t);
const now = (page: Page): Promise<number> => page.evaluate(() => performance.now());
const adEvents = (page: Page): Promise<number> =>
  page.evaluate(() => ((window as unknown as { vaq?: unknown[][] }).vaq ?? []).filter((e) => e[0] === 'event' && (e[1] as { name?: string })?.name === 'side_ad_test').length);

for (const v of WIDTHS) {
  test(`${v.w}: preview, ${v.format} at the 2nd and the 3rd quiz, none at the 1st and the 4th`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: v.w, height: v.h }, deviceScaleFactor: 1, extraHTTPHeaders: { 'x-vercel-ip-country': 'US' }, ...(v.touch ? { hasTouch: true, isMobile: true } : {}) });
    const page = await ctx.newPage();
    await ctx.route(/googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/, (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: STUB_AD }));
    await ctx.route(/(fundingchoicesmessages\.google\.com|doubleclick\.net|google\.com\/pagead)/, (r) => r.abort());
    await ctx.route('**/api/quiz/*/questions', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ questions: QUESTIONS, settings: { timer: false, timer_seconds: 15, shuffle: false, show_answers: true }, quiz_type: 'multiple_choice' }) }));
    const asked: string[] = [];
    page.on('request', (r) => { if (/side-eligibility/.test(r.url())) asked.push(r.url()); });
    await page.addInitScript(() => {
      (window as unknown as { __shifts: unknown[] }).__shifts = [];
      try {
        new PerformanceObserver((list) => {
          for (const e of list.getEntries() as unknown as Array<{ value: number; hadRecentInput: boolean; sources?: Array<{ node?: Element }> }>) {
            (window as unknown as { __shifts: unknown[] }).__shifts.push({ value: e.value, input: e.hadRecentInput, t: (e as unknown as { startTime: number }).startTime, nodes: (e.sources ?? []).map((x) => (x.node && ((x.node as Element).getAttribute?.('data-testid') || (x.node as Element).className)) || String(x.node?.nodeName)) });
          }
        }).observe({ type: 'layout-shift', buffered: true });
      } catch { /* no layout-shift support */ }
    });
    const rail = page.getByTestId('quiz-side-ad');
    const banner = page.getByTestId('quiz-inline-ad');
    const inline = v.format === '320x100';
    const ad = inline ? banner : rail;

    // 1st quiz: no ad anywhere
    await page.goto(`${ON}/q/bts-quiz-1?adpreview=1`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Start quiz' }).first().waitFor();
    await page.waitForFunction(() => document.querySelector('[data-p4-quiz]') !== null);
    await start(page);
    await page.waitForTimeout(1500);
    await expect(rail).toHaveCount(0);
    await finish(page);
    await expect(banner).toHaveCount(0);

    const played = [1];
    for (const n of [2, 3]) {
      await next(page, played);
      // the rail may come once the question is on screen; the banner once the end screen is
      let t = await now(page);
      if (inline) {
        // never during a question
        await page.waitForTimeout(1500);
        await expect(rail).toHaveCount(0);
        await expect(banner).toHaveCount(0);
        await finish(page);
        t = await now(page);
        await ad.scrollIntoViewIfNeeded();
      }
      await expect(ad).toHaveAttribute('data-status', 'filled', { timeout: 15_000 });
      await expect(ad).toHaveAttribute('data-format', v.format);
      await expect(ad.getByText('Advertisement', { exact: true })).toBeVisible();
      await expect(ad.locator('ins')).toHaveAttribute('data-adtest', 'on');
      const box = (await ad.locator('ins').boundingBox())!;
      expect([Math.round(box.width), Math.round(box.height)], `quiz ${n}`).toEqual(v.format.split('x').map(Number));
      if (inline) {
        // under "Keep playing", centred, 48 px from the links above and the buttons below, not sticky
        const g = await page.evaluate(() => {
          const a = document.querySelector('[data-testid="quiz-inline-ad"]')!.getBoundingClientRect();
          const keep = document.querySelector('.p4-keep')!.getBoundingClientRect();
          const after = [...document.querySelectorAll('button, a')].map((b) => b.getBoundingClientRect()).filter((r) => r.top >= a.bottom && r.height > 0).map((r) => r.top);
          return { top: a.top, bottom: a.bottom, left: a.left, right: a.right, vw: document.documentElement.clientWidth, keepBottom: keep.bottom, nextTop: Math.min(...after), pos: getComputedStyle(document.querySelector('[data-testid="quiz-inline-ad"]')!).position };
        });
        expect(g.top - g.keepBottom).toBeGreaterThanOrEqual(48);
        expect(g.nextTop - g.bottom).toBeGreaterThanOrEqual(48);
        expect(Math.abs(g.left - (g.vw - g.right))).toBeLessThanOrEqual(1);
        expect(g.pos).toBe('static');
      } else {
        // beside the column: 48 px right of the answer buttons, inside the window
        const g = await page.evaluate(() => {
          const btns = [...document.querySelectorAll('.p4-ans, .p4-nextrow button, .p4-gbar button')].map((b) => b.getBoundingClientRect().right);
          const r = document.querySelector('[data-testid="quiz-side-ad"]')!.getBoundingClientRect();
          return { gap: r.left - Math.max(...btns), right: r.right, vw: document.documentElement.clientWidth };
        });
        expect(g.gap).toBeGreaterThanOrEqual(48);
        expect(g.right).toBeLessThanOrEqual(g.vw);
        await finish(page);
      }
      expect(await noHScroll(page), `quiz ${n}`).toBe(true);
      const sh = await shifts(page, t);
      expect(sh.reduce((a, x) => a + x.value, 0), `quiz ${n}: ${JSON.stringify(sh)}`).toBe(0);
    }

    // 4th quiz: nothing
    await next(page, played);
    await page.waitForTimeout(1500);
    await expect(rail).toHaveCount(0);
    await finish(page);
    await page.waitForTimeout(800);
    await expect(banner).toHaveCount(0);
    expect(await noHScroll(page)).toBe(true);

    // the preview: the route asked once (for the region), no event, nothing stored
    expect(asked).toHaveLength(1);
    expect(await adEvents(page)).toBe(0);
    expect(await page.evaluate(() => localStorage.getItem('kq_visit'))).toBeNull();
    await ctx.close();
  });
}

/** Google's consent message (TCF v2), as side-ad-consent.ads.ts stubs it: the page answers through window.__tcfAnswer. */
const TCF = `
(function () {
  var listeners = [];
  window.__tcfCalls = 0;
  window.__tcfLast = null;
  window.__tcfapi = function (cmd, v, cb) {
    if (cmd !== 'addEventListener') return;
    window.__tcfCalls++;
    listeners.push(cb);
    if (window.__tcfLast) cb(window.__tcfLast, true);
  };
  window.__tcfAnswer = function (tc) { window.__tcfLast = tc; listeners.forEach(function (cb) { cb(tc, true); }); };
})();
`;

test('GB: the preview keeps the consent region, so Google\'s message comes first, then the test ad (here a refusal: limited, non personalised)', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, extraHTTPHeaders: { 'x-vercel-ip-country': 'GB' } });
  const page = await ctx.newPage();
  await ctx.route(/googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/, (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: STUB_AD }));
  await ctx.route(/(fundingchoicesmessages\.google\.com|doubleclick\.net|google\.com\/pagead)/, (r) => r.abort());
  await ctx.route('**/api/quiz/*/questions', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ questions: QUESTIONS, settings: { timer: false, timer_seconds: 15, shuffle: false, show_answers: true }, quiz_type: 'multiple_choice' }) }));
  await page.addInitScript(TCF);
  const rail = page.getByTestId('quiz-side-ad');
  await page.goto(`${ON}/q/bts-quiz-1?adpreview=1`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Start quiz' }).first().waitFor();
  await page.waitForFunction(() => document.querySelector('[data-p4-quiz]') !== null);
  await start(page);
  await finish(page);
  await next(page, [1]);
  // the message is asked, the requests are paused, nothing is drawn before its answer
  await expect.poll(() => page.evaluate(() => (window as unknown as { __tcfCalls: number }).__tcfCalls), { timeout: 10_000 }).toBeGreaterThan(0);
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => (window as unknown as { adsbygoogle?: { pauseAdRequests?: number } }).adsbygoogle?.pauseAdRequests)).toBe(1);
  await expect(rail).toHaveCount(0);
  // the answer: a refusal; the test ad comes, non personalised, and nothing is stored
  await page.evaluate(() => (window as unknown as { __tcfAnswer: (t: unknown) => void }).__tcfAnswer({ gdprApplies: true, eventStatus: 'useractioncomplete', purpose: { consents: { '1': false } } }));
  await expect(rail).toHaveAttribute('data-status', 'filled', { timeout: 10_000 });
  await expect(rail.locator('ins')).toHaveAttribute('data-adtest', 'on');
  // adsbygoogle is an array: its two flags are read one by one (an array serialises without them)
  expect(await page.evaluate(() => { const a = (window as unknown as { adsbygoogle: { requestNonPersonalizedAds?: number; pauseAdRequests?: number } }).adsbygoogle; return { npa: a.requestNonPersonalizedAds, paused: a.pauseAdRequests }; })).toEqual({ npa: 1, paused: 0 });
  expect(await adEvents(page)).toBe(0);
  expect(await page.evaluate(() => localStorage.getItem('kq_visit'))).toBeNull();
  await ctx.close();
});
