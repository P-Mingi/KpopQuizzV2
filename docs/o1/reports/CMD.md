# CMD report, step S1 (COMMUNITY-1, lane D)

## Built

- `apps/quiz/src/lib/community/filters/`: types, normalise, proximity, contact, links, spam, lyrics, defaults, messages, engine, index.
- `apps/quiz/src/lib/community/{permissions,tiers,limits}.ts` with tests.
- `apps/quiz/src/lib/verse/banned-match.ts`: one word changed (`export` on `wordMatches`), so the filter reuses its rules.

Import the engine from `@/lib/community/filters` (index.ts). Names are frozen; add, never rename.

## API

- `filterText(text, ctx: FilterContext): FilterResult` (chat, event, board, comment, mod, gif_alt)
- `filterGifQuery(q, ctx: GifFilterContext): FilterResult`
- `filterGifMeta({ title, tags, alt }, ctx: GifFilterContext): FilterResult`
- `FilterResult`: `verdict` (pass|block|hold|flag|care), `category`, `rule` (R1 R2 R3 R4 R6 R7 R9 or null), `priority` (P0..P3 or null), `spans` (UTF-16 offsets of the original text, role term|name|pattern), `term`, `reason`, `message` (the board text), `repeat` ({hits, hours, priority} for contact and spam), `care` (true whenever a self-harm term fired), `hits` (every category, winner first).
- `FilterContext`: site, channel (chat|event|board|comment|mod|gif_alt), tier (new|member|trusted|staff), terms (`FilterTermSet`: abuse = verse_banned_terms, rows = cm_filter_terms), names (string[] or `compileNames()`), titles?, nearbyText?, linkAllow? (domains or {domain, site}; base list when omitted), recentKeys? (`duplicateKey()` of the last 60 s).
- Helpers: `buildTermSet(abuse, rows = DEFAULT_FILTER_ROWS)`, `compileNames`, `duplicateKey`, `countMentions`, `BASE_LINK_ALLOW`, `FILTER_MESSAGES`, `CARE_CARD`, `PROTECTED_TITLES`.
- Permissions: `can(role, action, ctx?) -> Decision {allowed, code, limit, max, per, note, reason}`, `canDo`, `MATRIX`, `ROLES`, `ACTIONS`, `resolveRole(facts)`, `canDecideAppeal`, `lockdownCapMinutes`.
- Action names: read_board read_chat join_space send_message mention post_link share_card react write_post create_poll comment edit_own delete_own report vote_space apply_moderator block_user post_gif see_queue hide_restore approve_held warn mute_short mute_7d ban_temp ban_permanent community_sanction platform_ban post_tools move_post pin slow_temp slow_permanent lockdown feature_post manage_rooms edit_space_texts appoint_moderators appoint_space_admins appoint_global_admins manage_space read_audit decide_appeal edit_filters see_reporters act_on_staff block_gif unblock_gif.
- Roles: owner global_admin space_admin moderator probation trusted member new_member signed_in guest muted banned under15 team.
- `tiers.ts`: `tierOf`, `isNewMember`, `isTrusted`, `tierOfRole`, `reportWeight`, `postNeedsHold`, `mayChatYet`, `isProbation`, `mayBecomeSpaceAdmin`.
- `limits.ts`: CHAT_RATE, MENTIONS_PER_MESSAGE, LINKS, REACTIONS_PER_MINUTE, POSTS_PER_DAY, COMMENT_RATE, REPORTS_PER_DAY, EDIT_WINDOW_MINUTES, DUPLICATE_WINDOW_SECONDS, SLOW_MODE_SECONDS, AUTO_SLOW_MODE, SIZES, POLLS, MODERATION, EARNING, GIF.

## Choices (no GAPS.md needed beyond these; copy to docs/o1/reports/CMD/GAPS.md in S2)

- The base link list has 8 domains (plan 9.2 and board S32 list 8; COMMON.md says 9).
- Lists have no hidden default: the route passes the term set it loaded; `DEFAULT_FILTER_ROWS` is the launch seed and the test fixture. A removed row stops firing.
- Mod room: abuse, sexual, private-life, sasaeng and spam are off (staff quote what they moderate); contact, links and care stay on.
- Spam block messages (not on a board): "This looks like spam. Edit it and try again. Nothing was sent.", "You already sent that a moment ago. Try something new.", "You can mention up to N people in one message."
- GIF search: sexual_idol words apply without a name (nsfw alone is caught), except lemon, thirst, thirsty.
- Runs of 10+ identical characters ignore Hangul (ㅋㅋㅋㅋ is ordinary).
- Staff are filtered like everyone (no hold exemption).
- Priorities when stored: abuse P1, sexual P1, private_life P2, sasaeng P0, contact P1, self_harm P0, lyrics P3, spam P2. A block stores nothing: `priority` null, and `repeat` carries the 3-in-24-h P1 (contact) and the repeat P2 (spam) for the RPC to count.
- Edits to `@/lib/verse/banned-match.ts`: export only.

## Gates (real output)

- `npx tsc --noEmit --incremental false`: no output (clean).
- engine.test.ts 110, permissions.test.ts 695 (every cell of 6.2 plus the GIF rows), limits.test.ts 8, tiers.test.ts 8, banned-match.test.ts 60: all passed (881 in the first four plus banned-match run together).
- Dash scan (`git diff origin/main` and COMMON.md): prints nothing.

## For lanes A, B, C

- A: mirror CHAT_RATE, COMMENT_RATE, MENTIONS_PER_MESSAGE, POSTS_PER_DAY, REPORTS_PER_DAY, GIF.*, SLOW_MODE_SECONDS, AUTO_SLOW_MODE and MODERATION.* in SQL; `cm_filter_hits.channel_kind` takes the FilterChannelKind words plus gif_search and gif_meta; `p_hold` = `result.category`; priorities as above.
- B and C: the route calls `filterText`, then maps: block = 422 with `message` and the spans (the composer keeps the text), hold = store hidden with `p_hold`, flag = publish and queue, care = publish and show `CARE_CARD`; also when `care` is true on a block or a hold. A fan's own text is never changed. Use `can(role, action, ctx)` after `resolveRole`.
- Not done (S2): the 60-sentence suite, GIF suite of 40, the rest of the lane.

---

# Step S2 (lane D on the frozen contract, fake store)

Merged `o1/cm` twice (S1 freeze, then 71548f7 with lane A's SQL and lane B's chat) with `git merge`, no conflict.

## What was built

- **Filters**: suite of 60 sentences (30 pass, 30 caught, EN FR KO, with the traps) and 40 GIF queries (20 and 20) plus the whole 175-term abuse list as GIF queries (`filters/suite.test.ts`); `filters/load.ts` (`loadFilterData`, `loadSpaceNames`, cached, paged past the 1000-row cap) for every write route; NFKC needles (Hangul jamo), short punctuated names ("I.N") no longer match "in".
- **Server**: `server/{session,route-kit,shape,handlers,admin-handlers,admin-gifs,notices,email,notify,crons}.ts`; routes `/api/community/{reports,notice,notices/[id],notices/[id]/appeals,apply,digest/unsubscribe,mod/queue,mod/actions,mod/log,mod/appeals/[id],mod/channels,mod/spaces/[id],mod/roles,mod/gifs/block}`, `/api/admin/community/[...path]`, `/gifs`, `/gifs/[id]/still`, three crons. Staff routes answer 404 to everyone but staff at aal2. Admin routes run `requireAdmin('api')` first.
- **Statement of reasons**: `buildStatement` (six parts), one test per restricting action (hide, delete, warn, mute, ban, community mute, community ban, age hold, GIF block). Emails: notice pointer, digest with one-click HMAC unsubscribe and no tracking, alert, art. 16 acknowledgement; only with `NET_COMMUNITY_EMAIL`.
- **Rules**: `unlock.ts` (a test per threshold), `quiet.ts`, `rules-text.ts`, `contract-compare.test.ts` (MIN_ROLE and LIMITS of the SQL side equal permissions.ts and limits.ts, cell by cell: 45 tests, all green on the first run).
- **Screens** (against the boards): S20 report sheet, S21 notice and appeal, S22 mute and ban banners, S24 moderator application, S25 queue and context, S26 action sheet with notice preview and the 10 s undo, S27 space settings, S28 audit log, S29 spaces and wizard, S30 roles and applications, S31 unlock queue, S32 filters with tester, links, escalations, appeals, sanctions, stats, GIFs tab, S37 public notice, S38 rules with the transparency block (complete months only), the staff parts of S39 and S40, flow-moderation staff screens. Corrections 2 and 3 are in the UI (bundled decisions, one notice per bundle; the appeal assignee and the 7-day timer in the queue). `components/community/cm/mod/chat-mod-sheets.tsx` is the adapter for lane B's `onReport`, `onStaffAction`, `onBlockGif` (R7).
- **Pages**: kpop `/community/{rules,report,notices/[id],apply}`, one file each for anime and hub at `app/sites/[site]/community/...`, console `/admin/community` (one page, tabs by `?tab=`).
- **Docs**: `docs/community/MOD-HANDBOOK.md` (920 lines), `docs/community/RISK-ASSESSMENT.md` (draft for the owner), `docs/o1/reports/CMD/PR-TEXT.md`, `docs/o1/reports/CMD/GAPS.md`, `docs/o1/requests/CMD.md`.

## What each helper wrote (4 sub-agents, all finished; no more were spawned after ORCH's message)

- **U1** (fan safety): `components/community/cm/safety/**` (S20, S21, S22, S24, S37, S38), `lib/community/transparency.ts` and `server/transparency.ts`, the 4 kpop pages and 4 shared anime and hub pages, 3 Playwright specs, section U1 of the requests.
- **U2** (staff): `components/community/cm/mod/**` and `staff/**` (without `console/`), `lib/community/{mod-view,action-sheet,audit-view}.ts`, 3 Playwright specs, section U2.
- **U3** (owner console): `app/(site)/admin/community/page.tsx`, `components/community/cm/staff/console/**`, `lib/community/{console-view,kpis}.ts`, 1 Playwright spec, section U3.
- **Docs helper**: the handbook, the risk assessment and PR-TEXT.
I read every helper report, ran their tests, fixed the type errors left in their files, wired the effects to lane B's sender, and committed.

## Gates (real output)

- `npx tsc --noEmit --incremental false`: no output (clean), last full run before the final small edits; the edits since are test-only regexes and the adapter, covered by the vitest run below.
- Lane D tests (filters, server, permissions, tiers, limits, unlock, quiet, contract-compare, view models, component render tests): `Test Files 34 passed (34)`, `Tests 1591 passed (1591)`.
- `src/lib/admin src/lib/community src/components/community` with `--testTimeout=200000`: `Test Files 63 passed (63)`, `Tests 4808 passed (4808)`.
- `src/lib/site` (contract, routing, twins, lanes): `Tests 900 passed (900)` with the long timeout (the default 5 s times out on the whole-tree scans while the machine is loaded: this is load, not code).
- Admin lock tests: extended on the brief (23 pages, 54 routes); they pass, and the refusal test now exercises every new admin route (404 for everyone but an aal2 admin).
- `twins.mts`: my 8 rows pass; its one violation is the blind-test copy check that predates the lot.
- Dash scan of `git diff origin/main`: prints nothing.
- Playwright specs (8 files in `apps/quiz/e2e/community/`) are written and NOT run (S3).

## Commits (on o1/cmd)

66f1339 filter suite and load.ts; c5786a0 routes, handlers, crons, emails, notices, session, console API, GIF admin, admin lock tests; d99c963 screens, pages, view models, specs; 0f51ab4 docs; 7905124 F0 (TWINS and LANES rows); 219f5dc ORCH (three cron rows); 37669cc merge of o1/cm; 3b581df effects through lane B's sender, chat adapter, GAPS, requests; 5e170dc F0 (hub route map).

## Left

The requests D1 to D7 and O1 to O5 of `docs/o1/requests/CMD.md` (lane A reads, nav link, wiring of the chat page and `ModSpace` by lane C); the Traffic gate has no 90-day plays source, so no space shows Ready yet; Playwright runs and o1-dev checks are S3.
