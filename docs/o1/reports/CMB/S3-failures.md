# S3 failures by owner (CMB run on o1-scratch)

Each entry: spec, step (the line that failed), expected, received, projects. Files of other lanes were not edited.

Run: kpop build with the community flags, `next start -p 3021` under `env.sh scratch`, `npx playwright test --project=<p> --retries=0 e2e/community`, `COMMUNITY_E2E_WRITES=1`, sessions of the fixtures (see `e2e/community/seed/`).


## Lane D (safety, admin)

- **console.spec.ts:43:3 › community console: the owner at aal2 › each tab opens by its query and marks itself current** (desktop, mobile)
  - step: `46 |       await expect(page.getByRole('link', { name: label, exact: true })).toHaveAttribute('aria-current', 'page');`
  - expected: Expected: "page"
  - received: Error: expect(locator).toHaveAttribute(expected) failed
- **console.spec.ts:50:3 › community console: the owner at aal2 › Filters: the term tester runs the engine and saves nothing** (desktop, mobile)
  - step: `52 |     await page.getByLabel('Sentence').fill('add me on insta');`
  - expected: see the spec
  - received: Error: locator.fill: Error: strict mode violation: getByLabel('Sentence') resolved to 3 elements:
- **mod-action-sheet.spec.ts:15:3 › action sheet › the preview follows the form and equals the notice** (desktop, mobile)
  - step: `9 |   await page.getByRole('list', { name: 'Queue items' }).getByRole('button').first().click();`
  - expected: see the spec
  - received: Test timeout of 30000ms exceeded.
- **mod-action-sheet.spec.ts:26:3 › action sheet › an empty reason keeps Confirm off** (desktop, mobile)
  - step: `9 |   await page.getByRole('list', { name: 'Queue items' }).getByRole('button').first().click();`
  - expected: see the spec
  - received: Test timeout of 30000ms exceeded.
- **mod-action-sheet.spec.ts:35:3 › action sheet › Confirm shows the toast with Undo for 10 seconds, and Undo works** (desktop, mobile)
  - step: `9 |   await page.getByRole('list', { name: 'Queue items' }).getByRole('button').first().click();`
  - expected: see the spec
  - received: Test timeout of 30000ms exceeded.
- **mod-action-sheet.spec.ts:47:3 › action sheet › a probation moderator has the heavier chips off** (desktop, mobile)
  - step: `49 |     await page.getByRole('list', { name: 'Queue items' }).getByRole('button').first().click();`
  - expected: see the spec
  - received: Test timeout of 30000ms exceeded.
- **mod-action-sheet.spec.ts:57:3 › action sheet › Escape closes the sheet** (desktop, mobile)
  - step: `9 |   await page.getByRole('list', { name: 'Queue items' }).getByRole('button').first().click();`
  - expected: see the spec
  - received: Test timeout of 30000ms exceeded.
- **mod-appeal.spec.ts:8:3 › appeal review › a second moderator keeps an appeal with a note** (desktop, mobile)
  - step: `10 |     await page.getByRole('button', { name: 'Appeals', exact: true }).click();`
  - expected: see the spec
  - received: Test timeout of 30000ms exceeded.
- **mod-appeal.spec.ts:21:3 › appeal review › the staff member who took the action cannot decide** (desktop, mobile)
  - step: `23 |     await page.getByRole('button', { name: 'Appeals', exact: true }).click();`
  - expected: see the spec
  - received: Test timeout of 30000ms exceeded.
- **mod-queue.spec.ts:14:3 › moderator queue › the queue lists P0 first, filters by source and opens an item with its context** (desktop, mobile)
  - step: `17 |     await expect(items.first()).toContainText('P0');`
  - expected: Expected substring: "P0"
  - received: Error: element(s) not found
- **mod-queue.spec.ts:27:3 › moderator queue › bulk select needs items of one fan** (desktop, mobile)
  - step: `30 |     await boxes.nth(0).check();`
  - expected: see the spec
  - received: Test timeout of 30000ms exceeded.
- **mod-queue.spec.ts:37:3 › moderator queue › a moderator without two-step sign-in sees the banner and disabled actions** (desktop, mobile)
  - step: `39 |     await expect(page.getByText('Turn on two-step sign-in')).toBeVisible();`
  - expected: Expected: visible
  - received: Error: element(s) not found
- **safety-notice.spec.ts:60:3 › notice page › appeal: the card beside the notice on the desktop, the sheet on the phone, 1,000 characters, then Appeal sent** (desktop, mobile)
  - step: `70 |     await expect(page.getByText('96 / 1,000').filter({ visible: true })).toBeVisible();`
  - expected: Expected: visible
  - received: Error: element(s) not found
- **safety-notice.spec.ts:102:3 › notice page, real path (plan 11.15) › the fan reads the six parts of a real notice and sends the appeal** (desktop, mobile)
  - step: `108 |     await page.getByLabel('Why should we look again?').filter({ visible: true }).fill('E2E appeal from the safety spec, please decide it as another moderator.');`
  - expected: see the spec
  - received: Test timeout of 30000ms exceeded.

## Lane C (spaces, posts, SEO)

- **guest.spec.ts:57:7 › guest › axe, light: board** (desktop, mobile)
  - step: `63 |         expect((found ?? []).filter((f) => f.impact === 'serious' || f.impact === 'critical'), JSON.stringify(found)).toEqual([]);`
  - expected: see the spec
  - received: Error: [{"id":"aria-allowed-attr","impact":"critical","help":"Elements must only use supported ARIA attributes","nodes":["div[aria-label=\"Sort posts\"] > .ux-chip[href$=\"posts\"]","div[aria-label=\"
- **guest.spec.ts:57:7 › guest › axe, dark: board** (desktop, mobile)
  - step: `63 |         expect((found ?? []).filter((f) => f.impact === 'serious' || f.impact === 'critical'), JSON.stringify(found)).toEqual([]);`
  - expected: see the spec
  - received: Error: [{"id":"aria-allowed-attr","impact":"critical","help":"Elements must only use supported ARIA attributes","nodes":["div[aria-label=\"Sort posts\"] > .ux-chip[href$=\"posts\"]","div[aria-label=\"
- **member.spec.ts:31:3 › signed in, writes (COMMUNITY_E2E_WRITES=1) › onboarding: rules, the neutral age screen, confirmation, look, spaces and alerts, Done joins the space** (desktop, mobile)
  - step: `43 |     await expect(page.getByRole('heading', { name: 'Your look' })).toBeVisible();`
  - expected: Expected: visible
  - received: Error: element(s) not found
- **member.spec.ts:46:3 › signed in, writes (COMMUNITY_E2E_WRITES=1) › under 15: the locked screen, no join, the community stays closed** (desktop, mobile)
  - step: `48 |     await expect(page.getByText('The community is for fans 15 and over.')).toBeVisible();`
  - expected: Expected: visible
  - received: Error: element(s) not found
- **member.spec.ts:52:3 › signed in, writes (COMMUNITY_E2E_WRITES=1) › join, write, comment, heart, report entry, leave** (desktop, mobile)
  - step: `57 |     await expect(page.getByRole('button', { name: 'Joined' })).toBeVisible({ timeout: 15_000 });`
  - expected: Expected: visible
  - received: Error: element(s) not found
- **member.spec.ts:81:3 › signed in, writes (COMMUNITY_E2E_WRITES=1) › requests: one vote toggles, the count is the server count** (desktop, mobile)
  - step: `87 |     await expect(page.getByRole('button', { name: /^Withdraw your vote/ }).first()).toBeVisible();`
  - expected: Expected: visible
  - received: Error: element(s) not found
- **member.spec.ts:98:3 › signed in, writes (COMMUNITY_E2E_WRITES=1) › anime spoiler post: covered until Reveal, remembered for this post** (desktop, mobile)
  - step: `104 |     await expect(gate).toHaveAttribute('data-state', 'covered');`
  - expected: Expected: "covered"
  - received: Error: element(s) not found
- **chat-page.tsx (not a spec: the chat page answers 500)** (desktop, mobile)
  - step: `GET /community/stray-kids/chat/general`, signed in or not, on the real build
  - expected: the room (200)
  - received: `Error: Functions cannot be passed directly to Client Components` at `noticeHref: (id: number) => ...` in the `chatSpace` object of `components/community/cm/pages/chat-page.tsx` (digest 957491795). Lane B's `ChatSpace.noticeHref` is now ignored (the chat builds `/community/notices/{id}` itself) but the page must stop passing it. Fix for lane C: delete `, noticeHref: (id: number) => ...` from that object literal (one token; applied locally during S3 to run the chat specs, not committed).
- **chat-cls.spec.ts: CLS of home, space and board at 390 px (budget 0.05)** (desktop project, light and dark)
  - step: layout shift measured from the first byte to 2 s after the page settled and was scrolled to its end
  - expected: under 0.05
  - received: home 0.094 (light) and 0.096 (dark), space 0.060, board 0.059. Post 0.003 to 0.009 and every page at 1440 px are under budget (home 0.032, space 0.0002, board 0.0001, post 0.0017).
- **member.spec.ts needs two fresh fans, the fixtures give one**: onboarding consumes the single fresh fixture (`o1_unconfirmed`, saved as `e2e/.auth/test-user.json`); the under-15 spec needs a second fan who has not onboarded. Rule 7 forbids new auth users, so on scratch it cannot pass. A real finding for lane C in the first spec: `getByRole('heading', { name: 'Your look' })` not found after the age confirmation "Yes".
- **member.spec.ts: spoiler post** needs an anime build (`/anime/community/death-note/p/...` is not served by the kpop build I ran): `COMMUNITY_E2E_SPOILER_POST` points to it; the anime build was not run (no spec of lane B covers it).

## Lane D, notes

- The queue specs (`mod-queue`, `mod-action-sheet`, `mod-appeal`) find no `Queue items` list on `/community/stray-kids/mod` (with and without the `?as=` fixture parameters), although the seed holds a held line and a P0 report in stray-kids and the moderator state is aal2. Seen in both projects.
- `console.spec.ts` (two tests) strict-mode ambiguities: the footer link "Stats" matches the tab "Stats"; `getByLabel('Sentence')` matches a section, the input and a list.


## Second pass (4082073)

### Lane C
- **member.spec.ts:64:3 › join, write, comment, heart, report entry, leave** (desktop, mobile, only right after the onboarding spec)
  - step: `68 |     if (await join.count()) await join.click();` then `69 | expect(getByRole('button', { name: 'Joined' })).toBeVisible()`
  - expected: Joined after the click
  - received: the page still shows "Join Stray Kids": count() is 0 when the page is hydrated but the viewer state has not arrived, so no click. With `waitForLoadState('networkidle')` before the click, POST /api/community/spaces/10/join answers 200 and the button turns to Joined. Fix: wait for the Join or Joined button (`join.or(joined).first().waitFor()`).
- **member.spec.ts:95:3 › requests: one vote toggles** (mobile, once, same sequence): same race, `Withdraw your vote` not visible after the click.
