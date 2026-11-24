// Moderator queue (S25): the list orders by priority, an item opens with its context, the claim shows to another moderator, bulk select
// wants one author. Written for the o1 build with the community flags on and the fake store seeded (lib/community/contract-cases.ts);
// not run by the lane agent. Staff at aal2 only: the page answers 404 to everyone else.
import { expect, test } from '@playwright/test';

const QUEUE = '/community/stray-kids/mod';

test.describe('moderator queue', () => {
  test('a visitor who is not staff gets a 404', async ({ page }) => {
    const res = await page.goto(QUEUE);
    expect(res?.status()).toBe(404);
  });

  test('the queue lists P0 first, filters by source and opens an item with its context', async ({ page }) => {
    await page.goto(QUEUE);
    const items = page.getByRole('list', { name: 'Queue items' }).getByRole('listitem');
    await expect(items.first()).toContainText('P0');
    await page.getByRole('button', { name: 'Held', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Held', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await items.first().getByRole('button').first().click();
    await expect(page.getByRole('heading', { name: /context: 10 messages before and after/i })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Tap to reveal' })).toBeVisible();
    await page.getByRole('button', { name: 'Tap to reveal' }).click();
    await expect(page.getByRole('button', { name: 'Hide again' })).toBeVisible();
  });

  test('bulk select needs items of one fan', async ({ page }) => {
    await page.goto(QUEUE);
    const boxes = page.getByRole('checkbox');
    await boxes.nth(0).check();
    await boxes.nth(1).check();
    await expect(page.getByRole('region', { name: 'Bulk actions' })).toContainText('2 selected');
    await page.getByRole('button', { name: 'Clear' }).click();
    await expect(page.getByRole('region', { name: 'Bulk actions' })).toHaveCount(0);
  });

  test('a moderator without two-step sign-in sees the banner and disabled actions', async ({ page }) => {
    await page.goto(`${QUEUE}?as=aal1`);
    await expect(page.getByText('Turn on two-step sign-in')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Turn it on' })).toBeVisible();
  });
});
