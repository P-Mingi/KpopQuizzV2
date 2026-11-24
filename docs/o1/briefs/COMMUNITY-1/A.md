# COMMUNITY-1 lane A (CMA): data and contract

Read `docs/o1/briefs/COMMUNITY-1/COMMON.md` first. Worktree `.claude/worktrees/o1-cma`, branch `o1/cma`, agent id `CMA`.

## Your files (no other lane edits them)

`docs/pending-migrations/community/**`, `docs/community/PLAN-community.md`, `docs/community/PLAN-community-GIF.md`,
`docs/community/CONTRACT.md`, `apps/quiz/src/lib/community/contract.types.ts`, `apps/quiz/src/lib/community/fake-store.ts`
(and its tests and the shared contract case list), `apps/quiz/src/lib/community/server/rpc.ts`,
`apps/quiz/src/lib/community/flags.ts`, `apps/quiz/src/lib/community/types.ts`, the flag rows of
`apps/quiz/src/lib/site/registry.ts` (`O1_FLAGS`, commit as `F0`) and `docs/o1/contracts/flags-env.md` (commit as `F0`).
GIF part (17.15): C01 to C04 changes, the `gif` shape, the GIF RPCs and error codes, the `gif_removed` Realtime event in the
contract, the GIF columns, blocks, buckets and the tombstone pass in the fake store, the flag and env rows
(`NET_COMMUNITY_GIFS`, `NET_COMMUNITY_GIF_PROVIDER`, `KLIPY_API_KEY` in the secret names table).

## Step S1 (contract freeze): B and C wait for it, so do it first and well

1. **Commit 1, the plan.** Copy `Claude outputs/community/PLAN-community.md` and `PLAN-community-GIF.md` into
   `docs/community/`. Apply to `PLAN-community.md` the 13 changes of 17.15 "Changes the worker applies to PLAN-community.md",
   in that order, in one commit ("COMMUNITY-1: the plan with section 17 folded in (17.15)"). Keep the GIF file as section 17.
   No other edit to the plan. Do not apply the 10 corrections of the prompt to the plan text: they go in CONTRACT.md.
2. **CONTRACT.md** (`docs/community/CONTRACT.md`), the single source B, C and D build against:
   - every table and column (11.2 + 17.5 + the corrections: `cm_mod_actions.bundle_id`, `cm_appeals.bundle_id` unique,
     `cm_appeals.assigned_to`, `cm_profiles` alert fields if the onboard payload needs them), with checks and indexes;
   - every RPC (11.4, 17.5, corrections 1, 2, 3, 6, 7): exact SQL signature, who may call it (grant), checks in order, effect,
     return shape; `cm_mod_apply` internal; `cm_history` adds the join line of correction 7;
   - the error codes: every `cm:<code>` raised by SQL, mapped to HTTP status and JSON `{ error, retry_after?, until?, rule?,
     reason?, care? }` (11.1 step 7, 17.13);
   - every API route (11.13, 17.4, corrections 5 and 6: `PATCH /api/community/me/prefs`, `POST /api/community/rules/accept`,
     `/api/community/onboard` payload with the two alerts): method, who, request JSON, response JSON, errors, owning lane;
   - Realtime: topics, events `m e d r p s` and `n k`, `gif_removed`, payload shapes (under 4 KB, never an email or age);
   - the limits (6.3 table + GIF caps of 17.3, slow mode values), the floors (13.3), the reserved slugs (3.2), the rules
     version, the 13 report reasons and their priorities (9.3, 9.4), the action list (11.4 + gif_block, gif_unblock);
   - a section that walks the right-hand column of `flow-community.dc.html` (11 steps) and `flow-moderation.dc.html`
     (15 screens) and shows each step's route, RPC, table and broadcast is in the contract. They must match.
3. **Types** `contract.types.ts` (rows, RPC args and results, route request and response bodies, error union, Realtime
   payloads) and `types.ts` if you need shared enums.
4. **Fake store** `fake-store.ts`: an in-memory implementation of every RPC of the contract with the same checks, errors and
   effects (like `apps/quiz/src/lib/live/fake.ts`), so B, C and D can build every screen and route on it. Plus
   `server/rpc.ts`: the typed caller of the RPCs (service-role for writes, user client for reads) that maps `cm:<code>` to the
   error union, with a switch to the fake store for tests and local dev. One shared list of contract cases (a table of
   "call, expected result or error") that runs against the fake store now and against the SQL later.
5. **Flags**: the 7 flags in `O1_FLAGS` (registry, commit as F0) and `docs/o1/contracts/flags-env.md` (commit as F0);
   `lib/community/flags.ts` reading them per site; `contract.test.ts` and the registry tests stay green.
6. Stop and report S1 to ORCH. ORCH reviews and freezes the contract, then B, C and D start. Lane D gives you the filter
   engine signature and `permissions.ts` during S1: reference them, do not write them.

## Step S2 (after the freeze, in parallel with B, C, D)

- SQL files in `docs/pending-migrations/community/`, in order: `C01-core.sql`, `C02-chat.sql`, `C03-posts.sql`,
  `C04-safety.sql`, `C05-growth.sql`, `C06-notifications.sql`, `C07-deletion.sql`, `launch/LC01-launch-spaces.sql`,
  `C08-legacy-import.sql`, `launch/LC02-founding-badge.sql`, each with its `.rollback.sql`. Format of 11.12: header (What,
  Why, Rows, Needs, `-- Verify: <query>   expect <value>` lines, Undo, `o1-transaction: single`), ONE `do $op$ ... end $op$;`
  block starting with `perform set_config('lock_timeout', '5s', true)`, preconditions that raise, function bodies through
  `execute` with their own dollar tags, every UPDATE and DELETE with a WHERE, no temp table, idempotent (a second run changes
  nothing), a self-check at the end that raises if the result differs. Rollbacks refuse while rows exist where the plan says.
  The repo's owner rule: the owner pastes them in the Supabase SQL Editor, so one DO block per file is mandatory.
- C06 and C07 are guarded by the md5 of the production definitions (`creator_notifications_type_check`,
  `gate_notification_prefs()`, the deletion functions of 016 and 017). ORCH reads those definitions from production
  (read only) and gives you the text and md5 in `docs/o1/reports/CMA/prod-definitions.md`: ask ORCH in your report when you
  reach C06; never read production yourself.
- Corrections 1, 2, 3 and 7 in the SQL. The 6.2 matrix mirrored in SQL with a test that compares it to lane D's
  `permissions.ts` cell by cell (11.15). The limits mirrored with a test against lane D's `limits.ts`.
- Tests: PGlite (local, rolled-back) for every file: each runs twice without change, each rollback runs, plus the SQL cases
  of 11.15 and 17.14 (anon and authenticated cannot execute write RPCs; non-member gets nothing from `cm_history`; muted or
  banned refused by `cm_send`; each Team account refused by every write RPC; probation cannot ban; moderator cannot sanction
  a moderator; `cm_mod_actions` refuses UPDATE and DELETE; one report per reporter; auto-hide at 3 and at 1 trusted for
  sasaeng; slow mode `retry_after`; `seq` strictly increasing; `cm_topic_ok` cases; under 15 cannot join; second
  `cm_onboard` raises `age_locked`; rules version enforced; GIF shape, kind, limit, block cases). Also the same cases as
  `docs/pending-migrations/community/tests/*.sql` for o1-dev (ORCH runs them in S3), and the shared contract case list run
  against the SQL.
- EXPLAIN ANALYZE of the 6 hot queries (11.16: `cm_send`, `cm_history`, board lists, `cm_post_comments`, `cm_queue`,
  `cm_request_board`): write the queries and a script; ORCH runs them on o1-dev in S3 and you attach the plans.
- Report S2 to ORCH.
