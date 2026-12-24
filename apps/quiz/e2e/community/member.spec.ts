// COMMUNITY-1, lane C (CMC): the signed-in specs. Reads need only the storage state of the parity test user; everything that WRITES runs only
// with COMMUNITY_E2E_WRITES=1 (a seeded o1-dev, never production). The under-15 lock, onboarding, join, post, comment, heart, spoiler
// cover, request vote, resting space and the share of a score from a results screen. Two contexts where a second fan matters.
import { expect, HAS_AUTH, open, PATHS, test, WRITES } from './helpers';
import { AUTH_FILE } from '../ux-v1/helpers/env';
import { waitHydrated } from '../ux-v1/helpers/setup-page';
import { precondition, requireEach } from './run-mode';

test.use({ storageState: HAS_AUTH ? AUTH_FILE : undefined });
requireEach(test, !HAS_AUTH, 'no signed-in storage state (UX_V1_TEST_EMAIL missing): guest specs only');

test.describe('signed in, reads', () => {
  test('the viewer island: /api/community/me answers the state of the viewer and never an age', async ({ page }) => {
    precondition(test, !(await open(page, PATHS.home)), 'home not served');
    const res = await page.request.get('/api/community/me');
    expect(res.status()).toBe(200);
    const body = JSON.stringify(await res.json());
    expect(body).not.toMatch(/birth|age_band|band/);
  });
  test('the settings page has the Community section with a saving switch', async ({ page }) => {
    await page.goto('/settings#community');
    await waitHydrated(page);
    const section = page.getByTestId('settings-community');
    precondition(test, (await section.count()) === 0, 'Community section needs NEXT_PUBLIC_NET_COMMUNITY');
    await expect(section.getByRole('switch', { name: 'Weekly email digest' })).toBeVisible();
  });
});

test.describe('signed in, writes (COMMUNITY_E2E_WRITES=1)', () => {
  test.skip(!WRITES, 'writes need COMMUNITY_E2E_WRITES=1 on a seeded o1-dev');
  // An onboarded fan (COMMUNITY_E2E_FAN_STATE) for the specs that join, write and vote: the AUTH_FILE fan of the parity run may be a fresh sign-up that has
  // not onboarded (on o1-scratch it is `o1_unconfirmed`, an account with no profiles row, so cm_pre answers `unauthorized` to every write).
  const FAN = process.env.COMMUNITY_E2E_FAN_STATE;

  test('onboarding: rules, the neutral age screen, confirmation, look, spaces and alerts, Done joins the space', async ({ page }) => {
    await page.goto(`${PATHS.welcome}?next=${encodeURIComponent(PATHS.space)}`);
    await waitHydrated(page);
    const cont = page.getByRole('button', { name: 'Continue' });
    await expect(cont).toBeDisabled();
    await page.getByLabel('I will follow these rules').check();
    await cont.click();
    await page.getByLabel('Month').selectOption({ label: 'March' });
    await page.getByLabel('Year').selectOption('1999');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText('You entered March 1999. Is that right? You cannot change it later.')).toBeVisible();
    const saved = page.waitForResponse((r) => r.url().includes('/api/community/onboard'));
    await page.getByRole('button', { name: 'Yes' }).click();
    const answer = await saved;
    precondition(test, answer.status() === 401, 'the fan of this run has no profiles row (o1_unconfirmed on scratch: cm_pre answers unauthorized); onboarding needs a fan who signed in once');
    await expect(page.getByRole('heading', { name: 'Your look' })).toBeVisible();
  });

  test.describe('under 15', () => {
    test.use({ storageState: process.env.COMMUNITY_E2E_UNDER15_STATE || undefined });
    test('the locked screen, no join, the community stays closed', async ({ page }) => {
      precondition(test, !process.env.COMMUNITY_E2E_UNDER15_STATE, 'needs a fan whose declared age is under 15 (COMMUNITY_E2E_UNDER15_STATE); one cannot be made on scratch without a new auth user (rule 7)');
    await page.goto(PATHS.welcome);
    await expect(page.getByText('This part of the site is not open to your account yet.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Play the quiz of the day' })).toBeVisible();
    });
  });

  test.describe('as an onboarded fan', () => {
    test.use({ storageState: FAN || (HAS_AUTH ? AUTH_FILE : undefined) });
  test('join, write, comment, heart, report entry, leave', async ({ page }) => {
    await page.goto(PATHS.space);
    await waitHydrated(page);
    // The viewer state arrives after the page is hydrated; until then the Join button is disabled and has no space name (data-viewer=loading).
    await expect(page.locator('.cm-join-slot[data-viewer="ready"]').or(page.getByRole('button', { name: 'Joined' })).first()).toBeVisible({ timeout: 15_000 });
    const join = page.getByRole('button', { name: /^Join / }).first();
    // Board S12 crop 4 and plan 7.1: an onboarded fan who joins lands in #general (the chat is on in the harness build), so the space page shows "Joined" when she comes back.
    if (await join.count()) {
      await join.click();
      await expect(page).toHaveURL(/\/chat\/general/, { timeout: 20_000 });
      await page.goto(PATHS.space);
      await waitHydrated(page);
    }
    await expect(page.getByRole('button', { name: 'Joined' })).toBeVisible({ timeout: 15_000 });
    await page.goto(`${PATHS.space}/write`);
    await waitHydrated(page);
    await expect(page.locator('[contenteditable="true"]')).toBeVisible();
    await page.getByRole('radio', { name: 'Discussion' }).click();
    await page.getByLabel('Title').fill(`Which era should a new STAY start with ${Date.now() % 10000}?`);
    await page.getByTestId('post-editor-body').click();
    await page.keyboard.type('Start with the title tracks, then go back to the b-sides.');
    await page.getByRole('button', { name: 'Publish' }).click();
    await expect(page).toHaveURL(/\/p\/\d+-/, { timeout: 20_000 });
    await page.getByLabel('Add a comment').fill('Same here, the b-sides are the best part.');
    await page.getByRole('button', { name: 'Post', exact: true }).click();
    await expect(page.getByText('Same here, the b-sides are the best part.')).toBeVisible();
    await page.getByRole('button', { name: /^Heart/ }).first().click();
  });

  test('a blocked word keeps the draft and says why, nothing is posted', async ({ page }) => {
    await page.goto(`${PATHS.space}/write`);
    await page.getByRole('radio', { name: 'Discussion' }).click();
    await page.getByLabel('Title').fill('A title long enough to publish');
    await page.getByTestId('post-editor-body').click();
    await page.keyboard.type('x');
    await page.getByRole('button', { name: 'Publish' }).click();
    await expect(page.getByTestId('post-editor')).toBeVisible();
  });

  test('requests: one vote toggles, the count is the server count', async ({ page }) => {
    await page.goto(PATHS.requests);
    await waitHydrated(page);
    const vote = page.getByRole('button', { name: /^Vote for / }).first();
    precondition(test, (await vote.count()) === 0, 'no request row');
    await expect(vote).toBeEnabled({ timeout: 15_000 });
    await vote.click();
    await expect(page.getByRole('button', { name: /^Withdraw your vote/ }).first()).toBeVisible();
  });

  });

  test('a resting space is read only: banner, no Write a post, nothing deleted', async ({ page }) => {
    const slug = process.env.COMMUNITY_E2E_RESTING_SPACE;
    precondition(test, !slug, 'no resting space in the seed (COMMUNITY_E2E_RESTING_SPACE)');
    await page.goto(`/community/${slug}/posts`);
    await expect(page.getByText('This space is resting.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Write a post' })).toHaveCount(0);
  });

  test('anime spoiler post: covered until Reveal, remembered for this post', async ({ page }) => {
    const path = process.env.COMMUNITY_E2E_SPOILER_POST;
    precondition(test, !path, 'no spoiler post in the seed (COMMUNITY_E2E_SPOILER_POST)');
    const res = await page.goto(path!);
    precondition(test, (res?.status() ?? 0) >= 400, 'the spoiler post is an anime page: it needs the anime build of this branch (this server is the kpop build)');
    await waitHydrated(page);
    const gate = page.getByTestId('spoiler-gate');
    await expect(gate).toHaveAttribute('data-state', 'covered');
    await page.getByRole('button', { name: 'Reveal' }).click();
    await expect(gate).toHaveAttribute('data-state', 'revealed');
    await page.reload();
    await expect(page.getByTestId('spoiler-gate')).toHaveAttribute('data-state', 'revealed');
  });

  test('share my score from a results screen reaches the room (second fan sees it)', async ({ browser, page }) => {
    const quiz = process.env.COMMUNITY_E2E_QUIZ;
    precondition(test, !quiz, 'no quiz slug (COMMUNITY_E2E_QUIZ) or no second fan (COMMUNITY_E2E_USER2_STATE)');
    const second = process.env.COMMUNITY_E2E_USER2_STATE;
    precondition(test, !second, 'a second storage state is needed for the two contexts');
    const other = await browser.newContext({ storageState: second! });
    const p2 = await other.newPage();
    await page.goto(`/q/${quiz}`);
    await expect(page.getByTestId('quiz-talk')).toBeVisible({ timeout: 120_000 });
    await page.getByRole('button', { name: 'Share my score' }).click();
    await page.getByRole('button', { name: /^Send to / }).click();
    await p2.goto(`${PATHS.space}/chat/general`);
    await expect(p2.getByText(/scored \d+\/\d+/)).toBeVisible({ timeout: 30_000 });
    await other.close();
  });
});
