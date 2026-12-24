// CM-ADS: a page that can carry ads reaches a community page with a REAL document load, so the AdSense script it put in the head does not follow.
// Runs on a build with NET_COMMUNITY and NEXT_PUBLIC_NET_COMMUNITY on (like the rest of this folder). With the flags off the community page is not served here
// (the space answers 404) and the spec skips with its reason; in a community run (COMMUNITY_E2E=1) the same gap fails (run-mode.ts).
// No request leaves the machine: the ad script request is answered by an empty stub, so the head holds the same tag a loaded ad rail leaves behind.
import { expect, open, PATHS, test } from './helpers';
import { waitHydrated } from '../ux-v1/helpers/setup-page';
import { precondition } from './run-mode';

import type { Page } from '@playwright/test';

const AD_SRC = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1234567890123456';
/** Pages that can carry ads (the quiz page and the lists around it), each with a footer link to the community. */
const ADS_PAGES = ['/', '/quizzes'];

async function stubAdScript(page: Page): Promise<string[]> {
  const asked: string[] = [];
  await page.route(/googlesyndication\.com|doubleclick\.net/, (r) => { asked.push(r.request().url()); return r.fulfill({ status: 200, contentType: 'application/javascript', body: '' }); });
  return asked;
}

/** What the ad rail leaves in the document: the script in the head and the queue on window, plus a marker of THIS document. */
async function leaveAdsBehind(page: Page): Promise<void> {
  await page.evaluate((src) => {
    const s = document.createElement('script');
    s.async = true;
    s.src = src;
    document.head.appendChild(s);
    (window as unknown as { adsbygoogle: unknown[] }).adsbygoogle = [];
    (window as unknown as { __cmAdsMarker: string }).__cmAdsMarker = 'before-click';
  }, AD_SRC);
  await expect(page.locator('script[src*="pagead2"]')).toHaveCount(1);
}

async function adsLeft(page: Page): Promise<{ scripts: number; queue: boolean; marker: string | undefined }> {
  return page.evaluate(() => ({
    scripts: document.querySelectorAll('script[src*="pagead2"]').length,
    queue: 'adsbygoogle' in window,
    marker: (window as unknown as { __cmAdsMarker?: string }).__cmAdsMarker,
  }));
}

test.describe('community links from an ad page do a full load', () => {
  for (const from of ADS_PAGES) {
    test(`${from}: the footer Feed link leaves no ad script behind`, async ({ page }) => {
      precondition(test, !(await open(page, PATHS.space)), 'the community is not served here (flags off or space not seeded)');
      await stubAdScript(page);
      await page.goto(from, { waitUntil: 'domcontentloaded' });
      await waitHydrated(page);
      await leaveAdsBehind(page);

      const link = page.locator('footer a[href="/community"]').first();
      await link.scrollIntoViewIfNeeded();
      await Promise.all([page.waitForURL(/\/community$/), link.click()]);
      await page.waitForLoadState('domcontentloaded');

      expect(await adsLeft(page)).toEqual({ scripts: 0, queue: false, marker: undefined });
      const nav = await page.evaluate(() => (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming).name);
      expect(new URL(nav).pathname).toBe('/community');
    });
  }

  test('the top bar Community link (computer widths) does the same', async ({ page, isMobile }) => {
    test.skip(isMobile, 'the phone bar has no Community tab; the footer link above covers it');
    precondition(test, !(await open(page, PATHS.space)), 'the community is not served here (flags off or space not seeded)');
    await stubAdScript(page);
    await page.goto('/quizzes', { waitUntil: 'domcontentloaded' });
    await waitHydrated(page);
    const link = page.locator('nav[aria-label="Main"] a[data-nav="community"]').first();
    await expect(link).toBeVisible();
    await leaveAdsBehind(page);
    await Promise.all([page.waitForURL(/\/community$/), link.click()]);
    await page.waitForLoadState('domcontentloaded');
    expect(await adsLeft(page)).toEqual({ scripts: 0, queue: false, marker: undefined });
  });
});
