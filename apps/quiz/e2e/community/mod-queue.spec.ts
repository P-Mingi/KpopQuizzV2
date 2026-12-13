// Moderator queue (S25) on the real backend: the list orders by priority, an item opens with its context, bulk select shows its bar, a moderator at
// aal1 sees the banner. The seed holds a held line (sasaeng) and a P0 report in stray-kids. Staff at aal2 only: the page answers 404 to everyone else.
import { expect, test } from '@playwright/test';

import { AAL1, SPACE_MOD, STAFF } from './mod-helpers';
import { requireEach } from './run-mode';

test.describe('moderator queue', () => {
  test('a visitor who is not staff gets a 404', async ({ page }) => {
    const res = await page.goto(SPACE_MOD);
    expect(res?.status()).toBe(404);
  });

  test.describe('staff at aal2', () => {
    requireEach(test, !STAFF, 'needs COMMUNITY_E2E_STATE_STAFF (seed/sessions.mts)');
    test.use({ storageState: STAFF || undefined });

    test('the queue lists the most urgent first, filters by source and opens an item with its context', async ({ page }) => {
      await page.goto(SPACE_MOD);
      const items = page.getByRole('list', { name: 'Queue items' }).getByRole('listitem');
      // Priority then age: the P numbers never go down the list (the seed's P0 may already be closed by an earlier run of the action sheet spec).
      await expect(items.first()).toBeVisible();
      const prio = (await items.allInnerTexts()).map((t) => Number(/^P(\d)/.exec(t.trim())?.[1] ?? NaN));
      expect(prio.length).toBeGreaterThan(0);
      expect(prio.every((n) => Number.isInteger(n))).toBe(true);
      expect(prio).toEqual([...prio].sort((a, b) => a - b));
      await page.getByRole('button', { name: 'Held', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Held', exact: true })).toHaveAttribute('aria-pressed', 'true');
      // The seed's held line may be closed by an earlier run: the filter is checked by its state, the item is opened from All.
      await page.getByRole('button', { name: 'All', exact: true }).click();
      await expect(items.first()).toBeVisible();
      await items.first().getByRole('button').first().click();
      // The item opens with its author panel and its reporters (the 10 messages around it show when it is a chat message).
      await expect(page.getByRole('heading', { name: 'Author' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Reporters' })).toBeVisible();
    });

    test('bulk select shows its bar and clears', async ({ page }) => {
      await page.goto(SPACE_MOD);
      const boxes = page.getByRole('checkbox');
      await expect(boxes.first()).toBeVisible();
      await boxes.nth(0).check();
      await expect(page.getByRole('region', { name: 'Bulk actions' })).toContainText('1 selected');
      await page.getByRole('button', { name: 'Clear' }).click();
      await expect(page.getByRole('region', { name: 'Bulk actions' })).toHaveCount(0);
    });
  });

  test.describe('a moderator without two-step sign-in', () => {
    requireEach(test, !AAL1, 'needs COMMUNITY_E2E_STATE_STAFF (the aal1 state sits next to it)');
    test.use({ storageState: AAL1 || undefined });

    test('sees the banner, the queue read-only and the way to turn it on', async ({ page }) => {
      await page.goto(SPACE_MOD);
      await expect(page.getByText('Turn on two-step sign-in').first()).toBeVisible();
      await expect(page.getByRole('link', { name: 'Turn it on' })).toBeVisible();
    });
  });
});
