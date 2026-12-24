# COMMUNITY-1 contract: tables, RPCs, errors, routes, Realtime, limits, flags

Version 1, 2026-11-24. Lane A (CMA), step S1, for ORCH to review and freeze. Source of truth for lanes B, C and D, with the code
that proves it: `apps/quiz/src/lib/community/{types,contract.types,fake-store,contract-cases,flags}.ts` and `server/rpc.ts`.
When this file and the plan disagree, the corrections of `docs/o1/briefs/COMMUNITY-1/COMMON.md` and the decisions of section 11
win over the plan text; the plan wins for rules, data and security everywhere else.

How to read it:

- Section 1 lists the closed lists. Section 2 lists every table. Section 3 says who may read and execute what.
- Section 4 is the RPC reference: 115 functions, each with its exact SQL signature, grant, checks in the order they run, effect
  and return shape. Section 5 maps every `cm:<code>` to an HTTP status and a JSON body. Section 6 lists every route.
- Section 7 is Realtime, section 8 notifications, section 9 the constants (limits, floors, slugs, reasons, actions).
- Section 10 walks the two flow boards step by step. Section 11 lists what this contract decided where the plan and the ten
  corrections were silent (ORCH: please read it). Section 12 is flags and env. Section 13 is the shared case list.
- `contract.types.ts` is the same contract as types: `CmRpcMap` (argument names are the SQL parameter names), the rows, the
  redacted shapes, the route bodies, the Realtime payloads. `CM_RPC_PARAMS`, `CM_RPC_GRANTS`, `CM_ERRORS` and `CM_ROUTES` are
  runtime tables; `contract-doc.test.ts` compares each of them with this file, so the code and the text cannot drift.

Conventions: ids are `bigint` (`number` in JSON), users `uuid`, times `timestamptz` (ISO 8601 UTC in JSON; the UI shows the
reader's local time, a notice or an email adds the UTC line: correction 10). Write RPCs take `p_actor` (the verified user id
from the route) and run as the service role. Read RPCs have no actor: they use `auth.uid()`. Every write RPC starts with the
same preamble: the actor exists (`unauthorized`), is not a Team account (`team_account`), and `profiles.banned_at` is null
(`platform_banned`). An error is raised as `raise exception 'cm:<code>' using detail = '<json of the extra fields>'`.

## 1. Closed lists

| List | Values |
|---|---|
| sites | `kpop`, `anime`, `hub` |
| space kind | `fandom`, `lounge` |
| space status | `planned`, `open`, `resting`, `closed` |
| space access | `invite`, `open` |
| channel kind | `board`, `chat`, `event`, `mod` |
| channel status | `open`, `locked`, `archived` |
| read role / min write role | `public`, `member`, `staff` / `member`, `trusted`, `moderator` |
| slow mode seconds | `0`, `5`, `10`, `30`, `60`, `300`, `900` |
| member role (`cm_members.role`) | `member`, `moderator`, `space_admin` |
| global role (`cm_staff.role`) | `owner`, `global_admin` |
| staff rank, low to high | `member` 0, `probation` 1, `moderator` 2, `space_admin` 3, `global_admin` 4, `owner` 5 |
| tier | `new`, `member`, `trusted`, `staff` (every staff rank, probation included) |
| age band | `u13`, `13_14`, `15_17`, `18p` |
| message kind | `text`, `quiz_card`, `result_card`, `system`, `sticker` |
| content status | `visible`, `held`, `hidden`, `deleted` |
| reactions | `love`, `haha`, `shook`, `crying`, `fire`, `cheer` |
| hit categories | `abuse`, `sexual_idol`, `private_life`, `sasaeng`, `contact`, `self_harm`, `lyrics`, `spam`, `grooming`, `doxxing`, `scam`, `rumour`, `link`, `gif_term` |
| hit channels | `chat`, `event`, `board`, `comment`, `mod`, `gif_alt`, `gif_search`, `gif_meta` |
| notification types | `cm_mention`, `cm_reply`, `cm_comment`, `cm_space`, `cm_role`, `cm_mod`, `cm_appeal` |
| rule codes | `R1` to `R10`, `S1` to `S3`, `LAW` |
| rules version | `1` (`RULES_VERSION`) |
| GIF providers | `klipy`, `fixture` |

A tier is computed, never stored: `staff` for any staff rank in the space; `new` for the first 72 hours after onboarding and
until 5 visible messages or comments in that space (`cm_members.visible_messages` counts both); `trusted` when
`cm_members.trusted_at` is set and no sanction is active (set by `cm_daily`); else `member`.

## 2. Tables

Every table has RLS on and surrogate `bigint generated always as identity` keys (never a composite primary key: the PGRST201
lesson). Author columns reference `profiles(id) on delete set null`; per-person tables cascade. New columns and tables compared
with plan 11.2 are marked **new** (their reason is in section 11).

### Core

| Table | Columns | Constraints and indexes |
|---|---|---|
| `cm_staff` | `id`, `user_id` FK profiles cascade, `role` (owner, global_admin), `granted_by`, `granted_at`, `note` | unique (user_id); unique partial (role) where role = 'owner' |
| `cm_spaces` | `id`, `site_id`, `kind`, `group_id int` FK groups (null only for the hub Lounge), `slug`, `name` (60), `fandom_name` (40), `tagline` (120), `welcome` (280), `color`, `text_color`, `status` (default planned), `access` (default invite), `rules_extra jsonb` (max 3), `rules_extra_pending jsonb`, `settings jsonb` ({join_notices, default_tab}), `member_count`, `last_activity_at`, `opened_at`, `rested_at`, `created_by`, `created_at`, `updated_at` | unique (site_id, slug); unique partial (group_id) where kind = 'fandom'; slug `^[a-z0-9-]{2,60}$`, a Lounge slug is exactly `lounge`, a fandom slug is never a reserved word; index (site_id, status) |
| `cm_channels` | `id`, `space_id` FK cascade, `kind`, `slug` (`^[a-z0-9-]{2,32}$`), `name` (32), `topic` (160), `sort`, `status`, `read_role`, `min_write_role`, `slow_mode_s`, `slow_temp_s`, `slow_temp_until`, **new** `slow_temp_new_only bool` (raid guard), **new** `locked_until timestamptz` (lockdown, expires lazily), `spoiler_room`, `starts_at`, `ends_at` (event: both set, at most 7 days apart), `last_seq bigint default 0`, `last_message_at`, `created_by`, `created_at`, `updated_at` | unique (space_id, slug); unique partial (space_id) where kind = 'board'; index (space_id, sort) |
| `cm_members` | `id`, `space_id` FK cascade, `user_id` FK cascade, `role`, `probation_until`, `status` (active, left), `trusted_at`, `notif` (mentions, none), **new** `joined_via` (join, invite, owner, import), `joined_at`, `left_at`, `last_seen_at`, `last_staff_action_at`, `visible_messages` (messages and comments), `visible_posts`, `active_days` | unique (space_id, user_id); index (user_id, status); partial (space_id, role) where role <> 'member'; (space_id, status, joined_at desc) |
| `cm_profiles` | `user_id` PK FK profiles cascade, `rules_version`, `rules_accepted_at`, `age_band`, `onboarded_at`, `digest_weekly bool default false`, **new** `bell_mentions bool default true` (correction 5), `gif_autoplay bool not null default true` (17.5), **new** `reports_paused_until`, `created_at`, `updated_at` | |
| `cm_age` | `user_id` PK FK profiles cascade, `birth_ym date` (first of month, 1900-01-01 to this month), `declared_at`, `source` (self, support), `corrected_by`, `corrected_at` | private: RLS on, no policy |
| `cm_mod_actions` | `id`, `at`, `site_id`, `space_id`, `actor_id` (null = automated), `actor_role` (owner, global_admin, space_admin, moderator, probation, system), `action` (the 42 of section 9), `target_type` (message, post, comment, member, channel, space, gif, report, appeal, filter, link), `target_id text`, `target_user uuid`, `rule` (R1 to R10, S1 to S3, LAW), `reason` (500), `automated`, `duration interval`, `report_id`, `appeal_id`, **new (correction 2)** `bundle_id bigint not null` (from a sequence: one decision, several rows, one notice, the notice id), `detail jsonb` (ids only, no personal data), `notice_sent_at` | (space_id, at desc); (target_user, at desc); (actor_id, at desc); (bundle_id); trigger: UPDATE and DELETE raise unless `current_setting('cm.purge', true) = 'on'` |
| `cm_sanctions` | `id`, `site_id`, `scope` (space, community), `space_id` (required for space scope), `user_id` FK cascade, `kind` (mute, ban, age_hold), `starts_at`, `ends_at` (null = permanent), `action_id` FK cm_mod_actions, `lifted_at`, `lifted_by`, `lift_action_id` | partial (user_id) where lifted_at is null; partial (space_id, kind) where lifted_at is null |
| **new** `cm_member_notes` | `id`, `space_id` FK cascade, `user_id` FK cascade, `author_id`, `body` (500), `created_at` | (space_id, user_id); plan 6.5 names "notes" without a table |

### Chat

| Table | Columns | Constraints and indexes |
|---|---|---|
| `cm_messages` | `id`, `channel_id` FK cascade, `space_id`, `site_id`, `seq bigint`, `author_id` FK set null, `kind`, `body` (1000, null once wiped), `entities jsonb` ({mentions, spoilers, links}), `embed jsonb` (quiz_card: {kind: 'quiz', site, quiz_id}; result_card: {kind: 'result', site, play_id, quiz_id, score, total}; sticker: {kind: 'sticker', id}, no text and no GIF), `gif jsonb` (17.5), `reply_to_id` FK self set null, `client_nonce uuid`, `status`, `moderation jsonb` ({action_id, rule, automated, bundle_id}), `reaction_counts jsonb default '{}'`, `edited_at`, `created_at`, `legal_hold`, **new** `wipe_at` (hidden by staff: the text is wiped then, 6 months) | unique (channel_id, seq); unique (author_id, client_nonce); (channel_id, seq desc); (author_id, created_at desc); (space_id, created_at desc); partial (space_id, created_at) where status = 'held'; partial (author_id, created_at desc) where gif is not null; constraints `cm_messages_gif_shape`, `cm_messages_gif_kind` (`gif is null or kind = 'text'`), `cm_messages_has_content` |
| `cm_message_edits` | `id`, `message_id` FK cascade, `old_body`, `edited_at` | (message_id) |
| `cm_reactions` | `id`, `message_id` FK cascade, `user_id` FK cascade, `reaction`, `created_at` | unique (message_id, user_id, reaction); (message_id); **new** (user_id, created_at desc) for the per-minute cap; trigger keeps `reaction_counts` |
| `cm_pins` | `id`, `channel_id` FK cascade, `message_id` FK cascade, `pinned_by`, `pinned_at` | unique (message_id); max 5 per channel in the RPC |
| `cm_reads` | `id`, `user_id` FK cascade, `channel_id` FK cascade, `last_read_seq`, `updated_at` | unique (user_id, channel_id) |
| `cm_events` | `id`, `space_id` FK cascade, `channel_id`, `kind`, `title` (80), `body` (500), `starts_at`, `ends_at`, `live_room_code`, `status`, `created_by`, `created_at`, **new** `cancelled_by` (FK profiles, set null), `cancel_note` (140) | (space_id, starts_at) |
| `cm_event_reminders` | `id`, `event_id` FK cascade, `user_id` FK cascade, `created_at` | unique (event_id, user_id) |

`cm_messages.gif` is null, or `{p, id, w, h, alt?, spoiler?}` with `p in (klipy, fixture)`, `id ~ '^[A-Za-z0-9_-]{1,64}$'`, `w` and `h` integers 16 to 4000, `alt` at most 100, `spoiler` boolean, no other key; or the tombstone `{removed: true, p, id}`. `cm_messages_has_content`: `status in ('deleted','hidden') or kind <> 'text' or body is not null or gif is not null`.

### Posts

| Table | Columns | Constraints and indexes |
|---|---|---|
| `cm_posts` | `id`, `space_id`, `channel_id` (the board), `site_id`, `author_id` FK set null, `author_kind` (fan, system), `title` (8 to 120 unless a tombstone), `slug` (`^[a-z0-9-]{1,80}$`), `body jsonb` (restricted TipTap doc), `body_text`, `word_count` (GIF blocks count 0), `summary` (600), `flair`, `cover jsonb` ({kind: library, photo_id} or {kind: generated}), `spoiler_arc_ord`, `status`, `locked_at`, `pinned_at`, `featured_at`, `featured_by`, `search_opt_in`, `indexable`, `heart_count`, `comment_count`, `hot_score`, `last_activity_at`, `edited_at`, `created_at`, `updated_at`, `legacy_ref`, `legal_hold`, **new** `moderation jsonb`, `tsv tsvector` (generated, title A, body_text B, `simple`) | (space_id, status, created_at desc); partial (space_id, hot_score desc) where status = 'visible'; (author_id, created_at desc); partial (site_id, featured_at desc) where indexable; GIN (tsv); unique (legacy_ref) |
| `cm_post_edits` | `id`, `post_id` FK cascade, `old_title`, `old_body`, `edited_at` | (post_id) |
| `cm_comments` | `id`, `post_id` FK cascade, `space_id`, `site_id`, `author_id` FK set null, `parent_id` FK self, `depth` (0 to 2), `reply_to_user`, `body` (2000), `entities`, `gif jsonb`, `status`, `heart_count`, `created_at`, `edited_at`, `legal_hold`, **new** `moderation jsonb` | (post_id, created_at); (parent_id); (author_id, created_at desc); constraints `cm_comments_gif_shape`, `cm_comments_has_content` |
| `cm_hearts` | `id`, `target_type` (post, comment), `target_id`, `user_id` FK cascade, `created_at` | unique (target_type, target_id, user_id); trigger keeps counts |
| `cm_polls` | `id`, `post_id` FK cascade, `options jsonb` ([{id, label}], 2 to 6, label 80), `closes_at`, `created_at` | unique (post_id) |
| `cm_poll_votes` | `id`, `poll_id` FK cascade, `user_id` FK cascade, `option_id`, `created_at` | unique (poll_id, user_id) |

The post doc: a GIF is a top-level node `gif` with `attrs {p, id, w, h, alt, spoiler}` exactly (a tombstone: `attrs {removed: true, p, id}`), at most 3 per document (`cm:gif_limit`), never inside a list, quote or spoiler block.

### Safety

| Table | Columns | Constraints and indexes |
|---|---|---|
| `cm_reports` | `id`, `site_id`, `space_id`, `target_type` (message, post, comment, member, space, **new** url), `target_id text`, `target_author`, `snapshot jsonb` (the content at report time; a GIF is the object, never a URL), `reporter_id` FK set null, `notifier jsonb` ({name?, email?, explanation, good_faith}), `reason` (13), `details` (500), `priority` (0 to 3), `status` (open, actioned, dismissed, escalated), `is_notice`, **new** `source` (fan, notice, filter), **new** `filter_category`, `ip_hash`, **new (correction 3 family)** `assigned_to` ("is looking at this"), `resolved_by`, `resolved_at`, `action_id`, `legal_hold`, `created_at` | unique (target_type, target_id, reporter_id) where reporter_id is not null; (site_id, status, priority, created_at); (space_id, status, priority, created_at); (target_type, target_id) |
| `cm_appeals` | `id`, **new (correction 2)** `bundle_id` not null, `action_id` FK (the first restricting row of the bundle), `user_id` FK cascade, `body` (1000), `status` (open, upheld, reversed), **new (correction 3)** `assigned_to`, **new** `due_at` (created + 7 days), `decided_by`, `decided_at`, `decision_note` (500), `created_at` | **unique (bundle_id, user_id)** (not on the action); (status, created_at); (assigned_to, status) |
| `cm_blocks` | `id`, `user_id` FK cascade, `other_id` FK cascade, `kind` (mute, block), `created_at` | unique (user_id, other_id); check user_id <> other_id |
| `cm_filter_terms` | `id`, `term`, `lang`, `category` (abuse, sexual_idol, private_life, sasaeng, contact, self_harm, lyrics, spam, and since AM01 grooming, doxxing, scam, rumour), `action` (block, hold, flag, care), `near_name`, `note`, `created_by`, `created_at` | unique (term, category); seeded with the owner-reviewed starter lists |
| `cm_filter_hits` | `id`, `user_id`, `category` (`abuse`, `sexual_idol`, `private_life`, `sasaeng`, `contact`, `self_harm`, `lyrics`, `spam`, `link`, `gif_term`, and since AM01 `grooming`, `doxxing`, `scam`, `rumour`), `channel_kind` (`chat`, `event`, `board`, `comment`, `mod`, `gif_alt`, `gif_search`, `gif_meta`), `at` | (user_id, at desc); purged after 30 days; never any text |
| `cm_link_allow` | `id`, `domain` (`^[a-z0-9.-]+$`), `site_id` (null = every site), `note`, `added_by`, `added_at` | unique (domain, site_id) |
| `cm_gif_media` | `id`, `provider`, `gif_id` (`^[A-Za-z0-9_-]{1,64}$`), `title` (200), `tags text[]` (20), `rating`, `w`, `h`, `thumb_url`, `thumb_loop_url`, `still_url`, `loop_url`, `webm_url` (https, host in the provider list, not an IP literal), `resolved_at`, `sent_count`, `last_sent_at`, `blocked`, `gone_at` | unique (provider, gif_id); (resolved_at) where sent_count = 0 |
| `cm_gif_blocks` | `id`, `kind` (gif, term), `provider`, `gif_id`, `term` (normalised, 50), `rule`, `reason` (500), `places_removed`, `action_id`, `created_by`, `created_at`, `lifted_at`, `lifted_by` | unique (provider, gif_id) where kind = 'gif' and lifted_at is null; unique (term) where kind = 'term' and lifted_at is null |
| **new** `cm_stickers` | `id` (text, the closed list of 16), `name`, `alt`, `sort`, `rule` (null for the 8 free ones), `threshold`, `label`, `active`, `created_at` | primary key (id); RLS on, no policy, no grant to the browser roles (CM-ST01) |
| **new** `cm_sticker_unlocks` | `user_id` FK cascade, `sticker_id` FK restrict, `unlocked_at`, `seen_at` | primary key (user_id, sticker_id); (sticker_id); RLS on, no policy, no grant to the browser roles; an unlock is never taken back (CM-ST01) |
| `cm_rate_buckets` | `id`, `user_id` FK cascade, `bucket` (gif_search, gif_search_day, gif_trending), `window_start`, `hits` | unique (user_id, bucket, window_start); purged after 1 day |

### Growth and operations

| Table | Columns | Constraints and indexes |
|---|---|---|
| `cm_space_requests` | `id`, `site_id`, `target` (group slug, or `lounge` on the hub), `group_id`, `user_id` FK cascade, `would_moderate`, `created_at`, `withdrawn_at` | unique (site_id, target, user_id); (site_id, target) where withdrawn_at is null |
| `cm_mod_applications` | `id`, `user_id` FK cascade, `site_id`, `target`, `answers jsonb`, `adult_confirmed`, `code_accepted_at`, `status` (submitted, interview, accepted, declined, withdrawn), `reviewed_by`, `reviewed_at`, `note` (500), `created_at` | (status, created_at); (user_id) |
| `cm_invites` | `id`, `space_id` FK cascade, `code_hash` (SHA-256 hex), `max_uses`, `uses`, `expires_at`, `created_by`, `created_at` | unique (code_hash) |
| `cm_stats_daily` | `id`, `site_id`, `space_id` (null = whole site), `day`, `messages`, `posts`, `comments`, `posters`, `new_members`, `reports`, `actions jsonb`, `median_review_s`, `kpi jsonb` (whole-site rows) | unique (site_id, space_id, day) nulls not distinct |
| `cm_digest_sends` | `id`, `user_id` FK cascade, `week`, `sent_at` | unique (user_id, week) |
| **new** `cm_filter_proposals` | `id`, `kind` (term or link), `by_user` FK set null, `term`, `lang`, `category`, `action`, `near_name`, `domain`, `site_id`, `note`, `status` (pending, approved, rejected), `decided_by`, `decided_at`, `created_at` | shape check per kind; index (status, id) |
| **new** `cm_rest_dismissals` | `space_id` PK FK cascade, `until`, `by_user` FK set null, `created_at` | one row per space |
| **new** `cm_rate_hits` | `id`, `user_id` FK cascade, `kind` (edit_message, edit_post, edit_comment, heart, join, leave), `at` | index (user_id, kind, at desc); purged after a day by `cm_daily` |
| **new** `cm_automod_rules` | `id` text PK (a rule id of `filters/rules.ts`), `mode` (on, shadow, off), `note`, `updated_by`, `updated_at` | the owner's overrides only; no row = the default mode of the code |
| **new** `cm_automod_settings` | `key` text PK, `value jsonb`, `updated_by`, `updated_at` | seeded: `night` (the clock hours and the zone), `report_tenure_days`, `minor_risk_reports_per_day` (values in the internal moderation notes) |
| **new** `cm_automod_decisions` | `id`, `at`, `site_id`, `space_id`, `surface`, `target_type`, `target_id`, `author_id`, `verdict`, `effect`, `rules jsonb` ([{id, version, mode, category}]), `engine_version`, `night`, `spans jsonb`, `legal_hold` | append only; never any text; purged after 730 days unless `legal_hold` (`cm_automod_purge`) |
| **new** `cm_legacy_screen` | `source_table`, `source_id`, `verdict`, `category`, `reason`, `screened_at` | primary key (source_table, source_id); filled by the owner-run script `lib/community/legacy/screen-run.ts`, read by C08 |
| **new** `cm_notice_hits` | `key` (an HMAC made by the route, 16 to 128 characters), `window_s`, `window_start`, `hits` | primary key (key, window_s, window_start); purged after 2 days by `cm_daily` |

Retention of 9.9 and 17.12 is applied by `cm_daily` (section 4, `cm_daily`). `creator_notifications` (C06) holds the notification rows.

## 3. Security

**RLS (11.3).** `cm_spaces`: select where status is not closed (anon and authenticated). `cm_channels`: select where the space is visible and `read_role` is not staff; staff rooms when `cm_role_in` is staff. `cm_members`: anon sees the staff rows only (the public moderator list), a member sees their own rows. `cm_staff`: select. `cm_profiles`, `cm_sanctions`, `cm_appeals`, `cm_blocks`, `cm_poll_votes`, `cm_event_reminders`, `cm_space_requests`, `cm_mod_applications`: own rows. `cm_posts`: visible rows, plus the author's own held rows. `cm_hearts`: own rows. `cm_link_allow`, `cm_events`: select. Every other table, `cm_age` included: no policy, reads go through redacting RPCs. `realtime.messages`: policy `cm_receive` (select, `extension = 'broadcast' and cm_topic_ok(realtime.topic())`), no insert policy.

**Grants.** Every `cm_*` function: `revoke all ... from public, anon, authenticated`, then `grant execute` to the role named in its section 4 entry: `service` = `service_role` only (every write, the staff reads, cron); `authenticated` = signed in (`auth.uid()` is the actor); `anon, authenticated` = the public reads. `cm_mod_apply` and `cm_erase_user` are internal: granted to nobody. A grant breach is `permission_denied`.

**Helper functions** (`stable`, security definer, `set search_path = public`): `cm_role_in(space, uid)` (owner, global_admin, space_admin, moderator, probation, member, null), `cm_active_sanction(uid, space)`, `cm_is_member(space, uid)`, `cm_can_read_channel(channel, uid)`, `cm_tier(space, uid)`, `cm_eligible_voter(uid)`, `cm_topic_ok(topic)` (also an RPC), `cm_has_played(uid)` (quiz plays, for the 7.4 hold).

**Internal functions.** `cm_mod_apply(...)` (correction 1) applies one action and writes its audit row; `cm_mod_act` calls it once per action of a decision and the auto-hide of `cm_report` calls it as `system`. `cm_erase_user(uid)` tombstones every message and comment of the user, deletes posts (unless the author asked otherwise), sanctions, blocks, requests, applications, `cm_age` and `cm_profiles` (C07 calls it from the passport deletion).

## 4. RPCs

Parameter names and order are `CM_RPC_PARAMS`; a default (`= null`) means the argument may be omitted. The `effects` of a result tell the route what to broadcast or send after the write: `removed` (Realtime `d`), `restored` (`m` again), `kicks` (`k`), `pings` (`n`), `room_state` (`s`), `gif_channels` (`gif_removed`), `alerts` (owner and on-call staff).

### Identity, rules, preferences

#### `cm_onboard`

SQL: `cm_onboard(p_actor uuid, p_birth_ym date, p_rules_version smallint, p_bell_mentions boolean = null, p_digest_weekly boolean = null)`  
Grant: service role  
Checks, in order: preamble; no `cm_age` row yet (`age_locked`); date is the first of a month, 1900 to this month (`age_invalid`); version is current (`rules_stale`, `current`).  
Effect: insert `cm_age` and `cm_profiles` (band from the month, rules accepted, `onboarded_at`, both alerts: correction 5).  
Returns: `{ band, locked, start_deletion }`: `locked` for u13 and 13_14, `start_deletion` for u13 only (the route starts the passport deletion, O-2).

#### `cm_accept_rules`

SQL: `cm_accept_rules(p_actor uuid, p_version smallint)`  
Grant: service role  
Checks, in order: preamble; onboarded (`not_onboarded`); version is current (`rules_stale`).  
Effect: update `rules_version`, `rules_accepted_at` (correction 6).  
Returns: `{ rules_version }`.

#### `cm_set_prefs`

SQL: `cm_set_prefs(p_actor uuid, p_bell_mentions boolean = null, p_digest_weekly boolean = null, p_gif_autoplay boolean = null, p_space bigint = null, p_space_notif text = null)`  
Grant: service role  
Checks, in order: preamble; onboarded (`not_onboarded`); with `p_space`: active member (`not_member`).  
Effect: update the non-null fields of `cm_profiles`, and `cm_members.notif` for `p_space` (correction 5).  
Returns: `{ bell_mentions, digest_weekly, gif_autoplay }`.

### Membership

#### `cm_join`

SQL: `cm_join(p_actor uuid, p_space bigint)`  
Grant: service role  
Checks, in order: preamble; space exists (`space_not_found`); onboarded (`not_onboarded`); band 15_17 or 18p (`under_age`); rules current (`rules_stale`); no community ban or age hold (`community_banned`) and no space ban (`space_banned`); space is open (`space_resting`, `space_not_open`; global staff skip this); site stamp `world_memberships` (`no_stamp`); already active: return; `access = invite` needs a redeemed invite or global staff (`invite_required`).  
Effect: upsert `cm_members` (active, role member), `member_count + 1`; raid guard: a burst of joins puts a temporary slow mode for new members on every chat room and alerts staff.  
Returns: `{ space_id, joined, role, raid_guard, effects }`.

#### `cm_leave`

SQL: `cm_leave(p_actor uuid, p_space bigint)`  
Grant: service role  
Checks, in order: preamble; active member (`not_member`); a sole space admin cannot leave (`last_admin`).  
Effect: status left, role member, `member_count - 1`.  
Returns: `{ left: true }`.

#### `cm_invite_create`

SQL: `cm_invite_create(p_actor uuid, p_space bigint, p_code_hash text, p_max_uses int, p_expires_at timestamptz = null)`  
Grant: service role  
Checks, in order: preamble; space admin or above (`forbidden`); `p_code_hash` is 64 hex characters (SHA-256 of the code, the route hashes), `p_max_uses` at least 1 (`body_invalid`); hash unused (`duplicate`).  
Effect: insert `cm_invites`.  
Returns: `{ invite_id }`.

#### `cm_redeem_invite`

SQL: `cm_redeem_invite(p_actor uuid, p_code_hash text)`  
Grant: service role  
Checks, in order: preamble; hash found, not expired, uses left (`invite_invalid`); then every check of `cm_join` except `access`.  
Effect: membership with `joined_via = invite`, `uses + 1`.  
Returns: as `cm_join`.

### Chat

#### `cm_send`

SQL: `cm_send(p_actor uuid, p_channel bigint, p_kind text, p_nonce uuid, p_body text = null, p_entities jsonb = null, p_embed jsonb = null, p_reply_to bigint = null, p_hold text = null, p_flag text = null, p_gif jsonb = null)`  
Grant: service role  
Checks, in order: preamble; channel exists (`channel_not_found`); same author and nonce: return the stored row (`created = false`); no ban, age hold or mute (`community_banned`, `space_banned`, `muted` with `until`, `rule`, `notice`); member, or staff of the site for a mod room (`not_member`); channel kind is not board (`channel_not_chat`); space open (`space_resting`, `space_not_open`); channel not archived or, unless staff, locked (`channel_closed`: `archived`, `locked`); event room inside its dates (`channel_closed`: `not_open`, `ended`); `min_write_role` (`role_required`); account old enough to chat unless staff (`account_too_new`, with `retry_after`); kind is not system (`forbidden`); card kinds carry a matching embed of an allowed site (`body_invalid`); a GIF only with kind text (`gif_invalid`); text 1000 characters and 12 lines (`too_long`), not empty without a GIF (`body_invalid`); mentions within the tier cap (`mention_limit`); reply target in the same channel and visible (`reply_invalid`), author has not blocked the actor (`blocked`); GIF: shape and keys (`gif_invalid`), not a mod room (`gif_not_here`), tier not new (`gif_locked`), media row fresh (`gif_invalid`) and not blocked (`gif_blocked`), same id in 60 s (`duplicate`); same normalised text in 60 s in any room (`duplicate`); slow mode, staff exempt (`slow_mode`, `retry_after`); tier rate windows (`rate_limited`, `retry_after`); GIF cap (`gif_rate`, `retry_after`).  
Effect: `channel.last_seq + 1` (serialises the room), insert with that seq, status `held` when `p_hold` else `visible`; visible: counters, `last_activity_at`, mention and reply notification rows (never to self, a muted or blocking fan, a Team account, `bell_mentions = false` or `notif = none`; a reply and a mention to the same fan make the reply only); `p_hold` and `p_flag` make a queue row (`cm_reports`, source filter, priority from the category); a burst of messages in one room triggers the raid slow mode; GIF media `sent_count + 1`.  
Returns: `{ message: CmMessageOut, created, held, effects }`; effects.pings, alerts, room_state.

#### `cm_edit_message`

SQL: `cm_edit_message(p_actor uuid, p_message bigint, p_body text, p_entities jsonb = null, p_remove_gif boolean = false)`  
Grant: service role  
Checks, in order: preamble; message exists and not deleted (`not_found`); author (`not_author`); not hidden (`forbidden`); not muted or banned; 15 minutes (`edit_window`); body valid, not empty unless a GIF stays (`body_invalid`).  
Effect: old text to `cm_message_edits`, new text, `edited_at`; `p_remove_gif` clears the GIF (never adds or swaps one).  
Returns: `{ message, effects }`.

#### `cm_delete_message`

SQL: `cm_delete_message(p_actor uuid, p_message bigint)`  
Grant: service role  
Checks, in order: preamble; message exists and not deleted (`not_found`); author (`not_author`), always allowed even when muted.  
Effect: status deleted, text, GIF, entities and embed wiped, pins removed.  
Returns: `{ id, channel_id, effects: { removed } }`.

#### `cm_react`

SQL: `cm_react(p_actor uuid, p_message bigint, p_reaction text, p_on boolean)`  
Grant: service role  
Checks, in order: preamble; reaction in the closed list of 6 (`body_invalid`); message exists (`not_found`); no mute or ban; member (`not_member`); space not resting (`space_resting`); channel not archived (`channel_closed`); message visible (`not_found`); author has not blocked the actor (`blocked`); 30 or 60 a minute (`rate_limited`).  
Effect: insert or delete the reaction (unique per message, user, reaction), recount `reaction_counts`.  
Returns: `{ message_id, channel_id, counts, mine }`.

#### `cm_pin`

SQL: `cm_pin(p_actor uuid, p_message bigint, p_on boolean)`  
Grant: service role  
Checks, in order: preamble; message exists (`not_found`); moderator or above, not probation (`forbidden`); visible (`not_found`); at most 5 per room (`limit_reached`).  
Effect: insert or delete `cm_pins`; audit `pin` or `unpin`.  
Returns: `{ channel_id, pins, effects }`.

#### `cm_mark_read`

SQL: `cm_mark_read(p_channel bigint, p_seq bigint)`  
Grant: authenticated  
Checks, in order: channel readable by `auth.uid()` and not a board (`not_member`).  
Effect: upsert `cm_reads`, monotonic, capped at `last_seq`.  
Returns: `{ last_read_seq }`.

#### `cm_message_ctx`

SQL: `cm_message_ctx(p_message bigint)`  
Grant: service role  
Checks, in order: message exists (`not_found`).  
Effect: none.  
Returns: `{ channel_id, space_id }`: the room and space of a message, so `PATCH /messages/[id]` filters with the room's own names and tier (lane B request R1).

#### `cm_message_out`

SQL: `cm_message_out(p_message bigint)`  
Grant: service role  
Checks, in order: none.  
Effect: none.  
Returns: `CmMessageOut | null`: the redacted row of a visible message with author flair and reply summary, null for any other status; the payload of `m` for `effects.restored` (R2).

#### `cm_room_state`

SQL: `cm_room_state(p_channel bigint)`  
Grant: service role  
Checks, in order: channel exists (`channel_not_found`).  
Effect: none.  
Returns: `RtRoomState`: status (a timed lockdown that ended reads open), slow mode, temporary slow mode, `locked_until`; the payload of `s` for `effects.room_state` (R2).

### Posts, comments, hearts, polls

#### `cm_post_create`

SQL: `cm_post_create(p_actor uuid, p_space bigint, p_flair text, p_title text, p_slug text, p_body jsonb, p_body_text text, p_summary text = null, p_cover jsonb = null, p_spoiler_arc_ord smallint = null, p_search_opt_in boolean = false, p_poll jsonb = null, p_hold text = null, p_flag text = null, p_series_group_id integer = null)`  
Grant: service role  
Checks, in order: preamble; space exists (`space_not_found`); no mute or ban; member (`not_member`); space open (`space_resting`, `space_not_open`); board open unless staff (`channel_closed`); flair in the space list (`flair_invalid`), not a system flair, Meta only for staff (`forbidden`); title 8 to 120 (`title_invalid`); slug pattern (`body_invalid`); text at most 20,000 (`too_long`); Blog at least 150 words (`blog_too_short`); doc shape, GIF nodes top level, at most 3 (`gif_limit`), each valid (`gif_invalid`, `gif_blocked`, `gif_locked` for a new member); summary at most 600 (`too_long`); spoiler arc only on an anime space (`spoiler_invalid`); `p_series_group_id` only in the anime Lounge and only a series that exists, and a spoiler arc in a Lounge needs it (`spoiler_invalid`); cover shape (`cover_invalid`); poll: trusted or staff (`poll_locked`), 2 to 6 options of 80, closes in 1 to 7 days (`poll_invalid`), trusted: 1 a day (`rate_limited`); daily cap by tier (`rate_limited`).  
Effect: insert; held when `p_hold`, or when staff-less and the account is very new or has no quiz play (7.4); poll row; visible: counters, `last_activity_at`; hold and flag make queue rows.  
Returns: `{ post: CmPostFull, held, effects }`; `series_group_id` on the card (R-C-1).

#### `cm_post_edit`

SQL: `cm_post_edit(p_actor uuid, p_post bigint, p_title text, p_body jsonb, p_body_text text, p_summary text = null, p_cover jsonb = null, p_spoiler_arc_ord smallint = null, p_search_opt_in boolean = null, p_hold text = null, p_flag text = null)`  
Grant: service role  
Checks, in order: preamble; post exists, not deleted (`not_found`); author (`not_author`); not hidden (`forbidden`); no mute or ban; a filter hold of the new text is refused (`edit_held`, nothing is published or queued) and a flag files a filter report; title, length, Blog minimum, doc and GIF checks as create; the edit rate of the tier (`rate_limited`).  
Effect: old title and body to `cm_post_edits`, new values, `edited_at`.  
Returns: `{ post, held, effects }`.

#### `cm_post_delete`

SQL: `cm_post_delete(p_actor uuid, p_post bigint)`  
Grant: service role  
Checks, in order: preamble; post exists (`not_found`); author (`not_author`).  
Effect: tombstone: status deleted, body, text, summary wiped, unpinned, unfeatured, not indexable; comments stay readable.  
Returns: `{ id }`.

#### `cm_post_pin`

SQL: `cm_post_pin(p_actor uuid, p_post bigint, p_on boolean)`  
Grant: service role  
Checks, in order: preamble; post exists; moderator or above (`forbidden`); visible; at most 3 pinned posts per board (`limit_reached`).  
Effect: `pinned_at`; audit `pin` or `unpin`.  
Returns: `{ pinned }`.

#### `cm_comment`

SQL: `cm_comment(p_actor uuid, p_post bigint, p_parent bigint = null, p_body text = null, p_entities jsonb = null, p_gif jsonb = null, p_hold text = null, p_flag text = null)`  
Grant: service role  
Checks, in order: preamble; post visible (`not_found`); no mute or ban; member (`not_member`); space open (`space_resting`, `space_not_open`); post not locked (`post_locked`); parent in the post and visible (`reply_invalid`), author has not blocked the actor (`blocked`); text at most 2000 (`too_long`), not empty without a GIF (`body_invalid`); mentions within the tier cap (`mention_limit`); GIF checks as `cm_send` (`gif_locked`, `gif_invalid`, `gif_blocked`, `duplicate`); duplicate text (`duplicate`); comment windows (`rate_limited`); GIF cap (`gif_rate`).  
Effect: depth rule: parent depth 0 gives depth 1, depth 1 gives depth 2, a parent at depth 2 makes a sibling at depth 2 with `reply_to_user` (3 visible levels); visible: `comment_count + 1`, post `last_activity_at`, notifications: top-level `cm_comment` to the post author, a reply `cm_reply` to the comment author (correction 8), mentions `cm_mention`.  
Returns: `{ comment, held, post_comment_count, effects }`.

#### `cm_comment_edit`

SQL: `cm_comment_edit(p_actor uuid, p_comment bigint, p_body text, p_entities jsonb = null, p_remove_gif boolean = false, p_hold text = null, p_flag text = null)`  
Grant: service role  
Checks, in order: preamble; comment exists, not deleted (`not_found`); author (`not_author`); not hidden (`forbidden`); no mute or ban; a filter hold of the new text is refused (`edit_held`: nothing is published or queued, the route answers 422 as chat does) and a flag files a filter report; the edit rate of the tier (`rate_limited`); 60 minutes (`edit_window`); body valid.  
Effect: new text, `edited_at`; a GIF can be removed, never added.  
Returns: `{ comment }`.

#### `cm_comment_delete`

SQL: `cm_comment_delete(p_actor uuid, p_comment bigint)`  
Grant: service role  
Checks, in order: preamble; comment exists (`not_found`); author (`not_author`).  
Effect: tombstone (status deleted, text and GIF wiped), `comment_count - 1` when it was visible.  
Returns: `{ id, post_id }`.

#### `cm_heart`

SQL: `cm_heart(p_actor uuid, p_target_type text, p_target_id bigint, p_on boolean)`  
Grant: service role  
Checks, in order: preamble; target exists and is visible (`not_found`); no mute or ban; member (`not_member`); author has not blocked the actor (`blocked`).  
Effect: insert or delete the heart (unique), recount `heart_count`, hot score.  
Returns: `{ target_type, target_id, count, hearted }`.

#### `cm_poll_vote`

SQL: `cm_poll_vote(p_actor uuid, p_poll bigint, p_option_id smallint)`  
Grant: service role  
Checks, in order: preamble; poll and visible post (`not_found`); no mute or ban; member (`not_member`); open (`poll_closed`); not voted (`already_voted`); option exists (`option_invalid`).  
Effect: insert the vote (no change later).  
Returns: `{ poll }`: results only from 5 votes and only after voting or at close.

### Safety: reports, blocks, moderation, appeals

#### `cm_report`

SQL: `cm_report(p_actor uuid, p_site text, p_target_type text, p_target_id text, p_reason text, p_space bigint = null, p_details text = null, p_notifier jsonb = null, p_ip_hash text = null)`  
Grant: service role  
Checks, in order: preamble when `p_actor` is not null; reason in the closed list of 13 (`reason_invalid`); details at most 500 (`too_long`); no actor: a notifier with `good_faith = true`, an explanation and an `ip_hash` (`body_invalid`); target exists (`not_found`); not your own (`cannot_report_self`); reporter not paused (`report_paused`, `until`); not reported before (`already_reported`); daily cap by tier (`rate_limited`).  
Effect: insert with the snapshot (message, post, comment: its text and GIF object), priority from the reason, `is_notice` for the public form; auto-hide (9.3): enough distinct, established reporters in a recent window hide the item pending review, a trusted reporter weighs more, and `minor_risk` and `sasaeng` need fewer; hidden through `cm_mod_apply` as `system` in its own bundle with the rule of `AUTOHIDE_RULE`, a `cm_mod` notice to the author.  
Returns: `{ report_id, reference, hidden, bundle_id, effects }`: `reference` is `N-YYMM-NNNN` (year and month of the report, its id padded to 4), the number the public notice form answers.

#### `cm_filter_hit`

SQL: `cm_filter_hit(p_actor uuid, p_category text, p_channel_kind text, p_space bigint = null)`  
Grant: service role  
Checks, in order: preamble.  
Effect: insert `cm_filter_hits` (no text); repeated `contact` hits in a short time make a P1 flag row for staff.  
Returns: `{ hits_24h, flagged }`.

#### `cm_block`

SQL: `cm_block(p_actor uuid, p_other uuid, p_kind text, p_on boolean)`  
Grant: service role  
Checks, in order: preamble; not yourself (`cannot_block_self`); the other exists (`not_found`).  
Effect: upsert or delete the row (a block replaces a mute and the reverse).  
Returns: `{ ok }`.

#### `cm_mod_act`

SQL: `cm_mod_act(p_actor uuid, p_target_type text, p_target_id text, p_actions jsonb, p_space bigint = null, p_site text = null, p_rule text = null, p_reason text = null, p_report bigint = null)`  
Grant: service role  
Checks, in order: preamble; 1 to 4 actions (`action_invalid`); target resolves (`not_found`, `space_not_found`); actor is staff of the space (`forbidden`, reason `not_staff`); a space-less public notice (target type `report`) takes `report_dismiss` and `escalate` from global staff; target type `appeal` takes `escalate` only and an open appeal (`action_invalid`), with no `p_report`; per action: in the list and valid for the target (`action_invalid`), a space is needed except for `community_mute`, `community_ban` and `lift` (`action_invalid`), role at or above the minimum of `MIN_ROLE` (`forbidden`, reason `probation` or `role`), duration from the closed lists (`duration_invalid`), flair and spoiler arcs (`flair_invalid`, `spoiler_invalid`), state (hide a visible item, restore a hidden one, approve a held one: `action_invalid`); the target user is not staff of equal or higher rank, nor the owner, nor yourself (`target_protected`); a restricting action needs a valid rule (`rule_required`) and a reason of at most 500 (`reason_required`).  
Effect: **correction 1 and 2**: one decision, one `bundle_id`, one audit row per action through the internal `cm_mod_apply` (not granted to anyone); hide and delete set the content `hidden` with `moderation`, mute and ban insert `cm_sanctions` and send `k`, restore and approve bring content back, lock, feature, move, flair, mark_spoiler, slow_mode, lockdown change the room or the post, report_dismiss and escalate close the reports of the target (a dismissal can pause the reporter, 9.3); `escalate` on an appeal assigns it to the owner and raises an `escalation` alert, the audit row has `target_type` `appeal` and `appeal_id`; one `cm_mod` notification for the target when anything restricts; `last_staff_action_at`.  
Returns: `{ bundle_id, action_ids, notice_id, notify_email, target_user, effects }`.

#### `cm_mod_undo`

SQL: `cm_mod_undo(p_actor uuid, p_bundle bigint)`  
Grant: service role  
Checks, in order: preamble; the bundle exists and is the actor's own (`not_found`); not undone yet (`action_invalid`); within 10 seconds (`undo_expired`); only hide, delete, mute, ban, community_*, age_hold, lock and warn can be undone (`action_invalid`).  
Effect: inverse rows with `detail.undo_of`, content restored, sanctions lifted, the `cm_mod` notification removed; the notice answers `not_your_notice` afterwards.  
Returns: `{ bundle_id, effects }`.

#### `cm_queue_claim`

SQL: `cm_queue_claim(p_actor uuid, p_report_ids bigint[], p_space bigint = null)`  
Grant: service role  
Checks, in order: preamble; each report exists (`not_found`); staff of its space (`forbidden`).  
Effect: `assigned_to` when free ("Lucie is looking at this").  
Returns: `{ assigned, taken_by }`.

#### `cm_appeal`

SQL: `cm_appeal(p_actor uuid, p_bundle bigint, p_body text)`  
Grant: service role  
Checks, in order: preamble; the bundle has restricting actions against the actor and was not undone (`not_your_notice`); under 6 months (`appeal_expired`); one per bundle (`appeal_exists`, correction 2); body 1 to 1000 (`body_invalid`, `too_long`).  
Effect: **correction 3**: insert `cm_appeals` (`bundle_id`, `assigned_to`, `due_at = now + 7 days`): the assignee is the lowest-ranked staff member who is not an actor of the decision, is not on probation and holds a power at least equal to the action (ban permanent: space admin; community actions and GIF blocks: global admin; against a space admin: one rank above), least loaded first; else the space admin, then the owner.  
Returns: `{ appeal_id, assigned_to, due_at }`.

#### `cm_appeal_decide`

SQL: `cm_appeal_decide(p_actor uuid, p_appeal bigint, p_outcome text, p_note text)`  
Grant: service role  
Checks, in order: preamble; appeal exists (`not_found`) and is open (`appeal_closed`); not an actor of the decision (`forbidden`, reason `own_decision`); at least moderator rank (`forbidden`, reason `probation` or `not_staff`); the assignee or the owner (`forbidden`, reason `not_assigned`); note 1 to 500 (`note_required`).  
Effect: upheld or reversed; a reversal restores hidden content, lifts the sanctions of the bundle (`lift_action_id`), lifts a GIF block (tombstones stay); audit `appeal_decide` and the inverse rows with `appeal_id`; a `cm_appeal` notification to the fan; the reversal counts in the decider's reversal rate.  
Returns: `{ appeal_id, status, restored, bundle_id, target_user, effects }`.

#### `cm_member_note`

SQL: `cm_member_note(p_actor uuid, p_space bigint, p_user uuid, p_body text)`  
Grant: service role  
Checks, in order: preamble; moderator or above (`forbidden`); the user is a member (`not_found`); body 1 to 500 (`body_invalid`).  
Effect: insert `cm_member_notes` (plan 6.5 names notes; the table is a contract addition).  
Returns: `{ note_id }`.

### Space administration

#### `cm_channel_create`

SQL: `cm_channel_create(p_actor uuid, p_space bigint, p_kind text, p_slug text, p_name text, p_topic text = null, p_min_write_role text = 'member', p_spoiler_room boolean = false, p_starts_at timestamptz = null, p_ends_at timestamptz = null)`  
Grant: service role  
Checks, in order: preamble; space admin or above (`forbidden`); space not closed (`space_not_open`); slug pattern (`slug_invalid`), unique in the space (`slug_taken`); name at most 32, topic at most 160 (`body_invalid`); event: both dates, at most 7 days apart (`duration_invalid`), one open event room (`limit_reached`, limit 1); extra chat room: 200+ visible messages and 25+ posters a day over 14 days (`limit_reached`).  
Effect: insert; audit `channel_create`.  
Returns: `{ channel }`.

#### `cm_channel_update`

SQL: `cm_channel_update(p_actor uuid, p_channel bigint, p_patch jsonb)`  
Grant: service role  
Checks, in order: preamble; space admin or above (`forbidden`); slow mode from the closed list (`body_invalid`); name and topic sizes; event dates (`duration_invalid`); a board takes no archive, slow mode or write role, the mod room cannot be archived (`action_invalid`).  
Effect: update; audit `channel_update` or `channel_archive`.  
Returns: `{ channel, effects: { room_state } }`.

#### `cm_space_update`

SQL: `cm_space_update(p_actor uuid, p_space bigint, p_patch jsonb)`  
Grant: service role  
Checks, in order: preamble; space admin or above (`forbidden`); tagline at most 120, welcome at most 280 (`body_invalid`); at most 3 rules of 200 characters (`rules_extra_invalid`).  
Effect: update; space rules go to `rules_extra_pending` until the owner approves; audit `rules_update`.  
Returns: `{ space }`.

#### `cm_grant_role`

SQL: `cm_grant_role(p_actor uuid, p_space bigint, p_target uuid, p_role text)`  
Grant: service role  
Checks, in order: preamble; actor is space admin or above for a moderator, the owner for a space admin (`forbidden`); the target is not Team (`team_account`); an active member, or, for the owner before a space opens, an onboarded stamped 18+ fan who is joined by this call (`not_member`, `not_onboarded`, `no_stamp`); band 18p (`not_eligible`, reason `age`); at most 2 moderator spaces, 1 space admin space (`not_eligible`, reason `max_spaces`).  
Effect: role set; a moderator gets `probation_until = now + 30 days`; audit `role_grant`; a `cm_role` notification.  
Returns: `{ member, effects }`.

#### `cm_revoke_role`

SQL: `cm_revoke_role(p_actor uuid, p_space bigint, p_target uuid)`  
Grant: service role  
Checks, in order: preamble; the target is an active staff member (`not_member`, `action_invalid`); space admin or above for a moderator, the owner for a space admin (`forbidden`).  
Effect: role member, probation cleared; audit `role_revoke`; a `cm_role` notification.  
Returns: `{ member, effects }`.

#### `cm_event_upsert`

SQL: `cm_event_upsert(p_actor uuid, p_space bigint, p_kind text, p_title text, p_starts_at timestamptz, p_ends_at timestamptz, p_event bigint = null, p_body text = null, p_channel bigint = null, p_live_room_code text = null, p_status text = null, p_spoiler_room boolean = null, p_cancel_note text = null)`  
Grant: service role  
Checks, in order: preamble; moderator or above (`forbidden`); title at most 80, body at most 500 (`body_invalid`); end after start (`duration_invalid`); a cancel note of at most 140 characters after trimming (`body_invalid`); a room must be an event room of the space and needs a space admin (`channel_not_found`, `forbidden`); an existing event of the space (`not_found`); a `p_spoiler_room` that is not null needs a space admin when the event has a room (`forbidden`).  
Effect: insert or update `cm_events`. A new `comeback` or `episode` event sent without `p_channel` (what the editor sends) opens its own event room first, as `cm_channel_create` does (a space admin only, `forbidden` for a moderator; one open event room per space, `limit_reached`; the room takes the title cut to 32 characters, the dates and the spoiler option), unless the event is created already cancelled. `p_spoiler_room` sets `cm_channels.spoiler_room` of the room the event opens (`p_channel`, else the event's room); an event held in #general has no room and the argument is ignored. The cancel path: a status change to `cancelled` records `cancelled_by` (the actor) and `cancel_note` (the trimmed note, null when none); a later save of a cancelled event keeps the canceller and changes the note only when one is sent; any other status clears both.  
Returns: `{ event }` with `spoiler_room` (the room's option, false without a room), `cancelled_by` (a handle read through the profile, never the user id) and `cancel_note`.

#### `cm_event_remind`

SQL: `cm_event_remind(p_actor uuid, p_event bigint, p_on boolean)`  
Grant: service role  
Checks, in order: preamble; event scheduled and not over (`not_found`); member (`not_member`).  
Effect: insert or delete the reminder.  
Returns: `{ reminder_count, reminded }`.

#### `cm_vote_request`

SQL: `cm_vote_request(p_actor uuid, p_site text, p_target text, p_on boolean, p_would_mod boolean = false)`  
Grant: service role  
Checks, in order: preamble; eligible voter: onboarded, 15+, account 7+ days, no active sanction (`not_eligible`, reason `team`, `not_onboarded`, `age`, `account_age`, `sanction`); target is a group slug of the site, or `lounge` on the hub (`target_unknown`); no open space for it (`has_open_space`); at most 3 active votes per site (`vote_limit`).  
Effect: upsert or withdraw (a new vote restarts the 60-day window).  
Returns: `{ votes_left, row: CmRequestRow }`.

#### `cm_apply`

SQL: `cm_apply(p_actor uuid, p_space_target text, p_site text, p_answers jsonb, p_adult boolean, p_code_accepted boolean)`  
Grant: service role  
Checks, in order: preamble; onboarded (`not_onboarded`); band 18p and `p_adult` (`not_eligible`, reason `age`); account 30+ days (`account_age`, `until`); no sanction in 90 days (`sanction`, `until`, `notice`); no declined application in the last 90 days (`reapply`, `until`); 20 quiz plays, or one published quiz of the site written by the fan (`plays`, `played`); fewer than 2 moderator spaces held (`max_spaces`); the Moderator Code accepted (`body_invalid`); no open application (`application_open`); target exists (`target_unknown`).  
Effect: insert `cm_mod_applications`.  
Returns: `{ application_id }`.

#### `cm_apply_withdraw`

SQL: `cm_apply_withdraw(p_actor uuid, p_application bigint)`  
Grant: service role  
Checks, in order: preamble; the actor's own application, submitted or in interview (`not_found`, `action_invalid`).  
Effect: status withdrawn.  
Returns: `{ ok }`.

#### `cm_apply_status`

SQL: `cm_apply_status(p_actor uuid, p_site text)`  
Grant: service role  
Checks, in order: preamble.  
Effect: none.  
Returns: `CmApplyStatus`: the latest application of the fan on the site (`answer_by` 7 days after it is made, `reapply_from` 90 days after a decline) and `eligibility` with the first failing reason in the order of `cm_apply` (`not_onboarded`, `age`, `account_age`, `sanction`, `reapply`, `plays`, `max_spaces`), `from`, `played`, `notice`.

#### `cm_probation_review`

SQL: `cm_probation_review(p_actor uuid, p_space bigint, p_user uuid, p_action text)`  
Grant: service role  
Checks, in order: preamble; space exists (`space_not_found`); space admin of the space or above (`forbidden`); the user is an active staff member of the space and the action is `confirm`, `extend` or `remind` (`not_member`, `action_invalid`); `remind` only after 30 days away (`action_invalid`, reason `not_away`); `confirm` and `extend` only on probation (`not_on_probation`); `extend` once (`already_extended`).  
Effect: `confirm` ends probation, `extend` adds 30 days once (audit `role_grant`, detail `probation_extended`), `confirm` writes `role_grant` with detail `probation_confirmed`; `remind` sends the member a `cm_role` bell with `reminder` `away`.  
Returns: `{ member, effects }`.

### Owner only (`/api/admin/community/*` after `requireAdmin(api)`)

#### `cm_space_create`

SQL: `cm_space_create(p_actor uuid, p_site text, p_kind text, p_slug text, p_name text, p_group_id int = null, p_fandom_name text = null, p_tagline text = null, p_welcome text = null, p_color text = null, p_text_color text = null, p_access text = 'invite')`  
Grant: service role  
Checks, in order: preamble; the owner (`forbidden`, reason `owner_only`); slug pattern (`slug_invalid`); a Lounge slug is exactly `lounge`, a fandom slug is never a reserved word (`slug_invalid`, `slug_reserved`); unique in the site (`slug_taken`); names within size (`body_invalid`); fandom: the group exists on that site (`target_unknown`) and has no space yet (`group_taken`).  
Effect: insert as `planned`; creates the board and #general, and the mod room when the site has none; audit `space_create`.  
Returns: `{ space, channels }`.

#### `cm_space_set_status`

SQL: `cm_space_set_status(p_actor uuid, p_space bigint, p_status text, p_access text = null)`  
Grant: service role  
Checks, in order: preamble; the owner (`forbidden`); legal move: the same status (this sets the access alone: `p_access` with the current status), planned to open or closed, open to resting or closed, resting to open or closed (`action_invalid`); planned to open needs 2 moderators (fandom, hub) or 1 (kpop and anime Lounge), the owner not counted (`unlock_incomplete`, `missing`).  
Effect: status, `opened_at`, `rested_at`, access; audit `space_open`, `space_rest`, `space_reopen` or `space_close`; opening notifies the fans who asked (`cm_space`), resting notifies the members.  
Returns: `{ space, effects }`.

#### `cm_staff_set`

SQL: `cm_staff_set(p_actor uuid, p_user uuid, p_role text = null, p_note text = null)`  
Grant: service role  
Checks, in order: preamble; the owner (`forbidden`); the user is not Team (`team_account`); the owner row is never changed or duplicated (`forbidden`).  
Effect: insert, change or delete a `cm_staff` row (`global_admin`); audit `role_grant` or `role_revoke`.  
Returns: `{ ok }`.

#### `cm_user_by_handle`

SQL: `cm_user_by_handle(p_actor uuid, p_handle text)`  
Grant: service role  
Checks, in order: preamble; global admin or the owner (`forbidden`); the handle (case and a leading `@` ignored) exists (`not_found`).  
Effect: none.  
Returns: `{ user: CmAuthor }`: the console appoints a global admin by handle and never shows an id.

#### `cm_rest_dismiss`

SQL: `cm_rest_dismiss(p_actor uuid, p_space bigint, p_on boolean = true)`  
Grant: service role  
Checks, in order: preamble; the owner (`forbidden`); space exists (`space_not_found`).  
Effect: hides the rest proposal of the space for 28 days (`cm_rest_dismissals`), or brings it back with `p_on` false.  
Returns: `{ until }`; `cm_admin_spaces` gives it as `rest_dismissed_until` while it lasts.

#### `cm_filter_propose`

SQL: `cm_filter_propose(p_actor uuid, p_kind text, p_term text = null, p_lang text = null, p_category text = null, p_action text = null, p_near_name boolean = false, p_domain text = null, p_site text = null, p_note text = null)`  
Grant: service role  
Checks, in order: preamble; staff of at least one space at moderator or above, or global staff (`forbidden`); a term needs text, a language of the list, a category and an action, a link needs a domain (`body_invalid`); no pending proposal for the same term, language and category, or the same domain and site (`duplicate`).  
Effect: insert a pending `cm_filter_proposals` row; audit `filter_update` or `link_update` with detail `{ proposal, stage: proposed }`.  
Returns: `{ proposal }`.

#### `cm_filter_proposals`

SQL: `cm_filter_proposals(p_actor uuid, p_status text = 'pending')`  
Grant: service role  
Checks, in order: preamble; global admin or the owner (`forbidden`).  
Effect: none.  
Returns: `{ proposals }` with the status asked for.

#### `cm_filter_decide`

SQL: `cm_filter_decide(p_actor uuid, p_id bigint, p_approve boolean)`  
Grant: service role  
Checks, in order: preamble; global admin or the owner (`forbidden`); the proposal exists (`not_found`) and is pending (`action_invalid`).  
Effect: approve writes the term (`cm_filter_upsert`) or the link (`cm_link_upsert`), each with its own audit row; the proposal becomes approved or rejected; one more audit row with detail `{ proposal, stage }`.  
Returns: `{ proposal }`.

#### `cm_filter_upsert`

SQL: `cm_filter_upsert(p_actor uuid, p_term text, p_lang text, p_category text, p_action text, p_on boolean, p_near_name boolean = false, p_note text = null)`  
Grant: service role  
Checks, in order: preamble; global admin or the owner (`forbidden`); term not empty (`body_invalid`).  
Effect: upsert or delete a `cm_filter_terms` row (term normalised); audit `filter_update`.  
Returns: `{ ok }`.

#### `cm_link_upsert`

SQL: `cm_link_upsert(p_actor uuid, p_domain text, p_on boolean, p_site text = null, p_note text = null)`  
Grant: service role  
Checks, in order: preamble; global admin or the owner (`forbidden`); domain pattern (`body_invalid`).  
Effect: upsert or delete a `cm_link_allow` row; audit `link_update`.  
Returns: `{ ok }`.

#### `cm_rules_extra_approve`

SQL: `cm_rules_extra_approve(p_actor uuid, p_space bigint, p_approve boolean)`  
Grant: service role  
Checks, in order: preamble; the owner (`forbidden`); a pending list exists (`action_invalid`).  
Effect: copy or drop `rules_extra_pending`; audit `rules_update`.  
Returns: `{ space }`.

#### `cm_application_decide`

SQL: `cm_application_decide(p_actor uuid, p_application bigint, p_status text, p_note text = null)`  
Grant: service role  
Checks, in order: preamble; the owner (`forbidden`); application exists and is not withdrawn (`not_found`, `action_invalid`).  
Effect: status interview, accepted or declined; appointing is a separate `cm_grant_role`.  
Returns: `{ application }`.

### GIFs (17.5)

#### `cm_gif_gate`

SQL: `cm_gif_gate(p_actor uuid, p_space bigint, p_channel bigint = null)`  
Grant: service role  
Checks, in order: preamble; in this order: onboarded, banned, muted, member, mod room (with `p_channel`), tier not new.  
Effect: none.  
Returns: `{ gate }`: `ok`, `not_onboarded`, `banned`, `muted`, `not_member`, `mod_room` or `new_member`.

#### `cm_gif_media_upsert`

SQL: `cm_gif_media_upsert(p_rows jsonb)`  
Grant: service role  
Checks, in order: at most 50 rows (`body_invalid`); each: provider klipy or fixture, id pattern, 16 to 4000 pixels, title at most 200, at most 20 tags, https URLs on a host that is not an IP literal and is in the provider list (`gif_invalid`).  
Effect: upsert on (provider, gif_id); a blocked row stays blocked; `gone_at` cleared.  
Returns: `{ upserted }`.

#### `cm_gif_block`

SQL: `cm_gif_block(p_actor uuid, p_provider text, p_gif_id text, p_rule text, p_reason text, p_report bigint = null)`  
Grant: service role  
Checks, in order: preamble; moderator or above in some space, not probation (`forbidden`); a rule (`rule_required`) and a reason of at most 500 (`reason_required`); the media row exists (`gif_invalid`).  
Effect: insert `cm_gif_blocks`, `blocked = true`; every message and comment carrying it gets the tombstone, every top-level gif node of a post body too; one audit row (`gif_block`) and one bundle and one `cm_mod` notification per affected author (an appeal per author); resolves `p_report`.  
Returns: `{ block_id, places, channels, authors, bundle_id, effects: { gif_channels } }`.

#### `cm_gif_unblock`

SQL: `cm_gif_unblock(p_actor uuid, p_block bigint)`  
Grant: service role  
Checks, in order: preamble; global admin or the owner (`forbidden`); an active GIF block (`not_found`, `action_invalid`).  
Effect: `lifted_at`, media unblocked, audit `gif_unblock`; tombstones stay.  
Returns: `{ ok }`.

#### `cm_gif_term_upsert`

SQL: `cm_gif_term_upsert(p_actor uuid, p_term text, p_on boolean)`  
Grant: service role  
Checks, in order: preamble; global admin or the owner (`forbidden`); term normalised, at most 50 (`body_invalid`).  
Effect: add or lift a blocked search word; audit `filter_update`.  
Returns: `{ ok }`.

#### `cm_gif_blocklist`

SQL: `cm_gif_blocklist()`  
Grant: service role  
Checks, in order: none.  
Effect: none.  
Returns: `{ ids: ["provider:id"], terms }`.

#### `cm_gif_block_list`

SQL: `cm_gif_block_list(p_actor uuid)`  
Grant: service role  
Checks, in order: preamble; global admin or the owner (`forbidden`).  
Effect: none.  
Returns: `{ blocks }`: the active GIF blocks and search words, each with `title` and `still_url` of the media, the rule, the reason, `places_removed`, the handle that made it.

#### `cm_rate_take`

SQL: `cm_rate_take(p_actor uuid, p_bucket text, p_window_s int, p_max int)`  
Grant: service role  
Checks, in order: preamble; bucket in the closed list (`body_invalid`).  
Effect: upsert the current window, `hits + 1`.  
Returns: `{ retry_after }`: 0, or the seconds to the end of the window when `hits > p_max`.

#### `cm_notice_take`

SQL: `cm_notice_take(p_key text, p_window_s integer, p_max integer)`  
Grant: service role  
Checks, in order: key of 16 to 128 characters, window and maximum of at least 1 (`body_invalid`).  
Effect: counts one call in the fixed window of the key (`cm_notice_hits`: only the key, the window and the count, purged after 2 days by `cm_daily`); past the maximum nothing is counted.  
Returns: `{ retry_after }`: 0, or the seconds to the end of the window. The key is an HMAC made by the route of the caller and the UTC day with an existing server secret, never the raw IP, and is never returned.

### Cron

#### `cm_daily`

SQL: `cm_daily(p_day date)`  
Grant: service role  
Checks, in order: none.  
Effect: replaces the day's `cm_stats_daily` rows: one per space and, for every site that has opened a space by that day, one whole-site row (`space_id` null, empty days included) with `actions` `{ removed: { <rule>: n }, mutes, space_bans, community_bans, appeals, reversed }` (removals: hides and deletes by rule, a GIF block counts its places; mutes, bans: not undone) and, on whole-site rows, `kpi` (`first_reply_s` and `first_reply_n`: median seconds from a visible post of the day to the first visible comment by another fan, and how many posts it covers; `d7_joiners` and `d7_again`: fans whose first item on the site was 7 days before, and how many posted again 2 to 7 days after it; `wap_7d` and `wap_players_7d`: posters of the 7 days ending the day and how many played a quiz of the site in them; `reports_closed`, `p0_closed`, `p0_fast`: reports resolved that day, the P0 ones, and those within an hour) and `median_review_s` (median seconds from report to resolution of the reports resolved that day, a daily job cannot keep each report so the month shows the median of the days' medians); trusted set and cleared (6.1); bands follow birthdays; quiet windows (5.3); role decay: away after 30 days, seat reopened after 60 (6.4); event rooms archived 7 days after the end; `indexable` recomputed for featured posts (section 10 without the flag); the retention purge of 9.9 and 17.12 (the only code allowed to delete audit rows, `cm.purge`); idempotent.  
Returns: `DailyResult`.

#### `cm_daily_thread`

SQL: `cm_daily_thread(p_site text, p_quiz text, p_day date)`  
Grant: service role  
Checks, in order: none.  
Effect: one post per open Lounge and day, author kind `system`, flair Daily thread, `legacy_ref = daily:{site}:{day}`; none on the hub or when no Lounge is open.  
Returns: `{ post_id, created }`.

#### `cm_digest_batch`

SQL: `cm_digest_batch(p_week date, p_limit int)`  
Grant: service role  
Checks, in order: none.  
Effect: fans with `digest_weekly` and no `cm_digest_sends` row for the week; their spaces' top 3 posts, unread replies, events of the next 7 days; skipped when empty.  
Returns: `{ users }`.

#### `cm_digest_mark`

SQL: `cm_digest_mark(p_user uuid, p_week date)`  
Grant: service role  
Checks, in order: none.  
Effect: insert `cm_digest_sends` (unique).  
Returns: `{ ok }`.

### Staff and console reads (service role behind the staff check)

#### `cm_queue`

SQL: `cm_queue(p_actor uuid, p_space bigint = null, p_site text = null, p_filter text = 'all', p_cursor text = null, p_limit int = 50)`  
Grant: service role  
Checks, in order: preamble; staff of the space, or of at least one space of the site (`forbidden`).  
Effect: none.  
Returns: `{ items, next_cursor }`: open reports clustered by target, held items, flags, escalations and open appeals; ordered by priority then age; `sla_due_at` from 1 h, 12 h, 24 h, 72 h.

#### `cm_queue_item`

SQL: `cm_queue_item(p_actor uuid, p_key text, p_radius integer = 10)`  
Grant: service role  
Checks, in order: preamble; as `cm_queue`; the key is in the queue (`not_found`).  
Effect: none.  
Returns: `CmQueueDetail`: `p_radius` (1 to 50, 10 by default) messages before and after (staff view, text of hidden items included), the author panel with the quiz plays, the reporters with tier and reliability, the appeal.

#### `cm_queue_reveal`

SQL: `cm_queue_reveal(p_actor uuid, p_key text)`  
Grant: service role  
Checks, in order: preamble; as `cm_queue`; the key is in the queue (`not_found`); not an appeal (`action_invalid`).  
Effect: one audit row, action `reveal`, on the target of the item (board S25: "Revealing is logged").  
Returns: `{ ok: true }`.

#### `cm_notice_of`

SQL: `cm_notice_of(p_actor uuid, p_user uuid, p_id bigint)`  
Grant: service role  
Checks, in order: preamble; the user has a restricting row in the bundle and it was not undone (`not_your_notice`); actor is staff of the space of the notice, or global staff (`forbidden`, reason `not_staff`).  
Effect: none.  
Returns: `CmNotice`: the statement of `cm_my_notice` for that user, read by the route that mails a heavy decision.

#### `cm_report_notifier`

SQL: `cm_report_notifier(p_actor uuid, p_report bigint)`  
Grant: service role  
Checks, in order: preamble; the report exists (`not_found`); staff of its space, or global staff for a report with no space (`forbidden`, reason `not_staff`).  
Effect: none.  
Returns: `{ email, reference }`: the email of a public notice (null for any other report) and its reference `N-YYMM-NNNN`; read by report id by the route that mails the art. 16 decision, never part of a queue item.

#### `cm_audit`

SQL: `cm_audit(p_actor uuid, p_space bigint = null, p_site text = null, p_staff uuid = null, p_action text = null, p_from timestamptz = null, p_cursor text = null, p_limit int = 50)`  
Grant: service role  
Checks, in order: preamble; owner and global admins read all; a space admin the space; a moderator the space for 30 days; a probation moderator only their own actions (`forbidden` when nothing is readable).  
Effect: none.  
Returns: `{ rows, next_cursor }`.

#### `cm_member_list`

SQL: `cm_member_list(p_actor uuid, p_space bigint, p_q text = null, p_cursor text = null, p_limit int = 50)`  
Grant: service role  
Checks, in order: preamble; staff of the space (`forbidden`).  
Effect: none.  
Returns: `{ members, next_cursor }` with tier, sanctions and notes.

#### `cm_staff_list`

SQL: `cm_staff_list(p_actor uuid, p_space bigint = null)`  
Grant: service role  
Checks, in order: preamble; global staff, or a space admin for the space (`forbidden`).  
Effect: none.  
Returns: `{ staff }` with actions in 30 days, reversal rate, appeals decided, `appeals_against` and `appeals_reversed` (decision 34), away flag.

#### `cm_application_list`

SQL: `cm_application_list(p_actor uuid, p_status text = null)`  
Grant: service role  
Checks, in order: preamble; global admin or the owner (`forbidden`).  
Effect: none.  
Returns: `{ applications }`, each with `plays` and `clean_90d` (no sanction in 90 days).

#### `cm_admin_spaces`

SQL: `cm_admin_spaces(p_actor uuid)`  
Grant: service role  
Checks, in order: preamble; global admin or the owner (`forbidden`).  
Effect: none.  
Returns: `{ spaces }` with members, weekly posters, quiet windows, staff count.

#### `cm_site_facts`

SQL: `cm_site_facts(p_actor uuid, p_site text)`  
Grant: service role  
Checks, in order: preamble; global admin or the owner (`forbidden`).  
Effect: none.  
Returns: `CmSiteFacts`: open fandom spaces, weekly active posters (mean of 2 weeks), Lounge posters; `lib/community/unlock.ts` adds the plays.

#### `cm_stats`

SQL: `cm_stats(p_actor uuid, p_site text, p_from date, p_to date, p_space bigint = null)`  
Grant: service role  
Checks, in order: preamble; global admin or the owner for a site, a space admin for a space (`forbidden`).  
Effect: none.  
Returns: `{ rows }` of `cm_stats_daily` with `actions` and `median_review_s`; the rows with `space_id` null are the whole-site rows.

#### `cm_sanction_list`

SQL: `cm_sanction_list(p_actor uuid, p_space bigint = null, p_active boolean = false)`  
Grant: service role  
Checks, in order: preamble; global staff, or a space admin for the space (`forbidden`).  
Effect: none.  
Returns: `{ sanctions }`.

#### `cm_filter_list`

SQL: `cm_filter_list(p_actor uuid)`  
Grant: service role  
Checks, in order: preamble; global admin or the owner (`forbidden`).  
Effect: none.  
Returns: `{ terms, links }`.

#### `cm_automod_log`

SQL: `cm_automod_log(p_rows jsonb)`  
Grant: service role  
Checks, in order: an array of at most 50 rows with exactly the columns of `cm_automod_decisions` and no text (`body_invalid`).  
Effect: append the rows to `cm_automod_decisions`. The route calls it after the answer and never fails the write when it fails (AUTOMOD-1 piece 1).  
Returns: the number of rows written.

#### `cm_automod_escalate`

SQL: `cm_automod_escalate(p_site text, p_space bigint, p_author uuid, p_category text, p_reason text, p_surface text, p_snapshot jsonb)`  
Grant: service role  
Checks, in order: the author exists (`not_found`).  
Effect: a P0 `cm_reports` row (source `filter`, `legal_hold` true) with the refused text and the recent texts as the snapshot, and the p0 alert. The only case where a refused text is kept (AUTOMOD-1 piece 4).  
Returns: `{ report_id }`.

#### `cm_automod_rule_set`

SQL: `cm_automod_rule_set(p_actor uuid, p_id text, p_mode text, p_note text = null)`  
Grant: service role  
Checks, in order: preamble; owner or global admin (`forbidden`); mode in (on, shadow, off) (`body_invalid`).  
Effect: upsert `cm_automod_rules`; one `cm_mod_actions` row.  
Returns: `{ id, mode, note }`.

#### `cm_automod_overview`

SQL: `cm_automod_overview(p_actor uuid)`  
Grant: service role  
Checks, in order: preamble; owner or global admin (`forbidden`).  
Effect: none.  
Returns: `{ rules, counts }`: the overrides of `cm_automod_rules` and, per rule and mode, the decisions of the last 7 days.

#### `cm_automod_purge`

SQL: `cm_automod_purge()`  
Grant: service role  
Checks, in order: none.  
Effect: delete the `cm_automod_decisions` rows older than 730 days that are not under legal hold. The daily cron calls it after `cm_daily`.  
Returns: `{ purged }`.

### Reads for a signed-in viewer (`auth.uid()`)

#### `cm_viewer_state`

SQL: `cm_viewer_state(p_site text)`  
Grant: authenticated  
Checks, in order: `auth.uid()` set.  
Effect: none.  
Returns: `CmViewerState`: onboarded, `age_lock` (own only), rules, `rules_accepted_at` (`cm_profiles.rules_accepted_at`) and `age_declared_at` (`cm_age.declared_at`), both ISO UTC or null before onboarding and printed by Settings as "Your record", active sanctions with notice ids, prefs, joined spaces with tier and unread dot, unread count, staff flags.

#### `cm_topic_ok`

SQL: `cm_topic_ok(p_topic text)`  
Grant: authenticated  
Checks, in order: none (returns false for a guest).  
Effect: none (the Realtime policy function).  
Returns: `boolean`: `cm:c:{id}` for a readable chat room that is not a board, `cm:u:{uuid}` for the own id only.

#### `cm_history`

SQL: `cm_history(p_channel bigint, p_before_seq bigint = null, p_after_seq bigint = null, p_limit int = 50)`  
Grant: authenticated  
Checks, in order: channel readable: member without a ban or age hold, staff for a mod room, never a board (`not_member`).  
Effect: none.  
Returns: `CmHistory`: messages in seq order (hidden and deleted are tombstones without text, a held message only for its author), pins, the room state, and correction 7 join lines.

#### `cm_around`

SQL: `cm_around(p_channel bigint, p_seq bigint, p_radius int = 25)`  
Grant: authenticated  
Checks, in order: as `cm_history`; radius at most 50.  
Effect: none.  
Returns: `CmHistory` around the seq.

#### `cm_member_search`

SQL: `cm_member_search(p_space bigint, p_prefix text)`  
Grant: authenticated  
Checks, in order: member of the space or global staff (`not_member`).  
Effect: none.  
Returns: `{ members }`: 8 rows, never Team, never a fan who blocked the viewer.

#### `cm_reactors`

SQL: `cm_reactors(p_message bigint, p_reaction text)`  
Grant: authenticated  
Checks, in order: message exists (`not_found`); readable and visible (`not_member`).  
Effect: none.  
Returns: `{ users, total }`: 20 rows, never a fan who blocked the viewer.

#### `cm_my_notice`

SQL: `cm_my_notice(p_id bigint)`  
Grant: authenticated  
Checks, in order: the viewer is the target of a restricting action of the bundle and it was not undone (`not_your_notice`).  
Effect: none.  
Returns: `CmNotice`: what we did, the rule, the facts, how we decided, the content (its author only), the appeal state; never the handle of the staff member.

#### `cm_my_reports`

SQL: `cm_my_reports()`  
Grant: authenticated  
Checks, in order: `auth.uid()` set.  
Effect: none.  
Returns: `{ total, led_to_action, month, items }` for the current month.

#### `cm_my_blocks`

SQL: `cm_my_blocks()`  
Grant: authenticated  
Checks, in order: `auth.uid()` set.  
Effect: none.  
Returns: `{ blocks }`.

#### `cm_sticker_list`

SQL: `cm_sticker_list()`  
Grant: anon, authenticated  
Checks, in order: none (a guest sees the free stickers open).  
Effect: none.  
Returns: `{ stickers }`: every active sticker in display order, each `{ id, name, alt, free, unlocked, unlocked_at, is_new, label, threshold }`; `is_new` is an unlock never seen.

#### `cm_sticker_sync`

SQL: `cm_sticker_sync(p_actor uuid)`  
Grant: service role  
Checks, in order: preamble.  
Effect: for each sticker to earn that the member does not hold, counts the rule from the games that exist (reads only) and writes the unlock when the count reaches the threshold; no XP, badge or play is written, an unlock is never taken back.  
Returns: `{ unlocked, progress }`: the ids written by this call, and `{ have, need }` for each rule not yet earned.

#### `cm_sticker_seen`

SQL: `cm_sticker_seen(p_actor uuid, p_sticker text)`  
Grant: service role  
Checks, in order: preamble.  
Effect: stamps `seen_at` of the member's own unlock when it was never seen; anything else changes nothing.  
Returns: `{ ok }`.

#### `cm_my_export`

SQL: `cm_my_export(p_actor uuid)`  
Grant: service role  
Checks, in order: preamble.  
Effect: none.  
Returns: `CmMyExport`: the fan's own posts, comments and messages, newest first, at most 2000 of each (`truncated`); the route `GET /api/community/me/export` limits calls with `cm_rate_take`, bucket `export`, 3 an hour.

### Reads for everyone

#### `cm_post_comments`

SQL: `cm_post_comments(p_post bigint, p_sort text = 'top', p_cursor text = null, p_limit int = 50)`  
Grant: anon, authenticated  
Checks, in order: post visible to the viewer (else an empty page).  
Effect: none.  
Returns: `CmCommentPage`: 50 top-level comments (Top: hearts then older first; New), each with up to 3 children inline and `more_children`; hidden and deleted comments keep their place without text.

#### `cm_comment_children`

SQL: `cm_comment_children(p_parent bigint, p_cursor text = null, p_limit int = 20)`  
Grant: anon, authenticated  
Checks, in order: none.  
Effect: none.  
Returns: `{ comments, next_cursor }`: the direct children of a comment from offset `p_cursor` (default 3, after the 3 inline ones).

#### `cm_request_board`

SQL: `cm_request_board(p_site text)`  
Grant: anon, authenticated  
Checks, in order: none.  
Effect: none.  
Returns: `{ rows, votes_left }`: per target exact votes, active voters, eligible voters, moderators ready, the viewer's vote; `votes_left` null for a guest.

#### `cm_public_staff`

SQL: `cm_public_staff(p_site text)`  
Grant: anon, authenticated  
Checks, in order: none.  
Effect: none.  
Returns: `{ staff }`: handle, flair and where (a space name, or "All spaces" for global staff) of the active staff of the site; never a moderator on probation or away for 30 days (R of U1 item 3).

#### `cm_legacy_post`

SQL: `cm_legacy_post(p_ref text)`  
Grant: anon, authenticated  
Checks, in order: none.  
Effect: none.  
Returns: `{ space_slug, post_id, slug, status }` of the post with that `legacy_ref` (`thread:<id>` and `blog:<id>` from C08, `daily:<site>:<day>` for the daily thread), null when there is none or the post is held (R-C-2).

#### `cm_profile_card`

SQL: `cm_profile_card(p_user uuid, p_space bigint = null)`  
Grant: anon, authenticated  
Checks, in order: none.  
Effect: none.  
Returns: `CmProfileCard` or null (unknown, banned or Team account): author, `level` (`xp` and `site_id`: the XP of the site of the space asked for, `profiles.xp` for kpop and `world_memberships.xp` for the others; null without a space), `since` (join date in the space asked for), bias, up to 3 badges (the pinned one, `profiles.pinned_badge_id`, first, then the newest) and `bio`, always null (R-C-3, CM-PC01: the key stays, the card is the same at every age).

#### `cm_user_spaces`

SQL: `cm_user_spaces(p_user uuid, p_site text)`  
Grant: anon, authenticated  
Checks, in order: none.  
Effect: none.  
Returns: `{ spaces }`: slug, name and staff flair of the active spaces of the user on the site; staff rows only when the user is staff, not on probation and not away, and every row when the viewer is the user (R-C-5).

#### `cm_list_spaces`

SQL: `cm_list_spaces(p_site text = null)`  
Grant: anon, authenticated  
Checks, in order: none.  
Effect: none.  
Returns: `{ spaces }`: not closed, with `posted_today`, `last_message_at`, the staff row (Owner, Admin, Mod).

#### `cm_get_space`

SQL: `cm_get_space(p_site text, p_slug text)`  
Grant: anon, authenticated  
Checks, in order: none.  
Effect: none.  
Returns: `{ space, channels } | null`: archived rooms and, unless the viewer is staff of the site, staff rooms are left out.

#### `cm_board`

SQL: `cm_board(p_space bigint, p_sort text = 'new', p_window text = null, p_flair text = null, p_q text = null, p_cursor text = null, p_limit int = 20)`  
Grant: anon, authenticated  
Checks, in order: space not closed (`space_not_found`).  
Effect: none.  
Returns: `{ posts, next_cursor }`: visible posts and the viewer's own held posts; New puts pinned posts first; Top uses `p_window`.

#### `cm_get_post`

SQL: `cm_get_post(p_post bigint)`  
Grant: anon, authenticated  
Checks, in order: none.  
Effect: none.  
Returns: `CmPostFull | null`: a deleted post answers with its tombstone, a held post only for its author.

#### `cm_list_events`

SQL: `cm_list_events(p_space bigint = null, p_site text = null)`  
Grant: anon, authenticated  
Checks, in order: none.  
Effect: none.  
Returns: `{ events }`: scheduled and not over, scheduled or done and over for less than 24 hours (the Ended card, "Read the room"), and cancelled and not yet over (the Cancelled card), ordered by start, each with the reminder count, whether the viewer reminded, `live` (scheduled, started, not over), `spoiler_room`, `cancelled_by` (a handle, never a user id) and `cancel_note`.


## 5. Errors

SQL raises `cm:<code>`; the route answers `{ error: code, ...fields }` with the status below (`errorAnswer()` in `server/rpc.ts`). Extra fields: `retry_after` (seconds), `until` (ISO time), `rule`, `reason` (a short code, never prose), `care` (true when the picker or composer shows the care card), `notice` (the notice id), `current` (the current rules version), `missing` (what an opening still needs), `limit` (the number that was exceeded). A route-only code is never raised by SQL. An unknown SQL error is 500 `internal` with no detail; a missing function or table is 503 `not_live` (fail closed).

| Code | HTTP | Extra fields | Raised by |
|---|---|---|---|
| `unauthorized` | 401 | none | see the entries of section 4 |
| `team_account` | 403 | none | `cm_grant_role`, `cm_staff_set` |
| `platform_banned` | 403 | none | see the entries of section 4 |
| `forbidden` | 403 | `reason` | `cm_invite_create`, `cm_send`, `cm_edit_message`, `cm_pin`, `cm_post_create`, `cm_post_edit` and 41 more |
| `permission_denied` | 403 | none | the route |
| `not_found` | 404 | none | `cm_edit_message`, `cm_delete_message`, `cm_react`, `cm_pin`, `cm_message_ctx`, `cm_post_edit` and 24 more |
| `not_live` | 503 | none | the route |
| `internal` | 500 | none | the route |
| `not_onboarded` | 403 | none | `cm_accept_rules`, `cm_set_prefs`, `cm_join`, `cm_grant_role`, `cm_vote_request`, `cm_apply` |
| `age_locked` | 409 | none | `cm_onboard` |
| `age_invalid` | 422 | none | `cm_onboard` |
| `under_age` | 403 | none | `cm_join` |
| `rules_stale` | 409 | `current` | `cm_onboard`, `cm_accept_rules`, `cm_join` |
| `space_not_found` | 404 | none | `cm_join`, `cm_post_create`, `cm_mod_act`, `cm_rest_dismiss`, `cm_probation_review`, `cm_board` |
| `space_not_open` | 409 | none | `cm_join`, `cm_send`, `cm_post_create`, `cm_comment`, `cm_channel_create` |
| `space_resting` | 409 | none | `cm_join`, `cm_send`, `cm_react`, `cm_post_create`, `cm_comment` |
| `invite_required` | 403 | none | `cm_join` |
| `invite_invalid` | 403 | none | `cm_redeem_invite` |
| `no_stamp` | 409 | none | `cm_join`, `cm_grant_role` |
| `community_banned` | 403 | `until`, `notice` | `cm_join`, `cm_send` |
| `space_banned` | 403 | `until`, `notice` | `cm_join`, `cm_send` |
| `muted` | 403 | `until`, `rule`, `notice` | `cm_send` |
| `not_member` | 403 | none | `cm_set_prefs`, `cm_leave`, `cm_send`, `cm_react`, `cm_mark_read`, `cm_post_create` and 10 more |
| `last_admin` | 409 | none | `cm_leave` |
| `channel_not_found` | 404 | none | `cm_send`, `cm_room_state`, `cm_event_upsert` |
| `channel_closed` | 409 | `reason` | `cm_send`, `cm_react`, `cm_post_create` |
| `channel_not_chat` | 409 | none | `cm_send` |
| `role_required` | 403 | none | `cm_send` |
| `account_too_new` | 403 | `retry_after` | `cm_send` |
| `slow_mode` | 429 | `retry_after` | `cm_send` |
| `rate_limited` | 429 | `retry_after`, `limit` | `cm_send`, `cm_react`, `cm_post_create`, `cm_post_edit`, `cm_comment`, `cm_comment_edit` and 1 more |
| `mention_limit` | 422 | `limit` | `cm_send`, `cm_comment` |
| `reply_invalid` | 422 | none | `cm_send`, `cm_comment` |
| `duplicate` | 409 | none | `cm_invite_create`, `cm_send`, `cm_comment`, `cm_filter_propose` |
| `body_invalid` | 422 | none | `cm_invite_create`, `cm_send`, `cm_edit_message`, `cm_react`, `cm_post_create`, `cm_comment` and 16 more |
| `too_long` | 422 | `limit` | `cm_send`, `cm_post_create`, `cm_comment`, `cm_report`, `cm_appeal` |
| `edit_window` | 403 | none | `cm_edit_message`, `cm_comment_edit` |
| `edit_held` | 422 | none | `cm_post_edit`, `cm_comment_edit` |
| `not_author` | 403 | none | `cm_edit_message`, `cm_delete_message`, `cm_post_edit`, `cm_post_delete`, `cm_comment_edit`, `cm_comment_delete` |
| `blocked` | 403 | none | `cm_send`, `cm_react`, `cm_comment`, `cm_heart` |
| `flair_invalid` | 422 | none | `cm_post_create`, `cm_mod_act` |
| `title_invalid` | 422 | none | `cm_post_create` |
| `blog_too_short` | 422 | `limit` | `cm_post_create` |
| `poll_locked` | 403 | none | `cm_post_create` |
| `poll_invalid` | 422 | none | `cm_post_create` |
| `poll_closed` | 409 | none | `cm_poll_vote` |
| `already_voted` | 409 | none | `cm_poll_vote` |
| `option_invalid` | 422 | none | `cm_poll_vote` |
| `post_locked` | 409 | none | `cm_comment` |
| `spoiler_invalid` | 422 | none | `cm_post_create`, `cm_mod_act` |
| `cover_invalid` | 422 | none | `cm_post_create` |
| `reason_invalid` | 422 | none | `cm_report` |
| `already_reported` | 409 | none | `cm_report` |
| `report_paused` | 429 | `until` | `cm_report` |
| `cannot_report_self` | 422 | none | `cm_report` |
| `cannot_block_self` | 422 | none | `cm_block` |
| `target_protected` | 403 | none | `cm_mod_act` |
| `reason_required` | 422 | none | `cm_mod_act`, `cm_gif_block` |
| `rule_required` | 422 | none | `cm_mod_act`, `cm_gif_block` |
| `action_invalid` | 422 | none | `cm_mod_act`, `cm_mod_undo`, `cm_channel_update`, `cm_revoke_role`, `cm_apply_withdraw`, `cm_space_set_status` and 6 more |
| `duration_invalid` | 422 | none | `cm_mod_act`, `cm_channel_create`, `cm_channel_update`, `cm_event_upsert` |
| `appeal_expired` | 409 | none | `cm_appeal` |
| `appeal_exists` | 409 | none | `cm_appeal` |
| `appeal_closed` | 409 | none | `cm_appeal_decide` |
| `not_your_notice` | 404 | none | `cm_appeal`, `cm_notice_of`, `cm_my_notice` |
| `note_required` | 422 | none | `cm_appeal_decide` |
| `undo_expired` | 409 | none | `cm_mod_undo` |
| `aal2_required` | 403 | none | the route |
| `not_eligible` | 403 | `reason` | `cm_grant_role`, `cm_vote_request`, `cm_apply` |
| `vote_limit` | 409 | `limit` | `cm_vote_request` |
| `has_open_space` | 409 | none | `cm_vote_request` |
| `target_unknown` | 404 | none | `cm_vote_request`, `cm_apply`, `cm_space_create` |
| `application_open` | 409 | none | `cm_apply` |
| `slug_invalid` | 422 | none | `cm_channel_create`, `cm_space_create` |
| `slug_reserved` | 422 | none | `cm_space_create` |
| `slug_taken` | 409 | none | `cm_channel_create`, `cm_space_create` |
| `group_taken` | 409 | none | `cm_space_create` |
| `limit_reached` | 409 | `limit` | `cm_pin`, `cm_post_pin`, `cm_channel_create` |
| `unlock_incomplete` | 409 | `missing` | `cm_space_set_status` |
| `rules_extra_invalid` | 422 | none | `cm_space_update` |
| `flag_off` | 404 | none | the route |
| `bad_origin` | 403 | none | the route |
| `bad_shape` | 400 | none | the route |
| `unauthenticated` | 401 | none | the route |
| `blocked_term` | 422 | `care` | the route |
| `link_blocked` | 422 | none | the route |
| `contact_blocked` | 422 | none | the route |
| `gif_off` | 404 | none | the route |
| `gif_locked` | 403 | `reason` | `cm_send`, `cm_post_create`, `cm_comment` |
| `gif_not_here` | 403 | none | `cm_send` |
| `gif_invalid` | 422 | none | `cm_send`, `cm_post_create`, `cm_comment`, `cm_gif_media_upsert`, `cm_gif_block` |
| `gif_blocked` | 422 | none | `cm_send`, `cm_post_create`, `cm_comment` |
| `gif_rate` | 429 | `retry_after` | `cm_send`, `cm_comment` |
| `gif_limit` | 422 | none | `cm_post_create` |
| `term_blocked` | 422 | `care` | the route |
| `provider_error` | 502 | none | the route |

## 6. Routes

Every route is `dynamic = 'force-dynamic'`. Order of every write route: (1) flag check, `404` when off; (2) Origin equals the site origin, else `403 bad_origin`; (3) JSON shape (zod, strict), else `400 bad_shape`; (4) verified user (`supabase.auth.getUser()`, never `getSession` alone), else `401 unauthenticated`; staff routes also need `aal2` (`403 aal2_required`) and answer `404` to everyone who is not staff; (5) the filters of `lib/community/filters` (block: `422 blocked_term`, `link_blocked` or `contact_blocked` with the engine's `message`, nothing stored, `cm_filter_hit` written; hold and flag: the category goes to the RPC as `p_hold` or `p_flag`; care: the private card); (6) the RPC; (7) the Realtime sends and emails the RPC's `effects` ask for, never failing the write; (8) the JSON answer: the stored redacted row, or the error body. Reads: `GET` routes call the read RPCs with the user client. The `fans` route (`/api/community/fans`) is unchanged and answers whatever the flag says.

| Method | Path | Who | Flag | Lane | RPCs | Body | Notes |
|---|---|---|---|---|---|---|---|
| GET | `/api/community/me` | anyone | community | C | `cm_viewer_state` |  | guest: { signed_in: false } |
| POST | `/api/community/onboard` | signed_in | community | C | `cm_onboard` | `OnboardBody` | correction 5: carries the two alerts; under 13 starts the passport deletion |
| PATCH | `/api/community/me/prefs` | signed_in | community | C | `cm_set_prefs` | `PrefsBody` | correction 5 |
| POST | `/api/community/rules/accept` | signed_in | community | C | `cm_accept_rules` | `RulesAcceptBody` | correction 6 |
| POST | `/api/community/spaces/[id]/join` | signed_in | community | C | `cm_join`, `cm_redeem_invite` | `JoinBody` | calls ensure_membership first on anime and hub |
| POST | `/api/community/spaces/[id]/leave` | member | community | C | `cm_leave` |  |  |
| POST | `/api/community/invites/redeem` | signed_in | community | C | `cm_redeem_invite` | `InviteRedeemBody` |  |
| GET, POST | `/api/community/channels/[id]/messages` | member | chat | B | `cm_history`, `cm_around`, `cm_send`, `cm_filter_hit`, `cm_automod_log`, `cm_automod_escalate` | `SendBody` | GET: before, after, around, limit |
| PATCH, DELETE | `/api/community/messages/[id]` | author | chat | B | `cm_edit_message`, `cm_delete_message` | `EditMessageBody` |  |
| GET, POST | `/api/community/messages/[id]/reactions` | member | chat | B | `cm_reactors`, `cm_react` | `ReactBody` |  |
| POST | `/api/community/posts/[id]/pin` | staff_aal2 | community | C | `cm_post_pin` | `PinBody` | R-C-6: a post is pinned here, not through /api/community/mod/actions (pin is not a cm_mod_act action) |
| GET | `/api/community/me/export` | signed_in | community | C | `cm_my_export`, `cm_rate_take` |  | R-C-7: JSON download of the fan's own posts, comments and messages; bucket `export`, 3 an hour |
| POST | `/api/community/messages/[id]/pin` | staff_aal2 | chat | B | `cm_pin` | `PinBody` |  |
| POST | `/api/community/channels/[id]/read` | member | chat | B | `cm_mark_read` | `ReadBody` |  |
| GET | `/api/community/spaces/[id]/members` | member | community | C | `cm_member_search` |  | q= mention search |
| GET, POST | `/api/community/spaces/[id]/posts` | anyone | community | C | `cm_board`, `cm_post_create`, `cm_filter_hit`, `cm_automod_log`, `cm_automod_escalate` | `PostBodyIn` | POST: members |
| GET, PATCH, DELETE | `/api/community/posts/[id]` | anyone | community | C | `cm_get_post`, `cm_post_edit`, `cm_post_delete` | `PostBodyIn` | PATCH and DELETE: author |
| GET, POST | `/api/community/posts/[id]/comments` | anyone | community | C | `cm_post_comments`, `cm_comment_children`, `cm_comment`, `cm_filter_hit`, `cm_automod_log`, `cm_automod_escalate` | `CommentBodyIn` | POST: members |
| PATCH, DELETE | `/api/community/comments/[id]` | author | community | C | `cm_comment_edit`, `cm_comment_delete` | `EditMessageBody` |  |
| POST | `/api/community/hearts` | member | community | C | `cm_heart` | `HeartBody` |  |
| POST | `/api/community/polls/[id]/vote` | member | community | C | `cm_poll_vote` | `PollVoteBody` |  |
| POST | `/api/community/share-result` | signed_in | chat | B | `cm_send` | `ShareResultBody` |  |
| GET | `/api/community/cards/quiz` | anyone | chat | B | none |  | resolves a pasted quiz URL of the allowed site |
| POST | `/api/community/reports` | signed_in | community | D | `cm_report` | `ReportBody` |  |
| GET | `/api/community/reports` | signed_in | community | D | `cm_my_reports` |  | Settings: your reports |
| POST | `/api/community/notice` | anyone | community | D | `cm_report`, `cm_notice_take` | `NoticeFormBody` | public form, IP-hash limiter, honeypot field `website` |
| GET, POST | `/api/community/blocks` | signed_in | community | C | `cm_block`, `cm_my_blocks` | `BlockBody` |  |
| GET, POST | `/api/community/requests` | anyone | community | C | `cm_request_board`, `cm_vote_request` | `RequestBody` | POST: eligible voters |
| GET, POST | `/api/community/apply` | adult_18 | community | D | `cm_apply`, `cm_apply_withdraw`, `cm_apply_status` | `ApplyBody` | GET: the fan's own application and eligibility (CmApplyStatus) |
| GET | `/api/community/notices/[id]` | notice_owner | community | D | `cm_my_notice` |  |  |
| POST | `/api/community/notices/[id]/appeals` | notice_owner | community | D | `cm_appeal` | `AppealBody` |  |
| POST | `/api/community/events` | staff_aal2 | community | C | `cm_event_upsert`, `cm_list_events` | `EventBody` |  |
| POST | `/api/community/events/[id]/remind` | member | community | C | `cm_event_remind` |  |  |
| GET, POST | `/api/community/mod/queue` | staff_aal2 | community | D | `cm_queue`, `cm_queue_item`, `cm_queue_claim`, `cm_queue_reveal` |  | 404 for everyone else; GET key= with radius= (10 to 50); POST { reveal: key } logs one audit line |
| POST | `/api/community/mod/actions` | staff_aal2 | community | D | `cm_mod_act`, `cm_mod_undo`, `cm_notice_of`, `cm_report_notifier` | `ModActBody` | cm_notice_of builds the statement of the heavy-case email |
| GET | `/api/community/mod/log` | staff_aal2 | community | D | `cm_audit` |  |  |
| GET, POST | `/api/community/mod/appeals/[id]` | staff_aal2 | community | D | `cm_appeal_decide` |  |  |
| GET, POST, PATCH | `/api/community/mod/channels` | staff_aal2 | community | D | `cm_channel_create`, `cm_channel_update` |  |  |
| GET, PATCH | `/api/community/mod/spaces/[id]` | staff_aal2 | community | D | `cm_space_update`, `cm_member_list`, `cm_member_note` |  |  |
| GET, POST | `/api/community/mod/filters/propose` | staff_aal2 | community | D | `cm_filter_propose` |  | a space staff member proposes a term or a link; global staff decide in the console |
| GET, POST | `/api/community/mod/roles` | staff_aal2 | community | D | `cm_grant_role`, `cm_revoke_role`, `cm_staff_list` |  |  |
| POST | `/api/community/mod/gifs/block` | staff_aal2 | gifs | D | `cm_gif_block` | `ModGifBlockBody` |  |
| GET, POST, PATCH, DELETE | `/api/admin/community/[...path]` | owner_admin | community | D | `cm_space_create`, `cm_space_set_status`, `cm_staff_set`, `cm_filter_upsert`, `cm_link_upsert`, `cm_rules_extra_approve`, `cm_application_decide`, `cm_application_list`, `cm_admin_spaces`, `cm_site_facts`, `cm_stats`, `cm_sanction_list`, `cm_filter_list`, `cm_invite_create`, `cm_user_by_handle`, `cm_probation_review`, `cm_filter_proposals`, `cm_filter_decide`, `cm_rest_dismiss`, `cm_automod_rule_set`, `cm_automod_overview` |  | requireAdmin(api) at aal2: spaces, status, staff (by handle), staff/probation, applications, requests, filters, links, sanctions, stats, invites |
| GET, POST, DELETE | `/api/admin/community/gifs` | owner_admin | gifs | D | `cm_gif_unblock`, `cm_gif_term_upsert`, `cm_gif_blocklist`, `cm_gif_block_list` |  | blocked GIFs and search words; GET /gifs/[id]/still returns a blocked still, no-store |
| GET | `/api/cron/community-daily-thread` | cron | community | D | `cm_daily_thread` |  | 20 0 * * * UTC, answers disabled when the flag is off |
| GET | `/api/community/people/[id]/card` | anyone | community | C | `cm_profile_card` |  | R-C-19: the public card of a member; `space` in the query gives the site XP, the join date and the staff flair |
| GET, POST | `/api/community/digest/unsubscribe` | anyone | community | D | `cm_set_prefs` |  | one-click unsubscribe of the weekly digest (RFC 8058); account id and an HMAC of it in the query, no session |
| GET | `/api/cron/community-daily` | cron | community | D | `cm_daily`, `cm_automod_purge` |  | 35 3 * * * UTC |
| GET | `/api/cron/community-digest` | cron | community | D | `cm_digest_batch`, `cm_digest_mark` |  | 17 8 * * 1 UTC, also needs NET_COMMUNITY_EMAIL |
| POST | `/api/community/gifs/search` | member | gifs | B | `cm_gif_gate`, `cm_rate_take`, `cm_gif_media_upsert`, `cm_gif_blocklist`, `cm_filter_hit` | `GifSearchBody` |  |
| POST | `/api/community/gifs/trending` | member | gifs | B | `cm_gif_gate`, `cm_rate_take`, `cm_gif_media_upsert`, `cm_gif_blocklist` | `GifTrendingBody` |  |
| GET | `/api/community/gifs/m/[provider]/[id]/[rendition]` | anyone | gifs | B | none |  | the media proxy; reads cm_gif_media with the service role |
| GET | `/api/community/stickers` | signed_in | chat | B | `cm_sticker_list` |  | CM-ST01: the 16 stickers, open or locked for the viewer |
| POST | `/api/community/stickers/sync` | signed_in | chat | B | `cm_sticker_sync` |  | CM-ST01: writes the unlocks earned, answers the new ids and the progress of the others; no body |
| POST | `/api/community/stickers/seen` | signed_in | chat | B | `cm_sticker_seen` | `StickerSeenBody` | CM-ST01: the member opened a new sticker |

Route bodies (types of `contract.types.ts`): `OnboardBody` is `{ birth_ym: "YYYY-MM-01", rules_version, bell_mentions?, digest_weekly? }` and answers `{ band, locked, start_deletion, next }`; `PrefsBody` is any of `bell_mentions`, `digest_weekly`, `gif_autoplay`, and `space` with `space_notif`; `SendBody` is `{ kind, body?, reply_to?, client_nonce, embed?, gif? }`; `gif` is `{ p, id, alt?, spoiler? }` and nothing else (any other key, a URL included, is `400 bad_shape`); `ModActBody` carries the whole decision (`actions` array, one `rule`, one `reason`, optional `report`); the others are listed in the file. `MeResponse` is `CmViewerState` plus `{ gifs: { on }, site_id, chat_on }`; a guest gets `{ signed_in: false, gifs: { on }, site_id, chat_on }`.

**Stickers (CM-ST01, CM-ST02).** A sticker is sent through `POST /api/community/channels/[id]/messages` with `kind: "sticker"`, `embed: { kind: "sticker", id }`, a `client_nonce` and optionally `reply_to`; any `body`, `gif` or extra key is refused (`400 bad_shape`, `gif_invalid` for a GIF), an id outside the closed list of 16 is `422 body_invalid`, and an id the member has not unlocked is `403 forbidden` with `reason: "sticker_locked"` (the server alone judges the unlock). It then follows the path of a text message with no filter step (there is no text): flag, Origin, user, `cm_send` (membership, sanctions, room lock, slow mode, chat limits, blocks of a reply) and the sticker limits (new 1 per 30 s and 10 an hour, member 2 and 30, trusted 3 and 60, staff none), the third same sticker in a row is `409 duplicate`, a room whose write right is owner or cards refuses it. A sticker cannot be edited (`403 forbidden`, reason `sticker`) and can be deleted; a report of a sticker keeps its id in the snapshot. Stickers are for rooms only: the DM send (CM-DM01) has no route in this contract yet. The three sticker routes answer `404 flag_off` when the chat flag is off; `GET` reads with the viewer's own client, the two `POST` routes check the Origin and a Team account, and the actor is always the session's user.

**GIF routes (17.4 and 17.6).** `POST /api/community/gifs/search` and `/trending` run: flag and provider (404); Origin; strict body; `getUser`; `cm_gif_gate` (anything but `ok` is `403 gif_locked` with `reason`); `cm_rate_take` buckets `gif_search` 60 s and 30, `gif_search_day` 24 h and 300, `gif_trending` 60 s and 20 (`429 rate_limited`); `filterGifQuery` (`422 term_blocked`, `care`); the cached provider call; `filterGifMeta` on every result; `cm_gif_blocklist`; `cm_gif_media_upsert`. The media route reads `cm_gif_media` with the service role and forwards nothing of the viewer. A write that carries a GIF re-reads the media row: older than 24 hours is re-resolved first.

## 7. Realtime

Broadcast on private topics, sent by the server (`lib/community/server/send.ts`) after the database write, 4 second timeout, never failing the write; the client closes gaps by `seq`. No presence, no typing, no Postgres Changes. A payload is under 4 KB and never carries an email, an age, a band, an IP hash or a held item.

| Topic | Who may join (`cm_topic_ok`) | Events |
|---|---|---|
| `cm:c:{channel_id}` | a reader of the room: active member without a ban or age hold, staff for a mod room; never a board | `m` new visible message (`RtMessage`: the redacted row), `e` edit or removed GIF (`RtEdit`), `d` removed (`RtRemoved`: deleted or hidden, no text), `r` reaction counts (`RtReactions`), `p` pins (`RtPins`), `s` room state (`RtRoomState`), `gif_removed` (`RtGifRemoved`: `{p, id}`) |
| `cm:u:{user_id}` | that user only | `n` a notification arrived (`RtNotification`), `k` kick (`RtKick`: muted, banned or lifted: close the composer or leave the room) |

What triggers each event: `m` after `cm_send` (visible), after an `approve` or a `restore` (`effects.restored`); `e` after `cm_edit_message`; `d` after `cm_delete_message` and a hide (`effects.removed`); `r` after `cm_react`; `p` after `cm_pin`; `s` after `cm_channel_update`, a lock or slow mode (`effects.room_state`); `gif_removed` once per room of `effects.gif_channels` (at most 50) after `cm_gif_block`; `n` once per `effects.pings` entry; `k` once per `effects.kicks` entry. A held message and a hidden one are never sent as `m`.

## 8. Notifications

Rows go to `creator_notifications` (C06) with `group_key` and `sources`; the ids a renderer needs travel in each `sources` entry as `{actor, ref, at, payload}` (decision 24). A reply or comment row is grouped while unread: the same `group_key` adds a source ("@sol_moa and 2 others replied"). None is made for yourself, for a Team account, for a fan who muted or blocked the actor, when the recipient's `bell_mentions` is false or their `cm_members.notif` is `none`, or for a held item.

| Type | Made by | Group key | Category |
|---|---|---|---|
| `cm_mention` | `cm_send`, `cm_comment` for each mentioned active member (not the one who gets the reply row) | `mention:message:{id}`, `mention:comment:{id}` | community |
| `cm_reply` | `cm_send` with `p_reply_to` (to the parent's author); `cm_comment` with `p_parent` (to the comment's author: correction 8) | `reply:message:{parent}`, `reply:comment:{parent}` | community |
| `cm_comment` | `cm_comment` without a parent (to the post's author) | `comment:post:{post}` | community |
| `cm_space` | `cm_space_set_status` (opening: to those who asked; resting: to the members) | `space:{id}:{status}` | community |
| `cm_role` | `cm_grant_role`, `cm_revoke_role`, `cm_daily` (seat reopened) | `role:{space}` | service |
| `cm_mod` | `cm_mod_act`, `cm_report` auto-hide, `cm_gif_block`: one per notice (bundle) | `mod:bundle:{bundle}` | service |
| `cm_appeal` | `cm_appeal_decide` | `appeal:{id}` | service |

## 9. Constants

### Report reasons (9.3, 9.4) and auto-hide

| Code | Text | Priority | Target | Auto-hide rule | Fast hide |
|---|---|---|---|---|---|
| `insult` | Insult or harassment | P1 | 12 hours | R1 | no |
| `hate` | Hate | P1 | 12 hours | R1 | no |
| `sexual` | Sexual content | P1 | 12 hours | R4 | no |
| `minor_risk` | Someone may be in danger | P0 | 1 hour | R4 | yes |
| `private_life` | Private life or rumours about an idol | P2 | 24 hours | R2 | no |
| `sasaeng` | Location, schedule or private info (sasaeng) | P0 | 1 hour | R3 | yes |
| `spam` | Spam | P2 | 24 hours | R9 | no |
| `spoiler` | Untagged spoiler | P2 | 24 hours | R8 | no |
| `lyrics` | Lyrics or copied content | P3 | 72 hours | R7 | no |
| `self_harm` | Someone may hurt themselves | P0 | 1 hour | none | no |
| `illegal` | Illegal content | P1 | 12 hours | LAW | no |
| `impersonation` | Pretending to be someone | P2 | 24 hours | R1 | no |
| `other` | Something else | P3 | 72 hours | none | no |

Auto-hide (9.3): enough distinct reporters with established accounts, within a recent window, hide the item for everyone pending review; a trusted reporter weighs more; `minor_risk` and `sasaeng` need fewer reporters. A reporter whose recent reports were all dismissed is paused for 7 days. The exact values are in the internal moderation notes. Filter holds and flags make queue rows with these priorities: `private_life` P2 (private_life), `sasaeng` P0 (sasaeng), `contact` P1 (other), `self_harm` P0 (self_harm), `lyrics` P3 (lyrics), `spam` P2 (spam). Repeated contact-detail blocks in a short time make a P1 flag.

### Action list (`cm_mod_actions.action`)

| Action | Through | Notice | Lowest rank |
|---|---|---|---|
| `hide` | `cm_mod_act` | yes | probation |
| `restore` | `cm_mod_act` | no | probation |
| `approve` | `cm_mod_act` | no | probation |
| `delete` | `cm_mod_act` | yes | moderator |
| `warn` | `cm_mod_act` | yes | probation |
| `mute` | `cm_mod_act` | yes | probation (1 h, 24 h), moderator (7 d) |
| `unmute` | `cm_mod_act` | no | probation |
| `ban` | `cm_mod_act` | yes | moderator (7 d, 30 d), space admin (permanent) |
| `unban` | `cm_mod_act` | no | moderator |
| `community_mute` | `cm_mod_act` | yes | global_admin |
| `community_ban` | `cm_mod_act` | yes | global_admin |
| `lift` | `cm_mod_act` | no | global_admin |
| `lock` | `cm_mod_act` | no | probation |
| `unlock` | `cm_mod_act` | no | probation |
| `pin` | `cm_pin`, `cm_post_pin` | no | moderator |
| `unpin` | `cm_pin`, `cm_post_pin` | no | moderator |
| `feature` | `cm_mod_act` | no | space_admin |
| `unfeature` | `cm_mod_act` | no | space_admin |
| `move` | `cm_mod_act` | no | moderator |
| `mark_spoiler` | `cm_mod_act` | no | probation |
| `flair` | `cm_mod_act` | no | probation |
| `slow_mode` | `cm_mod_act` | no | probation |
| `lockdown` | `cm_mod_act` | no | moderator |
| `age_hold` | `cm_mod_act` | yes | moderator |
| `channel_create` | `cm_channel_create` | no | (own RPC) |
| `channel_update` | `cm_channel_update` | no | (own RPC) |
| `channel_archive` | `cm_channel_update` | no | (own RPC) |
| `role_grant` | `cm_grant_role`, `cm_staff_set` | no | (own RPC) |
| `role_revoke` | `cm_revoke_role`, `cm_staff_set` | no | (own RPC) |
| `space_create` | `cm_space_create` | no | (own RPC) |
| `space_open` | `cm_space_set_status` | no | (own RPC) |
| `space_rest` | `cm_space_set_status` | no | (own RPC) |
| `space_reopen` | `cm_space_set_status` | no | (own RPC) |
| `space_close` | `cm_space_set_status` | no | (own RPC) |
| `rules_update` | `cm_space_update`, `cm_rules_extra_approve` | no | (own RPC) |
| `filter_update` | `cm_filter_upsert`, `cm_gif_term_upsert` | no | (own RPC) |
| `link_update` | `cm_link_upsert` | no | (own RPC) |
| `report_dismiss` | `cm_mod_act` | no | probation |
| `appeal_decide` | `cm_appeal_decide` | no | moderator |
| `escalate` | `cm_mod_act` | no | probation |
| `gif_block` | `cm_gif_block` | yes | moderator |
| `gif_unblock` | `cm_gif_unblock`, `cm_appeal_decide` | no | global_admin |
| `reveal` | `?` | no | (own RPC) |

`MIN_ROLE` in `types.ts` is this matrix for the SQL side; lane D's `permissions.ts` (`MATRIX`, `ACTION_POWER`) is compared with it cell by cell in S2. Names differ on purpose: hide and restore are `hide_restore`, `approve` is `approve_held`, mute 1 h and 24 h `mute_short`, mute 7 d `mute_7d`, ban 7 d and 30 d `ban_temp`, `community_mute` and `community_ban` `community_sanction`, lock, unlock, mark_spoiler and flair `post_tools`, `move` `move_post`, slow mode `slow_temp`, `feature` `feature_post`. Duration lists: mute 1 h, 24 h, 7 d (seconds 3600, 86400, 604800); ban 7 d, 30 d or permanent (604800, 2592000, null); lockdown caps in seconds: moderator 900, space_admin 86400, global_admin 604800, owner 604800; temporary slow mode at most 3600.

### Limits by tier (6.3, 17.3)

Windows are `max` events in `seconds`, counted on the author's recent rows (`(author_id, created_at desc)`), every status included. `lib/community/limits.ts` (lane D) mirrors them and a test compares both.

| What | new | member | trusted | staff |
|---|---|---|---|---|
| Chat messages | 1 per 15 s, 20 per 3600 s | 5 per 10 s, 60 per 600 s | 8 per 10 s | 10 per 10 s |
| Comments | 1 per 30 s, 20 per 86400 s | 1 per 10 s, 200 per 86400 s | 1 per 5 s | none |
| GIF messages and comments | none | 1 per 30 s, 20 per 3600 s | 1 per 15 s, 40 per 3600 s | 1 per 10 s |
| Board posts per 24 h | 1 | 3 | 6 | no cap |
| Reactions per minute | 30 | 60 | 60 | no cap |
| Reports per day | 10 | 20 | 30 | no cap |
| Mentions per message or comment | 1 | 3 | 5 | 10 |

Edit windows: chat 15 min, comments 60 min, posts any time. Duplicate text or GIF id: 60 s. First chat message: the account must be a few minutes old. A post by a very new account or one with no quiz play is held. New member: 72 h and 5 visible messages or comments. Trusted: 30 days in the space, 14 active days, 100 visible messages and comments or 5 visible posts, no sanction in 60 days. Voter: account 7 days, at most 3 active votes per site. Applicant: 18+, account 30 days, no sanction in 90 days. A moderator holds at most 2 spaces, a space admin 1; probation 30 days. Raid guard: a burst of joins or messages turns on a temporary slow mode for new members. Slow mode values: 0, 5, 10, 30, 60, 300, 900 s.

GIF route buckets (17.4): `gif_search` 30 per 60 s, `gif_search_day` 300 per 86400 s, `gif_trending` 20 per 60 s, `export` 3 per 3600 s.

### Sizes

| Field | Limit |
|---|---|
| Chat message | 1000 |
| Chat lines | 12 |
| Comment | 2000 |
| Post body, characters | 20000 |
| Post title minimum | 8 |
| Post title maximum | 120 |
| Post summary | 600 |
| Blog minimum, words | 150 |
| Report details | 500 |
| Reason shown to the fan | 500 |
| Appeal | 1000 |
| Decision note | 500 |
| GIF alt text | 100 |
| Poll options | 6 |
| Poll option label | 80 |
| Pins per chat room | 5 |
| Pins per board | 3 |
| GIF blocks per post | 3 |
| History page | 50 |
| History maximum | 100 |
| Around radius maximum | 50 |
| Mention search rows | 8 |
| Reactor rows | 20 |
| Inline children per comment | 3 |
| Top-level comments per page | 50 |
| Board page | 20 |
| Event room, days | 7 |
| Extra chat room: messages a day | 200 |
| Extra chat room: posters a day | 25 |
| Space rules of its own | 3 |

Appeals: open for 183 days (6 months), decided within 7 days, one per notice, the notice of an undone decision (10 seconds) is retracted.

### Floors (13.3)

Under the floor the plan's sentence replaces the number, never a zero. The RPCs return exact numbers, except poll results (`cm_poll_vote`, `cm_get_post`): no result under 5 votes, and only after voting or at close. `lib/community/floors.ts` (lane C) applies the rest.

| Number | Shown from | Below the floor |
|---|---|---|
| Space member count | 10 | "New space" |
| "Fans posted today" | 3 | nothing |
| "Live now" | 2 different writers in 10 minutes | "Last message 3 h ago" (the real time) |
| Poll results | 5 votes | "Results show from 5 votes" |
| Request votes | 5 | "Fewer than 5 fans asked so far. Be one of them." |
| Event reminders | 5 | nothing |
| Hearts, reactions, comments on one item | 1 (exact) | nothing |
| Transparency counts | a complete month | "Numbers appear after the first full month." |
| Quiz plays on a card | the site's existing floor | nothing |

Never: an online counter, a typing indicator, a "trending" label under 20 messages an hour, a typed number, a seeded message or a placeholder fan.

### Unlock rule (5.2), the SQL part

`cm_space_set_status` enforces only Supply: a fandom space or the Bunnyverse Lounge needs 2 moderators besides the owner to open, the kpop and anime Lounges 1. Demand, Traffic and Capacity are read by `lib/community/unlock.ts` from `cm_request_board`, `cm_site_facts` and the plays query: kpop 30 voters (10 active, 14 days) in 60 days and 1000 plays in 90 days, anime 20 and 7 and 300; capacity: open fandom spaces below 2 + floor(weekly active posters / 25).

### Reserved slugs (3.2)

`lounge`, `requests`, `rules`, `welcome`, `notices`, `apply`, `report`, `thread`, `blog`, `debate`, `challenge`, `write`, `mod`, `settings`, `search`, `new`, `p`, `chat`, `posts`, `about`, `admin`, `api`. A fandom space slug is checked against this list in `cm_space_create`; the Lounge takes `lounge`. A unit test checks all 204 group slugs.

### Flairs (4.2)

| Space type | Flairs |
|---|---|
| kpop_fandom | Discussion, Blog, Analysis, Question, Quiz talk, Comeback, Fan project, Meta |
| anime_series | Discussion, Blog, Theory, Question, Quiz talk, Episode, Manga, Meta |
| kpop_lounge | Discussion, Blog, Recommendation, Question, Quiz talk, Daily thread, Meta |
| anime_lounge | Discussion, Blog, Recommendation, Question, Quiz talk, Daily thread, Meta |
| hub_lounge | Discussion, Recommendation, Crossover, Question, Meta |

`Meta` is staff only, `Daily thread` is the system only (`cm_daily_thread`).


## 10. The flow boards, step by step

`flow-community.dc.html` (11 steps) and `flow-moderation.dc.html` (15 screens): the right-hand column ("what the server does") against this contract. Where the board and the plan are silent or disagree, the contract rows say what was decided.

### 10.1 flow-community: first visit to first message (11 steps)

| # | Screen | Route or call | RPC | Tables read or written | Broadcast |
|---|---|---|---|---|---|
| 1 | Hub community home (bunnyverse.org) | page SSR/ISR; island `GET /api/community/me` when signed in | `cm_list_spaces`, `cm_request_board`, `cm_viewer_state` | read `cm_spaces`, `cm_channels`, `cm_space_requests`; floors applied before render | none |
| 2 | Opening kpopquiz.org | passport jump, then `GET /community/stray-kids` | none | none; the flag check comes first (404 off); session is the same passport | none |
| 3 | STAY space as a guest | page `/community/[space]/[[...rest]]` | `cm_get_space` (anon), `cm_board` (anon) | read `cm_spaces`, `cm_channels` (no staff room), `cm_posts` (visible only); Join opens the sign-in sheet, no request | none (`cm_topic_ok` is false without `auth.uid()`) |
| 4 | Sign-in sheet | existing passport sign-in, then `GET /api/community/me?site=kpop` | `cm_viewer_state` | read `cm_profiles`: not onboarded, so `/community/welcome?next=/community/stray-kids` | none |
| 5 | Onboarding 1, the rules | no write (the tick stays in the page); a returning fan on an old version posts `POST /api/community/rules/accept` (S13 "We updated the rules", correction 6) | `cm_accept_rules` | write `cm_profiles.rules_version`, `rules_accepted_at` | none |
| 6 | Onboarding 2, the age (confirm "Yes") | `POST /api/community/onboard { birth_ym, rules_version, bell_mentions?, digest_weekly? }` | `cm_onboard` | write `cm_age` (private), `cm_profiles` (band, rules, `onboarded_at`, alerts); a second call is `age_locked`; the answer says `locked` for under 15 (S16), `start_deletion` for under 13 | none |
| 7 | Onboarding 3, your look | none; name, handle, level come from the passport profile | none | read only | none |
| 8 | Onboarding 4, spaces and alerts, Done | `POST /api/community/spaces/[id]/join` for STAY space first (fixed line "Joining STAY space", correction 4), then one call per ticked space (all unticked by default); `PATCH /api/community/me/prefs` when a switch was changed (correction 5) | `cm_join` (calls `ensure_membership` in the route first on anime and hub), `cm_set_prefs` | write `cm_members` (active, `joined_via = join`), `member_count`, `cm_profiles.bell_mentions`, `digest_weekly` | none |
| 9 | #general: send, reply, react, mention | open: `GET /api/community/channels/[id]/messages` (last 50), subscribe `cm:c:{channel}` and `cm:u:{me}`, then `after_seq`; send: `POST .../messages { kind, body, reply_to, client_nonce }`; react: `POST /api/community/messages/[id]/reactions`; hold: `cm_reactors` | `cm_history`, `cm_send`, `cm_react`, `cm_reactors`, `cm_filter_hit` (a blocked text) | write `cm_channels.last_seq + 1`, `cm_messages`, counters, `cm_reactions`, notification rows (a reply: `cm_reply`; a mention: `cm_mention`, never both for one fan) | `m` on `cm:c:{channel}` after the write (the echo is dropped by id); `n` on `cm:u:{user}` for each ping; `r` after a reaction |
| 10 | Posts, a blog post, hearts, comments | board `GET /api/community/spaces/[id]/posts`; post `GET /api/community/posts/[id]`; comments `GET .../comments`; heart `POST /api/community/hearts`; comment `POST /api/community/posts/[id]/comments { body, parent_id }` | `cm_board`, `cm_get_post`, `cm_post_comments`, `cm_heart`, `cm_comment` | write `cm_hearts`, `cm_comments` (depth rule: a reply to level 3 attaches to level 3 with "replying to"), counts; notification rows: top-level `cm_comment` to the post's author, a reply `cm_reply` to the comment's author (correction 8) | `n` ping on `cm:u:{user}` for the notified fan; no board topic |
| 11 | Report a message | `POST /api/community/reports { target_type, target_id, reason, details }` | `cm_report` | write `cm_reports` (snapshot, priority from the reason); auto-hide through `cm_mod_apply` as `system` in its own bundle when the rule fires | `d` on `cm:c:{channel}` only if the auto-hide fired; `n` for the notified author |

Where the board is silent: step 6 sends the onboarding call at the age confirmation (the lock must be known before steps 3 and 4), and the alerts are chosen later at Done. Correction 5 puts both alert fields in the onboard payload; the client sends the current switch values there (defaults: the bell on, the digest off) and, at Done, a `PATCH /api/community/me/prefs` if a switch moved. Both paths end in `cm_profiles` and the Settings section reads the same columns.

### 10.2 flow-moderation: report, act, appeal (15 screens)

| # | Screen (actor) | Route or call | RPC | Tables read or written | Broadcast and other effects |
|---|---|---|---|---|---|
| 1 | `chat` (@sol_moa) | `GET .../messages` | `cm_history` | read `cm_messages`; reading writes nothing | none |
| 2 | `menu` (@sol_moa) | none (long press) | none | none; Report sits on every message, post, comment and card | none |
| 3 | `report` (@sol_moa) | the sheet checks on Send | `cm_report` checks | `already_reported` (unique per reporter and target), `report_paused`, reason in the 13, details at most 500 | none |
| 4 | `sent` (@sol_moa) | `POST /api/community/reports` | `cm_report` | write `cm_reports` (snapshot, priority P0 to P3, `status = open`); a second reporter joins the same queue cluster; auto-hide when enough reporters agree (fewer for `minor_risk` and `sasaeng`) | `d` and a `cm_mod` notice only if the item was auto-hidden |
| 5 | `queue` (@lucie_stay) | `GET /api/community/mod/queue` | `cm_queue` | read `cm_reports`, held items, flags, appeals; order priority then age; `sla_due_at` from the first report | none |
| 6 | `item` (@lucie_stay) | `GET` the item, `POST` claim | `cm_queue_item`, `cm_queue_claim` | `cm_reports.assigned_to` ("Lucie is looking at this" for the other staff); context 10 before and 10 after, author panel, reporters with reliability | none |
| 7 | `act` (@lucie_stay) | the sheet previews the notice, checks on Confirm | `cm_mod_act` checks | role against `MIN_ROLE` (probation: no ban), target not staff of equal rank, rule and reason present, durations from the lists | none |
| 8 | `done` (@lucie_stay) | `POST /api/community/mod/actions` with `actions: [hide, mute 24 h]`, `rule R2`, `reason`, `report` | `cm_mod_act` | write `cm_mod_actions` (2 rows, one `bundle_id`: correction 2), `cm_sanctions` (mute until), `cm_reports` resolved (`actioned`, `action_id`), `cm_messages.status = hidden` with `moderation`, the notice (id = bundle id), `cm_mod` notification | `d` on the room, `k` on the fan's topic, `n` ping; the email for a mute of 24 h or more waits the 10 second undo window; Undo: `cm_mod_undo` |
| 9 | `muted` (@yuna_dive) | `GET /api/community/me` and `.../messages` | `cm_viewer_state`, `cm_history`; `cm_send` refuses `muted` with `until`, `rule`, `notice` | read `cm_sanctions`; the composer is replaced, reading still works | `k` closed the composer |
| 10 | `bell` (@yuna_dive) | the bell list | none (`creator_notifications`) | read the `cm_mod` row ("A moderator removed your message. See why.", service, no mute toggle) | none |
| 11 | `notice` (@yuna_dive) | `GET /api/community/notices/123` | `cm_my_notice` | read `cm_mod_actions` of the bundle, `cm_appeals`; what we did, the rule, the facts, how we decided, the message (its author only), the options; never the staff handle | none |
| 12 | `appeal` (@yuna_dive) | checks on Send | `cm_appeal` checks | the notice is the viewer's, under 6 months, not appealed yet (unique per bundle), body 1 to 1000 | none |
| 13 | `appealSent` (@yuna_dive) | `POST /api/community/notices/123/appeals { body }` | `cm_appeal` | write `cm_appeals` (`bundle_id`, `assigned_to`, `due_at` = 7 days): @lucie_stay took the action and @teo_army is on probation, so the assignee is Space admin @dawoon (correction 3); a queue item "Appeal, 7 days left" | none |
| 14 | `review` (@dawoon) | `POST /api/community/mod/appeals/[id] { outcome, note }` | `cm_appeal_decide` | checks: not an actor of the decision, rank at least moderator and not probation, the assignee or the owner, note 1 to 500; Keep: `status = upheld`; Reverse: `reversed` | see 15 |
| 15 | `decided` (@yuna_dive) | the notice page | `cm_my_notice` | Reverse: `restore`, `unmute` and `appeal_decide` rows with `appeal_id`, content restored, sanction lifted (`lift_action_id`), counts in @lucie_stay's reversal rate (a reversal is not "a disagreement between two staff"); Keep: the sanction runs to its end; a `cm_appeal` notification either way | `m` again for a restored message, `k` (lift), `n` |

The flow's footnote ("an appeal against a space admin would go to a global admin or the owner") is the rule of `cm_appeal`: one rank above the decider from space admin up.


## 11. Decisions this contract made

The plan and the ten corrections fix most of the contract. These are the places where they were silent or left a gap; each was chosen so that no plan sentence is broken.

1. **The notice id is the bundle id** (correction 2). `cm_mod_actions.bundle_id` comes from a sequence, one per decision; `cm_my_notice(p_id)` and `cm_appeal(p_bundle)` take it, `/community/notices/{id}` uses it. A decision with no restricting action (restore, lock, pin, feature) has a bundle and no notice (`notice_id` null).
2. **`cm_mod_act` takes the whole decision** (corrections 1 and 2): `p_actions jsonb` is an array of `{ action, duration_s?, detail? }` (1 to 4), one `p_rule`, one `p_reason`, one `p_report`; the plan's single `p_action` and `p_duration` are gone. Pin, room and role actions keep their own RPCs (they write an audit row with their own bundle and no notice).
3. **`cm_mod_undo` is new** (S26 "undo within 10 s"): the same staff member, 10 seconds, only hide, delete, mute, ban, community actions, age hold, lock and warn. It adds inverse rows (`detail.undo_of`), restores and lifts, removes the `cm_mod` notification, and the notice then answers `not_your_notice`. The route sends the heavy-case email after the 10 seconds.
4. **Queue sources need rows.** Filter holds and flags (`p_hold`, `p_flag`) become `cm_reports` rows with `source = filter` and `filter_category` (priority from the category); a held post of a young account is a P2 row with reason `other` and no category; the public notice form is `source = notice`, `target_type = url` when the URL names no item. Repeated contact-detail blocks in a short time make a P1 flag row (`cm_filter_hit`). The queue (`cm_queue`) clusters open reports by target and adds open appeals; its `source` is `reports`, `held`, `flags`, `appeals` or `escalations`.
5. **Console and staff RPCs added so every screen has a read**: `cm_queue_item`, `cm_queue_claim`, `cm_member_list`, `cm_member_note` (and the table `cm_member_notes`), `cm_staff_list`, `cm_application_list`, `cm_application_decide`, `cm_admin_spaces`, `cm_site_facts`, `cm_stats`, `cm_sanction_list`, `cm_filter_list`, `cm_invite_create`, `cm_apply_withdraw`, `cm_set_prefs`, `cm_my_reports`, `cm_my_blocks`, `cm_comment_children`, and the public reads `cm_list_spaces`, `cm_get_space`, `cm_board`, `cm_get_post`, `cm_list_events` (security invoker functions that apply the RLS of 11.3; the plan says "RLS select", the fake store is the reference for the shape).
6. **Columns added**: `cm_profiles.bell_mentions` (correction 5), `reports_paused_until`; `cm_members.joined_via`; `cm_channels.slow_temp_new_only` (the raid guard slows new members only) and `locked_until` (a timed lockdown expires lazily, like sanctions); `cm_messages.wipe_at` (hidden text is wiped after the 6-month appeal window by `cm_daily`); `moderation jsonb` on `cm_posts` and `cm_comments` (so the author sees the notice id and the rule); `cm_reports.source`, `filter_category`, `target_type url`; `cm_appeals.due_at`; an index `cm_reactions (user_id, created_at desc)`.
7. **`cm_appeals` is unique on (bundle_id, user_id)**. `action_id` stays (the first restricting row of the bundle) for joins. The assignee rule is one function (`pickDecider` in the fake store): rank at least moderator and never probation, not an actor of the decision, power at least equal to the action (age hold and a permanent ban: space admin; community actions and GIF blocks: global admin; an appeal against a space admin or above goes one rank up), lowest rank first, least loaded first; none left: the owner. The decider of the appeal must be the assignee or the owner.
8. **A GIF block makes one bundle, one audit row, one notice and one appeal per affected author** (the plan says one row and one notice per author: a bundle per author is what lets each author appeal). A reversal on appeal lifts the block (decider must then be a global admin or the owner, which `pickDecider` guarantees); tombstones stay.
9. **The owner appoints the first volunteers without a join.** The unlock rule needs 2 moderators before a space opens and `cm_join` refuses a planned space, so `cm_grant_role` by the owner creates the membership (`joined_via = owner`) of an onboarded, stamped, 18+ fan. After the space is open a space admin appoints only active members.
10. **Slugs**: a Lounge is the one space whose slug is the reserved word `lounge` (the URL `/community/lounge`); `cm_space_create` refuses any other Lounge slug and refuses every reserved word for a fandom space.
11. **A probation moderator counts as a moderator** for protection: a moderator cannot warn, mute, ban or hide the content of a moderator, probation or not; the owner is never a target.
12. **`delete` is a hide plus a wipe at `wipe_at`** (6 months after the action, by `cm_daily`); lowest rank moderator (the plan's matrix has no row for it). `age_hold` is moderator and above and is a community-wide sanction of kind `age_hold` that behaves as a community ban for writes and reads of chat.
13. **`cm_history` join line (correction 7)**: synthetic items of kind `join_line`, never stored, in the first chat room of the space (by `sort`) only, one per UTC day, from 3 joiners (counted after leaving out fans who blocked the reader), at most 3 handles in join order then `more`, only when `settings.join_notices` is on; `after_seq` places it after the last message of its time.
14. **Tombstones**: a hidden or deleted message, post or comment has no text, no author, no GIF and no embed in any read; the author of a hidden item also gets `notice_id` and `rule`. A held item is visible only to its author, never broadcast, and sends no notification until a moderator approves it (an approved item notifies nobody: the moment has passed).
15. **Counters**: `cm_members.visible_messages` counts messages and comments together (the 6.1 rule counts both). Hearts, reactions and comments use exact counts. `hot_score` = (hearts + comments + 1) with a 24 hour half life, recomputed on every change; New puts pinned posts first.
16. **Unlock**: SQL enforces only the Supply gate when opening (2 moderators besides the owner for a fandom space and the hub Lounge, 1 for the kpop and anime Lounges). Demand, Traffic and Capacity are shown by `unlock.ts` and enforced by the owner's click, as plan 5.2 says. `cm_daily` computes `indexable` from conditions 1 to 4 and 6 of section 10 of the plan; the title-cluster check (condition 5) and the flag (condition 7) belong to `indexability.ts` and the route.
17. **GIF gate**: `cm_gif_gate` takes an optional `p_channel` so `mod_room` can be answered. The probation moderator is staff-tier for caps (the 17.3 staff soft cap), allowed to post GIFs (D-36).
18. **Stale media**: a media row resolved more than 24 hours ago is refused by a send (`gif_invalid`); the route re-resolves and upserts, then retries. A post's GIF nodes must carry the same `w` and `h` as the media row.
19. **Hold of a new account**: a post by a very new account or one with no quiz play is held (7.4), for every non-staff tier. `cm_has_played(uid)` reads the existing quiz-plays table (S2 finds it).
20. **Report cap and tiers**: the tier used for caps and weights is the reporter's tier in the target's space (`member` when the target has no space); a public notice has no tier and is capped by the route's hashed-IP limiter (5 an hour).
21. **Realtime kick**: `k` is sent for every new mute, ban, age hold and for every lift; `payload.kind` tells which.
22. **Time**: every instant is `timestamptz`; routes answer ISO UTC strings; the UI shows local time and the notice and email add a UTC line (correction 10). Month of birth is stored as the first of the month, in UTC.
23. **Not in the contract on purpose**: the notice email text, the digest email text and the statement-of-reasons wording live in lane D's `notices.ts` and `email.ts`; the RPC returns structured parts (`CmNotice`), never prose.
24. **SQL port (S2), differences from the fake store that the contract now states.** (a) A notification's ids (`space_id`, `channel_id`, `message_id`, `post_id`, `comment_id`, `bundle_id`, `appeal_id`) live inside each entry of `creator_notifications.sources` as `payload`, because that table has no payload column; lane C's renderers read `sources[].payload`. (b) JSON built from a whole row (`space`, `channel`, `member` in results) carries timestamps as `2026-11-24T12:00:00+00:00`, the others as `...000Z`: both parse with `Date.parse`. (c) SQL cannot tell an omitted argument from a null one: `cm_post_edit` takes a null `p_cover`, `p_spoiler_arc_ord` or `p_search_opt_in` as "unchanged", and `cm_comment_edit` a null `p_entities`. (d) The retention purge of `cm_daily` deletes an audit row only when no sanction, appeal or GIF block still points at it. (e) The raid guard constants are written in the functions (they equal `LIMITS.raid`).
25. **Account deletion (C07) is a `BEFORE DELETE` trigger on `public.profiles`** (`cm_profiles_before_delete`, calling the internal `cm_erase_user`), not an edit of `passport_run_deletion`: the trigger covers the passport deletion and `admin_delete_account` with no change to the md5-guarded production functions, and it wipes the text before the foreign keys null the author. C07 refuses to run when one of the three deletion functions differs from its production md5 and its self-check raises when any `cm_*` foreign key to `profiles` or `auth.users` is `no action` or `restrict`. `cm_mod_actions`, `cm_sanctions.action_id` and `cm_reports.target_author` carry plain `uuid` or `bigint` columns with no foreign key. Deleting the owner's account is refused (`cm:forbidden`). A deleted post becomes a tombstone titled `[deleted]`.
26. **Three service reads for routes (lane B requests R1 and R2).** `cm_message_ctx(p_message)` gives `{ channel_id, space_id }` so a route filters with the room's own names and tier; `cm_message_out(p_message)` gives the redacted `CmMessageOut` of a visible message (null otherwise), the payload of `m` for `effects.restored`; `cm_room_state(p_channel)` gives the `RtRoomState` payload of `s` for `effects.room_state`. All three are service role only, in C02.
27. **Round D and C additions (CMD.md, CMC.md).** (a) New fields are optional in the TypeScript types and always present in an answer of the fake store and the SQL, so earlier fixtures of other lanes compile: `CmQueueItem.assigned_to.name`, `notifier_email`, `CmQueueDetail.author.plays`, `reporters[].tier`, `CmAuditRow.undone`, `CmStaffRowView.two_step` and `probation_extended`, `CmApplicationView.plays` and `clean_90d`, `CmRequestRow.plays90`, `CmSpaceView.recent_writers_10m`, `series_group_id` on a post. (b) The audit action `reveal` (the logged reveal of a blurred P0 text) joins the list of actions. (c) `cm_notice_of(p_actor, p_user, p_id)` is the staff read of a notice; the old internal helper of that name is now `cm_sanction_notice(sanction)`. (d) `cm_apply` and `cm_apply_status` share one gate: 20 plays (`LIMITS.applicantPlays`, "20+ quiz plays" of 6.4) and fewer than 2 moderator spaces join the age, account age and sanction checks; the "or 1 published quiz" alternative of 6.4 is not read (no quiz-author data in this lot). The 90 day wait after a decline is shown (`reapply_from`) and not enforced by `cm_apply`. (e) `plays90` is the count of `plays` rows joined to `quizzes.group_id` in the last 90 days (the production tables of migration 001; the site's own documented plays query of rulebook 4.1 is not in this clone). (f) A pin of a post goes through `POST /api/community/posts/[id]/pin` (`cm_post_pin`), not through `cm_mod_act`: pin is not one of its actions (R-C-6). (g) The set-access request needs no new RPC: `cm_space_set_status` already takes the current status with a new `p_access` (shared case `spaces.set-access-alone`). (h) `cm_stats_daily` has one whole-site row per site per day (`space_id` null) next to the per-space rows; `cm_stats` returns both with `actions` and `median_review_s`. (i) The document check of `cm_post_create` accepts a top-level `poll` marker and a `quiz` node with `attrs { site, quiz_id }` (R-C-8): the SQL check only refuses GIF nodes that are nested or invalid; the one-marker limit and the quiz attrs are the route validator's (`doc-schema.ts`). (j) `legacy_ref` of the C08 import is `thread:<id>` and `blog:<id>` (was `essay:`), written into C08 and read by `cm_legacy_post`. (k) `cm_profile_card` returns `level.xp` of the account (the per-site level table is not in this lot) and the three newest earned badges (no showcase column exists). (l) The rate bucket `export` (3 an hour) is the limiter of the export route.
28. **Last round.** (a) `cm_apply` refuses a fan whose application was declined in the last 90 days: `not_eligible`, reason `reapply`, `until` the date (decision 27d no longer applies to the wait); `cm_apply_status` gives the same reason with `from`. (b) The applicant bar is 20 plays or one published quiz of the site (`quizzes.status = 'published'`, `creator_id` the fan, group on that site). (c) The profile card gives the site XP (`level: { xp, site_id }`); the level and its title are computed by `getLevelInfo(xp, site_id)` of `lib/constants.ts` (no level column exists), and the badges are the pinned badge first (decision 27k no longer applies). (d) `plays90` reads rows of `plays` through `quizzes.group_id`, the same table the site stats function (`lib/stats/site-stats.ts`) counts; that function counts all time and per site, not per group over 90 days, so the 90 day per group count is this one. (e) `cm_queue` builds the items of a page in one statement (`cm_c04_queue_groups`).
29. **Round D8, proposals, rest dismissal, KPIs.** (a) A public notice has no space, so `report_dismiss` and `escalate` no longer need one; they stay global-staff only because a space-less target gives no staff rank elsewhere, and the restricting actions already work wherever the target (a message, post or comment) has a space. (b) `cm_filter_proposals` and `cm_rest_dismissals` are the two new tables. (c) The KPIs `cm_daily` derives are in `cm_stats_daily.kpi` of the whole-site row. Not derivable from rows: the realtime peak (the owner's Supabase report, K-12); the first-reply time is measured on board posts and their comments only (the chat has no reply link between messages), at the time the daily job runs, so a reply that comes later is missed; "active hours" of the P0 KPI are not defined by any row, so `p0_fast` is the P0 reports resolved within an hour of any time; the quiz loop counts the plays of the site's quizzes through `quizzes.group_id`; the D7 cohort is the fans whose first item on the site was 7 days before (the join date of `cm_members` is per space and not the first post). Removals in 30 days come from summing `actions.removed` over 30 rows.
30. **The Founding member badge is awarded in SQL (C01).** A trigger on `cm_members` (`cm_members_founding_trg`, after an insert or a change of `status` to active) calls the internal `cm_award_founding`, so every path that makes an active member counts: `cm_join`, `cm_redeem_invite`, the owner's appointment without a join. When a space opens (`cm_space_set_status`, planned to open) its volunteers appointed before the opening are awarded too. A fan whose `joined_at` is within 30 days of `cm_spaces.opened_at` gets `founding_member`, `anime_founding_member` or `hub_founding_member` in `user_badges`, only if LC02 has defined the badge (before LC02 nothing happens and nothing fails), once, never for a Team account, with no XP (a plain insert). A fan who leaves and joins again gets it at that join when the new `joined_at` is still inside the window.
31. **`cm_spaces.fandom_name` is the full label fans read** ("STAY space"; LC01 stores it so), never a name to which the word "space" is added. `CmAdminSpace.fandom_name` and `CmNotice.space.fandom_name` carry it (null when none was set), so the console and the notices read "STAY space" and not "Stray Kids space". `CmSpaceRow` already had it.
32. **Security review round (S4).** (a) F1: `cm_post_edit` and `cm_comment_edit` take `p_hold` and `p_flag` like the create RPCs. A hold is REFUSED with `edit_held` (422): nothing is published and nothing is queued, the author changes the text and tries again; this is the rule chat edits already have at the route. A flag files a filter report (source `flags`). (b) F2: the notifications of `cm_mod`, `cm_appeal` and a GIF block store a null actor; a fan reads their own appeals through column grants without `assigned_to` and `decided_by`; the public columns of `cm_staff` are `id, user_id, role, granted_at` and those of `cm_members` leave out `probation_until`, `last_seen_at` and `last_staff_action_at`. (c) F3: `cm_report` refuses a reporter who is not onboarded (`not_onboarded`), is under 15 (`under_age`) or cannot read the message (`not_found`), and an auto-hide counts only active members of the space, in the weight and in the fast path. (d) F5 and F11: no queue item carries the notifier email; `cm_report_notifier(p_actor, p_report)` gives `{ email, reference }` to staff, by report id. (e) `cm_notice_take(p_key, p_window_s, p_max)` is the shared limiter of the public notice form (counts by an HMAC key, purged after 2 days). (f) F7: the delete RPCs and `cm_erase_user` delete the edit histories of the words they erase, and `cm_daily` purges post edits after 30 days like message edits. (g) F8 is in `flags.ts`: the fixture provider is refused on VERCEL_ENV production and in a NODE_ENV production build unless `NET_COMMUNITY_ALLOW_FIXTURE` is set. (h) F9: C08 skips Team, platform-banned and known under-15 authors. (i) F10, F16: `cm_react` refuses staff rooms and unreadable rooms, `cm_can_read_channel` and `cm_topic_ok` refuse a platform-banned account. (j) F13: the windows of `LIMITS.editMessage`, `editPost`, `editComment`, `heart`, `join`, `leave` (stamps in `cm_rate_hits`). (k) F15: `cm_gif_media_upsert` checks the provider's own media hosts (`GIF_MEDIA_HOSTS`), https, no port.
33. **The bell shows words.** `cm_notify` writes the plan 8.9 text in `creator_notifications.title` (`cm_notif_title`, the same sentences as `notificationTitle` of lib/community/notification-text.ts) and keeps the type code in `type`. A grouped reply or comment recomputes its title when an actor is added ("@a and 2 others replied to your message"). The space is named by `fandom_name` and, when none was set, `name` (decision 31); the role of a `cm_role` row reads "a moderator" or "an admin", any other role reads "Your role in X changed.". The title of a service notification names no moderator. Rows written by an earlier C01 are rewritten once (their title was the type).
34. **Exact reversal counts (R-D-31 of CMD.md).** Each `cm_staff_list` row carries `appeals_against` (the decided appeals, status not open, on a bundle the staff member acted in, undo rows left out) and `appeals_reversed` (how many of those were reversed): `reversal_rate` is `appeals_reversed / appeals_against` (null at 0). `appeals_decided` stays the appeals the staff member decided as the judge, another set, so no count is derived from the rate. Both are optional in the TypeScript types and always present in an answer (decision 27a). The console prints "N of M reversed", the probation panel's "M appeals decided, N reversed" and the Appeals and Stats totals from the two counts.


## 12. Flags and env

Eight flags, all off by default, set per Vercel project (`O1_FLAGS`, `docs/o1/contracts/flags-env.md`, `lib/community/flags.ts`): `NET_COMMUNITY`, `NEXT_PUBLIC_NET_COMMUNITY`, `NET_COMMUNITY_CHAT`, `NET_COMMUNITY_EMAIL`, `NET_COMMUNITY_INDEXING`, `NET_COMMUNITY_GIFS`, `NET_COMMUNITY_GIF_PROVIDER` (`klipy` or `fixture`; unset or anything else: GIFs act as off), `NET_COMMUNITY_LEGAL` (the legal drafts replace today's terms and privacy texts only with it and `NET_COMMUNITY`; the owner sets it after counsel; `legalDraftsOn`). Secret name: `KLIPY_API_KEY` (server only, Sensitive). Flags off: kpop and anime `/community` render exactly today's page; the hub `/community` is a 404; every new `/api/community/*` route answers 404; crons answer `disabled`; `/api/community/fans` is unchanged. The code is inert without the SQL: a missing function or table is `not_live` (503) and readers fail closed. `chatOn`, `emailOn`, `indexingOn` and `gifsOn` all need `NET_COMMUNITY`; `gifsOn` also needs a valid provider. Both UX flags (`NEXT_PUBLIC_UX_V1`, `NEXT_PUBLIC_UX_V12`) stay required.

## 13. Shared cases and the fake store

`fake-store.ts` implements every RPC of section 4 in memory with the same checks in the same order, the same errors and the same effects: `new FakeCommunity()`, then `store.as(userId)`, `store.asService()` or `store.anon()` give a `CmClient` whose `call(name, args)` enforces the grants of section 3 and returns a JSON copy. `server/rpc.ts` routes the same calls to Supabase, or to the fake store when a test injects it (`useFakeCommunity`) or `COMMUNITY_FAKE=1` is set outside production. World helpers (not RPCs): `addUser`, `stamp`, `setStickerCount`, `addGroup`, `advance`, `setNow`, `notificationsOf`, `eraseUser`.

`contract-cases.ts` is the one list of "call, expected result or error" (100 cases). It seeds a world with RPCs only (the cast of plan 14.1: K-pop Lounge, STAY space, Anime Lounge open; the Bunnyverse Lounge planned; `mingi` owner) and runs against a `CaseDriver`: the fake driver now (`fake-store.test.ts`), a PGlite and an o1-dev driver in S2. A case that moves time asks the driver to advance it. The sticker cases (`STICKER_CASES`, 6 cases) are a second list, run by `stickers-cases.test.ts` on the fake store: the SQL runners apply the C files only, and the two sticker files join that chain when they are in the repository.
