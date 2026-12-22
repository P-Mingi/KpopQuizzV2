import { expect, test, type Page } from '@playwright/test';

// KQ-FIX-1 P8: no door of kpopquiz.org scrolls sideways on a 390 px phone. The doors are the first ten of
// docs/challenge/2026-12-13/kq-doors.md ("Carte des portes"). The doors are the UX v1 and v12 pages production serves, so the
// spec lives with the UX specs (owner decision, wave 2): it runs against a build with NEXT_PUBLIC_UX_V1=1 and NEXT_PUBLIC_UX_V12=1,
// never on the flag-off CI build. A local run against such a kpop build or dev server:
//   PLAYWRIGHT_BASE_URL=http://127.0.0.1:3431 npx playwright test e2e/ux-v12/kq-fix-doors-390.spec.ts --project=ux-390
// The doors that depend on data (a quiz, a challenge link, a profile) read their path from KQ_DOORS
// (comma-separated, in the same order) so the same spec runs on o1-dev data and on production data.
// Read only: every request other than GET or HEAD is aborted, so a run writes nothing anywhere.
const DEFAULT_DOORS = [
  '/q/are-u-a-real-gllit',
  '/q/are-you-a-real-coer',
  '/illit-quiz',
  '/bts-quiz',
  '/guess-the-kpop-song',
  '/q/are-u-a-real-gllit?c=1.kqfix',
  '/u/kpopquiz',
  '/',
  '/daily',
  '/create',
];
const DOORS = (process.env.KQ_DOORS ? process.env.KQ_DOORS.split(',') : DEFAULT_DOORS).map((d) => d.trim()).filter(Boolean);
const WIDTH = 390;
const LONG_WORD = 'o'.repeat(60);
const LONG_URL = `https://example.com/${'a'.repeat(60)}`;

test.use({ viewport: { width: WIDTH, height: 844 }, isMobile: true, hasTouch: true });

async function readOnly(page: Page): Promise<void> {
  await page.route('**/*', (route) => {
    const m = route.request().method();
    return m === 'GET' || m === 'HEAD' ? route.continue() : route.abort();
  });
}

async function pageWidth(page: Page): Promise<number> {
  return page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth));
}

test.describe('KQ-FIX-1 P8, the doors at 390 px', () => {
  test.beforeEach(async ({ page }) => { await readOnly(page); });

  for (const door of DOORS) {
    // A profile door keeps its username out of the test title (no player name in a log).
    test(`${door.startsWith('/u/') ? '/u/<profile>' : door} does not scroll sideways`, async ({ page }) => {
      const res = await page.goto(door, { waitUntil: 'load' });
      expect(res).not.toBeNull();
      expect(res!.status()).toBeLessThan(500);
      // Lazy sections (the community strip, the rails) render as the page scrolls.
      await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += 600) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); }
        window.scrollTo(0, 0);
      });
      expect(await pageWidth(page)).toBeLessThanOrEqual(WIDTH);
    });
  }

  test('a row title or subtitle with a 60-letter word or a long URL wraps (the ILLIT hub comment)', async ({ page }) => {
    await page.goto(DOORS[2] ?? '/illit-quiz', { waitUntil: 'load' });
    const rows = await page.locator('.ux-rt, .ux-rs').count();
    expect(rows).toBeGreaterThan(0);
    await page.evaluate(([word, url]) => {
      const rt = document.querySelector('.ux-rt');
      const rs = document.querySelector('.ux-rs');
      if (rt) rt.textContent = `${word} i got 100 ${url}`;
      if (rs) rs.textContent = `${url} ${word}`;
    }, [LONG_WORD, LONG_URL]);
    expect(await pageWidth(page)).toBeLessThanOrEqual(WIDTH);
  });

  test('the quiz header keeps the sound button on screen with "10 in a row" and "10/10"', async ({ page }) => {
    await page.goto(DOORS[0] ?? '/q/are-u-a-real-gllit', { waitUntil: 'load' });
    const bar = page.locator('.p4-gbar-in');
    // Start once the page is hydrated: a click before hydration does nothing, so it is retried until the game bar shows.
    await expect(async () => {
      if (!(await bar.isVisible())) await page.getByRole('button', { name: 'Start quiz' }).click({ timeout: 2_000 });
      await expect(bar).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 60_000 });
    await page.evaluate(() => {
      const score = document.querySelector('.p4-gscore');
      if (!score) return;
      const chip = document.createElement('span');
      chip.className = 'p4-inrow';
      chip.textContent = '10 in a row';
      score.before(chip);
      score.innerHTML = '<span>10</span><small>/10</small>';
    });
    expect(await pageWidth(page)).toBeLessThanOrEqual(WIDTH);
    const sound = page.getByRole('button', { name: /^Sound (on|off)$/ });
    const box = await sound.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x + box!.width).toBeLessThanOrEqual(WIDTH);
  });
});
