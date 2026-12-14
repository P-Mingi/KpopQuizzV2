import { expect, test } from '@playwright/test';

import { buildStatement } from '../../src/lib/community/server/notices';

import { precondition } from './run-mode';

import type { Page } from '@playwright/test';
import type { CmNotice } from '../../src/lib/community/contract.types';

// S21 /community/notices/[id]: the statement of reasons and the appeal. The notice is private to its fan, so the browser tests answer
// GET /api/community/notices/123 and POST its appeals themselves (the statement is the real `buildStatement` of lane D): they check the page, not the
// database. The last test is the whole path on o1-dev (a moderator acts, the fan appeals, another moderator reverses): COMMUNITY_E2E_WRITES=1.

const NOTICE: CmNotice = {
  id: 123, at: '2026-11-23T18:40:00.000Z', site_id: 'kpop', space: { id: 1, slug: 'stray-kids', name: 'STAY' }, channel: { id: 5, slug: 'general' },
  what: [{ action: 'hide', duration_s: null, ends_at: null }, { action: 'mute', duration_s: 86400, ends_at: '2026-11-24T18:40:00.000Z' }],
  rule: 'R2', reason: 'Your message said that a member was dating someone.', how: 'moderator',
  content: { kind: 'message', text: "[a message about a member's private life]", gif: null },
  appeal: { state: 'open', can_appeal: true, until: '2027-05-23T18:40:00.000Z', appeal_id: null, sent_at: null, decided_at: null, note: null },
  active_until: '2026-11-24T18:40:00.000Z', lifted: false, automated: false,
};

async function serve(page: Page, notice: CmNotice): Promise<{ appeals: string[] }> {
  const seen = { appeals: [] as string[] };
  let current = notice;
  await page.route('**/api/community/notices/123', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ notice: current, statement: buildStatement(current) }) }));
  await page.route('**/api/community/notices/123/appeals', (r) => {
    seen.appeals.push(String((r.request().postDataJSON() as { body?: string }).body));
    current = { ...current, appeal: { ...current.appeal, state: 'sent', can_appeal: false, appeal_id: 9, sent_at: '2026-11-23T19:00:00.000Z' } };
    return r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"appeal_id":9,"due_at":"2026-11-30T19:00:00.000Z"}' });
  });
  return seen;
}

async function open(page: Page): Promise<void> {
  const res = await page.goto('/community/notices/123');
  precondition(test, !res || res.status() === 404, 'the community flag is off on this build (404)');
}

const phone = (page: Page): boolean => (page.viewportSize()?.width ?? 1440) < 1024;

test.describe('notice page', () => {
  test('shows the six parts, links the rule, never a moderator name, and is noindex', async ({ page }) => {
    await serve(page, NOTICE);
    await open(page);
    await expect(page.getByRole('heading', { level: 1, name: 'We removed your message in #general of STAY space.' })).toBeVisible();
    for (const label of ['What we did', 'Why', 'The facts', 'How we decided', 'Your message (visible only to you)', 'Your options']) await expect(page.getByRole('heading', { name: label })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Rule R2: talk about the work, not the private life.' })).toHaveAttribute('href', '/community/rules#r2');
    await expect(page.getByText('A moderator decided.')).toBeVisible();
    await expect(page.getByText('You can also go to court in your country.')).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    await expect(page.locator('time').first()).toHaveAttribute('datetime', /.+/);
  });

  test('the UTC line is kept and the reader local time sits next to it', async ({ page }) => {
    await serve(page, NOTICE);
    await open(page);
    await expect(page.getByText('24 Nov 2026, 18:40 UTC').first()).toBeVisible();
    await expect(page.getByText('your time:').first()).toBeVisible();
  });

  test('appeal: the card beside the notice on the desktop, the sheet on the phone, 1,000 characters, then Appeal sent', async ({ page }) => {
    const seen = await serve(page, NOTICE);
    await open(page);
    if (phone(page)) {
      await page.getByRole('button', { name: 'Appeal this decision' }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
    }
    const box = page.getByLabel('Why should we look again?').filter({ visible: true });
    await expect(page.getByRole('button', { name: 'Send appeal' }).filter({ visible: true })).toBeDisabled();
    await box.fill('I did not know a question like this counted as private life. I will keep to the music from now on.');
    await expect(page.getByText('98 / 1,000').filter({ visible: true })).toBeVisible();
    expect(await box.getAttribute('maxlength')).toBe('1000');
    await page.getByRole('button', { name: 'Send appeal' }).filter({ visible: true }).click();
    expect(seen.appeals).toEqual(['I did not know a question like this counted as private life. I will keep to the music from now on.']);
    await expect(page.getByText('Appeal sent on 23 Nov 2026.')).toBeVisible();
  });

  test('an expired notice has no form', async ({ page }) => {
    await serve(page, { ...NOTICE, content: null, appeal: { ...NOTICE.appeal, state: 'expired', can_appeal: false } });
    await open(page);
    await expect(page.getByText('The appeal window closed on 23 May 2027.')).toBeVisible();
    await expect(page.getByLabel('Why should we look again?')).toHaveCount(0);
  });

  test('a notice that is not yours or does not exist says so and offers the way back', async ({ page }) => {
    await page.route('**/api/community/notices/123', (r) => r.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"not_your_notice"}' }));
    await open(page);
    await expect(page.getByRole('heading', { name: 'We could not find that notice.' })).toBeVisible();
  });

  test('signed out: asks to sign in', async ({ page }) => {
    await page.route('**/api/community/notices/123', (r) => r.fulfill({ status: 401, contentType: 'application/json', body: '{"error":"unauthorized"}' }));
    await open(page);
    await expect(page.getByRole('heading', { name: 'Sign in to see this notice.' })).toBeVisible();
  });
});

test.describe('notice page, real path (plan 11.15)', () => {
  // The fan's own session (a Playwright storage state file) and the id of a notice that o1-dev holds for that fan, with an open appeal window.
  // The moderator side (act, then decide the appeal as another moderator) belongs to the staff specs of lane B; this one is the fan's half.
  test.use({ storageState: process.env.COMMUNITY_E2E_FAN_STATE || undefined });

  test('the fan reads the six parts of a real notice and sends the appeal', async ({ page }) => {
    test.skip(process.env.COMMUNITY_E2E_WRITES !== '1', 'needs COMMUNITY_E2E_WRITES=1 on o1-dev (ORCH)');
    precondition(test, !/^\d+$/.test(process.env.COMMUNITY_E2E_NOTICE_ID ?? '') || !process.env.COMMUNITY_E2E_FAN_STATE, 'needs COMMUNITY_E2E_NOTICE_ID and COMMUNITY_E2E_FAN_STATE on o1-dev (ORCH)');
    const res = await page.goto(`/community/notices/${process.env.COMMUNITY_E2E_NOTICE_ID}`);
    expect(res?.status()).toBe(200);
    for (const label of ['What we did', 'Why', 'The facts', 'How we decided']) await expect(page.getByRole('heading', { name: label })).toBeVisible({ timeout: 15_000 });
    // The notice is shared by the specs of the lot: once its appeal is sent, or decided by the moderator specs, the last part is "Your appeal" and the form is gone.
    const form = page.getByLabel('Why should we look again?').filter({ visible: true });
    if (phone(page) && (await page.getByRole('button', { name: 'Appeal this decision' }).count())) await page.getByRole('button', { name: 'Appeal this decision' }).click();
    if (await form.count()) {
      await expect(page.getByRole('heading', { name: 'Your options' })).toBeVisible();
      await form.fill('E2E appeal from the safety spec, please decide it as another moderator.');
      await page.getByRole('button', { name: 'Send appeal' }).filter({ visible: true }).click();
      await expect(page.getByText('Another moderator will review it within 7 days.').first()).toBeVisible({ timeout: 15_000 });
    } else {
      await expect(page.getByRole('heading', { name: /^Your (options|appeal)$/ })).toBeVisible();
      await expect(page.getByText(/Appeal sent|We kept the decision|We reversed the decision|Another moderator will review it within 7 days/).first()).toBeVisible();
    }
  });
});
