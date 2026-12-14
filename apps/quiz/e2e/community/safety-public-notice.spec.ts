import { expect, test } from '@playwright/test';

import { precondition } from './run-mode';

import type { Page } from '@playwright/test';

// S37 /community/report: the public notice form (no sign-in). Flags on (NET_COMMUNITY, NEXT_PUBLIC_NET_COMMUNITY); a flag-off build answers 404 and the
// spec stops there with its reason, it never passes silently. The browser tests stub POST /api/community/notice (nothing is written anywhere); the
// last test really sends a notice and needs COMMUNITY_E2E_WRITES=1 on a build whose Supabase is o1-dev (plan 11.15), run by ORCH.

const PATH = '/community/report';

async function open(page: Page): Promise<void> {
  const res = await page.goto(PATH);
  precondition(test, !res || res.status() === 404, 'the community flag is off on this build (404)');
  await expect(page.getByRole('heading', { level: 1, name: 'Report content to us' })).toBeVisible();
}

async function fill(page: Page, over: { url?: string; why?: string; tick?: boolean } = {}): Promise<void> {
  await page.getByLabel('Link to the content').fill(over.url ?? 'https://kpopquiz.org/community/s/stray-kids/posts/4127');
  await page.getByLabel('Why it breaks the rules or the law').fill(over.why ?? 'This post copies a full song text from an album booklet.');
  if (over.tick !== false) await page.getByLabel('I believe this notice is accurate and complete').check({ force: true });
}

test.describe('public notice form', () => {
  test('is noindex, follow and has one h1; the honeypot is out of reach of people and assistive tech', async ({ page }) => {
    await open(page);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    expect(await page.getByRole('heading', { level: 1 }).count()).toBe(1);
    const trap = page.locator('input[name="website"]');
    await expect(trap).toHaveCount(1);
    await expect(trap).toHaveAttribute('tabindex', '-1');
    expect(await trap.evaluate((el) => el.closest('[aria-hidden="true"]') !== null)).toBe(true);
    await expect(page.getByRole('textbox', { name: /website/i })).toHaveCount(0);
  });

  test('Send with the fields missing shows the count and the three messages, nothing is sent', async ({ page }) => {
    const sent: string[] = [];
    await page.route('**/api/community/notice', (r) => { sent.push(r.request().method()); return r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
    await open(page);
    await page.getByLabel('Link to the content').fill('https://example.com/not-ours');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByText('Check the 3 fields marked below.')).toBeVisible();
    await expect(page.getByText('This link is not on kpopquiz.org, OtakuQuiz or bunnyverse.org.')).toBeVisible();
    await expect(page.getByText('Tell us what is wrong in a few words.')).toBeVisible();
    await expect(page.getByText('Tick this box to send the notice.')).toBeVisible();
    expect(sent).toEqual([]);
  });

  test('a valid notice posts the board payload and shows the acknowledgement', async ({ page }) => {
    let body: Record<string, unknown> | null = null;
    await page.route('**/api/community/notice', (r) => { body = r.request().postDataJSON() as Record<string, unknown>; return r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
    await open(page);
    await page.getByLabel('Which rule (optional)').selectOption('R7');
    await fill(page);
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Thanks. We got your notice.' })).toBeVisible();
    expect(body).toMatchObject({ url: 'https://kpopquiz.org/community/s/stray-kids/posts/4127', reason: 'lyrics', good_faith: true, website: '' });
    expect(String((body as Record<string, unknown> | null)?.explanation)).toContain('Rule R7.');
    await page.getByRole('button', { name: 'Report something else' }).click();
    await expect(page.getByLabel('Link to the content')).toHaveValue('');
  });

  test('the illegal path asks for the law and keeps the explanation required', async ({ page }) => {
    await open(page);
    await page.getByRole('radio', { name: /It is illegal content/ }).check({ force: true });
    await expect(page.getByLabel('Which law or right')).toBeVisible();
    await expect(page.getByLabel('Why it is illegal (required)')).toBeVisible();
    await expect(page.getByLabel('Which rule (optional)')).toHaveCount(0);
  });

  test('the limiter answer keeps what was typed and says so', async ({ page }) => {
    await page.route('**/api/community/notice', (r) => r.fulfill({ status: 429, contentType: 'application/json', body: '{"error":"rate_limited","retry_after":3600}' }));
    await open(page);
    await fill(page);
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByText('Too many notices from this connection. Try again later.')).toBeVisible();
    await expect(page.getByText('What you typed stays in the form. Send waits until the limit resets.')).toBeVisible();
    await expect(page.getByLabel('Why it breaks the rules or the law')).toHaveValue(/album booklet/);
  });

  test('?url= fills the link only for a link of our three sites', async ({ page }) => {
    const res = await page.goto(`${PATH}?url=${encodeURIComponent('https://kpopquiz.org/community/s/bts/posts/1')}`);
    precondition(test, !res || res.status() === 404, 'the community flag is off on this build (404)');
    await expect(page.getByLabel('Link to the content')).toHaveValue('https://kpopquiz.org/community/s/bts/posts/1');
    await page.goto(`${PATH}?url=${encodeURIComponent('https://evil.example/x')}`);
    await expect(page.getByLabel('Link to the content')).toHaveValue('');
  });
});

test.describe('public notice form, real write (plan 11.15)', () => {
  test('sends a notice to the queue and the limiter stays quiet for one', async ({ page }) => {
    test.skip(process.env.COMMUNITY_E2E_WRITES !== '1', 'needs COMMUNITY_E2E_WRITES=1 on a build served against o1-dev');
    await open(page);
    await fill(page, { why: 'E2E notice from the safety spec, please ignore and dismiss.' });
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Thanks. We got your notice.' })).toBeVisible({ timeout: 15_000 });
  });
});
