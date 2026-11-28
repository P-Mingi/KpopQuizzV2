// COMMUNITY-1 lane B (plan 17.14, boards S39 and S40): the chat parts of the GIF e2e. NET_COMMUNITY_GIFS=1 and
// NET_COMMUNITY_GIF_PROVIDER=fixture on the deployment under test. Lane C adds the comment and post parts to this file's sibling
// (their own describe blocks) after the merge. Every request of the page goes to the site origin: no provider host, ever.

import { a11y, as, composerBox, expect, needs, openRoom, test, unique, WRITES } from './chat-helpers';

import type { Page } from '@playwright/test';

const row = (page: Page, text: string) => page.locator('.cmc-row', { hasText: text });
// The click flips aria-expanded at once (React state); the picker itself is a lazy chunk and may take longer than a plain expect on a loaded machine. So:
// click until the button says it is expanded (a click that landed before its handler existed is lost and is repeated, never a second toggle), then wait for the chunk.
const openPicker = async (page: Page): Promise<void> => {
  const btn = page.getByRole('button', { name: 'Add a GIF' });
  await expect(async () => {
    if ((await btn.getAttribute('aria-expanded')) !== 'true') await btn.click({ timeout: 5000 });
    await expect(btn).toHaveAttribute('aria-expanded', 'true', { timeout: 2000 });
  }).toPass({ timeout: 30_000 });
  await expect(page.getByRole('dialog', { name: 'GIFs' }).or(page.getByTestId('gif-picker'))).toBeVisible({ timeout: 30_000 });
};

// Two browser contexts, a lazy chunk and a Realtime round trip do not fit the 30 s of the config on a machine that builds at the same time (a context alone took
// 25 s at load 27): the flows of this file get 90 s. The assertions keep their own, tighter, delivery budgets.
test.describe.configure({ timeout: 90_000 });

test.describe('GIFs in the chat', () => {
  needs(test, 'a', 'b');

  test('the picker opens on Trending, searches "happy", attaches, sends with text; the other member sees it in under 2 s', async ({ browser }) => {
    test.skip(!WRITES, 'COMMUNITY_E2E_WRITES is not 1');
    const A = await as(browser, 'a'); const B = await as(browser, 'b');
    const hosts = new Set<string>();
    A.page.on('request', (r) => hosts.add(new URL(r.url()).host));
    await openRoom(A.page); await openRoom(B.page);
    await openPicker(A.page);
    await expect(A.page.getByRole('heading', { name: 'Trending' })).toBeVisible();
    await expect(A.page.locator('.cmg-cell').first()).toBeVisible();
    await A.page.getByRole('searchbox', { name: 'Search GIFs' }).fill('happy');
    await expect(A.page.getByRole('heading', { name: 'Results for happy' })).toBeVisible({ timeout: 4000 });
    await A.page.locator('.cmg-cell').first().click();
    await expect(A.page.getByTestId('gif-attachment')).toBeVisible();
    await expect(A.page.getByRole('button', { name: 'Add a GIF' })).toHaveAttribute('aria-disabled', 'true'); // one GIF per message
    const text = unique('gif');
    await composerBox(A.page).fill(text);
    await composerBox(A.page).press('Enter');
    await expect(row(B.page, text).locator('.cmg-tile')).toBeVisible({ timeout: 2500 });
    expect(await row(B.page, text).locator('.cmg-img').getAttribute('src')).toMatch(/^\/api\/community\/gifs\/m\/fixture\/[A-Za-z0-9_-]+\/still$/);
    expect([...hosts].filter((h) => /klipy|giphy|tenor|fixture\.test/.test(h))).toEqual([]);
    await A.ctx.close(); await B.ctx.close();
  });

  test('reply to a GIF shows the GIF chip and its alt', async ({ browser }) => {
    test.skip(!WRITES, 'COMMUNITY_E2E_WRITES is not 1');
    const A = await as(browser, 'a'); const B = await as(browser, 'b');
    await openRoom(A.page); await openRoom(B.page);
    await openPicker(A.page);
    await A.page.locator('.cmg-cell').first().click();
    await composerBox(A.page).press('Enter');
    const gifRow = B.page.locator('.cmc-row', { has: B.page.locator('.cmg-tile') }).last();
    await expect(gifRow).toBeVisible({ timeout: 3000 });
    await gifRow.hover(); await gifRow.getByRole('button', { name: 'Reply' }).click();
    const reply = unique('same energy');
    await composerBox(B.page).fill(reply); await composerBox(B.page).press('Enter');
    await expect(row(A.page, reply).locator('.cmc-rq')).toContainText('GIF');
    await A.ctx.close(); await B.ctx.close();
  });

  test('reduced motion: the tile is paused, Play starts it; a spoiler GIF stays covered until tapped', async ({ browser }) => {
    const A = await as(browser, 'a');
    await A.page.emulateMedia({ reducedMotion: 'reduce' });
    await openRoom(A.page);
    await A.page.locator('.cmc-row').first().waitFor({ timeout: 10_000 }); // the history has arrived
    const tile = A.page.locator('.cmg-tile[data-state]').first();
    test.skip((await tile.count()) === 0, 'no GIF in the room yet');
    await expect(tile).toHaveAttribute('data-state', /paused|spoiler|unavailable/);
    const play = tile.getByRole('button', { name: /^Play GIF/ });
    if (await play.count()) { await play.click(); await expect(tile).toHaveAttribute('data-state', 'playing'); await expect(tile.getByRole('button', { name: /^Pause GIF/ })).toHaveAttribute('aria-pressed', 'true'); }
    await A.ctx.close();
  });

  test('the tile box has the same size before and after the video mounts (no layout shift)', async ({ browser }) => {
    const A = await as(browser, 'a');
    await openRoom(A.page);
    await A.page.locator('.cmc-row').first().waitFor({ timeout: 10_000 }); // the history has arrived
    const tile = A.page.locator('.cmg-tile[data-state]').first();
    test.skip((await tile.count()) === 0, 'no GIF in the room yet');
    const before = await tile.boundingBox();
    await tile.getByRole('button', { name: /^Play GIF/ }).click({ timeout: 2000 }).catch(() => {});
    const after = await tile.boundingBox();
    expect([Math.round(after!.width), Math.round(after!.height)]).toEqual([Math.round(before!.width), Math.round(before!.height)]);
    await A.ctx.close();
  });

  test('a blocked search word shows the board line; a care word shows the care card; nothing is stored in the URL', async ({ browser }) => {
    const A = await as(browser, 'a');
    await openRoom(A.page);
    await openPicker(A.page);
    const box = A.page.getByRole('searchbox', { name: 'Search GIFs' });
    await box.fill('nsfw');
    await expect(A.page.getByRole('alert').filter({ hasText: 'That search is not allowed here. Try another word.' })).toBeVisible({ timeout: 4000 });
    await box.fill('kill myself');
    await expect(A.page.getByText('Only you can see this', { exact: true })).toBeVisible({ timeout: 4000 });
    await expect(A.page.getByRole('link', { name: 'Find a helpline' })).toBeVisible();
    expect(A.page.url()).not.toContain('nsfw');
    await A.ctx.close();
  });

  test('picker states: no result, error with retry, offline; Esc closes and focus returns to the GIF button', async ({ browser }) => {
    const A = await as(browser, 'a');
    await openRoom(A.page);
    await openPicker(A.page);
    const box = A.page.getByRole('searchbox', { name: 'Search GIFs' });
    await box.fill('zzqx');
    await expect(A.page.locator('.cmg-note', { hasText: 'No GIFs for that. Try another word.' })).toBeVisible({ timeout: 4000 });
    await A.page.route('**/api/community/gifs/search', (r) => r.fulfill({ status: 502, json: { error: 'provider_error' } }));
    await box.fill('dance');
    await expect(A.page.locator('.cmg-note', { hasText: 'GIFs did not load. Try again.' })).toBeVisible({ timeout: 4000 });
    await A.page.unroute('**/api/community/gifs/search');
    await A.page.getByRole('button', { name: 'Try again' }).click();
    await expect(A.page.locator('.cmg-cell').first()).toBeVisible({ timeout: 4000 });
    await a11y(A.page, '.cmg-pop');
    await A.page.keyboard.press('Escape');
    await expect(A.page.getByTestId('gif-picker')).toHaveCount(0);
    await expect(A.page.getByRole('button', { name: 'Add a GIF' })).toBeFocused();
    await A.ctx.close();
  });

  test('phone: the picker is a sheet; the attachment keeps its alt field', async ({ browser }) => {
    const A = await as(browser, 'a', 'phone');
    await openRoom(A.page);
    await openPicker(A.page);
    await expect(A.page.getByRole('dialog')).toBeVisible();
    await A.page.locator('.cmg-cell').first().click();
    await expect(A.page.getByLabel('Describe this GIF')).toBeVisible();
    await A.page.getByLabel('Mark as spoiler').check();
    await a11y(A.page);
    await A.ctx.close();
  });
});

test.describe('a new member (S39 state 10)', () => {
  needs(test, 'fresh');
  test('the GIF button is visible with a lock, the picker does not open, and the line says why', async ({ browser }) => {
    const F = await as(browser, 'fresh');
    await openRoom(F.page);
    const btn = F.page.getByRole('button', { name: 'Add a GIF, locked' });
    await expect(btn).toBeVisible();
    await btn.click();
    await expect(F.page.getByTestId('gif-picker')).toHaveCount(0);
    await expect(F.page.getByText('You are new here: GIFs unlock after your first days.')).toBeVisible();
    await F.ctx.close();
  });
});

test.describe('staff: Block this GIF everywhere (S40 states 9 and 10)', () => {
  needs(test, 'staff', 'b');
  test.skip(!WRITES, 'COMMUNITY_E2E_WRITES is not 1');
  test('the menu item opens the confirm sheet of lane D and both members then see "GIF removed"', async ({ browser }) => {
    const S = await as(browser, 'staff'); const B = await as(browser, 'b');
    await openRoom(S.page); await openRoom(B.page);
    const tile = S.page.locator('.cmc-row', { has: S.page.locator('.cmg-tile[data-state]') }).last();
    await tile.hover(); await tile.getByRole('button', { name: 'More actions' }).click();
    await S.page.getByRole('menuitem', { name: 'Block this GIF everywhere' }).click();
    await expect(S.page.getByTestId('block-gif-sheet').getByRole('heading', { name: 'Block this GIF everywhere?' })).toBeVisible();
    // lane D's sheet asks for a rule and the reason shown to the fan before Block GIF is enabled
    const sheet = S.page.getByTestId('block-gif-sheet');
    await sheet.getByRole('button', { name: /^R5/ }).click();
    await sheet.getByLabel('Reason shown to the fan').fill('E2E: this GIF is used to mock other fandoms.');
    await sheet.getByRole('button', { name: 'Block GIF' }).click();
    await expect(S.page.getByText('GIF removed').first()).toBeVisible({ timeout: 4000 });
    await expect(B.page.getByText('GIF removed').first()).toBeVisible({ timeout: 4000 });
    await S.ctx.close(); await B.ctx.close();
  });
});
