# Community SQL (COMMUNITY-1, owner-run)

Files, in this order, each with a `.rollback.sql` next to it. The owner pastes one file at a time in the Supabase SQL Editor.

| Order | File | Creates |
|---|---|---|
| 1 | `C01-core.sql` | staff, spaces, channels, members, profiles, age, audit log, sanctions, member notes; the helper functions; onboarding, join, roles, space administration, viewer state |
| 2 | `C02-chat.sql` | messages and their satellites, events; chat RPCs; `cm_topic_ok` and the Realtime policy; `cm_gif_media` and the chat side of GIFs |
| 3 | `C03-posts.sql` | posts, comments, hearts, polls; their RPCs and reads |
| 4 | `C04-safety.sql` | reports, appeals, blocks, filters, link allowlist, GIF blocks and buckets; moderation, appeals, notices, audit reads |
| 5 | `C05-growth.sql` | requests, applications, invites, stats, digest; votes, applications, invites, console reads, cron |
| 6 | `C06-notifications.sql` | the notification types and the preference gate (md5 guarded) |
| 7 | `C06v-validate.sql` | validates the notification check C06 added NOT VALID (its own paste: reads and writes keep going during the scan) |
| 8 | `C07-deletion.sql` | the account deletion path (md5 guarded) |
| 9 | `AM01-automod.sql` | AUTOMOD-1: the rule modes and the decision journal (`cm_automod_rules`, `cm_automod_settings`, `cm_automod_decisions`, `cm_legacy_screen`), `cm_filter_terms.mode`, the four new filter categories (NOT VALID), the service-only functions (`cm_automod_is_night`, `_log`, `_escalate`, `_purge`, `_rule_set`, `_overview`), and the new bodies of `cm_filter_report`, `cm_c03_filter_row`, `cm_filter_propose` and `cm_report` |
| 10 | `AM01v-validate.sql` | validates the four category checks AM01 added NOT VALID (its own paste, like C06v) |
| 11 | `AM02-terms.sql` | the term lists in `cm_filter_terms`, GENERATED from `DEFAULT_FILTER_ROWS` (regenerate with `AM02_WRITE=1`, see its header) |
| 12 | `launch/LC01-launch-spaces.sql` | the launch spaces and the owner row |
| 13 | `C08-legacy-import.sql` | optional: v12 threads and blogs into posts. Needs AM01: a text with no screen verdict in `cm_legacy_screen` is not imported; a block is skipped; a hold or flag is imported held with a queue row |
| 14 | `launch/LC02-founding-badge.sql` | optional: the Founding member badge |

`QC-quiz-corrections-schema.sql` (optional: the quiz corrections table and its notification type) runs ONLY AFTER C06, never before it (before C06 it raises an exception that says so and writes nothing, CM-1b CMB6): it widens the notification type list C06 already widened, and the preference gate it rewrites is the one C06 left. It sits outside the numbered order above; paste it once C06 is applied, then paste `C06v-validate.sql` again (QC adds the check NOT VALID again).

Rollbacks of the notification check (CM-1b CMB7): `C06-notifications.rollback.sql` and `QC-quiz-corrections-schema.rollback.sql` put the restored check back NOT VALID and stop. Right after either one, paste `C06v-validate.sql` as a separate paste (it validates whatever `creator_notifications_type_check` is then); the scan never runs inside the rollback transaction. Order of a full rollback: `QC-quiz-corrections-schema.rollback.sql` first when QC was applied, then `C06v-validate.sql`, then `C06-notifications.rollback.sql`, then `C06v-validate.sql` again.

`tests/*.sql` run on o1-dev only (`scripts/o1/migrate-dev.sh`): each is `begin; ... rollback;`, a failed assertion raises.
`explain/hot-queries.sql` is the EXPLAIN ANALYZE script of the six hot queries.

## Format of every file (plan 11.12)

Header comment: What, Why, Rows, Needs, `-- Verify: <query>   expect <value>` lines, Undo, `-- o1-transaction: single`.
Then ONE `do $cmNN$ ... end $cmNN$;` block (NN = the file number). First statement
`perform set_config('lock_timeout', '5s', true);`. Then preconditions that `raise exception` (tables and functions it needs,
md5 guards). Then the work, idempotent (a second run changes nothing): `if to_regclass(..) is null then create table ..`,
`create index if not exists`, `create or replace function`, constraints added only when absent. Every function body goes through
`execute $f$ create or replace function ... as $$ ... $$; $f$;` (own dollar tags, never `$cmNN$`). Every UPDATE and DELETE has a
WHERE. No temp table. The last statements are the grants (`perform public.cm_grant_fn(name, who)`) and a self-check that raises
if the result differs from what the file promises.

Rollbacks refuse while rows exist where the plan says (a table with data is never dropped silently).

## Function conventions (the SQL port of `fake-store.ts`)

The fake store is the oracle: same checks in the same order, same errors, same result JSON (the types of
`apps/quiz/src/lib/community/contract.types.ts`). A function:

- is named and parameterised exactly as `CM_RPC_PARAMS` (required parameters first, defaulted ones last), `language plpgsql`,
  `security definer`, `set search_path = public`, returns `jsonb` (`cm_topic_ok` returns `boolean`);
- raises errors only through `public.cm_raise(code, detail)`;
- read RPCs use `auth.uid()` as the viewer; write RPCs take `p_actor`;
- never calls `now()` more than the statement needs; times are `timestamptz`, JSON gives ISO strings with `to_char(t at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')` (helper `public.cm_iso(timestamptz)`);
- ids in JSON are numbers.

### Helpers every file may call (defined in C01 unless said otherwise; internal, granted to nobody)

| Helper | Meaning |
|---|---|
| `cm_raise(p_code text, p_detail jsonb default null)` | `raise exception 'cm:<code>' using detail = p_detail::text, errcode = 'P0001'` |
| `cm_iso(t timestamptz) returns text` | ISO 8601 UTC with milliseconds, null for null |
| `cm_pre(p_actor uuid) returns void` | the preamble: `unauthorized`, `team_account` (`is_editorial`), `platform_banned` |
| `cm_rank(p_role text) returns int` | member 0, probation 1, moderator 2, space_admin 3, global_admin 4, owner 5, null -1 |
| `cm_global_role(p_uid uuid) returns text` | `owner`, `global_admin` or null (from `cm_staff`) |
| `cm_role_in(p_space bigint, p_uid uuid) returns text` | the staff or member role in a space (global staff win), null when neither |
| `cm_is_staff_of_site(p_site text, p_uid uuid) returns boolean` | global staff, or an active moderator or space admin of a space of the site |
| `cm_tier(p_space bigint, p_uid uuid) returns text` | `staff`, `new`, `trusted`, `member` |
| `cm_active_sanction(p_uid uuid, p_space bigint) returns bigint` | id of the strongest active sanction (community ban, space ban, community mute, space mute, age hold) or null |
| `cm_assert_not_restricted(p_uid uuid, p_space bigint, p_allow_mute boolean default false) returns void` | raises `community_banned`, `space_banned`, `muted` with `until`, `rule`, `notice` |
| `cm_notice_of(p_sanction bigint) returns bigint` | the bundle id of the sanction's action |
| `cm_can_read_channel(p_channel bigint, p_uid uuid) returns boolean` | the read rule of `fake-store.ts canRead` |
| `cm_blocked(p_blocker uuid, p_other uuid) returns boolean` | `blocker` has a `block` row for `other` |
| `cm_muted_or_blocked(p_blocker uuid, p_other uuid) returns boolean` | any row |
| `cm_author(p_uid uuid, p_space bigint) returns jsonb` | `CmAuthor` (id, handle, name, avatar, flair) or null |
| `cm_window_retry(p_times timestamptz[], p_windows jsonb) returns int` | seconds to wait, 0 when free; `p_windows` = `[{"seconds":..,"max":..}]`, the algorithm of `windowCheck` |
| `cm_limit_windows(p_kind text, p_tier text) returns jsonb` | the LIMITS windows (kind `chat`, `comment`, `gif`) |
| `cm_notify(p_to uuid, p_type text, p_site text, p_group_key text, p_actor uuid, p_ref text, p_payload jsonb, p_community boolean default false, p_space bigint default null) returns boolean` | the `notify` of the fake store: writes or coalesces a `creator_notifications` row; true when a ping must be sent |
| `cm_audit_write(...) returns bigint` | one `cm_mod_actions` row (parameters in C01) |
| `cm_fx_add(p_fx jsonb, p_key text, p_item jsonb) returns jsonb` | appends to `effects.<key>` |
| `cm_min_rank(p_key text) returns int` | the rank needed for a key of `MIN_ROLE` in `types.ts` (`hide`, `mute_short`, `mute_long`, `ban_timed`, `ban_permanent`, `pin`, `feature`, ...): the SQL mirror of the 6.2 matrix, compared with `permissions.ts` cell by cell |
| `cm_limit_num(p_kind text, p_tier text) returns int` | `postsPerDay`, `reactionsPerMinute`, `reportsPerDay`, `mentions` per tier, null = no cap |
| `cm_const(p_name text) returns int` | a number of `SIZES` or `LIMITS` in `types.ts` by key (`chatBody`, `editWindowChat`, `duplicateWindow`, `accountAgeChat`, `newMemberHours`, ...): the SQL mirror of `limits.ts` |
| `cm_grant_fn(p_name text, p_who text)` | revokes execute from public, anon, authenticated on every overload of `p_name`, then grants to `service_role` (`service`), `authenticated` (`authenticated`) or `anon, authenticated` (`public`) |
| `cm_filter_report(...)` | defined in C04: a queue row for a hold or a flag; called by C02 and C03 at run time (plpgsql binds late) |
| `cm_mod_apply(...)` | defined in C04, internal, the effect of one action (correction 1) |

Time: nothing in these files reads a test clock. The PGlite driver moves time by shifting every timestamptz column back.

## Tests

`apps/quiz/src/lib/community/sql/` holds `harness.ts` (the stand-in of the production objects and the file runner),
`driver.ts` (the `CaseDriver` over PGlite: it runs the 63 shared cases of `contract-cases.ts` against these files) and the
`*.test.ts` files (each file twice, each rollback, the SQL cases of plan 11.15 and 17.14, the matrix and limits mirrors).

## Fixed names

- The bundle sequence is `public.cm_bundle_seq` (one `nextval` per decision; the notice id is the bundle id).
- Every foreign key to `public.profiles` or `auth.users` is `on delete cascade` or `on delete set null`, never `no action`
  (`admin_delete_account` refuses an unhandled one). `cm_mod_actions` keeps plain `uuid` columns with no foreign key (the audit
  log is append-only: a `set null` would be an UPDATE the trigger refuses), the same for `cm_reports.target_author`.
- Two files never edit the same function: a function lives in the file that creates its table or that the contract names. The one deliberate
  exception is AM01, which replaces four bodies (`cm_filter_report`, `cm_c03_filter_row`, `cm_filter_propose`, `cm_report`) on purpose; its rollback
  restores the C04 and C03 bodies byte for byte, and the C04 and C05 rollbacks refuse while AM01 is applied.
- Rollback order for AUTOMOD-1: `AM02`, then `AM01v` (a no-op), then `AM01`, then C04 and C05. `AM01` refuses while AM02 is applied, while a term has a
  mode other than `on`, while the journal or `cm_legacy_screen` holds rows, or while a row of a new category exists.
- A PL/pgSQL body is checked only when it runs, so C02 may call a function that C04 creates.
- The statement `perform public.cm_grant_fn('cm_send', 'service')` closes each file for every function it defines.
