// Appeal review (flow-moderation screen 14): the appeal opens from the queue, the note is required, Keep and Reverse decide, the person who took
// the action cannot decide. Flags on, fake store, staff at aal2. Not run by the lane agent.
import { expect, test } from '@playwright/test';

const QUEUE = '/community/stray-kids/mod';

test.describe('appeal review', () => {
  test('a second moderator keeps an appeal with a note', async ({ page }) => {
    await page.goto(`${QUEUE}?as=dawoon`);
    await page.getByRole('button', { name: 'Appeals', exact: true }).click();
    await page.getByRole('list', { name: 'Queue items' }).getByRole('button').first().click();
    const review = page.getByTestId('appeal-review');
    await expect(review).toContainText('appeals');
    await expect(review.getByRole('button', { name: 'Keep' })).toBeDisabled();
    await review.getByLabel('Note to the fan').fill('We looked at the message and rule R2 again.');
    await expect(review.getByRole('button', { name: 'Keep' })).toBeEnabled();
    await review.getByRole('button', { name: 'Keep' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Done. The fan got a notice.' })).toBeVisible();
  });

  test('the staff member who took the action cannot decide', async ({ page }) => {
    await page.goto(`${QUEUE}?as=lucie`);
    await page.getByRole('button', { name: 'Appeals', exact: true }).click();
    await page.getByRole('list', { name: 'Queue items' }).getByRole('button').first().click();
    const review = page.getByTestId('appeal-review');
    await expect(review).toContainText('You took this action, so you cannot decide this appeal.');
    await expect(review.getByRole('button', { name: 'Reverse' })).toBeDisabled();
  });
});
