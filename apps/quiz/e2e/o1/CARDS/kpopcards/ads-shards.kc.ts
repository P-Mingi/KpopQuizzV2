import fs from 'node:fs';

import { expect, test, type Locator, type Page, type Route } from '@playwright/test';

import { runAxe } from '../../../ux-v1/helpers/a11y';

// ADS-READY-1, lane B: the screens A01 to A04 of the board "au-a01-a04-ad-shards" (an ad gives 50 kept shards), on the development fixture of the hub, at 1280 and
// 390, with reduced motion and axe. NO real request goes to Google: the ad script (it carries the consent message, so its stub answers __tcfapi too) is a local stub, and the ticket and the claim
// routes (the fake RPC of PLAN-auction 5.2) are answered here. Run (from apps/quiz), with the fixture dev server and the ad flags on, see the README of this folder:
//   KC_BASE_URL=http://127.0.0.1:3171 ./node_modules/.bin/playwright test -c e2e/o1/CARDS/playwright.kpopcards.config.ts ads-shards
// The server also needs CARDS_H5_ADS=1 (H5 Games Ads approved: without it no rewarded ad is offered and the A tests fail) and a fake slot for the binder banner,
// NEXT_PUBLIC_CARDS_BANNER_SLOT=1234567890 (without it the banner is never drawn and the test fails).
const BASE = process.env.KC_BASE_URL || 'http://127.0.0.1:3171';
const OUT = process.env.ADS_CAPTURES || '';
const T = '4c1f3e0a-6a5b-4d0f-9d79-0a8c2f1e7b11';
const VPS = [{ n: '1280', width: 1280, height: 860 }, { n: '390', width: 390, height: 844 }] as const;

/** The fake ad unit: the adsbygoogle queue answers a rewarded break the way Google does (beforeReward, then adViewed and adBreakDone once the ad is shown). */
const AD_STUB = `(function(){var q=window.adsbygoogle=window.adsbygoogle||[];window.__adStub={shown:0,breaks:0};
function unit(){var i=document.querySelector('ins.adsbygoogle:not([data-ad-status])');if(i)i.setAttribute('data-ad-status',window.__adFill||'filled');}
function h(o){if(o&&!o.type&&!o.preloadAdBreaks){setTimeout(unit,0);return;}if(!o||o.type!=='reward')return;window.__adStub.breaks++;setTimeout(function(){o.beforeReward(function(){window.__adStub.shown++;setTimeout(function(){o.adViewed();o.adBreakDone({breakStatus:'viewed'});},120);});},0);}
var old=q.slice();q.push=function(o){h(o);return Array.prototype.push.call(q,o);};old.forEach(h);
window.__tcfapi=function(c,v,cb){window.__tcf=cb;if(!window.__gdpr)cb({gdprApplies:false,eventStatus:'tcloaded',purpose:{consents:{}}},true);};})();`;

type Claim = { status: number; body: unknown };
const GRANTED: Claim = { status: 200, body: { granted: true, replayed: false, shards: 170, shardsKept: 50 } };

async function arm(page: Page, claim: Claim = GRANTED): Promise<{ google: string[]; claims: number[] }> {
  const seen = { google: [] as string[], claims: [] as number[] };
  await page.route(/^https:\/\/(?!127\.0\.0\.1)/, (r: Route) => {
    const u = r.request().url();
    seen.google.push(u);
    if (/pagead2\.googlesyndication\.com/.test(u)) return r.fulfill({ status: 200, contentType: 'application/javascript', body: AD_STUB });
    return r.abort();
  });
  await page.route('**/api/cards/ad/ticket', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ticket: T }) }));
  await page.route('**/api/cards/ad/claim', (r) => { seen.claims.push(1); return r.fulfill({ status: claim.status, contentType: 'application/json', body: JSON.stringify(claim.body) }); });
  return seen;
}

async function open(page: Page, q: string, vp: (typeof VPS)[number], path = '/kpopcards'): Promise<void> {
  await page.setViewportSize({ width: vp.width, height: vp.height });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`${BASE}${path}?${q}`, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#pack')).toBeVisible({ timeout: 90_000 });
}

async function shot(page: Page, name: string, vp: (typeof VPS)[number], full = false): Promise<void> {
  if (!OUT) return;
  fs.mkdirSync(OUT, { recursive: true });
  await page.screenshot({ path: `${OUT}/${name}-${vp.n}.png`, fullPage: full, animations: 'disabled', caret: 'hide' });
}

/** UX-1 Q3: up to 480 px the wallet opens from the merged pill "3/5 · 120" (the packs and shards pills are hidden there); above, from the shards pill. */
const walletPill = (page: Page, vp: (typeof VPS)[number]): Locator => page.locator(vp.width <= 480 ? '#pill-merged' : '#pill-shards');
const walletName = (vp: (typeof VPS)[number], shards: number): string | RegExp => (vp.width <= 480 ? new RegExp(`^\\d+ of 5 packs ready, ${shards} shards\\. Open the wallet\\.$`) : `Shards ${shards}, open the wallet`);

const axe = async (page: Page): Promise<void> => {
  const v = await runAxe(page, { exclude: ['nextjs-portal', '#__next-build-watcher'] });
  expect(v, JSON.stringify(v)).toEqual([]);
};

test.use({ extraHTTPHeaders: { 'x-vercel-ip-country': 'US' }, timezoneId: 'Europe/Paris', locale: 'en-GB' });

for (const vp of VPS) {
  test.describe(`${vp.n}`, () => {
    test(`A01 the intro screen: nothing starts until Watch the ad; Esc, the scrim, the close button and Not now close it (${vp.n})`, async ({ page }) => {
      const seen = await arm(page);
      await open(page, 'kcshards=120&kckept=0&kcads=2', vp);
      const tile = page.locator('#tile-ad');
      await expect(tile).toContainText('+50');
      await expect(tile.locator('#ad-s')).toHaveText('Watch an ad, get 50 shards. You choose to watch.');
      const btn = page.locator('#tile-ad .btn-ad');
      await expect(btn).toBeVisible({ timeout: 30_000 });
      await btn.click();
      const dlg = page.getByRole('dialog', { name: 'Watch an ad, get 50 shards' });
      await expect(dlg).toBeVisible();
      await expect(dlg).toContainText("That's one pack. Shards from ads open packs, and the cards in those packs stay with you.");
      await expect(dlg).toContainText('Stays with you');
      await expect(dlg).toContainText('2 of 3 ads left today');
      await expect(dlg.getByRole('link', { name: 'See the odds of a pack' })).toHaveAttribute('href', /\/kpopcards\/odds$/);
      await expect(dlg.getByRole('heading')).toBeFocused();
      // The ad starts from the Watch button only: the probe asked for an ad, no ticket and no claim yet.
      expect(await page.evaluate(() => (window as unknown as { __adStub: { shown: number } }).__adStub.shown)).toBe(0);
      expect(seen.claims).toEqual([]);
      await shot(page, 'A01-intro', vp);
      await axe(page);
      for (const how of ['escape', 'scrim', 'x', 'not-now'] as const) {
        if (how === 'escape') await page.keyboard.press('Escape');
        else if (how === 'scrim') await page.getByTestId('cards-ad-scrim').click({ position: { x: 5, y: 5 } });
        else if (how === 'x') await dlg.getByRole('button', { name: 'Close' }).click();
        else await dlg.getByRole('button', { name: 'Not now' }).click();
        await expect(dlg).toBeHidden();
        expect(await page.evaluate(() => (window as unknown as { __adStub: { shown: number } }).__adStub.shown), how).toBe(0);
        await expect(btn, how).toBeFocused();
        if (how !== 'not-now') await btn.click();
      }
      expect(seen.claims).toEqual([]);
      // Every request that left the page for another host went to the stub.
      expect(seen.google.every((u) => /pagead2\.googlesyndication\.com/.test(u) || !/google|gstatic|doubleclick/.test(u))).toBe(true);
    });

    test(`A01 states: signed out, last ad of the day, none left, no ad available (${vp.n})`, async ({ page }) => {
      await arm(page);
      await open(page, 'kcstate=guest', vp);
      const tile = page.locator('#tile-ad');
      await expect(tile.locator('#ad-s')).toHaveText('Watch an ad, get 50 shards. Sign in to watch.');
      await expect(tile.getByRole('button', { name: 'Sign in to watch' })).toBeVisible();
      await shot(page, 'A01-state-signed-out', vp);
      await open(page, 'kcads=1', vp);
      await page.locator('#tile-ad .btn-ad').click();
      await expect(page.getByTestId('cards-ad-intro-left')).toHaveText('Your last ad today');
      await shot(page, 'A01-state-last-ad', vp);
      await open(page, 'kcads=0', vp);
      await expect(page.locator('#tile-ad #ad-s')).toHaveText('No ads left today. More after midnight.');
      await expect(page.locator('#tile-ad .btn-ad')).toBeDisabled();
      await shot(page, 'A01-state-none-left', vp);
    });

    test(`A02 the reward: toast, the chip on the pill, the total, the main button (${vp.n})`, async ({ page }) => {
      const seen = await arm(page);
      await open(page, 'kcshards=120&kckept=0&kcads=3', vp);
      await expect(page.locator('#w-shards')).toHaveText('120');
      await page.locator('#tile-ad .btn-ad').click();
      await page.getByTestId('cards-ad-intro-watch').click();
      await expect(page.getByRole('status').filter({ hasText: '+50 shards from the ad.' }).first()).toBeVisible({ timeout: 20_000 });
      await expect(page.getByTestId('cards-ad-chip')).toHaveText('50 from ads');
      await expect(page.locator('#w-shards')).toHaveText('170');
      expect(seen.claims).toHaveLength(1);
      await shot(page, 'A02-reward', vp);
      // The main button: with the stack empty and 20 shards it offers the ad; after the reward (70) it reads Open with 50 shards.
      await open(page, 'kcshards=20&kckept=0&kcads=3&kcstock=0', vp);
      await expect(page.locator('#open-label')).toHaveText('Watch an ad, get 50 shards');
      await shot(page, 'A02-main-before', vp);
      await open(page, 'kcshards=70&kckept=50&kcads=2&kcstock=0', vp);
      await expect(page.locator('#open-label')).toHaveText('Open with 50 shards');
      await shot(page, 'A02-main-after', vp);
    });

    test(`pack mode (CARDS_AD_REWARD=pack): every screen says one pack, never shards (${vp.n})`, async ({ page }) => {
      const seen = await arm(page, { status: 200, body: { granted: true, replayed: false } });
      await open(page, 'kcshards=120&kckept=0&kcads=2&kcreward=pack&kcstock=0', vp);
      const tile = page.locator('#tile-ad');
      await expect(tile).toContainText('+1');
      await expect(tile).toContainText('pack');
      await expect(tile.locator('#ad-s')).toHaveText('Watch an ad, get 1 pack. You choose to watch.');
      await expect(tile).not.toContainText(/shard/i);
      await page.locator('#tile-ad .btn-ad').click();
      const dlg = page.getByRole('dialog', { name: 'Watch an ad, get 1 pack' });
      await expect(dlg).toBeVisible();
      await expect(dlg).not.toContainText(/shard|Stays with you/i);
      await shot(page, 'A01-pack-mode-intro', vp);
      await page.getByTestId('cards-ad-intro-watch').click();
      await expect(page.getByRole('status').filter({ hasText: '+1 pack from the ad.' }).first()).toBeVisible({ timeout: 20_000 });
      await expect(page.getByTestId('cards-ad-chip')).toHaveCount(0);
      await expect(page.locator('#w-shards')).toHaveText('120');
      expect(seen.claims).toHaveLength(1);
    });

    test(`pack mode: the main button offers one pack (${vp.n})`, async ({ page }) => {
      await arm(page);
      await open(page, 'kcshards=0&kckept=0&kcads=2&kcreward=pack&kcstock=0', vp);
      await expect(page.locator('#open-label')).toHaveText('Watch an ad, get 1 pack');
    });

    test(`A02 nothing given: the cap reached during the ad, and a claim too soon (${vp.n})`, async ({ page }) => {
      const seen = await arm(page, { status: 200, body: { granted: false, replayed: false, reason: 'daily_cap' } });
      await open(page, 'kcshards=120&kckept=0&kcads=3', vp);
      await page.locator('#tile-ad .btn-ad').click();
      await page.getByTestId('cards-ad-intro-watch').click();
      // UX-1 Q19 (prototype B, W7): a countdown to the reset of the ads, no time zone named
      await expect(page.getByRole('status').filter({ hasText: /No more ads today\. New ads in (\d+ h( \d+ min)?|\d+ min)\./ }).first()).toBeVisible({ timeout: 20_000 });
      await expect(page.locator('#w-shards')).toHaveText('120');
      await expect(page.getByTestId('cards-ad-chip')).toHaveCount(0);
      await shot(page, 'A02-cap', vp);
      expect(seen.claims).toHaveLength(1);
      await page.unroute('**/api/cards/ad/claim');
      await page.route('**/api/cards/ad/claim', (r) => r.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ error: 'too_soon', min_seconds: 15 }) }));
      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(page.locator('#pack')).toBeVisible({ timeout: 60_000 });
      await page.locator('#tile-ad .btn-ad').click();
      await page.getByTestId('cards-ad-intro-watch').click();
      await expect(page.getByRole('status').filter({ hasText: "That ad ended too soon to count. Nothing was given." }).first()).toBeVisible({ timeout: 20_000 });
      await expect(page.locator('#w-shards')).toHaveText('120');
      await shot(page, 'A02-too-soon', vp);
    });

    test(`A02 a kept pack: the line under the five cards (${vp.n})`, async ({ page }) => {
      await arm(page);
      await page.goto(`${BASE}/kpopcards/open/all?from=shards&kcshards=50&kckept=50`, { waitUntil: 'domcontentloaded' });
      const skip = page.locator('.v7-ctrls .v7-ghost');
      await expect(skip).toBeVisible({ timeout: 90_000 });
      await skip.click();
      await expect(page.getByTestId('cards-kept-line')).toHaveText('From shards that stay with you: these cards stay with you too.', { timeout: 30_000 });
      await shot(page, 'A02-kept-pack', vp);
    });

    test(`A03 a wallet link that points to the page you are on closes the wallet (${vp.n})`, async ({ page }) => {
      await arm(page);
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto(`${BASE}/kpopcards/collection?kcshards=170&kckept=50`, { waitUntil: 'domcontentloaded' });
      const pill = walletPill(page, vp);
      await expect(pill).toBeVisible({ timeout: 90_000 });
      await pill.click();
      const w = page.getByTestId('cards-wallet');
      await expect(w).toBeVisible();
      await w.getByRole('link', { name: 'Recycle duplicates' }).click();
      await expect(w).toBeHidden();
    });

    test(`A03 the wallet: free and kept shards, where they come from and go; Escape closes it (${vp.n})`, async ({ page }) => {
      await arm(page);
      await open(page, 'kcshards=170&kckept=50', vp);
      const pill = walletPill(page, vp);
      await expect(pill).toBeVisible();
      await expect(pill).toHaveAttribute('aria-label', walletName(vp, 170));
      await pill.click();
      const w = page.getByTestId('cards-wallet');
      await expect(w).toBeVisible();
      await expect(w).toContainText('Shards 170');
      await expect(page.getByTestId('cards-wallet-free')).toContainText('Free shards 120: open packs and craft cards.');
      await expect(page.getByTestId('cards-wallet-kept')).toContainText('Kept shards 50: open packs only. They come from ads and from recycling cards that stay with you.');
      await expect(page.getByTestId('cards-wallet-kept')).toContainText('Stays with you');
      await expect(w).toContainText('Ads (50 each, up to 3 a day)');
      await expect(w).toContainText('Open a pack 50 (kept shards are used first)');
      await expect(w).toContainText('free shards only');
      await expect(w.getByRole('link', { name: 'Recycle duplicates' })).toBeVisible();
      await expect(w.getByRole('link', { name: 'Craft' })).toHaveAttribute('href', /collection\?show=want$/);
      await shot(page, 'A03-wallet', vp);
      await axe(page);
      await page.keyboard.press('Escape');
      await expect(w).toBeHidden();
      await expect(pill).toBeFocused();
      // The states: zero shards, only kept shards.
      await open(page, 'kcshards=0&kckept=0', vp);
      await walletPill(page, vp).click();
      await expect(page.getByTestId('cards-wallet-msg')).toHaveText('Recycle duplicates, finish missions or watch an ad to get shards.');
      await expect(page.getByTestId('cards-wallet-free')).toHaveCount(0);
      await shot(page, 'A03-state-zero', vp);
      await open(page, 'kcshards=50&kckept=50', vp);
      await walletPill(page, vp).click();
      await expect(page.getByTestId('cards-wallet-msg')).toHaveText('Your kept shards open packs. Recycle duplicates or finish missions to get free shards.');
      await expect(page.getByTestId('cards-wallet-free')).toHaveCount(0);
      await shot(page, 'A03-state-only-kept', vp);
    });

    test(`binder banner: a visible "Advertisement" label and at least 48 px from #pg-prev and #pg-next (${vp.n})`, async ({ page }) => {
      const seen = await arm(page);
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(`${BASE}/kpopcards/collection?kcads=2`, { waitUntil: 'domcontentloaded' });
      const box = page.getByTestId('cards-banner');
      await expect(box).toBeVisible({ timeout: 90_000 });
      const label = page.getByTestId('cards-banner-label');
      await expect(label).toBeVisible();
      await expect(label).toHaveText('Advertisement');
      expect(await label.evaluate((el) => (el as HTMLElement).innerText)).toBe('Advertisement');
      // The ad box (label included) is the aside; the unit inside stays empty here (the fake script fills nothing), the label is the top of the box.
      // One read of all the boxes in the same frame (the layout can settle between two Playwright calls): the ad box is the aside, label included.
      const m = await page.evaluate(() => {
        const r = (q: string): { x: number; y: number; width: number; height: number } => { const b = document.querySelector(q)!.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }; };
        return { ad: r('[data-testid="cards-banner"]'), lb: r('[data-testid="cards-banner-label"]'), '#pg-prev': r('#pg-prev'), '#pg-next': r('#pg-next') };
      });
      const gap = (a: { x: number; y: number; width: number; height: number }, b: { x: number; y: number; width: number; height: number }): number => {
        const dx = Math.max(0, a.x - (b.x + b.width), b.x - (a.x + a.width));
        const dy = Math.max(0, a.y - (b.y + b.height), b.y - (a.y + a.height));
        return Math.hypot(dx, dy);
      };
      const ad = m.ad;
      expect(m.lb.y).toBeGreaterThanOrEqual(ad.y);
      const got: Record<string, number> = {};
      for (const id of ['#pg-prev', '#pg-next'] as const) {
        got[id] = gap(ad, m[id]);
        expect(got[id], `${id} to the ad box at ${vp.n}`).toBeGreaterThanOrEqual(48);
      }
      console.log(`BINDER-BANNER ${vp.n} gap prev=${got['#pg-prev']} next=${got['#pg-next']} ad=${JSON.stringify(ad)}`);
      // Never next to an Open button: no Open button inside the same row or box.
      await expect(box.locator('button, a')).toHaveCount(0);
      await page.evaluate(() => { window.scrollTo(0, document.querySelector('#pg-prev')!.getBoundingClientRect().top + window.scrollY - 360); });
      await shot(page, 'binder-banner', vp);
      expect(seen.google.every((u) => /pagead2\.googlesyndication\.com/.test(u) || !/google|gstatic|doubleclick/.test(u))).toBe(true);
    });

    test(`binder banner: an unfilled unit leaves no box and no "Advertisement" (${vp.n})`, async ({ page }) => {
      await arm(page);
      await page.addInitScript(() => { (window as unknown as { __adFill: string }).__adFill = 'unfilled'; });
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto(`${BASE}/kpopcards/collection?kcads=2`, { waitUntil: 'domcontentloaded' });
      await expect(page.getByTestId('cards-banner')).toHaveAttribute('data-ad-state', 'empty', { timeout: 90_000 });
      await expect(page.getByTestId('cards-banner')).toBeHidden();
      await expect(page.getByTestId('cards-banner-label')).toBeHidden();
    });

    test(`Europe: the ad script loads paused, nothing is asked for before the answer, a yes starts the banner (${vp.n})`, async ({ browser }) => {
      const context = await browser.newContext({ extraHTTPHeaders: { 'x-vercel-ip-country': 'FR' }, viewport: { width: vp.width, height: vp.height } });
      const page = await context.newPage();
      type W = { adsbygoogle?: { pauseAdRequests?: number; requestNonPersonalizedAds?: number }; __tcf?: (tc: unknown, ok: boolean) => void; __gdpr?: boolean };
      const seen = await arm(page);
      await page.addInitScript(() => { (window as unknown as W).__gdpr = true; });
      await page.goto(`${BASE}/kpopcards/collection?kcads=2`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => typeof (window as unknown as W).__tcf === 'function', undefined, { timeout: 90_000 });
      const read = (): Promise<[number | undefined, number | undefined]> => page.evaluate(() => { const q = (window as unknown as W).adsbygoogle; return [q?.pauseAdRequests, q?.requestNonPersonalizedAds] as [number | undefined, number | undefined]; });
      expect(await read()).toEqual([1, 1]);
      await expect(page.getByTestId('cards-banner')).toHaveCount(0);
      const answer = (yes: boolean): Promise<void> => page.evaluate((y) => { (window as unknown as W).__tcf!({ gdprApplies: true, eventStatus: 'useractioncomplete', purpose: { consents: y ? { '1': true, '3': true, '4': true } : {} } }, true); }, yes);
      await answer(false);
      expect(await read()).toEqual([1, 1]);
      await expect(page.getByTestId('cards-banner')).toHaveCount(0);
      await answer(true);
      await expect(page.getByTestId('cards-banner')).toBeVisible();
      expect(await read()).toEqual([0, 0]);
      expect(seen.google.some((u) => /fundingchoices/.test(u))).toBe(false);
      await context.close();
    });

    test(`A04 the main button and the craft refusal with kept shards (${vp.n})`, async ({ page }) => {
      await arm(page);
      await open(page, 'kcshards=120&kckept=50&kcads=3&kcstock=0', vp);
      await expect(page.locator('#open-label')).toHaveText('Open with 50 shards');
      await shot(page, 'A04-lobby', vp);
      // A missing card: the craft button is disabled and says why (free shards only).
      // An empty binder: every card is missing. 50 shards, all of them kept: the craft is refused and the page says why.
      await page.goto(`${BASE}/kpopcards/c/BV1-0003?kcstate=empty&kcshards=50&kckept=50`, { waitUntil: 'domcontentloaded' });
      const craft = page.locator('#d-craft');
      await expect(craft).toBeDisabled({ timeout: 60_000 });
      await expect(page.getByText(/more free shards \(\d+ in all\)\. Kept shards only open packs\./)).toBeVisible();
      await shot(page, 'A04-craft-refused', vp);
    });
  });
}
