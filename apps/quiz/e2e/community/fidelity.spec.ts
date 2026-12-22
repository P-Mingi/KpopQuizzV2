// COMMUNITY-1, lane C (CMC): the fidelity round of the S4 review, what a guest can reach. Posting panel and the guest Write sheet (S05), the group
// search of the requests page (S23), the Lounge overview (item 1), the plain 404 of an unknown path (item 14), the cover and one H1 of the post page.
// Light and dark, axe on every page. Only the invented handles of plan 14.1.
import { expect, open, PATHS, setTheme, SPACE, test, THEMES } from './helpers';
import { runAxe } from '../ux-v1/helpers/a11y';
import { horizontalOverflow, waitHydrated } from '../ux-v1/helpers/setup-page';
import { precondition } from './run-mode';

test.describe('fidelity round (guest)', () => {
  test('the Lounge overview answers 200 (item 1), an unknown path is the plain 404 (item 14)', async ({ page }) => {
    precondition(test, !(await open(page, '/community/lounge')), 'the Lounge is not served here');
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    const res = await page.goto('/community/this-space-does-not-exist-x', { waitUntil: 'domcontentloaded' });
    expect(res?.status()).toBe(404);
    await expect(page.getByText('This post is gone')).toHaveCount(0);
  });

  test('the board: the Posting panel is drawn and a guest Write opens the sign-in sheet (item 20)', async ({ page }) => {
    precondition(test, !(await open(page, PATHS.board)), 'board not served');
    await waitHydrated(page);
    await expect(page.getByTestId('posting-panel')).toContainText(/^Posting in /);
    await expect(page.getByTestId('posting-panel').getByRole('link', { name: 'Read the rules' })).toBeVisible();
    await page.getByRole('link', { name: 'Write a post' }).first().click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('Sign in to write in');
    await expect(dialog).toContainText('Reading stays open to everyone.');
    expect(page.url()).not.toContain('/write');
  });

  test('requests: Search a group narrows the list, the votes line is printed (item 21)', async ({ page }) => {
    precondition(test, !(await open(page, PATHS.requests)), 'requests not served');
    await waitHydrated(page);
    const box = page.getByRole('searchbox', { name: 'Search a group' });
    precondition(test, (await box.count()) === 0, 'no request list in the seed');
    await expect(page.getByTestId('votes-left')).toBeVisible();
    const before = await page.getByTestId('request-row').count();
    await box.fill('zzzz-no-such-group');
    await expect(page.getByTestId('request-row')).toHaveCount(0);
    await expect(page.getByText('No group matches this search.')).toBeVisible();
    await box.fill('');
    await expect(page.getByTestId('request-row')).toHaveCount(before);
  });

  for (const theme of THEMES) {
    for (const [name, path] of [['board', PATHS.board], ['requests', PATHS.requests], ['overview', PATHS.space]] as const) {
      test(`${name} ${theme}: axe clean, no overflow`, async ({ page }) => {
        await setTheme(page, theme);
        precondition(test, !(await open(page, path)), `${path} is not served here`);
        await waitHydrated(page);
        expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);
        const found = await runAxe(page);
        precondition(test, found === null, 'axe is not installed on this machine');
        expect((found ?? []).filter((f) => f.impact === 'serious' || f.impact === 'critical'), JSON.stringify(found)).toEqual([]);
      });
    }
  }

  test(`a space page names the space with its label (item 8): ${SPACE}`, async ({ page }) => {
    precondition(test, !(await open(page, PATHS.space)), 'space not served');
    await waitHydrated(page);
    await expect(page.getByRole('button', { name: /^Join .* space$/ }).first()).toBeVisible();
  });
});
