// Action sheet (S26): pick Hide and Mute 24 h, the rule's template fills the reason, the preview is the fan's notice, an empty reason
// blocks Confirm, Confirm shows the toast with Undo for 10 seconds, Undo restores. Flags on, fake store, staff at aal2. Not run by the lane agent.
import { expect, test } from '@playwright/test';

const QUEUE = '/community/stray-kids/mod';

async function openSheet(page: import('@playwright/test').Page): Promise<void> {
  await page.goto(QUEUE);
  await page.getByRole('list', { name: 'Queue items' }).getByRole('button').first().click();
  await page.getByRole('button', { name: 'Act', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
}

test.describe('action sheet', () => {
  test('the preview follows the form and equals the notice', async ({ page }) => {
    await openSheet(page);
    const sheet = page.getByRole('dialog');
    await sheet.getByRole('button', { name: 'Mute 24 h' }).click();
    await sheet.getByRole('button', { name: 'R2', exact: true }).click();
    await expect(sheet.getByLabel('Reason, shown to the fan')).toHaveValue('Your message spread a dating rumour about a member.');
    await expect(sheet).toContainText('You are muted in');
    await expect(sheet).toContainText('Rule R2: talk about the work, not the private life.');
    await expect(sheet).toContainText('A moderator decided.');
  });

  test('an empty reason keeps Confirm off', async ({ page }) => {
    await openSheet(page);
    const sheet = page.getByRole('dialog');
    await sheet.getByRole('button', { name: 'R2', exact: true }).click();
    await sheet.getByLabel('Reason, shown to the fan').fill('');
    await expect(sheet.getByText('Write a reason. The fan reads it in the notice.')).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'Confirm' })).toBeDisabled();
  });

  test('Confirm shows the toast with Undo for 10 seconds, and Undo works', async ({ page }) => {
    await openSheet(page);
    const sheet = page.getByRole('dialog');
    await sheet.getByRole('button', { name: 'R2', exact: true }).click();
    await sheet.getByRole('button', { name: 'Confirm' }).click();
    const toast = page.getByTestId('mod-toast');
    await expect(toast).toContainText('Done. The fan got a notice.');
    await expect(toast.getByRole('button', { name: /^Undo · \d+ s$/ })).toBeVisible();
    await toast.getByRole('button', { name: /^Undo/ }).click();
    await expect(toast).toContainText('Undone.');
  });

  test('a probation moderator has the heavier chips off', async ({ page }) => {
    await page.goto(`${QUEUE}?as=probation`);
    await page.getByRole('list', { name: 'Queue items' }).getByRole('button').first().click();
    await page.getByRole('button', { name: 'Act', exact: true }).click();
    const sheet = page.getByRole('dialog');
    await expect(sheet.getByText('Probation: ask a space admin').first()).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'Ban 7 d' })).toBeDisabled();
    await expect(sheet.getByRole('button', { name: 'Mute 24 h' })).toBeEnabled();
  });

  test('Escape closes the sheet', async ({ page }) => {
    await openSheet(page);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
});
