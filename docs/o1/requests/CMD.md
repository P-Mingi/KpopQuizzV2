
## U3: owner console /admin/community (boards S29 to S32)

Each request: what, why, exact shape. The console builds against the nearest existing route; nothing below blocks it.

1. Admin layout nav link (owner of `apps/quiz/src/app/(site)/admin/layout.tsx`, not CMD): add `<Link href="/admin/community" className="text-secondary hover:text-primary whitespace-nowrap">Community</Link>` to the admin nav, after "Community reports" or next to it. Why: board S29 shows "Community" in the admin nav row; the console page has no way in otherwise. The console shell draws only its own heading and tabs.
2. Static admin-lock test count: `apps/quiz/src/lib/admin/admin-lock.static.test.ts` expects exactly 22 kpop admin pages (`expect(kpop.length).toBe(22)`). The new `apps/quiz/src/app/(site)/admin/community/page.tsx` makes it 23 (it starts with `await requireAdmin();`, no `auth.getUser(`, no `redirect('/')`, no layout, loading, error or not-found file). The number needs an owner rule under the RATCHET law: 22 becomes 23, same text in the `it` title.
3. Plays of the last 90 days per group (unlock gate T, wizard step 1). No ready helper exists: `groups.total_plays` is all time, not a 90-day window. Wanted: `GET /api/admin/community/site-facts?site=` returns, per request row, `plays90: number | null` from the site's documented plays query (rulebook 4.1), and the gate uses it instead of `plays_<target>` query values; `GET /api/admin/community/requests?site=` rows gain the same `plays90`. Until then the console shows "Plays: not connected yet" on the Traffic gate and no row is Ready on a typed number (plan 5.2).
4. Stats KPI sources. `GET /api/admin/community/stats` returns only `cm_stats` rows (messages, posts, comments, posters, new_members, reports), although its header comment says "KPI rows". The console builds the KPIs of plan 13.3 in `lib/community/kpis.ts` from those rows plus the site facts; five need a source and read "Not measured yet" until it exists. Wanted: the stats answer gains an optional `kpi_inputs` object of the exact shape `KpiExtras` in `apps/quiz/src/lib/community/kpis.ts`: `firstReply {medianMinutes, firstMessages}`, `d7 {joiners, postedAgain}`, `quizLoop {players, wap}`, `reportHandling {medianMinutes, closed, p0Total, p0Fast}`, `removals30`, `realtimePeak`. The console passes it to `buildKpis` unchanged.
5. Probation review actions. S30 shows "Confirm", "Extend 30 days" (once) and "End" on a probation review, and "Extend probation" and "Remind" on staff rows. No route or RPC exists (`cm_grant_role`, `cm_revoke_role` only). The console shows the review strip and uses Revoke for "End". Wanted: `POST /api/admin/community/staff/probation` with `{ space, user, action: 'confirm' | 'extend' }` (extend once, +30 days, audit `role_grant` detail `probation_extended`), and `{ space, user, action: 'remind' }` for the away reminder.
6. Two-step (TOTP) column of the staff list. `CmStaffRowView` has no field for it, so the S30 column "Two-step" is not drawn. Wanted: `two_step: boolean | null` on `CmStaffRowView` (from `auth.mfa_factors`, verified factor, server side only).
7. Staff proposals strip of the Filters tab (S32, "Staff proposal: @lucie_stay proposes ..."). No route returns term or link proposals. The tab says "No staff proposals waiting." Wanted: `GET /api/admin/community/proposals` returning `{ proposals: Array<{ id, kind: 'term' | 'link', by: string, term?, lang?, category?, action?, near_name?, domain?, site?, note? }> }` and `POST` with `{ id, approve }`.
8. Dismissal of a rest proposal ("hides the proposal until the next quiet window"). There is no server record, so the console remembers a dismissal in the owner's browser for one window (28 days). Wanted: a `cm_rest_dismissed` record or a `dismissed_at` on the quiet window, returned by `cm_admin_spaces` (field `rest_dismissed_until: Iso | null`).
9. Set access on its own. `PATCH /api/admin/community/spaces/{id}` is `cm_space_set_status`, whose legal moves refuse "planned to planned" and "open to open", so "Set access" sends the current status with the new access and may answer `action_invalid`. Wanted: either the RPC accepts the same status with a new access, or a `PATCH .../spaces/{id}` body `{ access }` without `status`.
10. `[member]` in the term tester. The board's sentence "Is [member] dating someone?" says [member] stands for any stage name of the chosen space. `POST filters/test` does not substitute it. The console replaces `[member]` with the space's own name (a group name the proximity rule knows) before sending. Wanted: the route replaces `[member]` by a stage name of the chosen space (any, from `loadSpaceNames`).
11. Global admin by handle. `POST /api/admin/community/staff` takes a user id (`str(8, 64)`), so the "Appoint a global admin" form asks for the account id. Wanted: accept `{ handle }` and resolve it server side, so the owner never copies an id.
12. Applications view fields. `CmApplicationView` has no plays count and no "no sanction in 90 days" flag, which S30 prints as facts. The console shows only what the view holds (Eligible for staff from `adult_confirmed`, account age, site). Wanted: `plays: number` and `clean_90d: boolean` on `CmApplicationView`.
13. `lib/community/floors.ts`. Plan 13.3 and the S32 note name this file as the single place of the public floors; it does not exist yet. The console keeps its two owner-side floors (D7 20 joiners, appeal reversals 5 appeals) in `kpis.ts` (`KPI_FLOORS`) and the S32 footer no longer names the file. When CMA creates it, `KPI_FLOORS` should import from it.
14. Group list for the wizard. Step 1 lists `GET requests?site=` rows (every group or series with its status). If that board only lists groups with a vote, a groups source with `group_id`, `name` and `status` is wanted: `GET /api/admin/community/groups?site=`.

## U1: fan safety screens (S20 report, S21 notice and appeal, S22 mute and ban, S24 moderator application, S37 public notice form, S38 rules page)

Written by U1. Nothing below is built around a missing piece: each item is a change another owner makes, with the exact shape.

### Routes added, and what ORCH adds

| Public path | kpop file | anime and hub file (one file, see below) | Robots |
|---|---|---|---|
| `/community/rules` | `apps/quiz/src/app/(site)/community/rules/page.tsx` | `apps/quiz/src/app/sites/[site]/community/rules/page.tsx` | index, follow (`robotsFor(true)`: sister sites follow `INDEXING_OPEN`), `revalidate = 3600` |
| `/community/report` | `.../report/page.tsx` | `.../community/report/page.tsx` | noindex, follow |
| `/community/notices/[id]` | `.../notices/[id]/page.tsx` | `.../community/notices/[id]/page.tsx` | noindex, nofollow |
| `/community/apply` | `.../apply/page.tsx` | `.../community/apply/page.tsx` | noindex, nofollow |

- Every page is `if (!communityOn()) notFound()` first. The bodies are shared server components in `components/community/cm/safety/pages.tsx`; a page file only gates, sets its metadata (`page-meta.ts`) and renders one (Twins rule 18).
- **Anime and hub share one file per route, at the root of `app/sites/[site]/community/`, not in `(anime)` or `(hub)`.** The two groups resolve to the same path `/sites/[site]/community/...`; two files for one path break the build (same reason `terms/page.tsx` and `credits/` sit at the root of `[site]`). The `(anime)/community/page.tsx` and `(anime)/community/[kind]/[id]` files already there are untouched and do not clash (different segments).
- **Allowlist (`lib/route-allowlist.ts`, ORCH):** `UX_V11_ROUTES` already holds the prefix `/community` and the test is `startsWith`, so the four paths are known when `NEXT_PUBLIC_UX_V1` is on. Nothing to add if the community runs only with the UX flags on (COMMON.md says it does). `/community/rules` is a trust page for search engines: if the owner wants it known without the UX flags, ORCH adds an exact row.
- **Twins (`docs/o1/contracts/TWINS.md`, `twins.json`, F0 or ORCH):** four rows, one per route, twin = the kpop file, file = the `sites/[site]/community/...` file, shared modules `@/components/community/cm/safety/*`, `@/lib/community/server/transparency` (rules and apply). The twin files carry the "Run O1 twin" header line; `scripts/o1/twins-codemod.mjs` is not needed (the files are copied by hand, byte identical but for line 1).
- **Lane C owns `app/(site)/community/[space]/[[...rest]]`.** `rules`, `report`, `notices` and `apply` are static segments and win over it, as long as C never serves a space with one of these slugs (`cm_spaces.slug` reserved words: `rules`, `report`, `notices`, `apply`, `requests`, `welcome`; `slug_reserved` of CONTRACT.md section 5 must list them). Note for C: the existing `app/(site)/community/[kind]/[id]` uses the slug name `[kind]`; a sibling `[space]` needs another structure (Next refuses two different slug names at the same level), so C has to fold `[kind]` into the `[space]` tree or the reverse.
- **Sitemap:** `/community/rules` is indexable and must be listed on the three sites (final, 200, canonical) and enqueued for IndexNow when the flag opens; `lib/seo` and the sitemap files are not mine.
- **Footer or nav link to `/community/rules`, `/community/report`:** lane C or B places them (the board S38 footer row already has them in the page itself).

### Data the daily job must write (lane A): `cm_stats_daily` for the transparency block

`lib/community/transparency.ts` reads whole-site rows (`space_id` null). It needs ONE ROW PER SITE PER DAY, including days with no activity, from the day the site opens (a month with a missing day never shows). The columns `messages`, `posts` as in CONTRACT.md; and exactly these keys:

```
actions jsonb = {
  "removed":        { "R2": 2, "R5": 4, "R9": 12 },  items hidden or deleted that day, by the rule code of the decision (R1..R10, S1..S3, LAW); a GIF block counts its places
  "mutes":          n,   mute actions of the day (space and community scope), not undone
  "space_bans":     n,   ban actions with a space scope, not undone
  "community_bans": n,   ban actions with the community scope, not undone
  "appeals":        n,   appeals received that day
  "reversed":       n    appeals decided "reversed" that day
}
median_review_s int null   median seconds from report creation to resolution over the reports resolved that day; null on a day with none
```

A missing key reads as 0 and is left out of the sentence (never a zero figure). The month shows the median of its days' medians (a daily job cannot keep each report; say so in the job's comment). `cm_daily` must also keep the rows readable by the service role only (the loader uses `createServiceRoleClient`), and `cm_spaces` must stay readable by it for the space rules block and the application space list.

### Routes and fields the screens want (build against what exists today)

1. **Reference number on the public notice acknowledgement (S37 state 5, "Reference N-2611-0042").** `POST /api/community/notice` answers `{ ok: true }`; a reference needs `cm_report` to return the report id and the route to answer `{ ok: true, reference: "N-YYMM-NNNN" }` (year, month, report id padded to 4). The form already shows `reference` when the answer carries one; today it shows the sentence without it.
2. **Application status for `/community/apply` (S24 states 3 to 8 with dates).** The board draws "You can apply from 12 Dec 2026", "You have played 8 so far", "We answer by 27 Nov", the reapply date of a declined application. Today the only signal is the error of a submit. Wanted: `GET /api/community/apply` (signed in) answering `{ application: { id, target, space_label, status, created_at, answer_by, reapply_from } | null, eligibility: { ok: boolean, reason?: 'age'|'account_age'|'sanction'|'plays'|'max_spaces'|'not_onboarded', from?: Iso, played?: number, notice?: number } }`. `ModApplicationForm` already takes `initial` and `facts` (state, dates, ids) and `applyResult` already reads `until` and `notice` of a `not_eligible` error; the page passes them as soon as the route exists. Also add `plays` to the reasons of `not_eligible` (the board has the state; CONTRACT.md lists age, account_age, sanction, max_spaces and team).
3. **Public moderator list for "Who moderates" on `/community/rules`.** Active staff only (role decay hides "away" staff, probation never shown): `[{ handle, flair, where }]`. The block takes `staff` and hides the list while it is empty. Wanted: a public read (anon, behind a floor-free RPC or a lane C loader `loadPublicStaff(site)` in `lib/community/server`), same shape as `PublicStaff` in `components/community/cm/safety/rules-view.tsx`. Until it exists the paragraph shows and the handle list does not.
4. **Report outcome for "See your reports" (S20 state 4 and S36).** Settings, Community lists the fan's own reports with the outcome; `GET /api/community/reports` exists. The sheet links `/settings#community` (lane C or B: the Settings section needs that anchor).
5. **Space ids in the sanction banners.** `CmViewerState.sanctions[].space_id` is enough; lane B and C pass `view`, `spaceLabel` ("STAY space", the label with the word space for a fandom space) and nothing else to `MuteBanner`, `SpaceBanNotice`, `CommunityBanNotice`, `LiftedNote`, `KickNote` (all exported from `components/community/cm/safety/sanction-banners.tsx`); `sanctionBanner(view, { spaceLabel, now, timeZone })` in `sanction-model.ts` is the view model; `mostRestrictive(views, spaceId)` picks the one to show.
6. **Who places what.** B: `ReportSheet` (props `open, onClose, targetType, targetId, spaceId?, context?, signedIn?, shareUrl?, onReported?`) from the message, post and comment menus; `MuteBanner` in place of the composer; `KickNote` on the personal topic event `k`. C: `ReportSheet` on the profile card (`targetType: 'member'`), `SpaceBanNotice` on the space page, `CommunityBanNotice` on `/community`, the Join and Write controls gone while banned.

### E2E

`apps/quiz/e2e/community/safety-public-notice.spec.ts`, `safety-notice.spec.ts`, `safety-rules.spec.ts`. They run in the `desktop` and `mobile` projects against a flag-on build; a flag-off build (404) stops each test with its reason. API answers are stubbed in the browser (nothing is written). Real-backend tests (the public notice reaching the queue, the fan's half of the appeal) run only with `COMMUNITY_E2E_WRITES=1` on a build served against o1-dev; the appeal one also needs `COMMUNITY_E2E_NOTICE_ID` (a notice that o1-dev holds for that fan with an open window) and `COMMUNITY_E2E_FAN_STATE` (the fan's Playwright storage state file). ORCH runs them in S3.

## U2: staff screens (S25 queue, S26 action sheet, S27 settings, S28 audit log, S39 and S40 staff parts, flow-moderation staff screens)

Each request: what, why, exact shape. Nothing below blocks the screens; each one is built against the nearest existing route.

1. To lane C (the dispatcher): mount `ModSpace` (`apps/quiz/src/components/community/cm/mod/mod-space.tsx`) at `/community/{space}/mod/[[...tab]]`, `dynamic = 'force-dynamic'`, `robots: noindex`. The page answers 404 to anyone who is not staff of the space (global staff count). A moderator at aal1 is the one exception: the page renders `ModSpace` with `aal: 1` (read-only banner, nothing fetched, because every `/api/community/mod/*` route answers 404 to aal1). Props:
   - `space: CmSpaceView` and `channels: CmChannelRow[]` (from `cm_get_space`), `viewer: { id, handle, role }` with `role` one of `owner | global_admin | space_admin | moderator | probation` (`resolveRole` of `permissions.ts`), `aal: 1 | 2`.
   - `tab`: the first segment of `[[...tab]]` if it is one of `queue | members | log | settings | stats` (`isModTab`), else `queue`; an unknown segment is a 404.
   - `basePath`: `/community/{slug}/mod`. The tabs are links under it (`basePath`, `basePath/members`, `/log`, `/settings`, `/stats`).
   - `mfaHref`: where "Turn it on" goes (the two-step sign-in enrolment; no such page exists for a moderator yet, request 6).
   - `initialQueue?: CmQueueItem[]`: for an aal1 moderator, the queue the page read with the service role (read-only). Omit it and the list is empty with the banner.
   - `roomThreshold?: { messages, posters } | null`: the numbers of `#general` behind "Create room" (S27 state 1). Null keeps the button on and drops the "Today" line.
   - `timeZone?`: only for tests; the screens use the reader's zone.
   The same folder exports what lanes B and C need: `StaffMenu`, `StaffMenuHost` and `staffMenuItems(role, itemKind, hasGif)` (`cm/staff/staff-menu.tsx`) for the inline menu of a message, post or comment; `ModActionHost` (`cm/mod/action-sheet.tsx`, the sheet and its Undo toast, props `ctx: SheetContext`, `open`, `initialPicks`, `onClose`); `BlockGifSheet` (`cm/mod/block-gif-sheet.tsx`); `ModGifChip` until the real `GifTile` of lane B exists. A host builds `ctx` with `SheetContext` of `lib/community/action-sheet.ts` (`role`, `target`, `spaceRules`, `now`). Pin is not part of the sheet: the menu item reports `opens: 'pin'` and the host calls its own pin route.
2. To lane D (routes, `handlers.ts`), two small additions to `GET /api/community/mod/queue?key=`: (a) an optional `radius` (10, 20, 30, up to 50, the `cm_around` radius) so "Show 10 earlier" and "Show 10 later" can page the context; the context view draws those two buttons only when its host passes `onMore`, so today they are not drawn. (b) A `POST /api/community/mod/queue { reveal: key }` that writes one audit line when a moderator reveals a blurred P0 text (board S25 callout b says "Revealing is logged"); the view calls `onReveal` and the queue passes nothing until the route exists.
3. To lane D (`mod-client.ts`): `modApi.saveEvent(b: EventBody)` for `POST /api/community/events` (lane C's route, `cm_event_upsert`, body `EventBody`). The event room editor (S27 state 2) creates the room with `modApi.createChannel` and then calls `saveEvent` to attach title and kind; `SpaceSettings` takes it as the prop `saveEvent` and skips that step when absent.
4. To lane C (`lib/community/floors.ts`) and lane D (routes): the Stats tab and the Stats sub-tab of Settings show the plan sentence "Numbers will show here when there is enough activity." until a staff route gives them the numbers of `cm_stats`: `GET /api/community/mod/stats?space=` (space admin and above, aal2) answering `{ rows: CmStatsRow[] }`, and `floors.ts` exporting the view model (`Messages`, `Posts`, `Posters`, "Fans posted today" from 3, member count from 10, the quiet status). `StatsTab` (`cm/mod/stats-tab.tsx`) then renders that view model.
5. To lane A (shapes), optional: `CmQueueItem.assigned_to` gains `name` (the board says "Lucie is looking at this"; without it the line reads "@lucie_stay is looking at this"; the code already uses `name` when present); `CmQueueDetail.reporters[]` gains `tier` (the board says "trusted, counts twice"); `CmQueueDetail.author` gains `plays` ("Quiz plays" row of the author panel). The author panel and the reporter lines drop those three facts today.
6. To lane C: the two-step sign-in enrolment page a moderator can open (the owner's setup lives under `/admin/k7q2m/setup`, which is not for moderators). `ModSpace` takes its URL as `mfaHref`.
7. To lane A (RPC): `cm_mod_act` with `target_type = 'appeal'` and the action `escalate` and no `p_report`. The appeal review has "Escalate to the owner" (flow screen 14) and sends exactly that; the fake store refuses `escalate` without a report.
8. To ORCH (specs): `apps/quiz/e2e/community/mod-queue.spec.ts`, `mod-action-sheet.spec.ts` and `mod-appeal.spec.ts` are written, not run. They assume the fake store seeded with `seedWorld` and a test session switch that takes `?as=aal1`, `?as=probation`, `?as=dawoon`, `?as=lucie` (`useTestSession`); if the harness picks the viewer another way, only `page.goto` lines change.

GAPS (screen, what differs, what was built, why):

- S25 item title: the server title lists raw reason codes ("3 reports · insult"); built "3 reports · Insult · @pablo_atiny in #general" from `reasons`, `author` and the room slug (`channels` prop), because the board shows words.
- S25 "Show 7 more before": built "Show 10 earlier" and "Show 10 later" (flow board wording), drawn only with a paging handler (request 2); the item carries no count of remaining messages.
- S25 reporters: "trusted, counts twice" and "Quiz plays" are not in `CmQueueDetail` (request 5); the lines show the reliability the shape has.
- S25 "Revealing is logged": not claimed in the UI; no route logs a reveal (request 2).
- S25 age of an item: "8 min ago" (the board shows "8 min").
- S25 Approve, Dismiss, Escalate from the queue act at once, with the toast line "Approved.", "Dismissed." or "Sent to the owner."; the board has no text for them.
- S25 appeal rows in the list say "@yuna_dive appeals a hide and a mute" (the list has no action rows); the review shows "a hide and a 24 h mute (R2)".
- S25 state 8: for a probation moderator or a decider with too little power the screen says why in plain sentences the board lacks (see `appealRouting`).
- S25 state 9: bulk "Act on both" sends one request per item (the first carries every pick, so the sanction lands once); one Undo covers all of them.
- S26 state 7 "Message hidden.": shown when the decision hid content and no notice id came back; otherwise "Done. The fan got a notice."; the line "The email goes out after the undo window." is added for heavy decisions (the brief names it, the board does not).
- S26 preview: the statement is the whole `buildStatement` output, so it also shows "Your message (visible only to you)" and "Your options"; with no restricting action it says "This decision sends no notice to the fan."
- S26 extra groups: Delete, Restore, Approve, Age concern, Lock, Spoiler, Move, Slow mode, Lockdown, community-wide chips (global staff only) are in the sheet from the catalog of plan 9.4; the board draws only Hide and the eight sanction chips. Their labels are plain words.
- S27 rooms: the board's "Today: 46 messages, 9 posters a day" shows only when `roomThreshold` is given (request 1). The room table has Up and Down buttons next to drag, so reordering works without a pointer. The plain "Create room" form (name only) has no board; its labels are "Room name (32)", "Cancel", "Create".
- S27 welcome tab: the "Pinned post on the overview" picker is not built (pinning a board post is lane C's route); the tab has the welcome line (280) and the tagline (120) from the brief.
- S27 staff tab: "Eligible for staff: yes" is true for a trusted member (the RPC stays the judge: 18+, account age, plays, at most 2 spaces); other members read "not yet" and Appoint is off.
- S27 notices preview uses the board's sample handles as an example line.
- S27 members tab and S28 forbidden state have no board; texts are short plain sentences ("No member matches.", "The log is not open to you.").
- S28 targets: the row shows "Message 88412" or "@handle" (the board's "Message in #general" needs the room, which the audit row lacks); the target does not link to the content yet.
- S28 date filter sends `from`; "System" is filtered in the browser (the route has no null actor filter); older rows load with a button "Show older rows" (the board says on scroll).
- S39 and S40 staff parts: the reported GIF is `ModGifChip` ("GIF: {alt}", "Play", "GIF removed"); the real tile is lane B's. The rule chips of the block sheet start with the board's four (R5, R1, R4, R9) then the rest.

## D (the lane agent)

Requests to lane A (contract), via ORCH:

- **D1. A service-level read of a notice** (`cm_notice_of(p_actor, p_user, p_id)` returning `CmNotice`). `cm_my_notice` runs as the fan, so the route that mails a heavy case cannot build the full statement; it mails a pointer to the notice page (`noticeLinkMail`). With D1 the mail carries the six parts (`noticeMail` exists and is tested).
- **D2. Undo is visible in the audit view.** `CmAuditRow` has no `detail`, so "was this bundle undone?" is a heuristic (an inverse row of the same actor on the same target after the bundle, `bundleUndone` in `server/notify.ts`). Ask: `undone boolean` on the audit row, or an `undone_by_bundle` field.
- **D3. Rows of the GIF blocks for the console.** No RPC returns `cm_gif_blocks` rows with their media (still, alt, creator). `server/admin-gifs.ts` reads the two tables with the service role through a port. Ask: `cm_gif_block_list(p_actor)` returning the active GIF blocks and words with `title`, `still_url`, `created_by` handle, `places_removed`.
- **D4. The notifier of a notice in the queue detail.** `CmQueueDetail` hides `notifier`, so the decision email of the public form (art. 16) cannot be sent when staff resolve a notice. Ask: `notifier_email` (staff view only) on the queue item of `source = notice`, or `cm_report_notifier(p_actor, p_report)`.
- **D5. Daily stats keys** (also in section U1): `cm_stats_daily.actions` keys `removed` (per rule), `mutes`, `space_bans`, `community_bans`, `appeals`, `reversed`, and `median_review_s`, one whole-site row per day, for the transparency block of `/community/rules`.
- **D6. Escalate an appeal** (target_type `appeal` without a report): the fake store refuses it (U2 request 7).
- **D7. One more route in the table.** `GET, POST /api/community/digest/unsubscribe` (one-click unsubscribe of the weekly digest, RFC 8058) exists in lane D's tree and is not in `CM_ROUTES`.

Requests to ORCH:

- **O1. Admin layout nav link "Community"** in `app/(site)/admin/layout.tsx` (not ours), see U3 request 1.
- **O2. The route allowlist and the sitemap row** for `/community/rules` (indexable), see U1.
- **O3. Wire the page that renders `ChatRoom`** (lane C) with `useChatModHooks(space, viewer)` from `components/community/cm/mod/chat-mod-sheets.tsx`: it returns `hooks` for `ChatRoom` and `sheets` to render once.
- **O4. Lane C mounts** `ModSpace` at `/community/{space}/mod/[[...tab]]` (U2 request 1), and reserves the segments `rules`, `report`, `notices`, `apply` (U1).
- **O5. The tests of the two admin lock files were extended** (owner rule: brief D.md S2): kpop admin pages 22 to 23, admin routes 51 to 54, in `admin-lock.static.test.ts` and `admin-lock.refusal.test.ts`. The `sameOrigin(req)` caller list of the static test is untouched: lane D's helper is named `sameSiteOrigin`.

## Round D (after lane A's contract items): what is wired, what is still open

Wired: D1 (the heavy-case email carries the six parts through `cm_notice_of`), D2 (`undone` on the audit row replaces the heuristic), D3 (the GIFs tab and the still read `cm_gif_block_list`), D4 (the art. 16 decision email through `notifier_email`), D5 (the transparency block reads the whole-site rows), D6 (escalate an appeal through `/mod/actions`), D7 (digest unsubscribe in the table), U1 (the reference on the success screen, the application status page, "Who moderates" from `cm_public_staff`), U2 (radius and the logged reveal behind Show 10 earlier and later, `assigned_to.name`, the reporters' tier, `author.plays`), U3 (probation confirm and extend and remind, the two-step column, set access alone, global admin by handle, `plays` and `clean_90d`, `plays90` for the Traffic gate, the groups list of the wizard, `[member]` replaced on the server, the floors of lane C).

Still open:
- **D8 (lane A).** A public notice with no space (the form has none when the URL names no space of the site) cannot be dismissed or escalated: `cm_mod_act` answers `action_invalid` for `report_dismiss` and `escalate` on a space-less report (`!community && !space`). The route now sends `p_space` when the URL is `/community/{slug}/...` of this site, which covers the common case. Ask: allow those two actions on a space-less report for global staff.
- **U3 #7 staff proposals.** No table holds term or link proposals (`cm_filter_terms` and `cm_link_allow` have no status column, `cm_filter_upsert` is global admin or owner). The strip says "No staff proposals waiting." A proposal needs a table `cm_filter_proposals` (kind, term fields, `proposed_by`, `status`) and two RPCs (propose, decide): lane A.
- **U3 #8 rest dismissal.** No field came, so "Not now" on a rest proposal is kept in the owner's browser for 28 days.
- **The stats of the console** (U3 #4: first reply time, quiz loop, report handling, realtime headroom) still read "Not measured yet": the whole-site rows carry only the counts and the median review time.

## Round D8 (lane A's last round): wired

- **D8** space-less public notices: the queue item's sheet target is the report itself with no space (`sheetTargetOf`), the item view offers only Dismiss and Escalate and says global staff close it; a space moderator does not see it; tested through the routes.
- **U3 #7** proposals: `POST /api/community/mod/filters/propose` (space staff, `cm_filter_propose`), `GET` the pending list; the console strip lists `cm_filter_proposals` with Approve and Decline (`cm_filter_decide`, the filter cache is dropped). The "Propose a term or link" form is on the Rules tab of the space settings (moderator and space admin; states sent, already proposed, refused, rate limited).
- **U3 #8** rest dismissal: `cm_rest_dismiss` through the admin route, `rest_dismissed_until` from `cm_admin_spaces`; the browser memory is gone.
- **KPIs**: first reply, D7, quiz loop, report handling and removals come from the `kpi` jsonb of the whole-site rows (`extrasFromRows`, n-weighted medians). Only "Realtime headroom" reads "Not measured yet" (K-12, decision 29).

## S4 security review (security-9833919.md): lane D items

Done: F4 url validation and no free text in any email; F9 `assertNotTeam(userId)` in `server/session.ts`, called by `route-kit.run` for every write route (lanes B and C: call the same function at the top of a write handler that does not run through `run`); F14 the owner still serves webp, jpeg and png only, with nosniff and the media route's sandbox CSP; F17 route-kit refuses a write with no host header; F11 the console's escalation resolve mails the notifier its decision, and the real bug behind it is fixed (resolving an escalation of a URL notice sent the URL as the report id); F5 reads the notifier by report id (`notifierOfReport`).

Waiting for lane A (the code is ready for each, with a safe fallback today):
- **F4, shared limiter.** `cm_rate_take` needs an actor (`cm_rate_buckets.user_id` is a FK to a user), so it cannot count a public caller. Ask: `cm_notice_take(p_ip_hash text, p_window_s int, p_max int) returns { retry_after int }`, service only, on a table keyed by the hash. Until it lands the limiter is the in-memory one behind the `NoticeLimiter` port (`useNoticeLimiter`); switching is one line in `handlers.ts`.
- **F5 and F11, `cm_report_notifier(p_actor, p_report)`** returning `{ email, reference }` (service only; `reference` is the `N-YYMM-NNNN` of the report). `notifierOfReport` calls it first and falls back to the queue item's `notifier_email` only while the RPC does not exist; delete the fallback when A drops `notifier_email`.
- **F13, the new windows** (edits, hearts, join, leave) are not in the train yet (`LIMITS` of `types.ts` has none): when A adds them I mirror them in `limits.ts`, and `contract-compare.test.ts` keeps both equal.

### S4 follow-up: lane A's pieces are wired (nothing waits any more)

- **F4:** the public form's limiter is `cm_notice_take(p_key, 5 an hour)`, keyed by an HMAC of the caller's address and the UTC day with `NET_IP_HASH_SALT` (no new variable, never the raw address). The same key is stored as the report's `ip_hash`. The in-memory limiter is gone.
- **F5 and F11:** one notifier read by report id (`cm_report_notifier`, `notifierOfReport`), no fallback; the console's escalation resolve is proved to mail the notifier by a test.
- **F13:** edit, heart, join and leave windows are in `limits.ts` and compared with `LIMITS` by `contract-compare.test.ts`.
- **F8:** a production build with the fixture GIF provider needs `NET_COMMUNITY_ALLOW_FIXTURE=1`: add it next to `NET_COMMUNITY_GIF_PROVIDER=fixture` in the e2e build command.

### S4 fidelity round (review of 1162143), items 5, 17, 24 to 27 and S30

- **5 and 17:** `MOD_TABS` and `isModTab` moved to `mod/mod-tabs.ts` (a plain module); `pages/mod-page.tsx` (lane C) imports `isModTab` from it, and passes the viewer's handle, read with the public `cm_profile_card`. Both are proved on the build (`e2e/community/mod-tabs.spec.ts`: the four tabs answer 200, the header reads `@handle`).
- **24, for lane B and lane C (no edit of their files):** the report sheet takes a `context` (`@author in #general · time`). In the chat it is filled by `useChatModHooks` from the message row. Ask lane B: pass `authorHandle`, `at` and `channelSlug` in the `onReport` argument of `ChatHooks` (`chat/types.ts`, `chat-room.tsx:206`) so the sheet need not read the row. Ask lane C: pass `context={{ handle, where: 'in {space or post title} · {time}' }}` from `ReportButton` (`people/report-button.tsx`) at its three call sites (post, comment, profile card). Until then the post, comment and card sheets show the redacted bar without the line.
- **27, the rules lead** is now 40 to 60 words. TARGETS.md has no community row: that file is not mine (ORCH).

### Round 2 (check of lane D), item 2: for lane B (no edit of its files)

- **R-D-30, the S20 report line in the chat** (`chat/chat-room.tsx:66`, `:213`, `chat/types.ts:53`). `useChatModHooks` (mine) now takes `space.rooms` (`{ id, slug, name }[]`, optional) and the `onReport` argument may carry `authorName` (optional). Ask: pass `rooms: rooms.map(({ id, slug, name }) => ({ id, slug, name }))` in the space argument of `useChatModHooks(...)`, and `authorName: menu.m.author?.name ?? null` in the `onReport({ messageId, channelId })` call. Until then the room name is read from the room header on screen (correct today, also after a rename) and the bold display name is left out rather than invented.

### Round 3 (check of lane D)

- **R-D-31, a reversed count in `cm_staff_list` rows** (for F0 / lane A, contract). `reversal_rate` is reversed over the appeals against the fan's actions, `appeals_decided` is the appeals the fan decided: two sets, so `round(rate x decided)` (the board's "N of M reversed", and the S30 probation panel's "0 reversed") is exact only when they coincide. Ask: add `appeals_reversed int` (and the matching `appeals_against int`) to each row, so the panel and the table print counts the data holds. Until then the figure is the board's own formula.
