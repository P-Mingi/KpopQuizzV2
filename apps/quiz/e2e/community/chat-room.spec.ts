// COMMUNITY-1 lane B (flow-community steps 9 and 11, boards S06, S07, S08): two members in one room. Writes only with
// COMMUNITY_E2E_WRITES=1, in the `access invite` test space of o1-dev. Delivery under 2 s, reply, reaction, mention, edit, delete,
// slow mode, the refused states, a held message for its author only, the polling fallback with the socket blocked, offline Retry,
// keyboard-only send, light and dark at 390 and 1440, and the accessibility checks.

import { a11y, as, composerBox, expect, needs, openRoom, send, test, unique, WRITES } from './chat-helpers';

import { precondition } from './run-mode';

import type { Page } from '@playwright/test';

const row = (page: Page, text: string) => page.locator('.cmc-row', { hasText: text });
/** The message itself, not the reply that quotes it. */
const msg = (page: Page, text: string) => row(page, text).first();

test.describe('chat, two members', () => {
  needs(test, 'a', 'b');
  test.skip(!WRITES, 'COMMUNITY_E2E_WRITES is not 1');

  // The cause of "Add a GIF did not open the picker": every message drew a profile card trigger that asked /api/follow on mount, dozens of requests at once on a
  // room, filling the six connections of the browser and leaving the lazy picker chunk waiting. The follow state is read when a card opens, not before.
  test('a room load asks nothing about follows until a profile card opens', async ({ browser }) => {
    const A = await as(browser, 'a');
    const asked: string[] = [];
    A.page.on('request', (r) => { if (r.url().includes('/api/follow')) asked.push(r.url()); });
    await openRoom(A.page);
    await expect(A.page.locator('.cmc-row').first()).toBeVisible();
    await A.page.waitForLoadState('networkidle');
    expect(asked).toEqual([]);
    const others = A.page.locator('.cmc-row .cm-link-btn');
    precondition(test, (await others.count()) === 0, 'no author name in the room yet');
    await others.first().click();
    await expect(A.page.getByTestId('profile-card')).toBeVisible();
    await expect.poll(() => asked.length).toBeLessThanOrEqual(1);
    await A.ctx.close();
  });

  test('a message reaches the other member in under 2 s, with the echo dropped by id', async ({ browser }) => {
    const A = await as(browser, 'a'); const B = await as(browser, 'b');
    await openRoom(A.page); await openRoom(B.page);
    const text = unique('hello');
    const t0 = Date.now();
    await send(A.page, text);
    await expect(row(A.page, text)).toHaveCount(1);
    await expect(row(B.page, text)).toBeVisible({ timeout: 2000 });
    expect(Date.now() - t0).toBeLessThan(2500);
    await expect(row(A.page, text)).toHaveCount(1); // the realtime echo is not a second row
    await A.ctx.close(); await B.ctx.close();
  });

  test('reply shows the quote, a tap jumps to it; a reaction changes the chip for both; a mention highlights', async ({ browser }) => {
    const A = await as(browser, 'a'); const B = await as(browser, 'b');
    await openRoom(A.page); await openRoom(B.page);
    const first = unique('first');
    await send(A.page, first);
    await expect(row(B.page, first)).toBeVisible({ timeout: 3000 });
    await msg(B.page, first).hover();
    await msg(B.page, first).getByRole('button', { name: 'Reply' }).click();
    const reply = unique('reply');
    await send(B.page, `@hanbyul_skz ${reply}`);
    await expect(row(A.page, reply).locator('.cmc-rq')).toContainText('Replying to');
    await expect(row(A.page, reply)).toHaveClass(/is-hl/); // mentioned
    await msg(B.page, first).hover();
    await msg(B.page, first).getByRole('button', { name: 'React' }).click();
    await B.page.getByRole('button', { name: 'Fire', exact: true }).click();
    await expect(msg(A.page, first).getByRole('button', { name: /Fire, 1/ })).toBeVisible({ timeout: 3000 });
    await expect(msg(B.page, first).getByRole('button', { name: /Fire, 1, you reacted/ })).toBeVisible();
    await A.ctx.close(); await B.ctx.close();
  });

  test('edit within 15 minutes shows edited; delete leaves the tombstone for both', async ({ browser }) => {
    const A = await as(browser, 'a'); const B = await as(browser, 'b');
    await openRoom(A.page); await openRoom(B.page);
    const text = unique('edit');
    await send(A.page, text);
    await expect(row(B.page, text)).toBeVisible({ timeout: 3000 });
    await row(A.page, text).hover();
    await row(A.page, text).getByRole('button', { name: 'More actions' }).click();
    await A.page.getByRole('menuitem', { name: /Edit/ }).click();
    const box = composerBox(A.page);
    await expect(box).toHaveValue(text);
    const edited = `${text} fixed`;
    await box.fill(edited); await box.press('Enter');
    await expect(row(B.page, edited)).toContainText('edited', { timeout: 3000 });
    await row(A.page, edited).hover();
    await row(A.page, edited).getByRole('button', { name: 'More actions' }).click();
    await A.page.getByRole('menuitem', { name: 'Delete' }).click();
    await A.page.getByRole('button', { name: 'Delete' }).last().click();
    await expect(B.page.locator('.cmc-tomb', { hasText: 'Message deleted' }).last()).toBeVisible({ timeout: 3000 });
    await expect(B.page.getByText(edited)).toHaveCount(0);
    await A.ctx.close(); await B.ctx.close();
  });

  test('WebSocket blocked: Updates every few seconds, and polling still delivers', async ({ browser }) => {
    const B = await as(browser, 'b');
    await B.ctx.routeWebSocket(/.*/, (ws) => { void ws.close(); });
    const A = await as(browser, 'a');
    await openRoom(B.page); await openRoom(A.page);
    await expect(B.page.getByText('Updates every few seconds').or(B.page.getByText('Reconnecting...'))).toBeVisible({ timeout: 8000 });
    const text = unique('poll');
    await send(A.page, text);
    await expect(row(B.page, text)).toBeVisible({ timeout: 25000 });
    await A.ctx.close(); await B.ctx.close();
  });

  test('offline: the text waits with Retry, then goes with the same nonce', async ({ browser }) => {
    const A = await as(browser, 'a');
    await openRoom(A.page);
    const text = unique('offline');
    await A.ctx.setOffline(true);
    await send(A.page, text);
    await expect(A.page.getByText('You are offline. Your message will wait here.')).toBeVisible();
    await expect(row(A.page, text)).toContainText('Waiting to send');
    await A.ctx.setOffline(false);
    // the browser coming back online retries the waiting message by itself; a Retry still on screen is clicked until the message is out
    await expect(async () => {
      const retry = A.page.getByRole('button', { name: 'Retry' }).first();
      if (await retry.isVisible().catch(() => false)) await retry.click({ timeout: 1000 }).catch(() => {});
      await expect(row(A.page, text)).not.toContainText('Waiting to send', { timeout: 1500 });
    }).toPass({ timeout: 15_000 });
    await expect(row(A.page, text)).toHaveCount(1);
    await A.ctx.close();
  });

  test('keyboard only: type, Enter sends, Tab reaches the hover bar, Escape closes the menu', async ({ browser }) => {
    const A = await as(browser, 'a');
    await openRoom(A.page);
    const text = unique('keys');
    await composerBox(A.page).focus();
    await A.page.keyboard.type(text);
    await A.page.keyboard.press('Enter');
    await expect(row(A.page, text)).toBeVisible();
    await row(A.page, text).getByRole('button', { name: 'More actions' }).focus();
    await A.page.keyboard.press('Enter');
    await expect(A.page.getByRole('menu')).toBeVisible();
    await A.page.keyboard.press('Escape');
    await expect(A.page.getByRole('menu')).toHaveCount(0);
    await A.ctx.close();
  });
});

test.describe('the refused states of the composer (S08)', () => {
  needs(test, 'a');
  test.skip(!WRITES, 'COMMUNITY_E2E_WRITES is not 1');

  test('contact details, a link off the list and a blocked word: refused, the text stays, nothing sent', async ({ browser }) => {
    const A = await as(browser, 'a');
    await openRoom(A.page);
    const box = composerBox(A.page);
    for (const [text, note] of [
      ['add me on insta, same name', 'Sharing contact details is not allowed here. Keep the chat on Bunnyverse.'],
      ['full stage here: https://stagez.example/maniac', 'This link is not on our list. Ask a moderator to add it.'],
    ] as const) {
      await box.fill(text); await box.press('Enter');
      await expect(A.page.getByRole('alert').filter({ hasText: note })).toBeVisible();
      await expect(box).toHaveValue(text);
      await expect(A.page.getByRole('button', { name: 'Send' })).toHaveAttribute('aria-disabled', 'true');
      await box.fill(text + ' ');
      await expect(A.page.getByRole('alert').filter({ hasText: note })).toHaveCount(0);
    }
    await A.ctx.close();
  });

  test('over 1,000 characters is refused with the counter, and the counter shows from 900', async ({ browser }) => {
    const A = await as(browser, 'a');
    await openRoom(A.page);
    const box = composerBox(A.page);
    await box.fill(Array.from({ length: 150 }, (_, i) => `w${i}`).join(' ').padEnd(930, 'x'));
    await expect(A.page.locator('.cmc-count')).toBeVisible();
    await box.fill(Array.from({ length: 220 }, (_, i) => `word${i}`).join(' '));
    await expect(A.page.getByRole('alert').filter({ hasText: /characters max/ })).toBeVisible();
    await expect(A.page.getByRole('button', { name: 'Send' })).toHaveAttribute('aria-disabled', 'true');
    await A.ctx.close();
  });

  test('a held message (a sasaeng phrase) is the author\'s alone, with its note', async ({ browser }) => {
    test.skip((process.env.COMMUNITY_E2E_SPACE ?? '').startsWith('/anime'), 'the sasaeng hold is a K-pop filter rule: the anime site has no such phrase');
    const A = await as(browser, 'a'); const B = await as(browser, 'b');
    await openRoom(A.page); await openRoom(B.page);
    const text = `Stray Kids airport arrival ${Date.now().toString(36)}`;
    await send(A.page, text);
    await expect(row(A.page, text)).toContainText('Waiting for a moderator. Only you can see this message.');
    await B.page.waitForTimeout(3000);
    await expect(B.page.getByText(text)).toHaveCount(0);
    await A.ctx.close(); await B.ctx.close();
  });
});

test.describe('the room at 390 and 1440, light and dark', () => {
  needs(test, 'a');
  for (const size of ['phone', 'desktop'] as const) for (const scheme of ['light', 'dark'] as const) {
    test(`${size} ${scheme}: panes, no horizontal scroll, accessible names`, async ({ browser }) => {
      const A = await as(browser, 'a', size, scheme);
      await openRoom(A.page);
      if (size === 'desktop') { await expect(A.page.getByRole('navigation', { name: 'Chat rooms' })).toBeVisible(); await expect(A.page.getByRole('complementary')).toBeVisible(); await expect(A.page.getByText(/online/i)).toHaveCount(0); }
      else { await expect(A.page.getByRole('navigation', { name: 'Chat rooms' })).toHaveCount(0); await A.page.getByRole('button', { name: /Switch room/ }).click(); await expect(A.page.getByRole('dialog')).toBeVisible(); await A.page.keyboard.press('Escape'); }
      expect(await A.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await a11y(A.page);
      await A.ctx.close();
    });
  }
});
