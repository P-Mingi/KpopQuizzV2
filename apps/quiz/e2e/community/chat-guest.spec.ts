// COMMUNITY-1 lane B (boards S12, S17): a guest sees the wall and no message text; nothing is fetched for a non member. The page holds
// no message text at all, the history route answers 401, and no Realtime topic is joined.

import { expect, FLAGS_OFF, ROOM_URL, test } from './chat-helpers';

test.describe('the chat as a guest', () => {
  test.skip(FLAGS_OFF, 'flags are off in this run');

  test('the wall, no message text in the HTML, no history request', async ({ page, request }) => {
    const calls: string[] = [];
    page.on('request', (r) => { if (r.url().includes('/api/community/channels/')) calls.push(r.url()); });
    const ws: string[] = [];
    page.on('websocket', (w) => ws.push(w.url()));
    const res = await request.get(ROOM_URL);
    const html = await res.text();
    expect(html).not.toContain('data-testid="chat-room"');
    expect(html).not.toMatch(/class="cmc-row/);
    await page.goto(ROOM_URL);
    await expect(page.getByTestId('chat-wall')).toBeVisible();
    await expect(page.getByRole('heading', { name: /Sign in and join .* to read and chat\./ })).toBeVisible();
    await expect(page.getByTestId('chat-wall').getByRole('button', { name: 'Sign in' })).toBeVisible();
    await expect(page.getByTestId('composer')).toHaveCount(0);
    expect(calls).toEqual([]);
    expect(ws.filter((u) => u.includes('realtime'))).toEqual([]);
  });

  test('Sign in opens the sheet and closing it returns focus to the button', async ({ page }) => {
    await page.goto(ROOM_URL);
    const btn = page.getByTestId('chat-wall').getByRole('button', { name: 'Sign in' });
    await btn.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(btn).toBeFocused();
  });

  for (const size of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
    test(`the wall at ${size.width} px has no horizontal scroll`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.goto(ROOM_URL);
      await expect(page.getByTestId('chat-wall')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    });
  }
});
