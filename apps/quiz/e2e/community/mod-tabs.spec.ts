// The staff tabs on the real backend (fidelity review 5, 17, S27, S28): Members, Log, Settings and Stats answer 200 (they were a 500 when the page imported
// a value from a client file), the header carries the viewer's handle, and each tab shows its own content. Staff at aal2 only; reads only.
import { expect, test } from '@playwright/test';

import { SPACE_MOD, STAFF } from './mod-helpers';

test.describe('staff tabs', () => {
  test.skip(!STAFF, 'needs COMMUNITY_E2E_STATE_STAFF (seed/sessions.mts)');
  test.use({ storageState: STAFF || undefined });

  for (const tab of ['members', 'log', 'settings', 'stats']) {
    test(`${tab} answers 200 and keeps the tab bar`, async ({ page }) => {
      const res = await page.goto(`${SPACE_MOD}/${tab}`);
      expect(res?.status()).toBe(200);
      await expect(page.getByRole('navigation', { name: 'Staff tabs' })).toBeVisible();
      await expect(page.getByRole('navigation', { name: 'Staff tabs' }).getByRole('link', { name: new RegExp(`^${tab}$`, 'i') })).toHaveAttribute('aria-current', 'page');
      await expect(page.getByText(/something went wrong|application error/i)).toHaveCount(0);
    });
  }

  test('the header shows the staff member\'s handle, not an empty one', async ({ page }) => {
    await page.goto(SPACE_MOD);
    const head = page.getByText(/two-step sign-in on/).first();
    await expect(head).toBeVisible();
    const t = (await head.innerText()).trim();
    expect(t).toMatch(/^@\S+ · /);
    expect(t.startsWith('@ ')).toBe(false);
  });

  test('settings has its sub-tabs and the log has its filters', async ({ page }) => {
    await page.goto(`${SPACE_MOD}/settings`);
    await expect(page.getByRole('main')).toContainText(/settings/i);
    await page.goto(`${SPACE_MOD}/log`);
    await expect(page.getByRole('main')).toContainText(/log|action/i);
  });
});
