// G4 (ADS-2): the side ad test in the consent regions, in a real browser, against a served kpop build and a stubbed Google.
// Needs the ON server of side-ad.ads.ts (see README-RUN.txt), started once WITHOUT and once WITH NET_QUIZ_SIDE_AD_CONSENT_REGIONS=1. Say which one it is:
//   ADS_CONSENT_FLAG=off|on   (default off)      ADS_ON_URL (default http://127.0.0.1:3176)
// Google is a stub: the ad script (adsbygoogle.js) and the TCF API (window.__tcfapi, which the real AdSense code would define when the owner published the
// message) are answered inside the browser, no request leaves the machine. The route is the real one (country from the x-vercel-ip-country header), or a
// page.route answer when a test says so.
import { expect, test } from '@playwright/test';

import type { Browser, BrowserContext, Page } from '@playwright/test';

const ON = process.env.ADS_ON_URL || 'http://127.0.0.1:3176';
const FLAG = process.env.ADS_CONSENT_FLAG === 'on';
const GOOGLE = /googlesyndication\.com|fundingchoicesmessages\.google\.com|doubleclick\.net|google\.com\/pagead/;
const QUESTIONS = [1, 2, 3].map((i) => ({ question: `Which answer is right in question ${i}?`, options: ['Alpha', 'Beta', 'Gamma', 'Delta'], correct: 0, fun_fact: 'A plain test fact.' }));

const STUB_AD = `
(function () {
  var q = window.adsbygoogle = window.adsbygoogle || [];
  window.__adLog = [];
  function serve() {
    document.querySelectorAll('ins.adsbygoogle:not([data-ad-status])').forEach(function (u) {
      window.__adLog.push({ npa: q.requestNonPersonalizedAds, paused: q.pauseAdRequests });
      var f = document.createElement('iframe');
      f.setAttribute('data-stub-ad', '1');
      f.style.cssText = 'width:300px;height:600px;border:0;display:block';
      f.srcdoc = '<body style="margin:0">Test ad</body>';
      u.appendChild(f);
      u.setAttribute('data-ad-status', 'filled');
    });
  }
  q.loaded = true;
  var n = q.length;
  q.push = function () { n++; setTimeout(serve, 50); return n; };
  // Like the real script (and the stub of side-ad.ads.ts): a unit pushed before the script loaded is served on load. Outside the consent regions the rail
  // pushes before the script arrives.
  if (q.length) setTimeout(serve, 50);
})();
`;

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

const answer = (purposes: Record<string, boolean>) => ({ gdprApplies: true, eventStatus: 'useractioncomplete', purpose: { consents: purposes } });

async function prepare(browser: Browser, country: string, tcf: boolean): Promise<{ ctx: BrowserContext; page: Page; google: string[] }> {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, extraHTTPHeaders: { 'x-vercel-ip-country': country } });
  const page = await ctx.newPage();
  const google: string[] = [];
  page.on('request', (r) => { if (GOOGLE.test(r.url())) google.push(r.url()); });
  await ctx.route(/googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/, (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: STUB_AD }));
  await ctx.route(/(fundingchoicesmessages\.google\.com|doubleclick\.net|google\.com\/pagead)/, (r) => r.abort());
  await ctx.route('**/api/quiz/*/questions', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ questions: QUESTIONS, settings: { timer: false, timer_seconds: 15, shuffle: false, show_answers: true }, quiz_type: 'multiple_choice' }) }));
  // A visitor, not a robot (as in side-ad.ads.ts): Playwright's browser reports navigator.webdriver, which the side ad test refuses (isRobot).
  await page.addInitScript(() => { Math.random = () => 0.01; Object.defineProperty(navigator, 'webdriver', { get: () => false }); });
  if (tcf) await page.addInitScript(TCF);
  return { ctx, page, google };
}

async function events(page: Page): Promise<Array<Record<string, string>>> {
  return page.evaluate(() => {
    const q = (window as unknown as { vaq?: unknown[][] }).vaq ?? [];
    return q.filter((e) => e[0] === 'event' && (e[1] as { name?: string })?.name === 'side_ad_test').map((e) => (e[1] as { data: Record<string, string> }).data);
  });
}

async function openQuiz(page: Page, n: number): Promise<void> {
  await page.goto(`${ON}/q/bts-quiz-${n}`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Start quiz' }).first().waitFor();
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
/** Plays quiz 1, then follows its "Next quiz" link to quiz 2 and starts it: the moment the rail may ask. The link is a client side navigation, as for a
 *  player: in a consent region the visit lives in the tab's memory until Google's message allows storage, so a full reload (page.goto) starts a new visit. */
async function toSecondQuizStart(page: Page): Promise<void> {
  await openQuiz(page, 1);
  await start(page);
  await finish(page);
  await page.getByRole('link', { name: /Next quiz/ }).first().click();
  await page.waitForURL(/\/q\/bts-quiz-2$/);
  await page.getByText('BTS quiz number 2').first().waitFor();
  await start(page);
}
const rail = (page: Page) => page.getByTestId('quiz-side-ad');
const adFrames = (page: Page) => page.locator('iframe[data-stub-ad]');
const state = (page: Page) => page.evaluate(() => {
  const q = (window as unknown as { adsbygoogle?: unknown[] & { requestNonPersonalizedAds?: number; pauseAdRequests?: number } }).adsbygoogle;
  return {
    scripts: document.querySelectorAll('script[src*="adsbygoogle"]').length,
    queue: q ? q.length : null,
    npa: q ? q.requestNonPersonalizedAds : null,
    paused: q ? q.pauseAdRequests : null,
    tcfCalls: (window as unknown as { __tcfCalls?: number }).__tcfCalls ?? null,
    stored: localStorage.getItem('kq_visit'),
    log: (window as unknown as { __adLog?: unknown[] }).__adLog ?? null,
  };
});

if (FLAG) {
  test.describe('NET_QUIZ_SIDE_AD_CONSENT_REGIONS on: a consent region', () => {
    test('FR: the ad request waits for the TCF answer, nothing is stored and nothing is drawn before it', async ({ browser }) => {
      const { ctx, page, google } = await prepare(browser, 'FR', true);
      await toSecondQuizStart(page);
      await expect.poll(async () => (await state(page)).scripts, { timeout: 10_000 }).toBe(1);
      await expect.poll(async () => (await state(page)).tcfCalls, { timeout: 5000 }).toBeGreaterThan(0);
      await page.waitForTimeout(1500);
      const s = await state(page);
      expect(s).toMatchObject({ queue: 0, npa: 1, paused: 1, stored: null, log: [] });
      await expect(rail(page)).toHaveCount(0);
      await expect(adFrames(page)).toHaveCount(0);
      expect(google.every((u) => /adsbygoogle\.js\?client=ca-pub-/.test(u))).toBe(true);
      expect((await events(page)).map((e) => [e.step, e.region])).toEqual([['assigned', 'consent']]);
      await ctx.close();
    });
    test('FR: consent for purposes 1, 3 and 4 gives one personalised request (requests resumed), and the visit is stored only now', async ({ browser }) => {
      const { ctx, page } = await prepare(browser, 'FR', true);
      await toSecondQuizStart(page);
      await expect.poll(async () => (await state(page)).tcfCalls, { timeout: 10_000 }).toBeGreaterThan(0);
      await page.evaluate((tc) => (window as unknown as { __tcfAnswer: (t: unknown) => void }).__tcfAnswer(tc), answer({ '1': true, '3': true, '4': true }));
      await expect(adFrames(page)).toHaveCount(1, { timeout: 10_000 });
      await expect(rail(page)).toBeVisible();
      const s = await state(page);
      expect(s.log).toEqual([{ npa: 0, paused: 0 }]);
      expect(JSON.parse(s.stored!)).toMatchObject({ arm: 'ad', shown: true });
      await ctx.close();
    });
    test('FR: consent for purpose 1 only gives one NON personalised request', async ({ browser }) => {
      const { ctx, page } = await prepare(browser, 'FR', true);
      await toSecondQuizStart(page);
      await expect.poll(async () => (await state(page)).tcfCalls, { timeout: 10_000 }).toBeGreaterThan(0);
      await page.evaluate((tc) => (window as unknown as { __tcfAnswer: (t: unknown) => void }).__tcfAnswer(tc), answer({ '1': true, '3': false, '4': false }));
      await expect(adFrames(page)).toHaveCount(1, { timeout: 10_000 });
      expect((await state(page)).log).toEqual([{ npa: 1, paused: 0 }]);
      await ctx.close();
    });
    // G4 (owner, 2026-12-14, ads in Europe): a refusal no longer blocks the ad. The request goes out once the message has answered, non personalised (Google
    // serves a limited ad), and the visit is never written in the browser.
    test('GB: a refusal gives one NON personalised request (a limited ad) and no stored visit', async ({ browser }) => {
      const { ctx, page } = await prepare(browser, 'GB', true);
      await toSecondQuizStart(page);
      await expect.poll(async () => (await state(page)).tcfCalls, { timeout: 10_000 }).toBeGreaterThan(0);
      await page.waitForTimeout(1000);
      expect(await state(page)).toMatchObject({ queue: 0, paused: 1, stored: null, log: [] });
      await page.evaluate((tc) => (window as unknown as { __tcfAnswer: (t: unknown) => void }).__tcfAnswer(tc), answer({ '1': false, '3': false, '4': false }));
      await expect(adFrames(page)).toHaveCount(1, { timeout: 10_000 });
      const s = await state(page);
      expect(s.log).toEqual([{ npa: 1, paused: 0 }]);
      expect(s.stored).toBeNull();
      await ctx.close();
    });
    test('CH: the message is answered late, at the results screen of a quiz in progress is not needed: the answer during the quiz is enough', async ({ browser }) => {
      const { ctx, page } = await prepare(browser, 'CH', true);
      await toSecondQuizStart(page);
      await page.waitForTimeout(1500);
      await expect(rail(page)).toHaveCount(0);
      await page.evaluate((tc) => (window as unknown as { __tcfAnswer: (t: unknown) => void }).__tcfAnswer(tc), answer({ '1': true, '3': true, '4': true }));
      await expect(adFrames(page)).toHaveCount(1, { timeout: 10_000 });
      await ctx.close();
    });
    test('no TCF API at all (no message published, or blocked): the ad is never requested', async ({ browser }) => {
      const { ctx, page } = await prepare(browser, 'DE', false);
      await toSecondQuizStart(page);
      await page.waitForTimeout(3000);
      await expect(rail(page)).toHaveCount(0);
      expect(await state(page)).toMatchObject({ queue: 0, paused: 1, stored: null });
      await ctx.close();
    });
    test('unknown country (an eligible answer with region consent, stubbed route): same wait', async ({ browser }) => {
      const { ctx, page } = await prepare(browser, 'US', true);
      await page.route('**/api/ads/side-eligibility', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ eligible: true, region: 'consent' }) }));
      await toSecondQuizStart(page);
      await expect.poll(async () => (await state(page)).tcfCalls, { timeout: 10_000 }).toBeGreaterThan(0);
      expect(await state(page)).toMatchObject({ queue: 0, paused: 1, stored: null });
      await ctx.close();
    });
    test('US is unchanged: no TCF read, non personalised, no pause, the visit stored at once', async ({ browser }) => {
      const { ctx, page } = await prepare(browser, 'US', true);
      await toSecondQuizStart(page);
      await expect(adFrames(page)).toHaveCount(1, { timeout: 10_000 });
      const s = await state(page);
      expect(s.tcfCalls).toBe(0);
      expect(s.log).toEqual([{ npa: 1, paused: undefined }]);
      expect(s.stored).not.toBeNull();
      await ctx.close();
    });
  });
} else {
  test.describe('NET_QUIZ_SIDE_AD_CONSENT_REGIONS off: the consent regions stay out, as today', () => {
    for (const country of ['DE', 'GB', 'CH', 'FR']) {
      test(`${country}: the route says no, no script, no TCF read, nothing stored, no rail`, async ({ browser }) => {
        const { ctx, page, google } = await prepare(browser, country, true);
        const res = await ctx.request.get(`${ON}/api/ads/side-eligibility`);
        expect(await res.json()).toEqual({ eligible: false, region: 'consent' });
        await toSecondQuizStart(page);
        await page.waitForTimeout(2500);
        await expect(rail(page)).toHaveCount(0);
        expect(google).toEqual([]);
        expect(await state(page)).toMatchObject({ scripts: 0, queue: null, tcfCalls: 0, stored: null });
        expect(await events(page)).toEqual([]);
        await ctx.close();
      });
    }
    test('unknown country (no header: the route is asked with none): not eligible', async ({ playwright }) => {
      const api = await playwright.request.newContext();
      const res = await api.get(`${ON}/api/ads/side-eligibility`);
      expect(await res.json()).toEqual({ eligible: false, region: 'consent' });
      await api.dispose();
    });
    test('US is unchanged: the ad shows, non personalised, no TCF read', async ({ browser }) => {
      const { ctx, page } = await prepare(browser, 'US', true);
      await toSecondQuizStart(page);
      await expect(adFrames(page)).toHaveCount(1, { timeout: 10_000 });
      const s = await state(page);
      expect(s.tcfCalls).toBe(0);
      expect(s.log).toEqual([{ npa: 1, paused: undefined }]);
      await ctx.close();
    });
  });
}
