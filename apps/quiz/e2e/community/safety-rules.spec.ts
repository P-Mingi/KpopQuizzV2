import { expect, test } from '@playwright/test';

import { precondition } from './run-mode';

import type { Page } from '@playwright/test';

// S38 /community/rules and S24 /community/apply. The rules page is server rendered and indexable: every rule, its anchor and the transparency block are in
// the HTML. The apply form is checked against stubbed answers of POST /api/community/apply (nothing is written).

async function open(page: Page, path: string): Promise<void> {
  const res = await page.goto(path);
  precondition(test, !res || res.status() === 404, 'the community flag is off on this build (404)');
}

test.describe('rules page', () => {
  test('has the 10 rules with anchors r1 to r10, one h1, is indexable and shows a transparency block per site', async ({ page }) => {
    await open(page, '/community/rules');
    expect(await page.getByRole('heading', { level: 1 }).count()).toBe(1);
    await expect(page.getByRole('heading', { level: 1, name: 'Community rules' })).toBeVisible();
    for (let i = 1; i <= 10; i++) await expect(page.locator(`details#r${i}`)).toHaveCount(1);
    expect((await page.locator('meta[name="robots"]').getAttribute('content')) ?? '').not.toMatch(/noindex/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/community\/rules$/);
    const blocks = page.locator('[data-site]');
    await expect(blocks).toHaveCount(3);
    // Real data or the plan's sentence, never a zero figure.
    for (let i = 0; i < 3; i++) {
      const t = (await blocks.nth(i).innerText()).replace(/\s+/g, ' ');
      expect(t.includes('Numbers appear after the first full month.') || / on (kpopquiz\.org|OtakuQuiz|bunnyverse\.org): [1-9]/.test(t)).toBe(true);
      expect(t).not.toMatch(/(^|[^\d,.])0 (messages|posts|mutes|appeals)/);
    }
  });

  test('a link to #r5 opens that rule on the phone, the contents list jumps to sections, the report link works', async ({ page }) => {
    await open(page, '/community/rules#r5');
    await expect(page.locator('details#r5')).toHaveJSProperty('open', true);
    await page.getByRole('link', { name: 'Transparency', exact: true }).first().click();
    await expect(page).toHaveURL(/#transparency$/);
    await expect(page.getByRole('link', { name: 'Report content to us' }).first()).toHaveAttribute('href', '/community/report');
  });
});

test.describe('moderator application', () => {
  test('Submit waits for the two boxes; an answer of not_eligible replaces the form with one plain reason and no age band', async ({ page }) => {
    await page.route('**/api/community/apply', (r) => r.fulfill({ status: 403, contentType: 'application/json', body: '{"error":"not_eligible","reason":"age"}' }));
    await open(page, '/community/apply');
    precondition(test, (await page.getByLabel('Space').count()) === 0, 'no space to apply to on this database');
    const submit = page.getByRole('button', { name: 'Submit' });
    await expect(submit).toBeDisabled();
    await page.getByLabel('Space').selectOption({ index: 1 });
    await page.getByLabel('Why do you want to help?').fill('I have played every quiz here and I like helping new fans find their way around.');
    for (let i = 0; i < 3; i++) await page.locator(`textarea[id$="-a${i}"]`).fill('Hide it, say which rule, and tell a calm word in the chat.');
    await page.getByLabel('I am 18 or older').check({ force: true });
    await page.getByLabel('I accept the Moderator Code').check({ force: true });
    await expect(submit).toBeEnabled();
    await submit.click();
    await expect(page.getByText('You need to be 18 or older to moderate.')).toBeVisible();
    await expect(page.getByText(/under 1[35]|13|age band/i)).toHaveCount(0);
  });

  test('the Moderator Code opens in place and lists its seven promises', async ({ page }) => {
    await open(page, '/community/apply');
    await page.getByText('Read the Moderator Code').click();
    await expect(page.getByText('Never reveal who reported.')).toBeVisible();
    await expect(page.locator('details li')).toHaveCount(7);
    expect((await page.locator('meta[name="robots"]').getAttribute('content')) ?? '').toMatch(/noindex/);
  });
});
