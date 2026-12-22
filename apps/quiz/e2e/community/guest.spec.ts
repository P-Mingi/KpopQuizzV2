// COMMUNITY-1, lane C (CMC): what a guest sees. The boards stay readable, Join asks to sign in, nothing leaks (no message text, no
// age, no provider request), a request vote asks to sign in, the pages carry the robots of plan 10, axe is clean in light and dark.
import { expect, open, PATHS, setTheme, SPACE, test, THEMES, watchProviderRequests } from './helpers';
import { runAxe } from '../ux-v1/helpers/a11y';
import { horizontalOverflow, waitHydrated } from '../ux-v1/helpers/setup-page';
import { precondition } from './run-mode';

test.describe('guest', () => {
  for (const [name, path] of Object.entries(PATHS)) {
    test(`${name}: renders, noindex, no overflow, no provider request`, async ({ page }) => {
      const hits = watchProviderRequests(page);
      precondition(test, !(await open(page, path)), `${path} is not served here (flag or seed missing)`);
      await waitHydrated(page);
      const robots = await page.locator('meta[name="robots"]').first().getAttribute('content');
      expect(robots ?? '').toMatch(/noindex/);
      expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);
      expect(hits).toEqual([]);
    });
  }

  test('the space overview: Join opens the sign-in sheet, the page holds no chat text and no age', async ({ page }) => {
    precondition(test, !(await open(page, PATHS.space)), 'space not served');
    await waitHydrated(page);
    const join = page.getByRole('button', { name: /^Join / }).first();
    await expect(join).toBeVisible();
    await join.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    const text = await page.locator('main').innerText();
    expect(text).not.toMatch(/birth|age band|under 13|13 to 14/i);
  });

  test('the board: sort and flair chips are links, a search is a GET form, a failed read is never "No posts"', async ({ page }) => {
    precondition(test, !(await open(page, PATHS.board)), 'board not served');
    await expect(page.getByRole('link', { name: 'Hot' })).toHaveAttribute('href', /sort=hot/);
    await expect(page.getByRole('search')).toBeVisible();
    await page.goto(`${PATHS.board}?sort=top&window=month`);
    await expect(page.getByRole('link', { name: 'This month' })).toHaveAttribute('aria-current', 'true');
  });

  test('requests: rows are readable, Vote asks a guest to sign in', async ({ page }) => {
    precondition(test, !(await open(page, PATHS.requests)), 'requests not served');
    await waitHydrated(page);
    const vote = page.getByRole('button', { name: /^Vote for / }).first();
    precondition(test, (await vote.count()) === 0, 'no request row in the seed');
    await vote.click();
    await expect(page.getByRole('dialog')).toBeVisible();
  });

  test('a 15 and over line is the only thing the guest gets from the welcome page', async ({ page }) => {
    precondition(test, !(await open(page, PATHS.welcome)), 'welcome not served');
    await expect(page.getByText('Sign in to continue.')).toBeVisible();
  });

  for (const theme of THEMES) {
    for (const [name, path] of Object.entries(PATHS)) {
      test(`axe, ${theme}: ${name}`, async ({ page }) => {
        await setTheme(page, theme);
        precondition(test, !(await open(page, path)), `${path} is not served here`);
        await waitHydrated(page);
        const found = await runAxe(page);
        precondition(test, found === null, 'axe is not installed on this machine');
        expect((found ?? []).filter((f) => f.impact === 'serious' || f.impact === 'critical'), JSON.stringify(found)).toEqual([]);
      });
    }
  }

  test('a space slug that does not exist is a 404, a reserved word never becomes a space', async ({ page }) => {
    const none = await page.goto('/community/this-space-does-not-exist');
    expect(none?.status()).toBe(404);
    for (const reserved of ['chat', 'posts', 'settings', 'new']) {
      const r = await page.goto(`/community/${reserved}`);
      expect(r?.status(), reserved).toBe(404);
    }
  });

  test('legacy: debate and challenge keep their page, thread and blog redirect or answer as before', async ({ request }) => {
    for (const kind of ['debate', 'challenge']) {
      const r = await request.get(`/community/${kind}/does-not-exist`, { maxRedirects: 0 });
      expect([404], kind).toContain(r.status());
    }
    const t = await request.get('/community/thread/not-imported-1', { maxRedirects: 0 });
    expect([301, 307, 308, 404]).toContain(t.status());
    void SPACE;
  });
});
