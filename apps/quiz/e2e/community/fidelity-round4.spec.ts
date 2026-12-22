// COMMUNITY-1, lane C (CMC): the fidelity round after review 520261d, what a guest can reach. The social tags of a community page (item 27), the space label on the
// chat wall (item 8) and on the gone page (item 14). Only the invented handles of plan 14.1.
import { expect, open, PATHS, SPACE, test } from './helpers';
import { waitHydrated } from '../ux-v1/helpers/setup-page';
import { precondition } from './run-mode';

test.describe('fidelity round 4 (guest)', () => {
  test('a community page keeps the root og:image, site name, type and the twitter title equals og:title (item 27)', async ({ page }) => {
    precondition(test, !(await open(page, PATHS.space)), 'space not served');
    const meta = async (sel: string): Promise<string | null> => page.locator(sel).first().getAttribute('content');
    expect(await meta('meta[property="og:image"]')).toBeTruthy();
    expect(await meta('meta[property="og:site_name"]')).toBeTruthy();
    expect(await meta('meta[property="og:type"]')).toBe('website');
    const ogTitle = await meta('meta[property="og:title"]');
    expect(ogTitle).toBeTruthy();
    expect(await meta('meta[name="twitter:title"]')).toBe(ogTitle);
    expect(await meta('meta[name="twitter:card"]')).toBe('summary_large_image');
  });

  test('the guest chat wall and the removed post name the space with its label, not the group name (items 8 and 14)', async ({ page }) => {
    precondition(test, !(await open(page, PATHS.space)), 'space not served');
    await waitHydrated(page);
    const join = page.getByRole('button', { name: /^Join / }).first();
    await expect(join).toBeVisible({ timeout: 15_000 });
    const label = ((await join.getAttribute('aria-label')) ?? '').replace(/^Join /, '');
    expect(label).not.toBe('');
    const chat = await page.goto(`/community/${SPACE}/chat/general`, { waitUntil: 'domcontentloaded' });
    precondition(test, chat?.status() !== 200, 'chat is not served here');
    await waitHydrated(page);
    await expect(page.getByText(`Sign in and join ${label} to read and chat.`)).toBeVisible({ timeout: 15_000 });
    const gone = await page.goto(`/community/${SPACE}/p/999999999-nothing-here`, { waitUntil: 'domcontentloaded' });
    expect(gone?.status()).toBe(404);
    await expect(page.getByTestId('post-gone')).toContainText(`Nothing else from ${label} was touched.`);
    await expect(page.getByTestId('post-gone').getByRole('link', { name: `Back to ${label}` })).toBeVisible();
  });
});
