import { test, expect } from '@playwright/test';
import { control, finishOpening, go, OPENING, packs, shards, summaryRarities as rarities, TARGET } from './helpers/target';
import { record } from './helpers/results';

// Full journeys, by the same ids as the prototype. KC_TARGET=proto runs them on the prototype (spec self-check).
test.use({ viewport: { width: 1366, height: 800 } });

test.afterEach(async ({}, info) => {
  record({ kind: 'journey', name: info.title, target: TARGET, pass: info.status === 'passed', error: info.error?.message?.split('\n')[0]?.slice(0, 240) });
});

test('guest opens the demo pack and is asked to sign in', async ({ page }) => {
  await go(page, '', { state: 'guest' });
  if (TARGET === 'proto') await control(page, 'guest-tg');
  await expect(page.locator('#guest')).toBeVisible();
  await page.click('#guest-demo');
  await expect(page.locator(OPENING.title)).toContainText(/demo pack/i);
  await finishOpening(page);
  await expect(page.locator(OPENING.signIn)).toContainText(/sign in/i);
});

test('UX-1 Q4: a visitor sees one card with one button; once the demo pack is opened, the card says so (app only)', async ({ page }) => {
  test.skip(TARGET === 'proto', 'the guest card is prototype B, not the v6 prototype');
  await go(page, '', { state: 'guest' });
  await expect(page.locator('#guest h3')).toHaveText('Try KpopCards');
  await expect(page.locator('#guest .btn-primary')).toHaveCount(1);
  await expect(page.locator('#open5-btn, #stack, #open-btn')).toHaveCount(0);
  await page.click('#guest-demo');
  await finishOpening(page);
  await go(page, '', { state: 'guest' });
  await expect(page.locator('#guest-demo')).toHaveCount(0);
  await expect(page.locator('#guest h3')).toHaveText(/^(Your demo pack is waiting\.|You opened your demo pack on this device\.)$/);
  await expect(page.locator('#guest-in')).toHaveText(/^(Sign in to keep my cards|Sign in)$/);
});

test('UX-1 Q4: on a phone, the bar above the tabs takes up "Open a pack" once the stage button leaves the screen (app only)', async ({ page }) => {
  test.skip(TARGET === 'proto', 'the bar is prototype B, not the v6 prototype');
  await page.setViewportSize({ width: 390, height: 844 });
  await go(page);
  await expect(page.locator('#open-sticky')).toBeHidden();
  // the stage button goes under the header (64 px): its bottom 20 px above the top of the screen
  const btn = await page.locator('#open-btn').boundingBox();
  await page.mouse.wheel(0, Math.ceil((btn?.y ?? 0) + (btn?.height ?? 0)) + 20);
  await expect(page.locator('#open-sticky')).toBeVisible();
  const bar = await page.locator('#open-sticky').boundingBox();
  const tabs = await page.locator('.bottomnav').boundingBox();
  expect(Math.round((bar?.y ?? 0) + (bar?.height ?? 0))).toBe(Math.round(tabs?.y ?? -1));
  await page.locator('#open-sticky .btn-primary').click();
  await page.waitForSelector(OPENING.root, { state: 'visible' });
});

test('open 1 pack: the stock drops by one and the summary shows 5 cards', async ({ page }) => {
  await go(page);
  const before = await packs(page);
  await page.click('#open-btn');
  await finishOpening(page);
  expect(await page.locator(OPENING.cards).count()).toBe(5);
  await page.click(OPENING.done);
  await expect(page.locator(OPENING.root)).toBeHidden();
  expect(await packs(page)).toBe(before - 1);
});

test('open 5 packs: five packs are used', async ({ page }) => {
  await go(page);
  const before = await packs(page);
  expect(before).toBeGreaterThanOrEqual(5);
  await page.click('#open5-btn');
  await page.waitForSelector(OPENING.root, { state: 'visible' });
  await page.waitForTimeout(800);
  // the multi opening: tap through until the summary (Reveal all as a shortcut)
  const skip = page.locator(OPENING.skip);
  if (await skip.isVisible()) await skip.click();
  await page.waitForSelector(OPENING.done, { state: 'visible', timeout: 30_000 });
  await page.click(OPENING.done);
  await expect(page.locator(OPENING.root)).toBeHidden();
  expect(await packs(page)).toBe(before - 5);
});

test('pack of the day opens once, then says opened today', async ({ page }) => {
  await go(page);
  await page.click('#daily-btn');
  await expect(page.locator(OPENING.title)).toContainText(/Pack of the day/i);
  await finishOpening(page);
  await page.click(OPENING.done);
  await expect(page.locator('#shelf .sp.daily')).toContainText(/Opened today/i);
  await expect(page.locator('#daily-btn')).toBeDisabled();
});

test('golden pack: the fifth card is Holo or better', async ({ page }) => {
  await go(page);
  await control(page, 'force-golden');
  await page.click('#open-btn');
  await expect(page.locator(OPENING.title)).toContainText(/Golden pack/i);
  await finishOpening(page);
  const r = await rarities(page);
  expect(r.length).toBe(5);
  expect(['R', 'SR', 'UR', 'L']).toContain(r[4]);
});

test('Gold and Full Art can be forced and show up in the summary', async ({ page }) => {
  await go(page);
  await control(page, 'force-ur');
  await page.click('#open-btn');
  await finishOpening(page);
  expect(await rarities(page)).toContain('UR');
  await page.click(OPENING.done);
  await control(page, 'force-l');
  await page.click('#open-btn');
  await finishOpening(page);
  expect(await rarities(page)).toContain('L');
});

test('Reveal all skips the card by card reveal', async ({ page }) => {
  await go(page);
  await page.click('#open-btn');
  await page.click(OPENING.pack);
  await page.waitForSelector(OPENING.skip);
  await page.click(OPENING.skip);
  await expect(page.locator(OPENING.done)).toBeVisible({ timeout: 20_000 });
});

test('craft a missing card with shards', async ({ page }) => {
  await go(page);
  const btn = page.locator('#almost [data-craft]').first();
  test.skip((await btn.count()) === 0, 'no craftable card in the Almost there row of the seeded state');
  const before = await shards(page);
  await btn.click();
  await page.waitForTimeout(600);
  expect(await shards(page)).toBeLessThan(before);
});

test('a finished set gives its reward once', async ({ page }) => {
  await go(page, '/missions');
  const claim = page.locator('#sets [data-claim]').first();
  await expect(claim).toBeVisible();
  await claim.click();
  await expect(page.locator('#sets .claimed').first()).toBeVisible();
});

test('the week: three goals with progress', async ({ page }) => {
  await go(page, '/missions');
  await expect(page.locator('#week')).toContainText(/Open 20 packs/);
  await expect(page.locator('#week')).toContainText(/Kpopdle/);
  await expect(page.locator('#week')).toContainText(/new cards/);
});

test('ranking: friends and everyone, my card', async ({ page }) => {
  await go(page, '/ranking');
  expect(await page.locator('#rank li').count()).toBeGreaterThan(3);
  await page.click('#rk-tab [data-v="all"]');
  expect(await page.locator('#rank li').count()).toBeGreaterThan(5);
  await expect(page.locator('#me-card')).toBeVisible();
});

test('a friend by code (app only)', async ({ page }) => {
  test.skip(TARGET === 'proto', 'the prototype has no friend code');
  await go(page, '/ranking');
  const input = page.getByPlaceholder(/code/i).or(page.getByLabel(/friend code|add a friend/i));
  await expect(input.first(), 'a friend-code field on the ranking page').toBeVisible();
});

test('an idol page (app only)', async ({ page }) => {
  test.skip(TARGET === 'proto', 'lot 5, not in the prototype');
  await go(page, '/idol/jisoo');
  await expect(page.locator('h1')).toBeVisible();
  await expect(page.locator('.card').first()).toBeVisible();
});

test('locks and recycle: recycling duplicates turns them into shards', async ({ page }) => {
  await go(page, '/collection');
  const before = await shards(page);
  const rec = page.locator('#recycle');
  await expect(rec).toBeEnabled();
  await rec.click();
  await page.waitForTimeout(600);
  expect(await shards(page)).toBeGreaterThan(before);
});

test('locks: a favourite star can be toggled from the card view', async ({ page }) => {
  await go(page, '/collection');
  await page.click('#f-view [data-v="grid"]');
  await page.click('#grid .card >> nth=0');
  const star = page.locator('#dt .star').first();
  await expect(star).toBeVisible();
  const was = await star.getAttribute('aria-pressed');
  await star.click();
  expect(await page.locator('#dt .star').first().getAttribute('aria-pressed')).not.toBe(was);
});
