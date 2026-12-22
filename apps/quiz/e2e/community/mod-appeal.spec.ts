// Appeal review (flow-moderation screen 14) on the real backend. The seed's staff member warns the fan, the fan appeals the notice, then the owner (who
// may decide any appeal) keeps it with a note, and the staff member who took the action cannot decide. Writes: needs COMMUNITY_E2E_WRITES=1.
import { expect, request, test } from '@playwright/test';

import { BASE, FAN, OWNER, SPACE_MOD, STAFF, WRITES } from './mod-helpers';
import { requireEach } from './run-mode';

test.skip(!WRITES, 'writes: needs COMMUNITY_E2E_WRITES=1');
requireEach(test, !FAN || !STAFF || !OWNER, 'needs the fan, staff and owner states (seed/sessions.mts)');

// Each run makes its own notice, so the spec can repeat: staff warns the fan (a decision with a notice), the fan appeals it.

test.beforeAll(async () => {
  const hdr = { origin: BASE, 'content-type': 'application/json' };
  const staff = await request.newContext({ baseURL: BASE, storageState: STAFF, extraHTTPHeaders: hdr });
  const fan = await request.newContext({ baseURL: BASE, storageState: FAN, extraHTTPHeaders: hdr });
  const space = (await (await staff.get('/api/community/mod/channels?slug=stray-kids')).json()) as { space: { id: number } };
  const list = (await (await staff.get(`/api/community/mod/spaces/${space.space.id}?q=o1_kpop_only`)).json()) as { members: Array<{ user: { id: string; handle: string } }> };
  const target = list.members.find((m) => m.user.handle === 'o1_kpop_only');
  if (!target) throw new Error('the fan of the seed is not a member of stray-kids');
  const act = await staff.post('/api/community/mod/actions', { data: { space: space.space.id, target_type: 'member', target_id: target.user.id, actions: [{ action: 'warn' }], rule: 'R5', reason: 'E2E: please keep the room kind.' } });
  expect(act.status()).toBe(200);
  const done = (await act.json()) as { notice_id: number };
  const r = await fan.post(`/api/community/notices/${done.notice_id}/appeals`, { data: { body: 'E2E appeal: I would like another moderator to look at this again.' } });
  expect(r.status()).toBe(200);
  await staff.dispose();
  await fan.dispose();
});

test.describe('appeal review', () => {
  test.describe.configure({ mode: 'serial' });
  test.describe('the staff member who took the action', () => {
    test.use({ storageState: STAFF || undefined });
    test('cannot decide', async ({ page }) => {
      await page.goto(SPACE_MOD);
      await page.getByRole('button', { name: 'Appeals', exact: true }).click();
      const list = page.getByRole('list', { name: 'Queue items' }).getByRole('button');
      await expect(page.getByRole('button', { name: 'Appeals', exact: true })).toHaveAttribute('aria-pressed', 'true');
      await expect(list.first()).toBeVisible();
      await list.first().click();
      const review = page.getByTestId('appeal-review');
      await expect(review).toContainText('You took this action, so you cannot decide this appeal.');
      await expect(review.getByRole('button', { name: 'Reverse' })).toBeDisabled();
    });
  });
  test.describe('the owner', () => {
    test.use({ storageState: OWNER || undefined });
    test('keeps an appeal with a note', async ({ page }) => {
      await page.goto(SPACE_MOD);
      await page.getByRole('button', { name: 'Appeals', exact: true }).click();
      const open = page.getByRole('list', { name: 'Queue items' }).getByRole('button');
      await expect(page.getByRole('button', { name: 'Appeals', exact: true })).toHaveAttribute('aria-pressed', 'true');
      await expect(open.first()).toBeVisible();
      await open.first().click();
      const review = page.getByTestId('appeal-review');
      await expect(review.getByRole('button', { name: 'Keep' })).toBeDisabled();
      await review.getByLabel('Note to the fan').fill('We looked at the message and rule R5 again.');
      await expect(review.getByRole('button', { name: 'Keep' })).toBeEnabled();
      await review.getByRole('button', { name: 'Keep' }).click();
      await expect(page.getByRole('status').filter({ hasText: 'Done. The fan got a notice.' })).toBeVisible();
    });
  });

});
