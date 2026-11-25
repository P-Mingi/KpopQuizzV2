# CMA report, step S1 (COMMUNITY-1, lane A): the contract freeze

## Commits

- `ecde088` COMMUNITY-1: the plan with section 17 folded in (17.15)
- `acb4cd1` F0 (asked by lane CMA): the 7 COMMUNITY-1 flags and KLIPY_API_KEY in O1_FLAGS, flags-env.md and the LANES.md ORCH row
- `38ec4ab` COMMUNITY-1 S1 (CMA): CONTRACT.md, closed lists and constants, contract types
- `feba06c` COMMUNITY-1 S1 (CMA): fake store, typed RPC caller, shared contract cases, flags
- `0dce618` COMMUNITY-1 S1 (CMA): report, gaps and request
- a last commit: staff cells of the limits are no cap (comments, reactions, reports, posts), as in lane D's `limits.ts`

## What is built

- `docs/community/PLAN-community.md` (the 13 changes of 17.15, in order, nothing else) and `PLAN-community-GIF.md` (section 17, unchanged).
- `docs/community/CONTRACT.md`: 36 tables, 87 RPCs (69 service, 10 signed-in, 8 public), 95 error codes, 47 route rows, 9 Realtime events,
  13 report reasons, 42 audit actions, the limits, floors, reserved slugs and flairs, the two flow walk-throughs, 23 decisions, flags.
- `apps/quiz/src/lib/community/`: `types.ts` (closed lists, constants, `CmError`), `contract.types.ts` (rows, redacted shapes, `CmRpcMap`,
  `CM_RPC_PARAMS`, `CM_RPC_GRANTS`, `CM_ROUTES`, `CM_TABLES`, Realtime payloads), `fake-store.ts` (every RPC), `server/rpc.ts`
  (typed caller, `cm:<code>` to `CmError`, `errorAnswer`), `contract-cases.ts` (63 cases, one seed, a `CaseDriver`), `flags.ts`.
- Tests: `fake-store.test.ts` (the 63 cases), `fake-store-extra.test.ts`, `contract-doc.test.ts` (the document against the code tables),
  `types.test.ts`, `flags.test.ts`, `server/rpc.test.ts`: 92 tests.
- F0: `O1_FLAGS` (7 flags), `O1_SECRET_NAMES` (`KLIPY_API_KEY`), `flags-env.md` (7 flag rows, 1 secret row), LANES.md ORCH row.

## Against the plan and the boards

All ten corrections are in the contract and each has a case: 1 (`cm_mod_apply` internal), 2 (bundle, one notice, appeals unique per bundle),
3 (`assigned_to`, never the decider, never probation, 7 days), 4 and 5 (onboard payload and `PATCH me/prefs`), 6 (`rules/accept`),
7 (join line in `cm_history`), 8 (a comment reply is one `cm_reply`), 9 and 10 (copy and time, in the walk-through and conventions).
The gaps and choices are in `docs/o1/reports/CMA/GAPS.md` and section 11 of CONTRACT.md. Lane D's S1 files were read from `o1/cmd`:
filter categories and channels align (`HIT_CATEGORIES`, `HIT_CHANNELS`); `limits.ts` staff cells are `null` and so are mine.

## Gates (real output)

```
$ cd apps/quiz && npx tsc --noEmit --incremental false ; echo $?
0
$ npx vitest run src/lib/community
 Test Files  6 passed (6)
      Tests  92 passed (92)
$ npx vitest run src/lib/community src/lib/site/registry.test.ts src/lib/site/contract.test.ts
 Test Files  1 failed | 7 passed (8)
      Tests  1 failed | 227 passed (228)
 FAIL ... contract.test.ts > lanes (LANES.md) > every lane of BACKLOG section 1 and OWNERSHIP.json ...
   "section 1: lanes differ from OWNERSHIP.json (ORCH F0 ... CARDS CMA CMB CMC CMD)"
$ git diff origin/main -- . | grep -nP '[\x{2013}\x{2014}\x{2026}]' | wc -l
0
```

The one failure exists before this lot's F0 commit (checked by restoring the two F0 files and rerunning: the same single failure). It comes
from the setup commit that added CMA to CMD to OWNERSHIP.json. Request filed: `docs/o1/requests/CMA.md`. The flags tests (`the flag table lists exactly O1_FLAGS`,
`the secret table lists exactly O1_SECRET_NAMES`) and the LANES flags assignment pass with the new rows.

## Left (S2, not started)

SQL files C01 to C08, LC01, LC02 with rollbacks and Verify lines, the PGlite driver for `contract-cases.ts`, `tests/*.sql`, the
matrix and limits comparison against lane D's `permissions.ts` and `limits.ts`, the EXPLAIN script. C06 and C07 need ORCH's
`docs/o1/reports/CMA/prod-definitions.md`.


# CMA report, step S2 (the SQL)

## Commits (S2)

`639f78d` harness, driver, README; `2470451` C01 to C03; `7985dae` C04, C05; `0b7dc9f` C06, C07, C08, LC01, LC02; `f3bf83d` o1-dev tests, EXPLAIN script, shared cases on PGlite, mirrors; then this report.

## Files, what each creates, its Verify lines

All under `docs/pending-migrations/community/`, each with a `.rollback.sql`, one `do` block, `lock_timeout`, preconditions, idempotent,
function bodies through `execute`, every UPDATE and DELETE with a WHERE, no temp table, a self-check, the `-- Verify:` lines in its header.

| File | Creates | Verify (expected value) |
|---|---|---|
| `C01-core.sql` | 9 tables (`cm_staff`, `cm_spaces`, `cm_channels`, `cm_members`, `cm_profiles`, `cm_age`, `cm_mod_actions` with its append-only trigger and `cm_bundle_seq`, `cm_sanctions`, `cm_member_notes`), 6 policies, the helpers, the SQL mirrors of the matrix and limits (`cm_min_rank`, `cm_limit_windows`, `cm_limit_num`, `cm_const`), `cm_onboard`, `cm_accept_rules`, `cm_set_prefs`, `cm_join`, `cm_leave`, `cm_viewer_state`, `cm_channel_create`, `cm_channel_update`, `cm_space_update`, `cm_grant_role`, `cm_revoke_role`, `cm_space_create`, `cm_space_set_status`, `cm_staff_set`, `cm_rules_extra_approve`, `cm_list_spaces`, `cm_get_space` | 9 tables with RLS; 0 rows in `cm_spaces`; the append-only trigger = 1; `cm_onboard` privileges f, f, t; 6 policies; `cm_min_rank('ban_permanent')`, `cm_const('chatBody')`, `cm_rank('moderator')` = 3, 1000, 2; 50 or more `cm_` functions |
| `C02-chat.sql` | 8 tables (`cm_messages` with `gif`, `cm_message_edits`, `cm_reactions` + count trigger, `cm_pins`, `cm_reads`, `cm_events`, `cm_event_reminders`, `cm_gif_media`), the policy `cm_receive` on `realtime.messages`, `cm_send`, `cm_edit_message`, `cm_delete_message`, `cm_react`, `cm_pin`, `cm_mark_read`, `cm_history`, `cm_around`, `cm_member_search`, `cm_reactors`, `cm_topic_ok`, `cm_event_upsert`, `cm_event_remind`, `cm_list_events`, `cm_gif_gate`, `cm_gif_media_upsert` | 8 tables with RLS; `cm_receive` = 1 and `live_rooms_receive` = 1; `cm_messages.gif` is jsonb; 3 constraints; 0 policies on `cm_gif_media`; `cm_topic_ok` f, t for anon, authenticated; `authenticated` cannot execute `cm_send`; a `url` key violates `cm_messages_gif_shape` |
| `C03-posts.sql` | 6 tables (`cm_posts` with GIN `tsv`, `cm_post_edits`, `cm_comments` with `gif`, `cm_hearts`, `cm_polls`, `cm_poll_votes`), 13 RPCs | 6 tables with RLS; 1 GIN index; 2 comment constraints; 13 RPCs; `cm_post_create` f for authenticated, `cm_board` t for anon; 0 posts; 4 gif nodes raise `cm:gif_limit` |
| `C04-safety.sql` | 8 tables (`cm_reports`, `cm_appeals`, `cm_blocks`, `cm_filter_terms` with 238 starter rows, `cm_filter_hits`, `cm_link_allow` with the 8 domains, `cm_gif_blocks`, `cm_rate_buckets`), the internal `cm_mod_apply` and `cm_filter_report`, 26 RPCs | 8 tables with RLS; terms per category contact 36, private_life 71, sasaeng 45, self_harm 45, sexual_idol 34, spam 7; 8 base domains; `cm_gif_block` f for authenticated; `cm_mod_apply` f, f; the action check mentions `gif_block`; 4 unique indexes; `places = 3` for a block |
| `C05-growth.sql` | 5 tables (`cm_space_requests`, `cm_mod_applications`, `cm_invites`, `cm_stats_daily` unique nulls not distinct, `cm_digest_sends`), 15 RPCs incl. `cm_daily`, `cm_daily_thread`, `cm_digest_batch`, `cm_request_board` | 5 tables with RLS; 0 requests; `NULLS NOT DISTINCT` index = 1; 15 functions; `cm_daily` f, t; `cm_request_board` t for anon |
| `C06-notifications.sql` | the `creator_notifications_type_check` = live list + the 7 `cm_*` types; `gate_notification_prefs()` = live text + the 4 community mappings | constraint text = the expected list (t); gate source has `WHEN 'cm_mention' THEN 'community'` (t); the gate trigger once |
| `C07-deletion.sql` | `cm_erase_user(uuid)` (internal) and the trigger `cm_profiles_before_delete` on `profiles` (choice: trigger, not an edit of `passport_run_deletion`, see CONTRACT.md decision 25); refuses on a changed md5 of the three deletion functions | trigger = 1; 0 `no action` foreign keys from `cm_*` to profiles or auth.users; `cm_erase_user` f, f; `tests/c07-erase.sql` |
| `launch/LC01-launch-spaces.sql` | the owner row (`mingi`), K-pop Lounge, BTS, Stray Kids, Anime Lounge, Bunnyverse Lounge, all planned and invite-only, their boards and #general, 3 mod rooms | 5 spaces; 5 boards; 5 chats; 3 mod rooms; 1 owner row; 5 planned invite-only |
| `C08-legacy-import.sql` (optional) | copies v12 threads and blogs and their comments with `legacy_ref`; dry-run count in the header | imported = eligible less skipped; 0 non-fan authors; legacy rows unchanged |
| `launch/LC02-founding-badge.sql` (optional) | `founding_member`, `anime_founding_member`, `hub_founding_member` in `badge_definitions` | 3 rows, each on its site |
| `tests/t01..t06*.sql`, `tests/c07-erase.sql` | the SQL cases of plan 11.15 and 17.14, each `begin ... rollback` | `PASS` notice |
| `explain/hot-queries.sql` | EXPLAIN (ANALYZE, BUFFERS) of the six hot queries on a synthetic busy space (20,000 messages, 2,000 posts, 500 comments, 300 reports, 200 votes) | read "Execution Time" under each plan |

README.md of the folder fixes the format, the helper API and the fixed names. C06 and C07 are guarded by the md5 of the production
definitions of `/private/tmp/.../cm-prod-definitions.md`, copied (definitions are code) in `docs/o1/reports/CMA/prod-definitions.md`.

## Tests

`apps/quiz/src/lib/community/sql/`: `harness.ts` (stand-in of the production objects), `driver.ts` (the PGlite `CaseDriver`),
`contract-cases.test.ts` (the 63 shared cases, same list as the fake store), `all-files.test.ts` (C01 to C07 in order, twice,
rollbacks in reverse, grants of every RPC against `CM_RPC_GRANTS`), `mirror.test.ts` (the SQL matrix against `permissions.ts` cell by
cell and the SQL limits against `limits.ts`), `devtests.test.ts` (the o1-dev files and the EXPLAIN script on PGlite), and one test
file per SQL file (`c01` to `c08`, `lc01`, `lc02`). 
Real output (`npx vitest run src/lib/community src/lib/site/registry.test.ts src/lib/site/contract.test.ts`, run alone on the machine):

```
 Test Files  26 passed (26)
      Tests  1261 passed (1261)
$ npx tsc --noEmit --incremental false     -> exit 0, no output
$ git diff origin/main -- . | grep -nP '[\x{2013}\x{2014}\x{2026}]' | wc -l     -> 0
```

Community files only (1125 tests): contract-doc 9, fake-store 63 + 4, flags 5, types 5, rpc 6, lane D's filters 110, permissions 695, limits 8, tiers 8;
SQL: contract-cases 63 (the same 63 cases as the fake store), all-files 6, mirror 6, devtests 8, c01 28, c02 14, c03 20, c04 31, c05 16, c06 5, c07 5, c08 3, lc01 5, lc02 2.
Under a loaded machine two site tests timed out once (they scan the whole `src` tree); alone they pass.

Mirrors: `mirror.test.ts` compares `cm_min_rank` with `MIN_ROLE` and with `permissions.ts` for every staff rank and every mapped action
(37 keys x 5 ranks), and `cm_limit_windows`, `cm_limit_num`, `cm_const` with `limits.ts` (chat, comment and GIF windows per tier, posts, reactions, reports,
mentions, sizes, edit windows, raid guard, moderation and earning constants).

## Decisions of S2 (CONTRACT.md section 11, items 24 and 25)

SQL differences from the fake store, and C07 as a `BEFORE DELETE` trigger on `profiles` with the md5 guards as preconditions.
No contract change was asked by lanes B, C or D during S2.

## What ORCH runs on o1-dev (S3)

In order, each through `scripts/o1/migrate-dev.sh`: `C01` to `C07`, then `tests/t01` to `t06`, `explain/hot-queries.sql` (attach the plans), then
`launch/LC01-launch-spaces.sql`, `tests/c07-erase.sql` (needs LC01), `C08` after its dry run, `LC02`. The `Needs` lines of each header name what must exist.

## Round D and C requests (CMD.md items 1 to 19, CMC.md R-C-1 to R-C-8)

All 27 are done in the contract, the types, the fake store, the SQL (Verify lines, self-checks, rollbacks) and 16 new shared cases (80 in all, on the fake store and on PGlite). Decisions 27 (a to l) of CONTRACT.md section 12 list the choices.

- D1 `cm_notice_of`; D2 `undone`; D3 `cm_gif_block_list`; D4 `notifier_email`; D5 and U1 whole-site daily rows with `removed`, `mutes`, `space_bans`, `community_bans`, `appeals`, `reversed` and `median_review_s` (`cm_stats` now returns `actions` and `median_review_s`); D6 `escalate` on an appeal; D7 the digest unsubscribe route.
- U3: `cm_probation_review` (confirm, extend once, remind), `two_step`, set access alone (already worked: shared case added), `cm_user_by_handle`, `plays` and `clean_90d`, `plays90`. U1: `reference`, `cm_apply_status`, `cm_public_staff`. U2: `p_radius`, `cm_queue_reveal` (new audit action `reveal`), `assigned_to.name`, `reporters[].tier`, `author.plays`.
- C: `series_group_id`, `cm_legacy_post` (C08 now writes `blog:<id>`, was `essay:<id>`), `cm_profile_card`, `recent_writers_10m`, `cm_user_spaces`, the pin route ruling, `cm_my_export` with the `export` bucket, the poll marker and quiz node confirmed.
- New fields are optional in the TypeScript types and always present in an answer, so other lanes' fixtures compile.
- Internal helper `cm_notice_of(bigint)` of C01 renamed `cm_sanction_notice`.
- Not met: `cm_queue` takes 37 ms for a page of 50 at 300 open reports (192.8 ms before; budget 20 ms), see explain-scratch.md.
- Gaps: per-site level and showcase badges (card returns account XP and the 3 newest badges); "or 1 published quiz" of the applicant bar; the 90 day wait after a decline is shown, not enforced; `plays90` uses plays joined to `quizzes.group_id`, not the rulebook 4.1 query (not in this clone).
- Not mine, failing today: `staff.render.test.ts` test 8 counts away days against the real clock ("32 days" becomes 33); the CMD items for the admin layout, the lock counts, proposals, rest dismissal, KPI inputs, `[member]`, groups list and `floors.ts` are other owners'.

## Security review round (docs/o1/reviews/COMMUNITY-1/security-9833919.md), items F1 to F18 and lane D asks

See decisions 32 of CONTRACT.md. F1 hold refused with `edit_held` (422), flag files a report; F2 null actor, column grants on `cm_appeals`, `cm_staff`, `cm_members`; F3 reporter checks and members-only auto-hide; F5 and F11 `cm_report_notifier(p_actor, p_report)` returns `{ email, reference }`, no `notifier_email` in a queue item; `cm_notice_take` for the notice form; F7 edit histories deleted and post edits purged; F8 fixture provider guard in `flags.ts`; F9 C08; F10 and F16; F13 rate windows (`LIMITS.editMessage`, `editPost`, `editComment`, `heart`, `join`, `leave`, stamps in `cm_rate_hits`); F15 provider hosts; F18 measured, no change.
