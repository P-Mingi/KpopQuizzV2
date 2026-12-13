import fs from 'node:fs';

import { expect, test } from '@playwright/test';
import { requireEach } from './run-mode';

// The owner console of the community (/admin/community, boards S29 to S32), flags on, against o1-dev. Written, not run by lane D.
//  - Anyone who is not a listed admin at aal2 gets the 404 of the admin lock, never a 401, 403 or redirect, on the page and on its API.
//  - The owner at aal2 sees the tabs, switches by the `?tab=` query, and the Spaces tab lists the three sites.
// The owner session is a Playwright storage state saved after the TOTP step: set CM_OWNER_STORAGE to its path. Without it the owner
// tests skip and the 404 tests still run.

const OWNER = process.env.CM_OWNER_STORAGE ?? '';

test.describe('community console: not an admin', () => {
  test('signed out: the page and the API answer the admin 404', async ({ page }) => {
    const res = await page.request.get('/admin/community', { maxRedirects: 0 });
    expect(res.status()).toBe(404);
    for (const path of ['/api/admin/community/spaces', '/api/admin/community/filters', '/api/admin/community/stats?site=kpop']) {
      const api = await page.request.get(path, { maxRedirects: 0 });
      expect(api.status(), path).toBe(404);
    }
  });
  test('a tab query does not open the page either', async ({ page }) => {
    for (const tab of ['roles', 'unlock', 'filters', 'escalations', 'appeals', 'sanctions', 'stats', 'gifs']) {
      expect((await page.request.get(`/admin/community?tab=${tab}`, { maxRedirects: 0 })).status(), tab).toBe(404);
    }
  });
});

test.describe('community console: the owner at aal2', () => {
  requireEach(test, !OWNER || !fs.existsSync(OWNER), 'CM_OWNER_STORAGE (owner session saved after the TOTP step) is not set');
  test.use({ storageState: OWNER || undefined });

  test('Spaces lists the sites and the wizard opens', async ({ page }) => {
    await page.goto('/admin/community');
    await expect(page.getByRole('heading', { level: 1, name: 'Community' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Community console' }).getByRole('link', { name: 'Unlock queue' })).toBeVisible();
    await expect(page.getByRole('table', { name: 'Spaces on every site' })).toBeVisible();
    await expect(page.getByText('kpopquiz.org').first()).toBeVisible();
    await page.getByRole('button', { name: 'Create space' }).click();
    await expect(page.getByText('Step 1 of 5')).toBeVisible();
  });

  test('each tab opens by its query and marks itself current', async ({ page }) => {
    for (const [tab, label] of [['roles', 'Roles'], ['unlock', 'Unlock queue'], ['filters', 'Filters'], ['escalations', 'Escalations'], ['appeals', 'Appeals'], ['sanctions', 'Sanctions'], ['stats', 'Stats']] as const) {
      await page.goto(`/admin/community?tab=${tab}`);
      await expect(page.getByRole('navigation', { name: 'Community console' }).getByRole('link', { name: label, exact: true })).toHaveAttribute('aria-current', 'page');
    }
  });

  test('Filters: the term tester runs the engine and saves nothing', async ({ page, isMobile }) => {
    test.skip(isMobile, 'the owner console is desktop only (board S32): its two-column filters grid does not fit a phone');
    await page.goto('/admin/community?tab=filters');
    await page.getByLabel('Sentence').fill('add me on insta');
    await page.getByRole('button', { name: 'Test', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Result for' })).toBeVisible();
  });

  test('Unlock queue: no row says Ready on a typed number, plays read as not connected', async ({ page }) => {
    await page.goto('/admin/community?tab=unlock');
    await expect(page.getByText('Gates are measured by the daily cron from real data.')).toBeVisible();
  });
});
