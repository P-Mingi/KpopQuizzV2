# CARDS-UPGRADE-1: the frozen contract (hour 0)

Lot CARDS-UPGRADE-1, the KpopCards upgrade (owner decisions of 2026-12-08). Written at hour 0 by the contract lane, on the local branch
`cards-upgrade-1` (worktree `lane-cu1`, never pushed). The spec is `Claude outputs/cards-review/CARDS-UPGRADE-1-prompt.txt` with its plan,
`MOTION-SPEC.md`, `pack-opening-v7.html` and the critic files C1 to C4 and O1. This file is the text of the contract. The types and constants
are in `apps/quiz/src/lib/kpopcards/upgrade-contract.ts`. Where the two differ, the `.ts` file wins and the orchestrator fixes this file.

Every lane reads this file before it writes a line. A lane never asks another lane anything: when this file does not answer, the lane
does the narrowest thing that keeps every rule here true, and names it in its report under "Contract gaps".

Contents: 1 rules. 2 what hour 0 wrote. 3 SQL. 4 invariants. 5 API routes. 6 flags. 7 client types and mocks. 8 file ownership.
9 lanes. 10 decisions. 11 risks. 12 amendments.

## 1. Rules of the lot (all lanes)

1. Player text is English, plain, with no em dash, en dash, ellipsis or emoji. The texts fixed by the spec are `UPGRADE_COPY` in
   `upgrade-contract.ts`; a lane uses them as written.
2. Ratchet law: no lane edits, weakens or deletes a test or a gate to go green. The only allowed edits of an existing test are the ones a
   decision of this contract changes on purpose (a pinned price, a pinned file list), listed one by one in the lane report (the CARDS-WEEK1
   precedent). `vitest -u` is never run on `components/cards/upgrade-flags-off.test.ts` (section 6.3).
3. One lane per file (section 8). A file outside the lane's rows is not touched, even for one line. A lane that needs a change in a file
   it does not own writes it in its report as a request, with the exact diff.
4. SQL is files only, in `docs/pending-migrations/cards/`, never applied anywhere but PGlite. No production write, no connector, no
   supabase, vercel or gh CLI, no `git push`. Commits are local, never `--no-verify`, never a bare `git stash`, and end with
   `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
5. No birth date anywhere: not in code, tests, fixtures or reports. A test that needs "today is the day" builds the day from its own
   fixed clock. No minor on a card; the 18 rule is unchanged. No group logo. Never 116c. Team accounts never play. Invented nicknames and
   `mingi` only in tests. No new npm dependency. Trade and the auction house are paused: no lane touches them.
6. Every lane records its agent id with `git config --worktree o1.agent CARDS` and checks its paths with
   `node scripts/o1-owner-guard.mjs --agent CARDS --paths <files>`.
7. Gates of every lane (more per lane in section 9): from `apps/quiz`, `npx tsc --noEmit -p .` clean; vitest of `src/lib/kpopcards`,
   `src/components/cards`, `src/lib/cards` and `src/lib/site/contract.test.ts` green (a load timeout is rerun alone with
   `--testTimeout=60000`); `upgrade-flags-off.test.ts` green; no em dash, en dash, ellipsis or emoji in added lines
   (the characters U+2014, U+2013 and U+2026: `git diff -U0 | grep '^+' | grep -n $'\xe2\x80\x94\|\xe2\x80\x93\|\xe2\x80\xa6'`
   returns nothing). Leave nothing running.
8. No folder inside `components/cards/`: `cards-lot3-ui.test.ts` reads every entry of that folder as a file, so a subfolder breaks it.
   New components are flat files with the lane prefix: `v7-` (B), `rhythm-` (C), `collector-` (D), `types-` (E).
9. Reports: `docs/o1/reports/CARDS/UPGRADE-1-lane-<X>.md` (French, like every CARDS report). Proofs: `docs/proofs/CARDS-UPGRADE-1-<X>/`.
   Playwright scripts: `apps/quiz/e2e/o1/CARDS/upgrade-1/lane-<X>/`.

## 2. What hour 0 wrote (commit named in section 12)

| File | What |
|---|---|
| `docs/design/cards/upgrade-1/CONTRACT.md` | this file |
| `apps/quiz/src/lib/kpopcards/upgrade-contract.ts` | the types and constants of the lot (types and constants only) |
| `apps/quiz/src/lib/kpopcards/upgrade-contract.test.ts` | pins prices, guarantee, bias rule, copy shards, routes, flags, pages, texts |
| `apps/quiz/src/lib/cards/upgrade-flags.ts` + `.test.ts` | `upgradeFlags(env)`: the one reader of the six flags |
| `apps/quiz/src/components/cards/use-upgrade.ts` | `useUpgrade()`, `useUpgradeApi()`, `friendsPanelOn()` for the screens |
| `apps/quiz/src/components/cards/upgrade-flags-off.test.ts` + `components/__cards_upgrade_off__/*.html` | the "all flags off = today's UI" proof (6.3) |
| `apps/quiz/src/components/cards/cards-provider.tsx` | `CardsCtx.upgrade` (flags, default all off) and `CardsCtx.kcu` (the client, null until lane A) |
| `apps/quiz/src/app/sites/[site]/(hub)/kpopcards/layout.tsx` | passes `upgrade={upgradeFlags()}` to the provider |
| `apps/quiz/src/lib/kpopcards/contract.ts` | `ErrorCode` and `ERROR_STATUS` include the lot's codes; `OpenRequest.source` and `OpenedPack.source` accept `'focus'`; `OpenRequest.packs` is 1 to 5 |
| `apps/quiz/src/lib/cards/kc-paths.ts` | `kcPath.open(theme, packs 1 to 5)` with theme `'group'`; `kcPath.add(code)`; `kcPath.wishlist`; both pages in `KC_ROUTE_PATTERNS` |
| `apps/quiz/src/lib/site/registry.ts` | the six flags in `O1_FLAGS` (after NET_CARDS_SOCIAL_HIDDEN); `/kpopcards/add/{code}` and `/kpopcards/wishlist` in `CARDS_PATHS` |
| `docs/o1/contracts/flags-env.md` | the six rows in section 3, off by default |
| `docs/o1/requests/CARDS.md` | the requests to ORCH this contract needs (LANES.md, twins rows, routes.md) |

The fields the lot adds to answers that already exist are declared in the `declare module './contract'` block at the end of
`upgrade-contract.ts`, all optional: an answer stored before the lot (an idempotent replay), every older test and every older fixture still
type-check.

## 3. SQL

### 3.1 Files, numbers, form

| File | Lane | Rollback | What |
|---|---|---|---|
| `131-zone-and-group.sql` | A | `131-zone-and-group.rollback.sql` | the player's zone, local days, My group, the starter goal |
| `132-open-upgrade.sql` | A | `132-open-upgrade.rollback.sql` | `cards_open` replaced: bias 0 to pack 100, 1 to 5 stack packs, Full Art guarantee, auto conversion, wished flag, group pack on the local day, variant filter |
| `133-craft-prices.sql` | A | `133-craft-prices.rollback.sql` | `cards_craft` replaced: the new prices, Full Art craftable |
| `134-convert-once.sql` | A | `134-convert-once.rollback.sql` | the one-time conversion of held copies |
| `135-welcome-week.sql` | A | `135-welcome-week.rollback.sql` | the 7 welcome gifts |
| `136-wait-game.sql` | A | `136-wait-game.rollback.sql` | "Play while you wait" rounds |
| `137-invites.sql` | A | `137-invites.rollback.sql` | the reusable invite link and its reward |
| `138-collector.sql` | A | `138-collector.rollback.sql` | wishlist cap 100, toploaders, starred panoramas |
| `139-*`, `140-*` | A | same pattern | spares of lane A (a fix found by a review); unused numbers stay unused |
| `141-new-types.sql` | E (wave 2) | `141-new-types.rollback.sql` | the birthday, debut-anniversary, quiz and fact rows of the catalog |
| `142-photos-upgrade.sql` | F (wave 2) | `142-photos-upgrade.rollback.sql` | only if lane F needs one: candidate photo rows, never approved, never in packs |

Form of every file (the 127 to 130 pattern, read `129-push-zone.sql` as the model):

- A header with What, Why, Rows, Needs, Errors, `-- Verify:` lines (each with its `expect`), Undo, and the line
  `-- o1-transaction: single, ONE DO block`.
- ONE `do $cNNN$` block (closed by `$cNNN$;`), no temp table (the Supabase SQL Editor rule), `set_config('lock_timeout', '5s', true)` first.
- Idempotent: a second run changes nothing and says `already applied` in a notice.
- A body it replaces is checked first: `md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g'))` must equal the expected value (the
  previous body) or the value of this file's own body (a second run); any other body stops the file with an exception
  starting `NNN-name:` that names the difference, and nothing changes. Expected bodies:

  | Function | Replaced by | Expected md5 (folded) |
  |---|---|---|
  | `cards_open(uuid, text, text, text, text, jsonb, timestamptz, integer, integer, integer)` | 132 | `3c16d8a0b03ca9383714f53efc08110a` (127) |
  | `cards_craft(uuid, text, integer, timestamptz, integer)` | 133 | `da2772fe0c9eb7ed270457bbdacf06e3` (127); the 127 rollback also accepts `ea8e4cc60af29f1fd3605380d44e977b`, so 133 accepts both |
  | `cards_recycle(uuid, text, integer, timestamptz, integer)` | not replaced | `6f1306476880efe6e5ddbd56c668f9ec` (127), checked by 134 because 134 reuses its split of kept copies |
  | `cards_wish(uuid, integer, boolean, timestamptz)` | 138 | the body of 104: lane A computes its md5 from `104-economy.sql` in PGlite and writes it in 138 |

- Grants: `revoke all on function <f> from public, anon, authenticated; grant execute on function <f> to service_role;` for every new function. New
  tables: RLS enabled, no policy, no grant to anon or authenticated (the service role only, like every cards table). Every player table
  has `user_id uuid not null references auth.users on delete cascade`.
- `notify pgrst, 'reload schema';` at the end.
- `-- Verify:` lines, at least: each new table and column exists (`information_schema`), the folded md5 of each new or replaced
  function body equals the value the header names, no new function is executable by `anon` or `authenticated` and each is by
  `service_role`, `select count(*) from public.cards_wallets where shards_kept > shards` and `select count(*) from public.cards_owned where bound > copies`
  both `expect 0`; for 132, the 10-argument `cards_open` is gone (`to_regprocedure` of its 10-argument signature `is null`, `expect t`); for 133,
  `select public.cards_craft_price('L')` `expect 6400`.
- The rollback is one DO block too, puts back the exact previous bodies (md5 checked after), drops what the file created, and refuses
  (exception, nothing changed) when dropping would lose player data the file created (it names the count).
- Lane A alone adds the forward entries of 131 to 142 to `lib/cards/catalog-sql.test.ts` ("the file set is"), with the `existsSync`
  pattern WEEK1 used for 129 and 130, so the test passes before and after E and F write theirs.

### 3.2 New tables and columns

| Table, column | File | Shape |
|---|---|---|
| `cards_prefs.tz` | 131 | `text null` (null = `Europe/Paris`), check `length between 1 and 64`; set only to a name of `pg_timezone_names` (the 129 rule) |
| `cards_prefs.tz_set_at` | 131 | `timestamptz null` |
| `cards_my_group` | 131 | `user_id uuid primary key`, `entity_id text not null references cards_entities(id)`, `set_at timestamptz not null` |
| `cards_starter_claims` | 131 | `user_id uuid`, `entity_id text`, `packs integer not null`, `claimed_at timestamptz not null`, primary key `(user_id, entity_id)` |
| `cards_convert_log` | 134 | `user_id uuid primary key` (one conversion per player, ever), `copies integer`, `shards integer`, `shards_kept integer`, `at timestamptz` |
| `cards_welcome` | 135 | `user_id uuid`, `day smallint check (day between 1 and 7)`, `local_day date not null`, `packs integer`, `shards integer`, `claimed_at timestamptz`, primary key `(user_id, day)`, unique `(user_id, local_day)` |
| `cards_wait_rounds` | 136 | `id uuid primary key default gen_random_uuid()`, `user_id uuid`, `local_day date`, `card_no integer`, `answer text` (an entity id), `options text[]` (4 entity ids), `started_at timestamptz`, `ends_at timestamptz`, `answered_at timestamptz null`, `won boolean null`, `shards integer not null default 0`; index `(user_id, local_day)` |
| `cards_invites` | 137 | `code text primary key` (8 Crockford base 32 characters), `user_id uuid`, `created_at timestamptz`, `revoked_at timestamptz null`, `uses integer not null default 0 check (uses between 0 and 50)`; unique index `(user_id) where revoked_at is null` (one active link) |
| `cards_invite_uses` | 137 | `invited uuid primary key` (a player is invited once), `inviter uuid`, `code text`, `accepted_at timestamptz`, `reward text check (reward in ('paid','pending','none'))`, `paid_at timestamptz null` |
| `cards_toploaders` | 138 | `user_id uuid`, `slot smallint check (slot between 1 and 3)`, `card_no integer`, primary key `(user_id, slot)` |
| `cards_panoramas_owned.starred` | 138 | `boolean not null default false` |
| `cards_catalog.variant` | 141 (E) | `text null check (variant in ('birthday','debut','quiz','fact'))`; null = today's cards. E also adds what its quiz and fact rows need, in its own tables |

No other table changes. `cards_wallets`, `cards_owned`, `cards_packs` keep their columns: the conversion leaves `cards_owned.copies` at the
count the player holds (a converted copy is never added), and its shards are written to `cards_wallets.shards` and `shards_kept` like a
recycle; each conversion writes a `cards_audit` row (kind `convert` for 134; inside the `open` audit row for 132).

### 3.3 Functions

Every function below is `security definer set search_path = public`, `service_role` only. Errors are raised as `'cards: <code>'`;
lane A's `server.ts` maps them through `WORDS` to `ErrorCode` (the HTTP status is `ERROR_STATUS`). The idempotent ones use the ledger
`cards_idem` of 105 like `cards_open`: the same key and operation replays the stored answer with `replayed: true`; the same key with
another operation raises `cards: idem_conflict`.

**131-zone-and-group.sql**

| Function | Returns | Errors |
|---|---|---|
| `cards_tz_of(p_user uuid) returns text` (stable) | the zone, `Europe/Paris` when none | none |
| `cards_local_day(p_user uuid, p_now timestamptz) returns date` (stable) | `(p_now at time zone cards_tz_of(p_user))::date` | none |
| `cards_tz_set(p_user uuid, p_tz text, p_now timestamptz default now()) returns jsonb` | `{ zone text, changed boolean, next_change_at timestamptz or null }` | `user`, `zone` (not in `pg_timezone_names`) |
| `cards_group_options() returns jsonb` (stable) | array of `{ id, slug, name, cards integer, members integer }`: active entities of kind `group` (never a soloist) with at least 10 cards `in_packs` (the group's own cards plus its members'), by name | none |
| `cards_my_group_get(p_user uuid, p_now timestamptz default now()) returns jsonb` | `{ group: { id, slug, name } or null, set_at, change_from timestamptz or null, pack_ready boolean, next_at timestamptz, zone text, starter: { owned, total, done, claimed, reward_packs, missing integer[] } }` | `user` |
| `cards_my_group_set(p_user uuid, p_entity text, p_now timestamptz default now()) returns jsonb` | the answer of `cards_my_group_get` | `user`, `group_unknown` (not in the options), `group_locked` (set less than 7 days ago; the same group again changes nothing and is no error) |
| `cards_focus_used_local(p_user uuid, p_now timestamptz default now()) returns boolean` | a pack with theme `focus` was opened in the player's current local day | none |
| `cards_starter_claim(p_user uuid, p_key text, p_now timestamptz default now()) returns jsonb` | `{ packs integer, replayed boolean, stock_after integer }`; the packs go to the stack like `cards_claim` (`stock = rolled + packs`, check 0 to 500 kept) | `user`, `key`, `group_none`, `starter_not_done` (not done, or already claimed for this group), `idem_conflict` |

`cards_tz_set`: an unchanged zone answers `changed: false`; a different zone within 20 hours of `tz_set_at` keeps the stored one and
answers `changed: false` with `next_change_at` (no error: the browser sends its zone on every lobby load). The starter goal of a group:
the Standard (`rarity = 'C'`) of each member in packs plus the group's own Standard; `missing` lists the members first in catalog order,
the group card last.

**132-open-upgrade.sql** (drops the 10-argument `cards_open` of 127, md5 checked, and creates the 12-argument one)

```
cards_open(p_user uuid, p_key text, p_source text, p_theme text, p_focus text, p_draws jsonb,
           p_now timestamptz default now(), p_ads_limit integer default 10, p_bonus_cap integer default 3,
           p_timer_cap integer default 40, p_auto boolean default false, p_new_types boolean default false) returns jsonb
```

Also new: `cards_fa_count(p_user uuid) returns integer` (packs since the last pack that held any Full Art card, new or copy; scans the
last 100 packs and stops at the first with an L, like `cards_pity_count`) and `cards_fa_pick(p_user uuid, p_pack integer[]) returns jsonb`
(`{ card_no, pick }` or null when no Full Art card is in packs; `pick` follows `FULL_ART_PICK_ORDER`: a wished Full Art in packs and not
owned, else a missing Full Art of My group, else any missing Full Art in packs, else a random Full Art in packs; uniform inside a rule;
never a card already in `p_pack`).

Changes from the 127 body, everything else byte for byte the same rule:

1. Stack packs: 1 to 5 draws (`v_n between 1 and 5`); other sources 1. Error `pack` otherwise, `stack_short` when the stack has fewer.
2. Bias: the pack number of the k-th pack of the request is `packs_opened + k`; `cards_dup_pick` gets `p_exempt => <today's exemption> or packno <= 100`.
   `cards_dup_pick` and `cards_dup_bias` are not replaced.
3. Group pack (`p_source = 'focus'`): the player must have a My group row (else `group_none`) and `p_focus` must equal its `entity_id`
   (else `pack`: the server always sends the stored group); once per local day
   through `cards_focus_used_local` (else `focus_used`); it does NOT take a pack from the stack (it is a gift, like the daily pack);
   cards 2 and 4 come from the group as in 110. Its `cards_packs` row keeps the 127 shape (source `stock`, theme `focus`, `focus` = the
   group id), so every reader of `cards_packs` is unchanged.
4. Full Art guarantee: under the wallet lock, before the draws of a pack, `cards_fa_count(p_user) + 1 >= 100` and a Full Art card in
   packs: the 5th card is `cards_fa_pick(p_user, <the pack's first 4 cards>)`; it counts as golden and satisfies the Gold guarantee of the same pack (an L is Gold or
   better); the check `v_pity and rarity <> 'UR'` accepts an L in that case. A craft never moves the count.
5. Auto conversion (`p_auto = true`, which the server passes only when NET_CARDS_AUTO_SHARDS is effective): a card whose copy number is
   2 or more (earlier cards of the same request count) and whose `cards_owned.locked` is false is not added to `copies`; it gives
   `COPY_SHARDS` of its rarity: kept shards when the pack is bound (127), free shards otherwise. A locked card keeps its copy (today's
   rule). A panorama part converts like any card; the panorama it completes is still granted (the part was owned).
6. `wished`: the card was on `cards_wishlist` before the draw (the row is removed as today).
7. Variants (only once 141 exists, checked with `to_regclass`/column lookup): with `p_new_types = false`, a catalog row with a non-null
   `variant` is never drawn; with true, E's rules decide (section 9, lane E).
8. The answer gets the keys of 3.4.

**133-craft-prices.sql**: `cards_craft(p_user uuid, p_key text, p_card_no integer, p_now timestamptz default now(), p_timer_cap integer default 40)`
same signature, same answer keys, new prices from `cards_craft_price(p_rarity text) returns integer` (immutable: C 100, U 150, R 300,
SR 600, UR 1500, L 6400, else null). Full Art is craftable. Free shards only: `shards - shards_kept >= price`, else `shards`. The error
`no_craft` stays for a card not in packs. Lane A moves `lib/cards/rules.ts` `CRAFT_COST` (L included) and the texts that print it in the
same commit.

**134-convert-once.sql**

| Function | Returns | Errors |
|---|---|---|
| `cards_convert_preview(p_user uuid) returns jsonb` | `{ lines: [{ n, edition, extras, kept, shards, kept_shards }], copies, shards, kept_shards, locked integer, done boolean }`; `extras = copies - 1` of every unlocked row with `copies >= 2`; `kept` is the 127 recycle split (kept copies go first); `locked` counts the extras of locked rows | `user` |
| `cards_convert(p_user uuid, p_key text, p_cards integer[], p_now timestamptz default now()) returns jsonb` | `{ converted integer, shards integer, kept_shards integer, replayed boolean, shards_after, kept_after }`; converts the extras of the listed cards only (the player's review), leaves each at 1 copy, writes `cards_convert_log` and one audit row | `user`, `key`, `nothing_to_convert` (done already, or no unlocked extra in the list), `idem_conflict` |

The conversion is offered once (`done` after one call that converted something). Extras the player left out stay and can be recycled
as today: `cards_recycle` is untouched.

**135-welcome-week.sql**

| Function | Returns | Errors |
|---|---|---|
| `cards_welcome_get(p_user uuid, p_now timestamptz default now()) returns jsonb` | `{ days: [{ day, packs, shards, claimed_at }], claimed integer, ready_now boolean, next_at timestamptz or null, done boolean }` | `user` |
| `cards_welcome_claim(p_user uuid, p_key text, p_now timestamptz default now()) returns jsonb` | `{ day, packs, shards, replayed, stock_after, shards_after }` | `user`, `key`, `welcome_done` (7 claimed), `welcome_today` (one claimed in this local day), `idem_conflict` |

The gifts are `WELCOME_GIFTS` (written in the function). Packs go to the stack like `cards_claim`; shards are free shards. One gift per
local day played, never consecutive days required, never reset. Every account has the week once, old accounts included (decision D-12).

**136-wait-game.sql**

| Function | Returns | Errors |
|---|---|---|
| `cards_wait_start(p_user uuid, p_key text, p_now timestamptz default now()) returns jsonb` | `{ id, card_no, options: [{ id, name }], ends_at, left, replayed }` | `user`, `key`, `wait_limit` (3 started this local day), `wait_none` (no owned idol card with a photo), `idem_conflict` |
| `cards_wait_answer(p_user uuid, p_id uuid, p_pick text, p_now timestamptz default now()) returns jsonb` | `{ won, late, answer: { id, name }, shards, left, shards_after }` | `user`, `wait_unknown` (not the player's round), `wait_done` (answered already) |

The card is one of the player's own idol cards with a photo (uniform); the answer is its entity; the 3 other options are idols drawn from
the Kpopdle entities (`dle_entities`, the kpop game, `attrs` of the same group or the same gender when present) and, when fewer than 3
exist, from the catalog's idols; never the answer twice. A round counts when started (an abandoned round is used). `late`: answered after
`ends_at + 2 s`. A right, in-time answer gives 5 free shards. The answer is sent only with `cards_wait_answer`'s answer.

**137-invites.sql**

| Function | Returns | Errors |
|---|---|---|
| `cards_invite_get(p_user uuid) returns jsonb` | `{ link: { code, created_at, uses, cap } or null, rewarded integer, reward_cap, reward_packs, friends integer, friend_cap }` | `user` |
| `cards_invite_set(p_user uuid, p_action text, p_code text, p_now timestamptz default now()) returns jsonb` | the answer of `cards_invite_get`; `new` revokes the active link and stores `p_code` (made by the server, `INVITE.codePattern`); `revoke` revokes it | `user`, `no_nickname`, `invite_new_limit` (3 new links in a Paris day), `pack` (bad action or code) |
| `cards_invite_peek(p_code text) returns jsonb` | `{ code, valid, nickname or null, cards: integer[] }` (up to 3 of the inviter's showcase or best cards); never an error | none |
| `cards_invite_accept(p_user uuid, p_key text, p_code text, p_now timestamptz default now()) returns jsonb` | `{ friend text, already boolean, reward text, replayed boolean }` | `user`, `key`, `no_nickname`, `invite_invalid`, `invite_revoked`, `invite_full` (50 uses), `self` (the route answers `self_friend`), `friend_limit`, `idem_conflict` |
| `cards_invite_settle(p_user uuid, p_now timestamptz default now()) returns jsonb` | `{ paid boolean }`: pays a `pending` reward of this invited player if they opened a pack | `user` |

Accepting makes the friendship of 112 (both ways, `FRIENDS_MAX` 100 kept) and counts a use. Reward: 1 pack in both stacks when the
invited player is new (wallet created at most 48 hours before the acceptance) and the inviter has fewer than 10 rewards; paid at once
when the invited player has opened a pack, else `pending` and paid by `cards_invite_settle`, which the server calls after each successful
open of a player with a pending row. A player is invited once (`cards_invite_uses.invited` primary key); accepting a second link makes the
friendship only (`reward: 'none'`). The 24-hour friend code functions of 112 are untouched.

**138-collector.sql**

| Function | Returns | Errors |
|---|---|---|
| `cards_wish(p_user uuid, p_card_no integer, p_on boolean, p_now timestamptz default now())` | same answer as 104 | same, the cap is 100 (`wish_limit`) |
| `cards_wishlist(p_user uuid) returns jsonb` | `[{ card_no, in_packs boolean, price integer or null }]` in wish order | `user` |
| `cards_toploaders_get(p_user uuid) returns integer[]` | the 3 slots in order (missing slots left out) | none |
| `cards_toploaders_set(p_user uuid, p_cards integer[]) returns integer[]` | the stored order; 0 to 3 distinct owned cards | `user`, `not_owned`, `pack` (more than 3 or a duplicate) |
| `cards_pano_star(p_user uuid, p_pano integer, p_on boolean) returns jsonb` | `{ p, on, starred integer }` | `user`, `not_owned` |

`cards_profile` of 112 is not replaced: the server merges `cards_toploaders_get` into the player page in TypeScript.

### 3.4 The cards_open answer after 132

SQL keys are snake_case except the card keys that 127 already writes in camelCase. Old keys unchanged. New keys:

| Level | Key | Type | Null | Meaning |
|---|---|---|---|---|
| card | `copy` | integer | never | the copy this card is for the player after the draw (1 = new) |
| card | `converted` | boolean | never | it became shards (rule 5 of 132) |
| card | `shards` | integer | never | shards it gave (0 when not converted) |
| card | `kept` | boolean | never | those shards are kept shards |
| card | `wished` | boolean | never | it was on the wishlist |
| card | `fa_guarantee` | boolean | never | it is the Full Art guarantee card |
| card | `fa_pick` | text | null unless `fa_guarantee` | `wish`, `group`, `missing` or `random` |
| pack | `fa_guarantee` | boolean | never | the guarantee fired in this pack |
| pack | `fa_since` | integer | never | packs since the last Full Art once this pack is open |
| pack | `bias` | numeric | never | the bias the pack was drawn with (0 or `cards_dup_bias()`) |
| pack | `shards_gained`, `kept_gained` | integer | never | its conversions |
| top | `fa_since` | integer | never | after the request |
| top | `fa_left` | integer | null when no Full Art card is in packs | packs left to the guaranteed one (1 = the next) |
| top | `shards`, `shards_kept` | integer | never | the wallet after the request |
| top | `auto` | boolean | never | `p_auto` of the request |

The route answer (camelCase, `OpenResponse`) maps them: card `copy`, `converted`, `shards`, `kept`, `wished`, `fullArtGuarantee`,
`fullArtPick`; pack `fullArtGuarantee`, `fullArtSince`, `bias`, `shardsGained`, `keptGained`; `summary.autoShards { copies, shards,
keptShards }` (copies converted in the request); `fullArt` (a `FullArtState` from `fa_since`, `fa_left` and the pick rule); `bonus`
(`{ left, perDay }`, the Kpopdle bonus packs still waiting, from the same source as `LobbyState.bridges`). A replay of an answer stored
before 132 lacks the new keys: the server leaves the optional fields out, never invents them.

## 4. Invariants lane A proves (PGlite, `lib/kpopcards/*.test.ts`)

Each with a test that fails when the rule is broken (show it by breaking the SQL once in a scratch copy, never in the committed file):

1. `shards >= 0`, `shards_kept >= 0`, `shards_kept <= shards` after every function of 131 to 138, single and concurrent.
2. `copies >= 1` and `bound <= copies` on every `cards_owned` row; a locked row never loses a copy to a conversion.
3. A copy is never converted twice: the auto conversion never adds the copy it converts, `cards_convert` runs once per player
   (`cards_convert_log`), and the sum of `shards` gained equals `COPY_SHARDS` times the converted copies, kept and free split as 127.
4. Kept shards never craft (133), at every price, Full Art included.
5. The Full Art guarantee is exact under concurrency: 20 parallel opens on one wallet around the 100th pack give exactly one guarantee
   card, at the 100th pack since the last Full Art; a pack with a natural Full Art resets the count; a craft does not.
6. The bias is 0 for packs 1 to 100 and `cards_dup_bias()` from pack 101, also inside one request of 5 that crosses 100 (packs 98 to 102).
   Proof: with `cards_dup_bias` stubbed to 1 in PGlite, no biased pick before pack 101, only biased picks after.
7. Once per local day, under concurrency and across a zone change: one group pack, one welcome gift, three wait rounds; the zone can change
   once in 20 hours.
8. Invites: one active link per player; 50 uses at most; 10 rewards at most per inviter, also with 20 parallel acceptances; a player is
   invited once; a reward is paid once (`paid_at`).
9. Idempotency: the same key gives the same answer and spends nothing twice, for every keyed function; another operation on the same key
   raises `idem_conflict`.
10. No XP, level, streak or badge is recomputed; no function writes `cards_packs` except `cards_open`.
11. With every flag off, the server calls no function of 131 to 138 and calls `cards_open` with the arguments of 127 only (named
    arguments; `p_auto` and `p_new_types` left to their defaults). So the merged code runs on the 127 SQL and on the 132 SQL alike, and the
    SQL can be applied before or after the merge (route test with a spy on the RPC client).
12. Every rollback restores the previous md5 and drops what its file made, and refuses when player data would be lost (PGlite: apply,
    roll back, check the md5 of 127; apply, write a row, check the refusal).

## 5. API routes

Every route uses `run(req, { write, bucket, key }, fn)` of `lib/kpopcards/route.ts`: the guard order is the cards flag and
`cardsOpen()` (404), the lot flag of the route (404 `not_found`, before anything else), the private launch (404), the session (401), Team
(403), same origin on writes (403), the rate limit (429), the body (400 `bad_request`). Errors are `{ error: ErrorCode }` with the status
of `ERROR_STATUS`. A keyed write takes its key from the `Idempotency-Key` header or `body.key` (UUID). Answers are `no-store`. Lane A
writes every route except the share image (lane C).

| Name | Method, path | Body | Answer | Errors (besides the guards) | Flag | Bucket | Lane |
|---|---|---|---|---|---|---|---|
| zone | POST `/api/cards/zone` | `ZoneRequest` | `ZoneResponse` | `zone` | rhythm | write | A |
| group | GET `/api/cards/group` | none | `MyGroupState` | none | rhythm | none | A |
| groupSet | POST `/api/cards/group` | `MyGroupRequest` | `MyGroupState` | `group_unknown`, `group_locked` | rhythm | group (10/h) | A |
| starterClaim | POST `/api/cards/group/claim` | `StarterClaimRequest` | `StarterClaimResponse` | `group_none`, `starter_not_done`, `idem_conflict` | rhythm | write | A |
| welcome | GET `/api/cards/welcome` | none | `WelcomeState` | none | rhythm | none | A |
| welcomeClaim | POST `/api/cards/welcome/claim` | `WelcomeClaimRequest` | `WelcomeClaimResponse` | `welcome_done`, `welcome_today`, `idem_conflict` | rhythm | welcome (10/min) | A |
| waitStart | POST `/api/cards/wait/start` | `WaitStartRequest` | `WaitRound` | `wait_limit`, `wait_none`, `idem_conflict` | rhythm | wait (20/min) | A |
| waitAnswer | POST `/api/cards/wait/answer` | `WaitAnswerRequest` | `WaitAnswer` | `wait_unknown`, `wait_done` | rhythm | wait | A |
| invite | GET `/api/cards/invite` | none | `InviteState` | none | invites | none | A |
| inviteSet | POST `/api/cards/invite` | `InviteSetRequest` | `InviteState` | `no_nickname`, `invite_new_limit` | invites | invite (10/h) | A |
| inviteAccept | POST `/api/cards/invite/accept` | `InviteAcceptRequest` | `InviteAcceptResponse` | `no_nickname`, `invite_invalid`, `invite_revoked`, `invite_full`, `self_friend`, `friend_limit`, `idem_conflict` | invites | inviteAccept (10/10 min) | A |
| convertPreview | GET `/api/cards/convert` | none | `ConvertPreview` | none | autoShards (effective) | none | A |
| convert | POST `/api/cards/convert` | `ConvertRequest` | `ConvertResponse` | `nothing_to_convert`, `idem_conflict` | autoShards (effective) | convert (10/min) | A |
| wishlist | GET `/api/cards/wishlist` | none | `WishlistPage` | none | collector | none | A |
| toploaders | POST `/api/cards/toploaders` | `ToploadersRequest` | `ToploadersResponse` | `not_owned`, `bad_request` | collector | write | A |
| panoStar | POST `/api/cards/pano-star` | `PanoStarRequest` | `PanoStarResponse` | `not_owned` | collector | write | A |
| share image | GET `/api/cards/share/{n}?f=story` or `f=og` | none | PNG (`image/png`), `Cache-Control: public, max-age=86400` | 404 `not_found` | invites | none | C |

Changed routes (lane A): `POST /api/cards/open` accepts `source: 'focus'` (the server fills `p_focus` from My group; 404 `not_found`
while NET_CARDS_RHYTHM is off) and `packs` 2 to 4 for the stack (refused with `bad_request` while NET_CARDS_RHYTHM is off; 1 and 5 as
today); it passes `p_auto` only when NET_CARDS_AUTO_SHARDS is effective and `p_new_types` only when NET_CARDS_NEW_TYPES is on; it calls
`cards_invite_settle` after a successful open of a player with a pending reward (invites on). `POST /api/cards/wish` keeps its route, the
cap is the SQL's. `GET /api/cards/state` fills `LobbyState.up` (section 7) when at least one flag of the lot is effective, else leaves it
out. `GET /api/cards/player/{nickname}` adds `toploaders` under COLLECTOR. `GET /api/cards/collection` adds `starred` to each
`CollectionState.panoramas.items[]` (`PanoItem`) under COLLECTOR.

The share image: no session; 404 when NET_CARDS or NET_CARDS_INVITES is off, when the private launch bars anonymous visitors, when `n` is
not a card in packs, or when its edition is not Gold or Full Art. It shows the card art, the edition, the photo credit line of the card, and
"Open your free pack: bunnyverse.org/kpopcards", never a nickname (decision D-21). It is built with `next/og` `ImageResponse` like
`app/api/og/*`, from the card's own licensed photo only.

The invite landing page `/kpopcards/add/{code}` (lane C) is a server page: it calls `cards_invite_peek` through lane A's
`server-upgrade.ts` `invitePeek(code)` (an `InvitePeek`), shows the inviter's nickname and up to 3 cards, and a button that calls
`inviteAccept` (signed in) or the sign-in sheet then `inviteAccept` (guest). noindex, out of the sitemap, 404 while NET_CARDS_INVITES is off.

`rate-limit.ts` gets the buckets of `UPGRADE_LIMITS` (lane A). New error codes: `UPGRADE_ERROR_STATUS`; existing codes used here
(`no_nickname`, `self_friend`, `friend_limit`, `not_owned`, `wish_limit`, `pack`, `idem_conflict`, `bad_request`, `not_found`) keep their status.

## 6. Flags

### 6.1 Names and the one reader

| Key | Env name | Gates (lanes) |
|---|---|---|
| `v7Opening` | `NET_CARDS_V7_OPENING` | the v7 opening; off: `pack-opening.tsx` as today, the lever back (B) |
| `rhythm` | `NET_CARDS_RHYTHM` | My group and the group pack, the starter goal, the welcome week, "Your next packs", "Play while you wait", the phone lobby, Open all from 2 packs, the Full Art counter, the "Bonus pack ready" prize offer in the v7 summary (A, B, C) |
| `autoShards` | `NET_CARDS_AUTO_SHARDS` | copies to shards at the reveal and the one-time conversion; effective only with `v7Opening` (A, B, D) |
| `invites` | `NET_CARDS_INVITES` | the invite link and its page, the friends panel even under NET_CARDS_SOCIAL_HIDDEN, the share image and its button (A, B, C) |
| `collector` | `NET_CARDS_COLLECTOR` | backs per edition, Era and Full Art looks, one rule for missing cards, the wishlist page, the "Wished!" ribbon and toast, the review list, toploaders, starred panoramas, a missing panorama that opens on its parts (A, B, D) |
| `newTypes` | `NET_CARDS_NEW_TYPES` | the four new card types (E) |

Server flags only (no `NEXT_PUBLIC_` twin). `flagOn(v)` is `v === '1' || v === 'true'`. ONE reader: `lib/cards/upgrade-flags.ts`
`upgradeFlags(env = process.env)`, which applies `UPGRADE_FLAG_NEEDS` (`autoShards` reads as off without `v7Opening`). Routes and server
code call `upgradeFlags()` per request. Screens never read `process.env`: the kpopcards layout passes `upgradeFlags()` to `CardsProvider`,
and a screen reads `useUpgrade()` (`components/cards/use-upgrade.ts`); the client of the new routes is `useUpgradeApi()` (null until lane A
wires `kcu`). The friends panel shows when `friendsPanelOn(socialHidden, flags)` (`!socialHidden || flags.invites`); the Everyone ranking
follows NET_CARDS_SOCIAL_HIDDEN alone, as today. The dev fixture may override the flags with `?kcflags=v7,rhythm,auto,invites,collector,types`
(lane A, fixture mode only, never in production: the `ui-flag.ts` rule).

### 6.2 Default and order

Every flag is off by default (flags-env.md section 3, `O1_FLAGS` in `registry.ts`, both pinned by `contract.test.ts` and
`upgrade-contract.test.ts`). A flag goes on only after the lot's SQL is applied. The turn-on order for the owner (H writes it in
`OWNER-CARDS-UPGRADE.md`): COLLECTOR, V7_OPENING, RHYTHM, AUTO_SHARDS (then the announced one-time conversion), INVITES, and
NET_CARDS_SOCIAL_HIDDEN off only after INVITES is on, NEW_TYPES last after the screenshots of lane E.

### 6.3 All flags off = today's UI, and its test

With the six flags off, every screen renders as before the lot, to the character. The proof is
`apps/quiz/src/components/cards/upgrade-flags-off.test.ts` (written at hour 0, by the contract lane): it renders the lobby (guest and
signed in), the opening of one and of five packs, the binder, the page of an owned card, the ranking, the friends panel, the missions and
the top bar with `UPGRADE_FLAGS_OFF`, and compares the server HTML to the files in `components/__cards_upgrade_off__/`, written from the
hour-0 tree. Local times and days are folded, so the files hold in any zone. Every lane runs it in its gates. No lane runs `vitest -u` on
it, deletes a pinned file, or edits the test: a failure means the lane changed today's UI behind no flag, and the fix is in the lane's code.
Only an amendment of the orchestrator (section 12) re-pins.

### 6.4 What follows the SQL, not a flag (the documented exception)

The spec: "the bias and the prices follow the SQL; their rollback is the rollback file". So these change the day the SQL is applied,
whatever the flags: the duplicate bias (132), the craft prices and Full Art crafting (133), the Full Art guarantee itself (132), the
wishlist cap (138), and the texts that state them, which must stay true: `lib/kpopcards/dup-text.ts` (bias), `CRAFT_COST` and the craft
lines of `lib/cards/rules.ts` and `economy.ts`, the odds page. The flags-off test folds the three `dup-text.ts` sentences through their
live functions, and the page of a missing card (craft price) is not pinned, for this reason. The Full Art counter in the lobby is UI and
waits for NET_CARDS_RHYTHM. The odds page and the help add the Full Art guarantee line with the SQL (lane A for `dup-text.ts` and the
odds texts in `lib/cards`, lane H for the FAQ and help in wave 2).

## 7. Client types and mock fixtures

The types are in `upgrade-contract.ts`; this section says who fills what and what the screens may rely on.

- `LobbyState.up?: LobbyUpgrade`, filled by lane A's server and mock: `fullArt` always (once 132 is applied); `myGroup`, `welcome`,
  `wait`, `next` (empty array when off) under RHYTHM; `convert` when AUTO_SHARDS is effective; `invite` under INVITES. `up` is absent
  when every flag is off.
- `OpenResponse.fullArt`, `OpenResponse.bonus`, `OpenSummary.autoShards`, and the new optional fields of `OpenedPack` and
  `OpenedCardV` (section 3.4).
- `PlayerPage.toploaders`, `PanoItem.starred` under COLLECTOR.
- The client of the new routes: `KpopCardsUpgradeApi`, routes in `UPGRADE_ROUTES`. Lane A writes `lib/kpopcards/http-upgrade.ts`
  (`createHttpUpgradeApi()`, one `call()` per route like `http-api.ts`) and `lib/kpopcards/mock-upgrade.ts`, and wires
  `CardsCtx.kcu` in `cards-provider.tsx` (http in production, mock in fixture mode).

Mock exports lanes B, C and D may rely on (lane A, checkpoint A0, section 9):

| Export (`lib/kpopcards/mock-upgrade.ts`) | What |
|---|---|
| `createMockUpgrade(base: MockApi, flags: UpgradeFlags): KpopCardsUpgradeApi & MockUpgradeHooks` | the in-memory twin of every new route, on the same player as `createMockApi`; it also makes `base.open` and `base.state` answer the new fields |
| `MockUpgradeHooks` | `setPacksOpened(n)`, `setFaSince(n)`, `setWelcomeDay(day, readyNow)`, `setMyGroup(entity or null, changeFrom?)`, `setWaitLeft(n)`, `setExtras(list)`, `setInvite(state)`, `setBonusLeft(n)` |
| `parseUpgradeParams(search: string)` | reads `?kcup=` for the dev fixture: `fa99` (the next pack is the Full Art guarantee), `copies` (the next pack holds copies), `wished` (its 3rd card is wished), `welcome3` (day 3 ready), `group` (My group set, its pack ready), `wait0` (no round left), `extras` (copies to convert), `invite` (an active link), `packs150` (150 packs opened), `bonus` ("Bonus pack ready") |
| `installUpgradeDevHooks(api, target, search)` | `window.__kcUp` in fixture mode (same form as `installDevHooks`), the hooks above for Playwright |
| `fixtureUpgrade(name)` | named fixtures for unit tests: `'fresh'`, `'pack99'`, `'copies'`, `'wished'`, `'welcome-day3'`, `'my-group'`, `'wait-empty'`, `'extras'`, `'invite'`, `'veteran'` |

Today's exports of `mock-api.ts` (`createMockApi`, `MockApi` with its `forcePack` and `forceRarity` hooks, `MockOptions`, `fixtureWorld`,
`seededRng`, `parseForcePack`, `installDevHooks`) keep their names and behaviour. Until A0 lands, a screen lane works against the types and builds its own local test data in its test file; it never imports a
name that is not listed here.

## 8. File ownership

One lane per file. "H0" is this contract lane; after hour 0 a file of H0 goes to the lane named in the last column, or to nobody (frozen:
only an orchestrator amendment).

| File or folder | Owner | Wave | After |
|---|---|---|---|
| `lib/kpopcards/upgrade-contract.ts`, `upgrade-contract.test.ts` | H0 | 0 | frozen |
| `lib/cards/upgrade-flags.ts`, `upgrade-flags.test.ts` | H0 | 0 | frozen |
| `components/cards/use-upgrade.ts` | H0 | 0 | frozen |
| `components/cards/upgrade-flags-off.test.ts`, `components/__cards_upgrade_off__/*` | H0 | 0 | frozen |
| `docs/design/cards/upgrade-1/CONTRACT.md`, `docs/o1/contracts/flags-env.md`, `lib/site/registry.ts` | H0 | 0 | ORCH |
| `lib/kpopcards/contract.ts`, `components/cards/cards-provider.tsx`, `app/sites/[site]/(hub)/kpopcards/layout.tsx` | H0 | 0 | A |
| `lib/cards/kc-paths.ts` | H0 | 0 | C |
| `docs/pending-migrations/cards/131` to `140` and rollbacks | A | 1 | |
| `lib/kpopcards/server.ts`, `model.ts`, `mock-api.ts`, `rate-limit.ts`, `route.ts`, `registry.ts`, `http-api.ts`, `draw.ts`, `dup-text.ts` | A | 1 | |
| `lib/kpopcards/server-upgrade.ts`, `model-upgrade.ts`, `http-upgrade.ts`, `mock-upgrade.ts` (new) | A | 1 | |
| `lib/cards/rules.ts`, `lib/cards/economy.ts`, `lib/cards/catalog-sql.test.ts` (forward entries only) | A | 1 | |
| `app/api/cards/open/route.ts`, `wish/route.ts`, `player/**`, `state/**`, `friends/**` (if needed) and every new route of section 5 except share | A | 1 | |
| new PGlite, concurrency and route tests under `lib/kpopcards/` and `app/api/cards/` | A | 1 | |
| `components/cards/v7-*.tsx` (new), `lib/cards/opening-plan-v7.ts` (new), `styles/cards/cards-opening-v7.css` (new) | B | 1 | |
| `components/cards/opening-mount.tsx`, `opening-output.ts`, `fx.ts`, `reveal-steps.ts` (additions only), `lib/cards/kc-open.ts`, `lib/cards/opening-input.ts`, `app/sites/[site]/(hub)/kpopcards/open/[theme]/page.tsx` | B | 1 | |
| `components/cards/pack-opening.tsx`, `lib/cards/opening-plan.ts`, `styles/cards/cards-opening.css` | nobody | | frozen: the lever back |
| `components/cards/lobby-view.tsx`, `lobby-data.tsx`, `kc-shell.tsx`, `friends-panel.tsx`, `missions-view.tsx`, `local-reset.tsx`, `notify-button.tsx` | C | 1 | |
| `components/cards/rhythm-*.tsx` (new), `lib/cards/rhythm-view.ts` (new), `styles/cards/cards-rhythm.css` (new) | C | 1 | |
| `app/sites/[site]/(hub)/kpopcards/add/[code]/page.tsx` (new, renders `components/cards/rhythm-invite-landing.tsx`), `app/api/cards/share/[n]/route.tsx` (new) | C | 1 | |
| `components/cards/card-art.tsx`, `card-detail.tsx`, `binder-view.tsx`, `pano-pocket.tsx`, `pano-reveal.tsx`, `wish-toggle.tsx`, `craft-button.tsx`, `idol-view.tsx`, `ranking-view.tsx`, `fav-star.tsx`, `credit-block.tsx` | D | 1 | |
| `lib/cards/ui-model.ts`, `ui-types.ts`, `ui-detail.ts`, `economy-api.ts` | D | 1 | |
| `lib/cards/types.ts` | D (wave 1: only the optional field `variant?: CardVariant \| null` of `CatalogCard`) | 1 | E (wave 2) |
| `components/cards/collector-*.tsx` (new), `styles/cards/cards-collector.css` (new), `app/sites/[site]/(hub)/kpopcards/wishlist/page.tsx` (new, renders `components/cards/collector-wishlist-view.tsx`) | D | 1 | |
| `components/cards/card-face-ext.tsx`, `lib/cards/ui-model-ext.ts` (new seams) | D creates (wave 1) | 1 | E (wave 2) |
| `docs/pending-migrations/cards/141-*`, `lib/cards/catalog.ts`, `components/cards/types-*.tsx` (new), `lib/kpopcards/new-types.ts` (new, E's own contract and routes), `styles/cards/cards-new-types.css` (new) | E | 2 | |
| `docs/pending-migrations/cards/142-*`, `docs/design/cards/data/upgrade-1/*`, new scripts under `apps/quiz/scripts/cards/upgrade-1/` | F | 2 | |
| `apps/quiz/scripts/cards/upgrade-1-sim/*` (new), simulation outputs under `docs/design/cards/upgrade-1/sim/` | G | 2 | |
| `components/cards/cards-faq.tsx`, `help-demo.tsx`, `lib/kpopcards/help-data.ts`, `app/sites/[site]/terms/page.tsx`, `app/(site)/terms/page.tsx`, `docs/o1/reports/CARDS/OWNER-CARDS-UPGRADE.md` | H | 2 | |
| `styles/cards/kpopcards.css`, `cards-tokens.css`, `cards-pano.css`, `cards-photo.css` | nobody | | frozen |
| each lane's report, proofs and e2e folder (section 1, rule 9) | that lane | | |

Seams (the only places two lanes meet):

| Seam | Created by | Contract | Used by |
|---|---|---|---|
| `CardsCtx.upgrade`, `useUpgrade()` | H0 | flags, read only | B, C, D, E |
| `CardsCtx.kcu`, `useUpgradeApi()` | H0 (type), A (wiring, A0) | `KpopCardsUpgradeApi` | B, C, D |
| `LobbyState.up`, the open answer fields | H0 (types), A (data) | section 3.4 and 7 | B, C, D |
| `kcPath.open(theme, packs)` with `'group'`, `kcPath.add`, `kcPath.wishlist` | H0 | the paths | B (open page), C (lobby links), D (wishlist links) |
| `opening-mount.tsx` picks the opening | B | `v7Opening` true: `PackOpeningV7`, else `PackOpening` with today's props | A (open answer), C (none) |
| the share button in the v7 summary | B | `<a href={'/api/cards/share/' + n + '?f=story'}>` plus the Web Share API, only under `invites` and for Gold or Full Art | C (the image route) |
| the "Wished!" ribbon and toast at the reveal | B | `OpenedCardV.wished`, `UPGRADE_COPY.wished` and `wishedToast` | A (flag in the answer) |
| `card-face-ext.tsx`: `CARD_FACE_EXT: Partial<Record<CardVariant, (p: CardFaceProps) => ReactElement>>` (empty map in wave 1) | D | card-art.tsx renders the face of a card whose `variant` has an entry | E fills it |
| `ui-model-ext.ts`: `VARIANT_VIEW: Partial<Record<CardVariant, VariantView>>` (empty in wave 1) | D | the binder and the detail read it for a variant card | E fills it |
| `CatalogCard.variant`, `SlimCard.variant` (`CardVariant` of `upgrade-contract.ts`, optional, null for every card of today) | D | `buildSlim` copies it; nothing renders differently while it is null | E (catalog.ts reads it from 141) |
| `rules.ts` `CRAFT_COST` | A | the prices | D (craft button), H (FAQ) |

Wave 2 may edit these wave-1 files, and no other: E edits `card-face-ext.tsx`, `ui-model-ext.ts`, `lib/cards/types.ts`, `catalog.ts`
(and, for the draw filter, nothing of A's: `p_new_types` is already in 132); H edits the FAQ, help and Terms files of its row. A lane of
wave 2 that needs anything else writes a request.

## 9. Lanes

Critic points are written `C1#7` (file C1, point 7); `D7` is owner decision 7 of the spec; `A`, `B`, `C`, `D`, `E`, `F` alone are the
spec's sections.

### Lane A: SQL and server (wave 1)

- Scope: D2 bias, D3 prices, D4 Full Art guarantee, D7 auto conversion in `cards_open` and the one-time conversion, D5 My group, the group
  pack and the starter goal (C1#2, C2#1, C3#3, O1#2, O1#4), the welcome week (C3#2, O1#1c), the zone (C1#4, C4#8), the invite link
  (C1#5, C3#10), the ranking option (done by 130: A only exposes nothing new), the bonus pack after an opening (O1#3:
  `OpenResponse.bonus`), the wait game (C1#9), toploaders and starred panoramas (C2#9), the wishlist cap and page data (C2#7), Open all
  1 to 5 (WEEK1 gap 1).
- Files: section 8 rows of A. SQL 131 to 138 (139, 140 spare).
- Checkpoint A0, first commit, before any SQL: `mock-upgrade.ts`, `http-upgrade.ts`, the `kcu` wiring and the `?kcflags=` fixture
  override in `cards-provider.tsx`, the new fields in `mock-api.ts` answers, `rate-limit.ts` buckets. The orchestrator merges A0 into B, C
  and D. Everything after A0 keeps the A0 exports' names and shapes.
- Tests: PGlite proofs of every function and of section 4 (in `lib/kpopcards/upgrade-sql.test.ts`, `upgrade-concurrency.test.ts`,
  `upgrade-rollback.test.ts`), route tests of every route of section 5 with the flag off (404) and on (`app/api/cards/upgrade.routes.test.ts`),
  `mock-upgrade.test.ts` (each hook, each fixture), the invariant 11 spy test.
- Gates: section 1 rule 7, plus the existing `catalog-sql.test.ts`, `sql-*.test.ts`, `bundle-sql-postgres.test.ts`,
  `concurrency.test.ts`, `dup-bias.test.ts`, `simulation.test.ts` green (a pinned value that D2 or D3 changes is updated on purpose and
  listed in the report).
- Report: `docs/o1/reports/CARDS/UPGRADE-1-lane-A.md` with the SQL apply order, every md5, every Verify line, and the requests to ORCH.

### Lane B: the v7 opening (wave 1)

- Scope: spec section D, D1, D6 (no "Something shines", no URL path on screen), D7 (the shards burst and "Copy: +5 shards", "No new
  cards, +N shards"), C1#8, C1#3 (the share button only), C2#7 (the "Wished!" ribbon and toast), C2#4 (the Era and Full Art moments of the
  opening), D4 (the "Full Art guaranteed" moment on the guarantee card), the "Bonus pack ready" offer in the summary under RHYTHM (O1#3),
  WEEK1 gap 2 (the sound chip shows once per device, `localStorage`, not once per visit).
- Files: section 8 rows of B. No SQL.
- Port: pixel for pixel from `pack-opening-v7.html` and `MOTION-SPEC.md` (its porting section maps every part to the React files).
  Unchanged rules: the server decides everything, a tap is never lost (StepRunner), only transform and opacity animate, one canvas and 260
  particles at most, sound and vibration only after a gesture and per the prefs, reduced motion gives 200 ms fades with no shake or flash.
  A tap during a Gold or Full Art moment ends the moment and does not go to the next card.
- Tests: `opening-plan-v7.test.ts` (every scenario of the prototype: 1 pack, 5 packs, golden, guarantee, Full Art guarantee, copies,
  wished, all copies), component tests with the flag on, `upgrade-flags-off.test.ts` green.
- Gates: section 1 rule 7; Playwright at 390x844 and 1440x900, reduced motion and axe, scenario by scenario against the prototype
  (screenshots in `docs/proofs/CARDS-UPGRADE-1-B/`), on `next dev` in fixture mode with A0's `?kcup=` params.
- Report: `docs/o1/reports/CARDS/UPGRADE-1-lane-B.md`.

### Lane C: lobby, rhythm, invites, share image (wave 1)

- Scope: spec section B on the screen side: My group picker and pin, the group pack button, the starter goal, the welcome week, "Your next
  packs", "Play while you wait" (C1#9, O1#1), the phone lobby (C1#7, O1#8: the first screen holds the pack, Open, one timer line and the
  pack of the day; everything else below), Open all from 2 packs (WEEK1 gap 1), the Full Art counter, the zone POST from `kc-shell.tsx`,
  the invite card and the landing page (C1#5), the friends panel rule (`friendsPanelOn`), the share image route (C1#3, O1#10), the "Bonus
  pack ready" line captured with A0's `?kcup=bonus` (WEEK1 gap 3).
- Files: section 8 rows of C. No SQL.
- Tests: `rhythm-view.test.ts` (pure views), component tests per flag, the share route test (404 rules, PNG size for both formats, no
  nickname), `upgrade-flags-off.test.ts` green.
- Gates: section 1 rule 7; Playwright at 390 and 1280, reduced motion and axe: lobby, end of stack, wait game, My group, invite and share.
- Report: `docs/o1/reports/CARDS/UPGRADE-1-lane-C.md`, with the order to turn on NET_CARDS_INVITES and NET_CARDS_SOCIAL_HIDDEN (section 6.2)
  and the twins rows and routes.md lines it needs (already requested by H0, see section 11).

### Lane D: collectors (wave 1)

- Scope: spec section C and C2 in full: backs per edition with the number, the credit and "Pulled 3 Dec 2026 · pack 41" (C2#3), Era
  readable on a phone with the photo's event and year, Full Art without a border (C2#4), card numbers "S1 · 042/1050" (C2#5), per-group set
  views (C2#6, display only: D-17), the wishlist page with "Looking for" and the cap of 100 (C2#7), the review sheet of copies for the
  one-time conversion and "Review N extras" / "Recycle N cards for N shards" (C2#8, D7), toploaders, starred panoramas and a missing
  panorama that opens on its parts (C2#9), one rule for missing cards (C2#10), the craft button with the new prices (D3).
- Files: section 8 rows of D, and the two seams for E (empty registries with their types, created in D's first commit).
- Tests: component tests per flag, `ui-model` tests of the new views, `upgrade-flags-off.test.ts` green.
- Gates: section 1 rule 7; Playwright at 390 and 1280, reduced motion and axe: binder and backs, wishlist, review sheet, player page.
- Report: `docs/o1/reports/CARDS/UPGRADE-1-lane-D.md`.

### Lane E: new card types (wave 2)

- Scope: spec section E behind NET_CARDS_NEW_TYPES. Birthday edition: an already licensed photo with a "Birthday" frame, drawn only on the
  idol's day and only for an adult, read from INSTA-1's `idol_birth_facts` when that table exists (dynamic SQL, `to_regclass`); when it does
  not, the type stays off. Debut anniversary: from `groups.inception_date`, drawn on its day. Quiz card: unlocked by answering one sourced
  question from the verified trivia files, never drawn from a pack. Fact card: a drawn card with no photo and one sourced fact.
- Files: section 8 rows of E. SQL 141. E's routes go in `lib/kpopcards/new-types.ts` and `app/api/cards/types/**`, flag `newTypes`.
- Tests: PGlite proofs (a dated row is drawn on its day only, never for a minor, never when the flag argument is false), tests whose
  "day" comes from their own fixed clock (rule 5), the faces in `card-face-ext.tsx`.
- Report: `docs/o1/reports/CARDS/UPGRADE-1-lane-E.md` with the screenshots of every face, for the owner before the flag goes on.

### Lane F: content (wave 2)

- Scope: spec section F: candidate lists of licensed photos for KATSEYE, BABYMONSTER, ENHYPEN, TWICE, BLACKPINK, Stray Kids, ATEEZ and TXT,
  adult members only, with the existing harvest tools (`docs/o1/reports/CARDS/LOT6-HARVEST.md`, photocheck). Nothing published, nothing
  approved, no forbidden site read. CORTIS and ILLIT stay without photo cards.
- Files: section 8 rows of F. SQL 142 only if needed (candidate rows, never approved, never in packs).
- Report: `docs/o1/reports/CARDS/UPGRADE-1-lane-F.md`.

### Lane G: simulation (wave 2)

- Scope: update C3's simulation (and `Claude outputs/cards-trade/sim/`) with the real numbers: catalog, bias 0 to pack 100, the new
  prices, the Full Art guarantee, the auto conversion, the shards of the ad, the group pack, the welcome week, the wait game, the invite
  reward. For 6, 30, 100 and 500 packs: distinct cards, shards earned, time to finish a group of 5 and of 13, crafts possible. A number that
  breaks the game is written down, decisions unchanged.
- Files: section 8 rows of G. No SQL. `lib/kpopcards/simulation.test.ts` stays green (A updates its pinned values if D2 or D3 change them).
- Report: `docs/o1/reports/CARDS/UPGRADE-1-lane-G.md`.

### Lane H: docs (wave 2)

- Scope: `OWNER-CARDS-UPGRADE.md` in French with the order of clicks of the spec (backup, SQL and Verify, merge, CARDS_DEMO_SECRET, the
  push switch, the flags one by one with what to check after each, the one-time conversion, F's photos, E's screenshots); the FAQ, help and
  Terms lines that ads and trading would make false (C4#9, spec section A), the new rules (bias, prices, Full Art guarantee, conversion, My
  group, welcome week, wait game, invites), the age line kept.
- Files: section 8 rows of H.
- Report: `docs/o1/reports/CARDS/UPGRADE-1-lane-H.md`.

## 10. Decisions the spec did not fix

| Id | Decision | Reason |
|---|---|---|
| D-1 | SQL numbers: A 131 to 140, E 141, F 142, one subject per file | parallel lanes never collide on a number; a file per subject keeps each rollback small |
| D-2 | `cards_open` gets two arguments with defaults (12 instead of 10); the old one is dropped in the same block | one function for every source keeps one lock and one ledger; defaults keep today's server calls valid, so SQL and merge can go in any order (invariant 11) |
| D-3 | The pack number of the bias is `packs_opened + k` inside a request | the spec counts "the first 100 packs of each player"; every pack counts, whatever its source, as `packNo` already does |
| D-4 | The Full Art guarantee counts packs since the last pack holding any Full Art (new or copy); a craft does not reset it; SQL decides it under the wallet lock; it also satisfies golden and the Gold guarantee | "since the last Full Art obtained" with the same rule as the Gold pity (`cards_pity_count`); only the locked SQL can make it exact under concurrency |
| D-5 | AUTO_SHARDS is effective only with V7_OPENING | D7 shows the conversion with the v7 shatter; today's opening cannot say it |
| D-6 | A converted copy is never added to `copies`; bound packs give kept shards; locked cards keep copies; panorama parts convert, panoramas stay | D7 and 127's kept-shard rule; never a copy counted then removed, so it cannot be converted twice |
| D-7 | The one-time conversion takes the player's chosen list, runs once, and leaves Recycle for what is left | D7: "proposed and reviewed, never forced" |
| D-8 | The zone is `cards_prefs.tz`, Paris until the browser sends one, changeable once in 20 hours, checked against `pg_timezone_names` | "local" rules need a zone the server trusts; 20 hours stops day-hopping; 129's check reused |
| D-9 | The group pack is a free gift once per local day (not taken from the stack), cards 2 and 4 from the group, 2 of 5 as in 110 | O1#2 "one free pack a day"; D5 says the existing focus source, whose rule is 2 of 5 with the same odds |
| D-10 | My group: groups only, at least 10 cards in packs, changed once in a rolling 7 days, the first choice free | D5 "once a week"; O1#2 "only groups with enough cards"; soloists have no members for a starter goal |
| D-11 | The starter goal pays 2 packs once per group, to the stack | O1#4 starter set, rewarded like a set; once per group so a change is not a farm |
| D-12 | Welcome gifts: 2 packs, 2 packs, 50 shards, 3 packs, 100 shards, 3 packs, 5 packs + 100 shards; one per local day played; every account once | the spec fixes 7 one-time gifts that never reset; packs early to cross the 6-pack median, shards mid-week to teach crafting, the biggest on day 7 |
| D-13 | Wait game: a round counts when started; the distractors come from Kpopdle's entities, the catalog as a fallback; 10 s plus 2 s of network grace | C1#9; counting at start stops retrying until a known card comes; grace for phones |
| D-14 | Invites: one active link, 50 uses, 3 new links a day, reward 1 pack to both when the invited wallet is at most 48 hours old, at most 10 rewards per inviter, paid at the first opening | spec "cap and rate limit"; a reward for real new players only, paid when they play, so fake accounts gain nothing |
| D-15 | The 24-hour friend code stays in the SQL and the API; the screen shows the invite link instead when INVITES is on | the lever back; no route removed in this lot |
| D-16 | The friends panel shows when SOCIAL_HIDDEN is off or INVITES is on; the Everyone ranking follows SOCIAL_HIDDEN alone | spec B: "the friends panel comes back when NET_CARDS_INVITES is on"; the ranking option is WEEK1's |
| D-17 | C2#6 sets: per-group views (base, member, group rows) are display only; set rewards are unchanged | the spec's lane A scope lists no set reward; changing rewards moves the economy G simulates |
| D-18 | C2#5 numbers: the series total is the count of the series' cards in the loaded catalog (in packs plus retired) | no column says when a series closes; the report says the total grows when the catalog grows |
| D-19 | Toploaders in their own table, merged into the player page in TypeScript | `cards_profile` is not replaced: one md5 guard fewer |
| D-20 | The share image is public with no session, 404 unless the card is in packs and Gold or Full Art, cached a day | a link preview has no session; only the editions the spec names |
| D-21 | No nickname on the share image; the credit line and "Open your free pack: bunnyverse.org/kpopcards" | the audience is 15+ and shares go to group chats; the credit is the licence's condition |
| D-22 | Flags are server flags read in one helper; screens get them from the provider | one truth per request; no client env to drift |
| D-23 | The bias, prices, the Full Art guarantee, the wishlist cap and the texts stating them follow the SQL (6.4) | spec: "the bias and the prices follow the SQL"; a text must never state a rule that is no longer true |
| D-24 | The flags-off test is written at hour 0 with pinned HTML files, and nobody re-pins | a baseline written by a lane after its own edits proves nothing |
| D-25 | `pack-opening.tsx`, `opening-plan.ts`, `cards-opening.css` and `kpopcards.css` are frozen; new CSS lives in new files under flag classes (`.kcu-v7`, `.kcu-rhythm`, `.kcu-col`, `.kcu-inv`, `.kcu-types`) | the lever back stays byte for byte; no CSS file shared by two lanes |
| D-26 | Lane A delivers the mock and the client first (A0) | B, C and D build screens on data from day one without waiting for SQL |
| D-27 | The sound chip of v7 shows once per device | WEEK1 gap 2: once per visit nags |
| D-28 | Birthday cards read `idol_birth_facts` only through dynamic SQL and only when it exists; tests use their own clock's day | spec E, and "no birth date in code, tests or reports" |
| D-29 | FAQ and Terms lines go to lane H (wave 2), not lane C | one lane per file; the help files are H's |
| D-30 | Error codes: 17 new codes with fixed statuses (`UPGRADE_ERROR_STATUS`); an already claimed starter goal answers `starter_not_done` | a frozen error set lets screens map messages before the routes exist |

## 11. Risks for parallel work

1. `src/lib/site/contract.test.ts` fails until ORCH updates `docs/o1/contracts/LANES.md` section 2 (the CARDS row's flags cell must
   list the six new flags) and its section-3 note: CARDS does not own LANES.md. Requested in `docs/o1/requests/CARDS.md` with the exact
   lines (the CARDS-WEEK1 precedent, commit ddfe0c5). Until then this one test is red in every lane, for this reason only.
2. Two new screen files (`kpopcards/add/[code]/page.tsx`, lane C; `kpopcards/wishlist/page.tsx`, lane D) need rows in
   `docs/o1/contracts/twins.json` and `TWINS.md` (with the render files named in section 8), and the new pages and API routes need their
   line in `docs/o1/contracts/routes.md`. Requested at hour 0, with the exact rows; a lane that adds the file before ORCH adds the row sees the twins check fail and names it in its report.
3. A0 is on the critical path of B, C and D. Until it is merged, they test against their own local data and the types; no lane imports a
   mock name outside section 7.
4. `cards-provider.tsx` (A), `opening-mount.tsx` (B) and `lobby-view.tsx` (C) are the busiest files; each has one owner, and the seams of
   section 8 are the only meeting points. A lane that needs a change there writes a request with the diff.
5. `contract.ts` belongs to A after hour 0. B, C and D read types only. A type B, C or D needs and does not find is a contract gap: they
   use the narrowest local type and name it; the orchestrator amends `upgrade-contract.ts`.
6. `catalog-sql.test.ts` pins the SQL file list: A writes the forward entries of 131 to 142 at once, so E and F never edit it.
7. The flags-off pins catch any unflagged change of the pinned screens, but not of unpinned ones (the odds, help, idol and collection pages,
   a missing card's page). Lanes keep the same rule there by hand; reviewers check it.
8. The zone change once in 20 hours still lets a player shift a local day once; invariant 7 bounds it, the economy reviewer checks it.
9. The text folds of 6.4 rely on `dup-text.ts` staying the only source of the bias sentences. A copy of them elsewhere would not be folded.
10. Playwright needs `next dev` in fixture mode on a free port; lanes use distinct ports (B 3331, C 3332, D 3333, E 3334) and stop their
    servers before they report.

## 12. Amendments

| Commit | By | What |
|---|---|---|
| `2be3b55` (hour 0) | contract lane | the contract, the types, the flags, the flags-off proof |
| the commit that names `2be3b55` here | contract lane | this row only |
| the commit after `609c1e6` | ORCH | `__cards_upgrade_off__/lobby-guest.html` follows `9005f77` (CARDS-WEEK1 review fix: the "Sign in to open several packs at once." line leaves the button row), merged in by `2441fdf`. Edited by hand on that one span, never `vitest -u`; the other nine pins are unchanged. Lanes branch from this commit. |
| `328564d` | ORCH | CARDS owns `docs/proofs/CARDS-UPGRADE-1-*/**` on this branch (OWNERSHIP.json); the lanes left their captures on disk and ORCH committed them at integration (`fc88216`, `9f4cfbe`, `46733eb`, `b828e67`). |
| `03e7fbb` | ORCH | `cards-landing.test.ts`: the noindex KpopCards pages are 12 (lane C adds `add/{code}`, lane D adds `wishlist`, each had moved 10 to 11); every page still carries `robotsFor(false)`. |
| `54790ff` | ORCH | lane B request: the v7 summary share button builds its path with lane C's `shareImagePath(n, 'story')`. |
| `c26ac69` | ORCH (merge of lane E) | `card-face-ext.test.ts` (lane D): "both registries are empty" becomes "they hold the four types", since lane E fills the seams as section 8 planned. |
| `d4b25d8` | ORCH | lane G request: `vitest.config.ts` also runs `scripts/cards/upgrade-1-sim/sim.test.ts` (a test file outside `src/`); the gate grows, nothing is removed. |
| `461cafd` (lane H) | lane H | `components/cards/cards-faq-upgrade.test.ts` (8 tests) is new and sits next to H's own file, outside H's rows: kept. |
| `7a47efe` | ORCH | lane H request 1: the bunnyverse.org Terms (`components/hub/legal/hub-legal-pages.tsx`) name the invite link and its page only while `NET_CARDS_INVITES` is on; flag off the served text is byte-identical (render proof), pinned by `hub-terms-invites.test.ts`. |
| `ae5fbec` (lane A) | lane A | lane E request 1: 132 adds `cards_variant_drawable` (false unless `p_new_types` and 141 exist), so `cards_open` draws a variant card of the day; `cards_open` md5 is now `c4e68bbf2391a938d9403c6c5b9d4a73`; `catalog-sql.test.ts` lists 141. |
| `43cd4db` | ORCH | lane C: `/kpopcards/add/[code]` reads lane A's `invitePeek`. Lane E request 2: `World.variants`, the pack pool takes the birthday, debut and fact cards of the day (never a quiz card) and the open answer finds them, written in `server.ts` rather than through `variantPoolCards` to avoid an import cycle (`new-types.ts` imports `server.ts`); `server-variants.test.ts`. Lane H request 2: the fixture Help follows `?kcflags=` (`mock-upgrade.ts`). |
| the commit after `43cd4db` | ORCH | lane A note: the odds page prints `economySentences().fullArt` like the Help; the owner page asks for the SQL before the merge. |
| `de359a6` (lane F) | lane F | no file 142: lane F stages no candidate row; the owner picks from `docs/design/cards/data/upgrade-1/` and the lot 6 chain ingests them later. |
| `9837122` | ORCH (review R1-1) | `server.ts` `plansFor` takes the stored My group for `source: 'focus'` and draws cards 2 and 4 from it at the rarity they rolled, as 132 checks; every other pack keeps its plans rng call for rng call (`server-focus.test.ts`). |
| `857d096` | ORCH (review R3-4) | the dash checks of lanes C, D, E, F, H and I name U+2014, U+2013 and U+2026 by escape; same tests, same results; rule 7 of section 1 holds for every added line. |
| `b71953a` | ORCH (review R3-5, R3-7, R3-8) | lane F proves an adult from the member's own photos only; the status reads "excluded by the age rule" and no report names an excluded person; lane B's server logs carry no LAN address or home path. |
| `d0b1a6a` | ORCH (review R3-1, R3-2) | outside the lot's rows, on purpose: the privacy policy (`copy/hub/h1.ts` keys `privacyUp.*`, `lib/site/hub/copy.ts`, `lib/site/hub/network-page.ts` `privacySectionsFor`, `components/hub/hub-privacy.tsx`) names the invite link, its page and what the new features keep while invites, rhythm or collector is on; all off it renders `PRIVACY_SECTIONS` itself. The invite card, the Help answer "Who can see my collection?" and the player page say what a stranger with the link sees (`privacy-upgrade.test.ts`, `invite-privacy-texts.test.ts`). |
| `33ad0e7` | ORCH (review R3-3) | a waiting invite (`kc:invite-pending`) holds the code, the nickname, the time and whether to ask; it expires after 24 hours; the free-pack path asks Add or Not now in the shell (`rhythm-invite-ask.tsx`) instead of making the friendship alone (`rhythm-invite-pending.test.ts`). |
| `6f4c4a0` | ORCH (review R3-10) | the wait game's Skip says the started round still counts. |
| `ce0dc79` | ORCH (review R1-5) | the owner page names the two technical SQL changes that apply flags off. |
| `c58ccb8` (lane K), merged by `9a52a94` | lane K (review R2-3 to R2-8, R3-6) | the 131 rollback refuses while 136 is applied and drops stored zones with a NOTICE; the 133 rollback refuses while 138 is applied; a retried wait answer replays its result; a new invitee is an account at most 48 hours old (`auth.users.created_at`; section 3 on `cards_invite_accept` and D-14 of section 10 read "account" for "wallet"); `cards_open` reads the Full Art count and the variant gate once per request (same results); the wait game never names an age-locked idol. md5: `cards_open` `dab1e35d8f17c6bff5b6a0e0cb096128`, 136 aggregate `d52c3a111db7408b4977ae18de013420`, 137 aggregate `48e772d3735c33d1b91410957a8f3913`. |
| `55fa5db` (lane J), merged by `a960f7d` | lane J (review R1-2, R1-3) | My group is pinned at the top of the full collection page while NET_CARDS_RHYTHM is on (`rhythm-group-pin.tsx`, a mount in `binder-view.tsx`, from the lobby data the client holds; no route); the fixture gains a Full Art card and a fact card only under `CARDS_UI_FIXTURE_UPGRADE=1` (`ui-fixture.ts`); the Gold and Full Art reveals are captured by `e2e/o1/CARDS/upgrade-1/lane-J/v7-gold-full-shots.mjs`. |
| `97f66e1` and the commit after it | ORCH (final gates) | the full suite found the routing test unaware of `/kpopcards/add/{code}` and `/kpopcards/wishlist` (both now listed: closed with NET_CARDS off, in the map when on); the parity found the R3-2 import of `INVITE` into `lib/site/hub/copy.ts` splitting one more client chunk on the kpopquiz.org group pages, so the cap is read from `lib/cards/privacy-facts.ts` (`inviteLinkUses`, tested equal to 137 and INVITE) and `copy.ts` imports nothing of `lib/kpopcards`; four test regexes write the dash characters by escape; the owner page loses a mojibake and its stale 141 heading. |
| `37f9b91` and the commit after it | ORCH (final gates) | the parity still showed one more client chunk on the kpopquiz.org group pages: their KpopCards bridge (`components/cards-bridge/cards-group-grid.tsx`) reads `lib/cards/ui-model.ts`, which lanes D and I had grown by a collector block reading the upgrade contract. The block (31 exports, same code) moves to `lib/cards/ui-model-collector.ts`; `ui-model.ts` differs from the base by three small changes and the group pages load the same 5 chunks as the base (60 of 60 pages SAME after the normaliser of INSTA-1 and CARDS-WEEK1). Lane J's capture script no longer presses Enter once the summary is up (its Done button has the focus). |
| review, kept as decided | ORCH | R2-2 (a zone change moves the local day: bounded by one change in 20 hours, risk 8 of section 11) and the bot half of R2-6 (the wait game names its card; 15 shards a day at most) are accepted bounded risks; R1-4 (two VIBE keys beyond the prototype) changes nothing on screen. |
