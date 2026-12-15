// ADS-READY-1 part B (lane C): the side ad test in a real browser, against a served kpop build and a fake ad unit.
// Servers (ports of lane C, see README-RUN.txt):
//   ADS_ON_URL     a build with NEXT_PUBLIC_NET_QUIZ_SIDE_AD=1 and the slot, served with NET_QUIZ_SIDE_AD=1       (default http://127.0.0.1:3176)
//   ADS_CUT_URL    the same build served with NET_QUIZ_SIDE_AD=0 (the kill switch)                               (default http://127.0.0.1:3177)
//   ADS_OFF_URL    a build WITHOUT the public flag (what production is today)                                    (default http://127.0.0.1:3175)
// The ad script and the consent message are answered by a local stub: no real request to Google (the test fails if one leaves the browser).
import { mkdirSync } from 'node:fs';
import path from 'node:path';

import { expect, test } from '@playwright/test';

import type { Browser, BrowserContext, Page } from '@playwright/test';

const ON = process.env.ADS_ON_URL || 'http://127.0.0.1:3176';
const CUT = process.env.ADS_CUT_URL || 'http://127.0.0.1:3177';
const OFF = process.env.ADS_OFF_URL || 'http://127.0.0.1:3175';
const SHOTS = process.env.ADS_SHOTS || '';
const Q = (n: number): string => `/q/bts-quiz-${n}`;
const GOOGLE = /googlesyndication\.com|fundingchoicesmessages\.google\.com|doubleclick\.net|google\.com\/pagead/;

const QUESTIONS = [1, 2, 3].map((i) => ({ question: `Which answer is right in question ${i}?`, options: ['Alpha', 'Beta', 'Gamma', 'Delta'], correct: 0, fun_fact: 'A plain test fact.' }));

type Fill = 'filled' | 'unfilled' | 'blocked';
interface Opts {
  arm?: 'ad' | 'control';
  fill?: Fill;
  robot?: boolean;
  blockStorage?: boolean;
  country?: string;
  /** Hover and a fine pointer are the desktop default of Desktop Chrome. */
  touch?: boolean;
}

/** The fake ad script: reads the queue the page pushed, and answers it like the real one does (a status on the unit, an iframe in it). */
const STUB_AD = (fill: string): string => `
(function () {
  var q = window.adsbygoogle = window.adsbygoogle || [];
  var fill = ${JSON.stringify(fill)};
  function serve() {
    var units = document.querySelectorAll('ins.adsbygoogle:not([data-ad-status])');
    units.forEach(function (u) {
      if (fill === 'unfilled') { u.setAttribute('data-ad-status', 'unfilled'); return; }
      var f = document.createElement('iframe');
      f.setAttribute('data-stub-ad', '1');
      // ADS-3: the size of the unit it fills (300 x 600, 160 x 600 or 320 x 100).
      f.style.cssText = 'width:' + (u.style.width || '300px') + ';height:' + (u.style.height || '600px') + ';border:0;display:block';
      f.srcdoc = '<body style="margin:0;background:#dcd6f7;font:600 18px sans-serif;display:flex;align-items:center;justify-content:center;height:100vh">Test ad 300 x 600</body>';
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

async function prepare(browser: Browser, o: Opts & { viewport: { width: number; height: number } }): Promise<{ ctx: BrowserContext; page: Page; google: string[] }> {
  const ctx = await browser.newContext({
    viewport: o.viewport,
    deviceScaleFactor: 1,
    extraHTTPHeaders: { 'x-vercel-ip-country': o.country ?? 'US' },
    ...(o.touch ? { hasTouch: true, isMobile: true } : {}),
  });
  const page = await ctx.newPage();
  const google: string[] = [];
  page.on('request', (r) => { if (GOOGLE.test(r.url())) google.push(r.url()); });
  await ctx.route(/googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/, async (r) => {
    if (o.fill === 'blocked') return r.abort('blockedbyclient');
    return r.fulfill({ status: 200, contentType: 'application/javascript', body: STUB_AD(o.fill ?? 'filled') });
  });
  await ctx.route(/fundingchoicesmessages\.google\.com/, (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
  await ctx.route(/(doubleclick\.net|google\.com\/pagead)/, (r) => r.abort());
  await ctx.route('**/api/quiz/*/questions', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ questions: QUESTIONS, settings: { timer: false, timer_seconds: 15, shuffle: false, show_answers: true }, quiz_type: 'multiple_choice' }) }));
  const rnd = o.arm === 'control' ? 0.99 : 0.01;
  await page.addInitScript(({ rnd: r, robot, block }) => {
    Math.random = () => r;
    Object.defineProperty(navigator, 'webdriver', { get: () => robot });
    if (block) Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } });
    // layout shifts after the first question, with the nodes they hit
    (window as unknown as { __shifts: unknown[] }).__shifts = [];
    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries() as unknown as Array<{ value: number; hadRecentInput: boolean; startTime: number; sources?: Array<{ node?: Element }> }>) {
          (window as unknown as { __shifts: unknown[] }).__shifts.push({ value: e.value, input: e.hadRecentInput, t: e.startTime, nodes: (e.sources ?? []).map((s) => (s.node && (s.node as Element).className) || '') });
        }
      }).observe({ type: 'layout-shift', buffered: true });
    } catch { /* no layout-shift support */ }
  }, { rnd, robot: o.robot === true, block: o.blockStorage === true });
  return { ctx, page, google };
}

/** The side ad events the page queued for Web Analytics (the beacon script does not exist on a local server, so the queue is the record). */
async function events(page: Page): Promise<Array<Record<string, string>>> {
  return page.evaluate(() => {
    const q = (window as unknown as { vaq?: unknown[][] }).vaq ?? [];
    return q.filter((e) => e[0] === 'event' && (e[1] as { name?: string })?.name === 'side_ad_test').map((e) => (e[1] as { data: Record<string, string> }).data);
  });
}

async function openQuiz(page: Page, base: string, n: number): Promise<void> {
  await page.goto(`${base}${Q(n)}`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Start quiz' }).first().waitFor();
  // hydration: wait until the click does something
  await page.waitForFunction(() => document.querySelector('[data-p4-quiz]') !== null);
}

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

const rail = (page: Page) => page.getByTestId('quiz-side-ad');
const adFrames = (page: Page) => page.locator('iframe[data-stub-ad]');

async function geometry(page: Page): Promise<{ answersRight: number; railLeft: number; railRight: number; railTop: number; vw: number; unit: { w: number; h: number } }> {
  return page.evaluate(() => {
    const btns = [...document.querySelectorAll('.p4-ans, .p4-nextrow button, .p4-gbar button')].map((b) => b.getBoundingClientRect());
    const r = document.querySelector('[data-testid="quiz-side-ad"]')!.getBoundingClientRect();
    const u = document.querySelector('ins.adsbygoogle')!.getBoundingClientRect();
    return { answersRight: Math.max(...btns.map((b) => b.right)), railLeft: r.left, railRight: r.right, railTop: r.top, vw: document.documentElement.clientWidth, unit: { w: u.width, h: u.height } };
  });
}

async function shot(page: Page, name: string): Promise<void> {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, name) });
}

/** Plays quiz 1 to the end, then quiz 2 up to the first question. Returns the page. */
async function visitToSecondQuiz(page: Page, base: string): Promise<void> {
  await openQuiz(page, base, 1);
  await start(page);
  await finish(page);
  await openQuiz(page, base, 2);
}

for (const w of [1440, 1920]) {
  test.describe(`${w} wide, the ad arm`, () => {
    test(`no rail at the 1st quiz, the rail at the 2nd (one ad, one iframe, 48 px from the answers), its own rail at the 3rd (ADS-3), nothing at the 4th`, async ({ browser }) => {
      const { ctx, page, google } = await prepare(browser, { arm: 'ad', viewport: { width: w, height: 900 } });
      // 1st quiz
      await openQuiz(page, ON, 1);
      await start(page);
      await page.waitForTimeout(1500);
      await expect(rail(page)).toHaveCount(0);
      expect(google).toEqual([]);
      expect(await page.evaluate(() => document.querySelectorAll('script[src*="adsbygoogle"]').length)).toBe(0);
      await finish(page);
      expect(await page.evaluate(() => JSON.parse(localStorage.getItem('kq_visit')!).quizzes.length)).toBe(1);
      // 2nd quiz
      await openQuiz(page, ON, 2);
      await expect(rail(page)).toHaveCount(0);
      const before = await page.evaluate(() => document.querySelector('[data-p4-quiz]')!.getBoundingClientRect().toJSON());
      await start(page);
      const tQuestion = await page.evaluate(() => performance.now());
      const q0 = await page.locator('.p4-answers').boundingBox();
      await expect(rail(page)).toBeVisible({ timeout: 10_000 });
      await expect(adFrames(page)).toHaveCount(1, { timeout: 10_000 });
      await expect(rail(page).locator('ins')).toHaveAttribute('data-ad-status', 'filled');
      // the script came after the first question, once
      expect(google.filter((u) => /adsbygoogle\.js/.test(u))).toHaveLength(1);
      expect(google.every((u) => /adsbygoogle\.js\?client=ca-pub-/.test(u))).toBe(true);
      const attrs = await page.evaluate(() => {
        const s = document.querySelector('script[src*="adsbygoogle"]')!;
        const i = document.querySelector('ins.adsbygoogle')!;
        return { script: s.getAttributeNames().sort(), unit: Object.fromEntries(i.getAttributeNames().map((n) => [n, i.getAttribute(n)])) };
      });
      expect(attrs.script).toEqual(['async', 'crossorigin', 'data-npa-on-unknown-consent', 'src']);
      expect(attrs.unit['data-npa-on-unknown-consent']).toBe('true');
      expect(attrs.unit['data-ad-slot']).toMatch(/^\d{6,20}$/);
      expect(attrs.unit['data-adtest']).toBe('on');
      expect(await page.evaluate(() => (window as unknown as { adsbygoogle: unknown[] }).adsbygoogle.length)).toBe(1);
      await expect(rail(page).getByText('Advertisement', { exact: true })).toBeVisible();
      // geometry: the unit is 300 x 600, 48 px or more right of the nearest answer button, 24 px inside the window, not sticky
      const g = await geometry(page);
      expect(g.unit).toEqual({ w: 300, h: 600 });
      expect(g.railLeft - g.answersRight).toBeGreaterThanOrEqual(48);
      expect(g.vw - g.railRight).toBeGreaterThanOrEqual(24);
      const top0 = g.railTop;
      await page.mouse.wheel(0, 120);
      await page.waitForTimeout(200);
      const scrolled = await page.evaluate(() => ({ y: window.scrollY, top: document.querySelector('[data-testid="quiz-side-ad"]')!.getBoundingClientRect().top }));
      if (scrolled.y > 0) expect(Math.round(top0 - scrolled.top)).toBe(Math.round(scrolled.y));
      await page.evaluate(() => window.scrollTo(0, 0));
      // the quiz column did not move because of the ad
      const q1 = await page.locator('.p4-answers').boundingBox();
      expect(q1).toEqual(q0);
      expect(before.width).toBeGreaterThan(0);
      const shifts = await page.evaluate(({ t }) => ((window as unknown as { __shifts: Array<{ value: number; input: boolean; t: number }> }).__shifts).filter((s) => !s.input && s.t >= t), { t: tQuestion });
      expect(shifts.reduce((a, s) => a + s.value, 0)).toBe(0);
      // ad_shown: filled and 50 % visible for a second
      await expect.poll(async () => (await events(page)).map((e) => e.step), { timeout: 8000 }).toContain('ad_shown');
      expect((await events(page)).filter((e) => e.step === 'ad_shown')).toHaveLength(1);
      // ADS-3: every event of the ad also says its format and the place of its quiz (2 or 3)
      expect((await events(page)).every((e) => e.arm === 'ad' && e.region === 'other' && Object.keys(e).sort().join() === 'arm,format,quiz,region,site,step' && e.format === '300x600' && Number(e.quiz) === 2)).toBe(true);
      await shot(page, `rail-${w}.png`);
      // finish the 2nd quiz: still one ad, q2_done reported
      await finish(page);
      await expect(adFrames(page)).toHaveCount(1);
      await expect.poll(async () => (await events(page)).map((e) => e.step)).toContain('q2_done');
      // 3rd quiz (ADS-3): its own rail, one iframe, the events say quiz 3
      await openQuiz(page, ON, 3);
      await start(page);
      await expect(adFrames(page)).toHaveCount(1, { timeout: 10_000 });
      await expect(rail(page)).toHaveAttribute('data-format', '300x600');
      expect((await events(page))[0]).toMatchObject({ step: 'q3_start', arm: 'ad', quiz: 3 });
      // 4th quiz: nothing
      const googleBefore4 = google.length;
      await finish(page);
      await openQuiz(page, ON, 4);
      await start(page);
      await page.waitForTimeout(2000);
      await expect(rail(page)).toHaveCount(0);
      await expect(adFrames(page)).toHaveCount(0);
      expect(google.length).toBe(googleBefore4);
      expect(await events(page)).toEqual([]);
      await ctx.close();
    });
  });
}

test.describe('the control arm', () => {
  test('1440: the 2nd quiz shows no rail, loads no ad script, loads the same column; the events say control', async ({ browser }) => {
    const { ctx, page, google } = await prepare(browser, { arm: 'control', viewport: { width: 1440, height: 900 } });
    await visitToSecondQuiz(page, ON);
    await start(page);
    await page.waitForTimeout(2500);
    await expect(rail(page)).toHaveCount(0);
    await expect(adFrames(page)).toHaveCount(0);
    expect(google).toEqual([]);
    expect(await page.evaluate(() => document.querySelectorAll('script[src*="adsbygoogle"], ins.adsbygoogle').length)).toBe(0);
    expect(await page.evaluate(() => (window as unknown as { adsbygoogle?: unknown }).adsbygoogle)).toBeUndefined();
    expect((await events(page)).map((e) => [e.step, e.arm])).toEqual([['assigned', 'control']]);
    await shot(page, 'control-1440.png');
    await finish(page);
    await expect.poll(async () => (await events(page)).map((e) => e.step)).toContain('q2_done');
    await ctx.close();
  });
  test('the quiz column stands at the same place in both arms', async ({ browser }) => {
    const boxes: unknown[] = [];
    for (const arm of ['ad', 'control'] as const) {
      const { ctx, page } = await prepare(browser, { arm, viewport: { width: 1440, height: 900 } });
      await visitToSecondQuiz(page, ON);
      await start(page);
      if (arm === 'ad') await expect(adFrames(page)).toHaveCount(1, { timeout: 10_000 });
      else await page.waitForTimeout(1500);
      boxes.push(await page.evaluate(() => [...document.querySelectorAll('.p4-gbar, .p4-qq, .p4-answers, .p4-ans')].map((e) => e.getBoundingClientRect().toJSON())));
      await ctx.close();
    }
    expect(boxes[0]).toEqual(boxes[1]);
  });
});

test.describe('who gets nothing', () => {
});

// ADS-3 (owner, 2026-12-15): every screen size gets the ad; these three cases used to get nothing and now state the new rule.
test.describe('every screen size (ADS-3)', () => {
  test('1280: the narrow 160 x 600 rail at the 2nd quiz, 48 px right of the answers, inside the window; the events carry the format', async ({ browser }) => {
    const { ctx, page } = await prepare(browser, { arm: 'ad', viewport: { width: 1280, height: 800 } });
    await visitToSecondQuiz(page, ON);
    await start(page);
    await expect(rail(page)).toHaveAttribute('data-status', 'filled', { timeout: 15_000 });
    await expect(rail(page)).toHaveAttribute('data-format', '160x600');
    const g = await geometry(page);
    expect(g.unit).toEqual({ w: 160, h: 600 });
    expect(g.railLeft - g.answersRight).toBeGreaterThanOrEqual(48);
    expect(g.railRight).toBeLessThanOrEqual(g.vw);
    expect((await events(page)).find((e) => e.step === 'assigned')).toMatchObject({ format: '160x600', quiz: 2 });
    await ctx.close();
  });
  test('390 phone: no ad during the questions; the 320 x 100 banner on the end screen of the 2nd quiz, under Keep playing', async ({ browser }) => {
    const { ctx, page } = await prepare(browser, { arm: 'ad', viewport: { width: 390, height: 844 }, touch: true });
    await visitToSecondQuiz(page, ON);
    await start(page);
    await page.waitForTimeout(1500);
    await expect(rail(page)).toHaveCount(0);
    await expect(page.getByTestId('quiz-inline-ad')).toHaveCount(0);
    await finish(page);
    const banner = page.getByTestId('quiz-inline-ad');
    await banner.scrollIntoViewIfNeeded();
    await expect(banner).toHaveAttribute('data-status', 'filled', { timeout: 15_000 });
    const keepBottom = await page.locator('.p4-keep').evaluate((e) => e.getBoundingClientRect().bottom);
    const box = (await banner.boundingBox())!;
    expect(box.y - keepBottom).toBeGreaterThanOrEqual(48);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    await ctx.close();
  });
  test('1440 with a touch screen and no fine pointer: the 300 x 600 rail too (the width decides, not the pointer)', async ({ browser }) => {
    const { ctx, page } = await prepare(browser, { arm: 'ad', viewport: { width: 1440, height: 900 }, touch: true });
    await visitToSecondQuiz(page, ON);
    await start(page);
    await expect(rail(page)).toHaveAttribute('data-status', 'filled', { timeout: 15_000 });
    await expect(rail(page)).toHaveAttribute('data-format', '300x600');
    await ctx.close();
  });
});

test.describe('who gets nothing, continued', () => {
  test('storage blocked: no ad, no event, the quiz still plays', async ({ browser }) => {
    const { ctx, page, google } = await prepare(browser, { arm: 'ad', viewport: { width: 1440, height: 900 }, blockStorage: true });
    await openQuiz(page, ON, 1);
    await start(page);
    await finish(page);
    await openQuiz(page, ON, 2);
    await start(page);
    await page.waitForTimeout(2500);
    await expect(rail(page)).toHaveCount(0);
    expect(google).toEqual([]);
    expect(await events(page)).toEqual([]);
    await finish(page);
    await ctx.close();
  });
  test('a robot (navigator.webdriver): no request to the route, no rail, no event', async ({ browser }) => {
    const { ctx, page, google } = await prepare(browser, { arm: 'ad', viewport: { width: 1440, height: 900 }, robot: true });
    const asked: string[] = [];
    page.on('request', (r) => { if (/side-eligibility/.test(r.url())) asked.push(r.url()); });
    await visitToSecondQuiz(page, ON);
    await start(page);
    await page.waitForTimeout(2000);
    await expect(rail(page)).toHaveCount(0);
    expect(google).toEqual([]);
    expect(asked).toEqual([]);
    expect(await events(page)).toEqual([]);
    await ctx.close();
  });
  test('a consent country (consent flag off): the route says no, nothing is stored, no rail', async ({ browser }) => {
    const { ctx, page, google } = await prepare(browser, { arm: 'ad', viewport: { width: 1440, height: 900 }, country: 'FR' });
    await visitToSecondQuiz(page, ON);
    await start(page);
    await page.waitForTimeout(2000);
    await expect(rail(page)).toHaveCount(0);
    expect(google).toEqual([]);
    expect(await page.evaluate(() => localStorage.getItem('kq_visit'))).toBeNull();
    expect(await events(page)).toEqual([]);
    await ctx.close();
  });
  test('the kill switch NET_QUIZ_SIDE_AD=0: the route is a 404 with no-store and nobody is eligible', async ({ browser }) => {
    const { ctx, page, google } = await prepare(browser, { arm: 'ad', viewport: { width: 1440, height: 900 } });
    const res = await ctx.request.get(`${CUT}/api/ads/side-eligibility`);
    expect(res.status()).toBe(404);
    expect(res.headers()['cache-control']).toBe('private, no-store');
    await visitToSecondQuiz(page, CUT);
    await start(page);
    await page.waitForTimeout(2000);
    await expect(rail(page)).toHaveCount(0);
    expect(google).toEqual([]);
    expect(await page.evaluate(() => localStorage.getItem('kq_visit'))).toBeNull();
    expect(await events(page)).toEqual([]);
    await ctx.close();
  });
  test('the public flag off at build (what production is today): no code, no request to the route, no storage, no script', async ({ browser }) => {
    const { ctx, page, google } = await prepare(browser, { arm: 'ad', viewport: { width: 1440, height: 900 } });
    const asked: string[] = [];
    page.on('request', (r) => { if (/side-eligibility/.test(r.url())) asked.push(r.url()); });
    await visitToSecondQuiz(page, OFF);
    await start(page);
    await page.waitForTimeout(2000);
    await expect(rail(page)).toHaveCount(0);
    expect(google).toEqual([]);
    expect(asked).toEqual([]);
    expect(await page.evaluate(() => localStorage.getItem('kq_visit'))).toBeNull();
    expect(await events(page)).toEqual([]);
    await ctx.close();
  });
  test('the server HTML of a quiz page holds no ad script and no ad unit, flags on or off', async ({ request }) => {
    for (const base of [ON, CUT, OFF]) {
      const html = await (await request.get(`${base}${Q(1)}`)).text();
      expect(html, base).not.toMatch(/adsbygoogle|googlesyndication|side-eligibility|quiz-side-ad/);
    }
  });
});

test.describe('after the display', () => {
  test('the window shrinks: the ad goes below the quiz, never over it, never display none', async ({ browser }) => {
    const { ctx, page } = await prepare(browser, { arm: 'ad', viewport: { width: 1440, height: 900 } });
    await visitToSecondQuiz(page, ON);
    await start(page);
    await expect(adFrames(page)).toHaveCount(1, { timeout: 10_000 });
    await expect(rail(page)).toHaveAttribute('data-place', 'gutter');
    await page.setViewportSize({ width: 1000, height: 900 });
    await expect(rail(page)).toHaveAttribute('data-place', 'flow');
    const r = await page.evaluate(() => {
      const a = document.querySelector('[data-testid="quiz-side-ad"]') as HTMLElement;
      const ar = a.getBoundingClientRect();
      const quiz = [...document.querySelectorAll('.p4-gbar, .p4-qq, .p4-ans, .p4-answers')].map((e) => e.getBoundingClientRect());
      const hit = quiz.some((q) => ar.left < q.right && ar.right > q.left && ar.top < q.bottom && ar.bottom > q.top);
      const hidden = [a, a.querySelector('ins')!, a.querySelector('iframe')!].map((e) => getComputedStyle(e).display === 'none');
      return { hit, hidden, vis: getComputedStyle(a).visibility, w: ar.width, overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth };
    });
    expect(r.hit).toBe(false);
    expect(r.hidden).toEqual([false, false, false]);
    expect(r.vis).toBe('visible');
    expect(r.w).toBe(300);
    expect(r.overflowX).toBe(false);
    await expect(adFrames(page)).toHaveCount(1);
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(rail(page)).toHaveAttribute('data-place', 'gutter');
    await ctx.close();
  });
  test('an unfilled unit shows nothing, keeps its place and reports ad_unfilled', async ({ browser }) => {
    const { ctx, page } = await prepare(browser, { arm: 'ad', fill: 'unfilled', viewport: { width: 1440, height: 900 } });
    await visitToSecondQuiz(page, ON);
    await start(page);
    await expect.poll(async () => (await events(page)).map((e) => e.step), { timeout: 10_000 }).toContain('ad_unfilled');
    await expect(rail(page)).toBeHidden();
    await expect(rail(page)).toHaveCount(1);
    await expect(adFrames(page)).toHaveCount(0);
    expect((await events(page)).map((e) => e.step)).not.toContain('ad_shown');
    await ctx.close();
  });
  test('a blocked script reports ad_blocked and nothing else of the ad', async ({ browser }) => {
    const { ctx, page } = await prepare(browser, { arm: 'ad', fill: 'blocked', viewport: { width: 1440, height: 900 } });
    await visitToSecondQuiz(page, ON);
    await start(page);
    await expect.poll(async () => (await events(page)).map((e) => e.step), { timeout: 10_000 }).toContain('ad_blocked');
    expect((await events(page)).map((e) => e.step)).not.toContain('ad_shown');
    expect((await events(page)).filter((e) => e.step === 'ad_blocked')).toHaveLength(1);
    await ctx.close();
  });
});

test.describe('one ad iframe at most', () => {
  test('across the four quizzes of a visit the page never holds more than one ad iframe, and only at the 2nd and the 3rd quiz of the ad arm (ADS-3)', async ({ browser }) => {
    const { ctx, page } = await prepare(browser, { arm: 'ad', viewport: { width: 1920, height: 1000 } });
    const counts: number[] = [];
    for (const n of [1, 2, 3, 4]) {
      await openQuiz(page, ON, n);
      await start(page);
      await page.waitForTimeout(n === 2 || n === 3 ? 3000 : 1500);
      counts.push(await page.locator('iframe').count());
    }
    expect(counts).toEqual([0, 1, 1, 0]);
    await ctx.close();
  });
});
