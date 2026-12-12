-- 127-trade-provenance.sql (ADS-READY-1, 2026-12-07; a rewarded ad gives 50 KEPT shards instead of a pack; kept shards and kept copies are traced)
--
-- What:   in ONE DO block:
--           columns    cards_wallets.shards_kept (integer not null default 0, at most shards), cards_owned.bound (integer not null default 0: the kept copies),
--                      cards_packs.bound (boolean not null default false: the pack's cards are kept copies), cards_ad_events.shards (integer null: what an ad gave)
--           functions  cards_bound_sources()   NEW, immutable text[], '{}' (the pack sources whose cards are always kept copies; a lever for a later lot)
--                      cards_ad_reward()       NEW, immutable integer, 50 (the one constant of the ad reward; the web code reads KC.AD_SHARDS)
--                      cards_ad_shards_grant   NEW, the body of cards_ad_pack_grant as 125 left it (replay by transaction id, ticket owner, single use, 2 hours, daily cap)
--                                              except the wallet update: no pack, +50 shards and +50 shards_kept; it records cards_ad_events.shards and an audit row
--                      cards_open              replaced by the body of 126 except: a shard pack spends kept shards first, a pack that used at least 1 kept shard is
--                                              a kept pack (cards_packs.bound, cards_owned.bound + 1 per card, answer key bound)
--                      cards_craft             replaced by the body of L41 (125 with its prices) except: a craft needs free shards (shards - shards_kept), answer key free_shards
--                      cards_recycle           replaced by the body of 125 except: kept copies go first and their shards are kept shards
--                      cards_admin_stats       replaced by the body of 128 except: a shard ad writes a granted event AND an audit row kind ad (with the key kept), so the
--                                              admin figures (ads per player, ads_total, ads_today) count the audit rows WITHOUT that key only; an old shard ad of 110 (audit
--                                              only) and a pack ad of 121 (event only) still count once, a shard ad of 127 counts once
--         cards_ad_pack_grant of 121 and 125 is NOT touched: it stays as the CARDS_AD_REWARD=pack lever (its packs are not traced; use that lever only with trading off).
-- Why:    Google allows a virtual reward only if it can be used by the player who got it and cannot be moved to another player. 50 kept shards open packs and
--         nothing else, and the cards of a pack opened with them stay with the player. Plan: Claude outputs/cards-trade/PLAN-auction.md 0.2 (A1 to A5) and 5.2.
-- WHEN:   after a backup, before the merge of ADS-CARDS-1 and before NET_CARDS_ADS is turned on. Not between 23:50 and 00:30 UTC. Safe before the web code: every
--         signature and answer key stays, the new keys are additive, and no player holds a kept shard until ads are on.
-- Order:  L41 and 128 BOTH come BEFORE this file (owner, 2026-12-08). At the head of the DO block, before any change, a guard checks them by md5: cards_craft must be the
--         body of L41 (docs/pending-migrations/multisite/launch/L41-l1-cards-craft-cost.sql, which itself needs 125) and cards_admin_stats the body of 128
--         (docs/pending-migrations/cards/128-admin-stats.sql). If one is missing the file stops with a message that names it and what to apply, and nothing changes.
--         L41 applied AFTER this file would put the 125 body back and lose the free shards rule: do not.
-- Needs:  121, 125 and 126 applied, plus L41 and 128 (the guards below compare the live bodies with theirs by md5 and refuse otherwise, naming the live md5).
-- Rows:   0 rows changed. One conservative backfill: when a granted row of cards_ad_events exists (expected 0, ads are off), every copy of those players is marked
--         kept (cards_owned.bound = copies); the notice says how many rows. Run this file BEFORE the ads go on.
-- Errors: the words of the notices: "already applied" (a second run). Exceptions: "L41 is not applied" or "128 is not applied" (apply that file first, then this one), the
--         live md5 when another body is not the expected one, or "the state is mixed".
-- Verify: select count(*) from information_schema.columns where table_schema = 'public' and ((table_name = 'cards_wallets' and column_name = 'shards_kept') or (table_name = 'cards_owned' and column_name = 'bound') or (table_name = 'cards_packs' and column_name = 'bound') or (table_name = 'cards_ad_events' and column_name = 'shards'));   expect 4
-- Verify: select count(*) from public.cards_wallets where shards_kept > shards;   expect 0
-- Verify: select count(*) from public.cards_owned where bound > copies;   expect 0
-- Verify: select position('127 (trade provenance)' in prosrc) > 0 from pg_proc where oid = to_regprocedure('public.cards_ad_shards_grant(uuid, text, text, timestamptz, integer, integer)');   expect true
-- Verify: select count(*) from pg_proc where oid in (to_regprocedure('public.cards_open(uuid, text, text, text, text, jsonb, timestamptz, integer, integer, integer)'), to_regprocedure('public.cards_craft(uuid, text, integer, timestamptz, integer)'), to_regprocedure('public.cards_recycle(uuid, text, integer, timestamptz, integer)'), to_regprocedure('public.cards_ad_shards_grant(uuid, text, text, timestamptz, integer, integer)'), to_regprocedure('public.cards_admin_stats(text, text, text, integer, text, text, integer, integer)')) and position('127 (trade provenance)' in prosrc) > 0;   expect 5
-- Verify: select count(*) from pg_proc where oid in (to_regprocedure('public.cards_open(uuid, text, text, text, text, jsonb, timestamptz, integer, integer, integer)'), to_regprocedure('public.cards_craft(uuid, text, integer, timestamptz, integer)'), to_regprocedure('public.cards_recycle(uuid, text, integer, timestamptz, integer)'), to_regprocedure('public.cards_ad_shards_grant(uuid, text, text, timestamptz, integer, integer)'), to_regprocedure('public.cards_admin_stats(text, text, text, integer, text, text, integer, integer)')) and md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) in ('3c16d8a0b03ca9383714f53efc08110a', 'da2772fe0c9eb7ed270457bbdacf06e3', '6f1306476880efe6e5ddbd56c668f9ec', '0a18ab850409e9666bb6df1577231ea4', 'd4553e063c2e5769ab96a15f3eec601b');   expect 5
-- Verify: select count(*) from pg_proc where oid in (to_regprocedure('public.cards_open(uuid, text, text, text, text, jsonb, timestamptz, integer, integer, integer)'), to_regprocedure('public.cards_craft(uuid, text, integer, timestamptz, integer)'), to_regprocedure('public.cards_recycle(uuid, text, integer, timestamptz, integer)'), to_regprocedure('public.cards_admin_stats(text, text, text, integer, text, text, integer, integer)')) and md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) in ('1ba6841b0fe3490e9768b35412399b10', '8fb9c2fd200f12cf8f10e409eff80e59', '44baeff8bcf351f9bc60df36b46e779d', 'ce0faf910c10cff74420dc41f7d15ab9');   expect 0
-- Verify: select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) from pg_proc where oid = to_regprocedure('public.cards_ad_pack_grant(uuid, text, text, timestamptz, integer, integer)');   expect f7cd44148d67b5cdae129678128745a1
-- Verify: select public.cards_ad_reward();   expect 50
-- Verify: select public.cards_bound_sources() = '{}'::text[];   expect true
-- Verify: select bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_ad_shards_grant', 'cards_ad_reward', 'cards_bound_sources', 'cards_open', 'cards_craft', 'cards_recycle', 'cards_admin_stats');   expect false
-- Verify: select has_function_privilege('service_role', to_regprocedure('public.cards_ad_shards_grant(uuid, text, text, timestamptz, integer, integer)'), 'execute');   expect true
-- Undo:   127-trade-provenance.rollback.sql (puts the bodies of 125 and 126 back, drops the new functions and columns; refused once a kept shard, a kept copy or a trade exists)
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $c127$
begin
  perform set_config('lock_timeout', '5s', true);

  declare
    v_md5 text;
    v_src text;
    v_price text;
    v_cols integer;
    v_funcs integer;
    v_admin text;
    v_craft text;
    v_back integer := 0;
  begin
  -- Prerequisites: the tables and the four functions exist once.
  if to_regclass('public.cards_wallets') is null or to_regclass('public.cards_owned') is null or to_regclass('public.cards_packs') is null or to_regclass('public.cards_ad_tickets') is null or to_regclass('public.cards_audit') is null then
    raise exception '127-trade-provenance: run 001-schema.sql, 002-functions.sql and 105-goals.sql first';
  end if;
  if to_regclass('public.cards_ad_events') is null then raise exception '127-trade-provenance: run 121-ad-packs.sql first (cards_ad_events is missing)'; end if;
  if to_regprocedure('public.cards_open(uuid, text, text, text, text, jsonb, timestamptz, integer, integer, integer)') is null then raise exception '127-trade-provenance: run 125 and 126 first (cards_open is missing)'; end if;
  if to_regprocedure('public.cards_craft(uuid, text, integer, timestamptz, integer)') is null then raise exception '127-trade-provenance: run 125 first (cards_craft is missing)'; end if;
  if to_regprocedure('public.cards_recycle(uuid, text, integer, timestamptz, integer)') is null then raise exception '127-trade-provenance: run 125 first (cards_recycle is missing)'; end if;
  if to_regprocedure('public.cards_ad_pack_grant(uuid, text, text, timestamptz, integer, integer)') is null then raise exception '127-trade-provenance: run 121 and 125 first (cards_ad_pack_grant is missing)'; end if;

  -- Where the database stands: the four columns, the six functions (three new, three replaced with the mark of this file).
  select count(*) into v_cols from information_schema.columns
   where table_schema = 'public' and ((table_name = 'cards_wallets' and column_name = 'shards_kept') or (table_name = 'cards_owned' and column_name = 'bound')
      or (table_name = 'cards_packs' and column_name = 'bound') or (table_name = 'cards_ad_events' and column_name = 'shards'));
  v_funcs := (case when to_regprocedure('public.cards_bound_sources()') is not null then 1 else 0 end)
           + (case when to_regprocedure('public.cards_ad_reward()') is not null then 1 else 0 end)
           + (select count(*) from pg_proc where oid in (to_regprocedure('public.cards_ad_shards_grant(uuid, text, text, timestamptz, integer, integer)'), to_regprocedure('public.cards_open(uuid, text, text, text, text, jsonb, timestamptz, integer, integer, integer)'), to_regprocedure('public.cards_craft(uuid, text, integer, timestamptz, integer)'), to_regprocedure('public.cards_recycle(uuid, text, integer, timestamptz, integer)')) and position('127 (trade provenance)' in prosrc) > 0);
  -- The live bodies of the two files that must come first.
  select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) into v_admin from pg_proc where oid = to_regprocedure('public.cards_admin_stats(text, text, text, integer, text, text, integer, integer)');
  select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) into v_craft from pg_proc where oid = to_regprocedure('public.cards_craft(uuid, text, integer, timestamptz, integer)');

  -- A second run: 127 is all there (its bodies are live, not L41's or 128's), so there is nothing to check and nothing to change.
  if v_cols = 4 and v_funcs = 6 and v_admin = 'd4553e063c2e5769ab96a15f3eec601b' and v_craft = 'da2772fe0c9eb7ed270457bbdacf06e3' then
    raise notice '127-trade-provenance: already applied, nothing changed';
    return;
  end if;
  if v_cols = 4 and v_funcs = 6 then
    raise exception '127-trade-provenance: applied, but cards_craft (md5 %) or cards_admin_stats (md5 %) is no longer the body of 127 (L41 or 128 was run again after this file?), nothing changed', v_craft, v_admin;
  end if;
  if v_cols > 0 or v_funcs > 0 then
    raise exception '127-trade-provenance: the state is mixed (% of 4 columns, % of 6 functions), nothing changed', v_cols, v_funcs;
  end if;

  -- GUARD (owner, 2026-12-08): L41 and 128 must be applied BEFORE this file. Nothing has been changed yet; each refusal says what to apply.
  if v_craft <> '8fb9c2fd200f12cf8f10e409eff80e59' then
    raise exception '127-trade-provenance: L41 is not applied (cards_craft is not the L41 body, md5 %). Apply docs/pending-migrations/multisite/launch/L41-l1-cards-craft-cost.sql first (it needs 125), then this file. Nothing changed.', v_craft;
  end if;
  if v_admin is null then
    raise exception '127-trade-provenance: 128 is not applied (cards_admin_stats is missing). Apply docs/pending-migrations/cards/128-admin-stats.sql first, then this file. Nothing changed.';
  end if;
  if v_admin <> 'ce0faf910c10cff74420dc41f7d15ab9' then
    raise exception '127-trade-provenance: 128 is not applied (cards_admin_stats is not the body of 128, md5 %). Apply docs/pending-migrations/cards/128-admin-stats.sql first, then this file. Nothing changed.', v_admin;
  end if;

  -- The starting bodies: cards_open is the body of 126, cards_recycle and cards_ad_pack_grant the bodies of 125, cards_craft the body of L41 (checked by the guard above).
  -- The md5 folds the white space, so a file pasted with CRLF line endings is accepted.
  select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) into v_md5 from pg_proc where oid = to_regprocedure('public.cards_open(uuid, text, text, text, text, jsonb, timestamptz, integer, integer, integer)');
  if v_md5 <> '1ba6841b0fe3490e9768b35412399b10' then raise exception '127-trade-provenance: cards_open() is not the body of 126 (md5 %), nothing changed', v_md5; end if;
  select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) into v_md5 from pg_proc where oid = to_regprocedure('public.cards_recycle(uuid, text, integer, timestamptz, integer)');
  if v_md5 <> '44baeff8bcf351f9bc60df36b46e779d' then raise exception '127-trade-provenance: cards_recycle() is not the body of 125 (md5 %), nothing changed', v_md5; end if;
  select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) into v_md5 from pg_proc where oid = to_regprocedure('public.cards_ad_pack_grant(uuid, text, text, timestamptz, integer, integer)');
  if v_md5 <> 'f7cd44148d67b5cdae129678128745a1' then raise exception '127-trade-provenance: cards_ad_pack_grant() is not the body of 125 (md5 %), nothing changed', v_md5; end if;

  -- The columns.
  alter table public.cards_wallets add column shards_kept integer not null default 0;
  alter table public.cards_wallets add constraint cards_wallets_shards_kept_check check (shards_kept >= 0 and shards_kept <= shards);
  alter table public.cards_owned add column bound integer not null default 0 constraint cards_owned_bound_check check (bound >= 0);
  alter table public.cards_packs add column bound boolean not null default false;
  alter table public.cards_ad_events add column shards integer constraint cards_ad_events_shards_check check (shards is null or shards between 1 and 1000);

  -- Ads granted before this file (expected 0): their packs left no trace, so every copy of those players is kept (conservative).
  update public.cards_owned o set bound = o.copies
   where o.bound <> o.copies and o.user_id in (select e.user_id from public.cards_ad_events e where e.granted);
  get diagnostics v_back = row_count;
  if v_back > 0 then raise notice '127-trade-provenance: % card rows of players who watched an ad were marked kept (bound = copies)', v_back; end if;

  create or replace function public.cards_bound_sources()
    returns text[]
    language sql immutable
    as $f$
      select '{}'::text[]  -- 127 (trade provenance)
    $f$;

  create or replace function public.cards_ad_reward()
    returns integer
    language sql immutable
    as $f$
      select 50  -- 127 (trade provenance)
    $f$;

  create or replace function public.cards_ad_shards_grant(
      p_ticket uuid, p_tx text, p_ad_unit text, p_now timestamptz default now(), p_daily_cap integer default 3, p_timer_cap integer default 40)
    returns jsonb
    language plpgsql security definer set search_path = public
    as $f$
  -- 127 (trade provenance): a rewarded ad gives cards_ad_reward() kept shards (they open packs only), never a pack and never free shards
  declare
    w public.cards_wallets%rowtype;
    t public.cards_ad_tickets%rowtype;
    ev public.cards_ad_events%rowtype;
    v_today date := (p_now at time zone 'Europe/Paris')::date;
    r jsonb;
    v_n integer;
    v_reward integer := public.cards_ad_reward();
  begin
    if p_ticket is null then raise exception 'cards: ticket'; end if;
    if p_tx is null or length(p_tx) not between 1 and 128 then raise exception 'cards: key'; end if;
    -- One grant per ad event: the network's transaction id is the key. A repeat (the network retries a callback) gets the stored answer.
    select * into ev from public.cards_ad_events where transaction_id = p_tx;
    if found then
      return jsonb_build_object('granted', false, 'replayed', true, 'was_granted', ev.granted, 'reason', ev.reason);
    end if;
    -- The user is the owner of the ticket the server issued before the ad. The ticket row is locked, so two callbacks for one ticket cannot both pass.
    select * into t from public.cards_ad_tickets where id = p_ticket for update;
    if not found then raise exception 'cards: ticket'; end if;
    -- Another transaction id may have been recorded for this ticket while this call waited for the lock.
    select * into ev from public.cards_ad_events where transaction_id = p_tx;
    if found then
      return jsonb_build_object('granted', false, 'replayed', true, 'was_granted', ev.granted, 'reason', ev.reason);
    end if;
    if t.used_at is not null then raise exception 'cards: ticket'; end if;
    if t.issued_at < p_now - interval '2 hours' or t.issued_at > p_now + interval '5 minutes' then raise exception 'cards: ticket'; end if;
    insert into public.cards_wallets (user_id, stock, anchor, paris_day, ads_today, bonus_today, shards, version, updated_at)
    values (t.user_id, 5, p_now, v_today, 0, 0, 0, 0, p_now)
    on conflict (user_id) do nothing;
    select * into w from public.cards_wallets where user_id = t.user_id for update;
    update public.cards_ad_tickets set used_at = p_now where id = p_ticket and used_at is null;
    select count(*) into v_n from public.cards_ad_events where user_id = t.user_id and paris_day = v_today and granted;
    if p_daily_cap is null or p_daily_cap < 1 or v_n >= p_daily_cap then
      insert into public.cards_ad_events (transaction_id, ticket_id, user_id, paris_day, granted, reason, ad_unit, created_at)
      values (p_tx, p_ticket, t.user_id, v_today, false, 'daily_cap', left(p_ad_unit, 64), p_now);
      return jsonb_build_object('granted', false, 'replayed', false, 'reason', 'daily_cap', 'ads_today', v_n);
    end if;
    r := public.cards_roll(w.stock, w.anchor, w.paris_day, w.ads_today, w.bonus_today, p_now, w.timer_today, p_timer_cap, 5, w.seen_at + interval '2 hours');
    update public.cards_wallets
       set stock = (r ->> 'stock')::integer, shards = shards + v_reward, shards_kept = shards_kept + v_reward, anchor = case when (r ->> 'paused')::boolean then p_now else (r ->> 'anchor')::timestamptz end,
           paris_day = v_today, ads_today = (r ->> 'ads_today')::integer, bonus_today = (r ->> 'bonus_today')::integer, timer_today = (r ->> 'timer_today')::integer,
           seen_at = p_now, version = version + 1, updated_at = p_now
     where user_id = t.user_id;
    insert into public.cards_ad_events (transaction_id, ticket_id, user_id, paris_day, granted, reason, ad_unit, created_at, shards)
    values (p_tx, p_ticket, t.user_id, v_today, true, null, left(p_ad_unit, 64), p_now, v_reward);
    insert into public.cards_audit (user_id, kind, idem_key, detail, created_at)
    values (t.user_id, 'ad', 'ad:' || p_tx, jsonb_build_object('shards', v_reward, 'kept', v_reward), p_now);
    return jsonb_build_object('granted', true, 'replayed', false, 'user_id', t.user_id, 'shards', w.shards + v_reward, 'shards_kept', w.shards_kept + v_reward, 'ads_today', v_n + 1);
  end
  $f$;

  create or replace function public.cards_open(
      p_user uuid, p_key text, p_source text, p_theme text, p_focus text, p_draws jsonb, p_now timestamptz default now(),
      p_ads_limit integer default 10, p_bonus_cap integer default 3, p_timer_cap integer default 40)
    returns jsonb
    language plpgsql security definer set search_path = public
    as $f$
  -- 127 (trade provenance): a shard pack spends kept shards first; a pack that used at least 1 kept shard is a kept pack (its cards are kept copies)
  declare
    w public.cards_wallets%rowtype;
    v_today date := (p_now at time zone 'Europe/Paris')::date;
    r jsonb;
    v_n integer;
    v_op text;
    v_hit public.cards_idem%rowtype;
    v_kind text;
    v_theme text;
    v_group text;
    v_stock integer;
    v_anchor timestamptz;
    v_ads integer;
    v_bonus integer;
    v_timer integer;
    v_shards integer;
    v_packs_opened integer;
    v_batch uuid := gen_random_uuid();
    v_i integer;
    v_k integer;
    v_packno integer;
    v_golden boolean;
    v_pity boolean;
    v_cards integer[];
    v_card integer;
    v_pick integer;
    v_c record;
    v_p record;
    v_g integer;
    v_u integer;
    v_new boolean;
    v_pair boolean;
    v_newn integer;
    v_seen integer[];
    v_pack uuid;
    v_out jsonb := '[]'::jsonb;
    v_cards_out jsonb;
    v_pack_ids jsonb := '[]'::jsonb;
    v_before_ids text[];
    v_after_ids text[];
    v_fin jsonb;
    v_owned_before integer;
    v_owned_after integer;
    v_res jsonb;
    v_own_c boolean;
    v_own_p boolean;
    v_best text;
    v_have_hi boolean;
    v_panos integer[];
    v_pano integer;
    v_kept integer;
    v_kept_used integer := 0;
    v_bound boolean := false;
  begin
    if p_user is null then raise exception 'cards: user'; end if;
    if p_key is null or length(p_key) not between 8 and 64 then raise exception 'cards: key'; end if;
    if p_source is null or p_source not in ('stock', 'daily', 'focus', 'shards', 'bonus') then raise exception 'cards: source'; end if;
    if p_draws is null or jsonb_typeof(p_draws) <> 'array' then raise exception 'cards: pack'; end if;
    v_n := jsonb_array_length(p_draws);
    if v_n not in (1, 5) or (v_n = 5 and p_source <> 'stock') then raise exception 'cards: pack'; end if;
    v_theme := case when p_source in ('stock', 'shards', 'bonus') then coalesce(p_theme, 'all') else null end;
    if v_theme is not null and v_theme not in ('all', 'girls', 'boys', 'solo') then raise exception 'cards: theme'; end if;
    v_op := 'open:' || p_source || ':' || v_n || ':' || coalesce(v_theme, '') || ':' || coalesce(p_focus, '');

    insert into public.cards_wallets (user_id, stock, anchor, paris_day, ads_today, bonus_today, shards, version, updated_at)
    values (p_user, 5, p_now, v_today, 0, 0, 0, 0, p_now)
    on conflict (user_id) do nothing;
    select * into w from public.cards_wallets where user_id = p_user for update;

    select * into v_hit from public.cards_idem where user_id = p_user and idem_key = p_key;
    if found then
      if v_hit.op <> v_op then raise exception 'cards: idem_conflict'; end if;
      return v_hit.response || jsonb_build_object('replayed', true);
    end if;

    r := public.cards_roll(w.stock, w.anchor, w.paris_day, w.ads_today, w.bonus_today, p_now, w.timer_today, p_timer_cap, 5, w.seen_at + interval '2 hours');
    v_stock := (r ->> 'stock')::integer;
    v_anchor := case when (r ->> 'paused')::boolean then p_now else (r ->> 'anchor')::timestamptz end;
    v_ads := (r ->> 'ads_today')::integer;
    v_bonus := (r ->> 'bonus_today')::integer;
    v_timer := (r ->> 'timer_today')::integer;
    v_shards := w.shards;
    v_kept := w.shards_kept;

    if p_source = 'stock' then
      if v_stock < v_n then raise exception '%', case when v_n = 1 then 'cards: empty' else 'cards: stack_short' end; end if;
      v_stock := v_stock - v_n;
      v_kind := v_theme;
    elsif p_source = 'shards' then
      if v_shards < 50 then raise exception 'cards: shards'; end if;
      v_kept_used := least(w.shards_kept, 50);
      v_shards := v_shards - 50;
      v_kept := w.shards_kept - v_kept_used;
      v_kind := v_theme;
    elsif p_source = 'bonus' then
      -- The Kpopdle bonus pack (002's rule, unchanged): earned by a win decided in the database and recorded once per play in cards_bonus_earned,
      -- at most p_bonus_cap a Paris day (CARDS_BONUS_PER_DAY; 0 while the bridges are off). It does not touch the stack.
      if v_n <> 1 then raise exception 'cards: pack'; end if;
      if p_bonus_cap <= 0 or v_bonus >= least(p_bonus_cap, public.cards_bonus_plays(p_user, v_today)) then raise exception 'cards: bonus'; end if;
      v_bonus := v_bonus + 1;
      v_kind := v_theme;
    elsif p_source = 'daily' then
      if exists (select 1 from public.cards_packs p where p.user_id = p_user and p.source = 'daily'
                  and p.opened_at >= v_today::timestamp at time zone 'Europe/Paris' and p.opened_at < (v_today + 1)::timestamp at time zone 'Europe/Paris') then
        raise exception 'cards: daily_used';
      end if;
      v_group := public.cards_daily_group(v_today);
      if v_group is null then raise exception 'cards: pack'; end if;
      v_kind := 'daily';
    else
      if p_focus is null or not exists (select 1 from public.cards_entities where id = p_focus and kind = 'group' and active) then raise exception 'cards: focus'; end if;
      if v_stock < 1 then raise exception 'cards: empty'; end if;
      if public.cards_focus_used(p_user, p_now) then raise exception 'cards: focus_used'; end if;
      v_stock := v_stock - 1;
      v_kind := 'all';
      v_group := p_focus;
    end if;

    select count(*) into v_owned_before from public.cards_owned o join public.cards_catalog c on c.card_no = o.card_no where o.user_id = p_user and c.in_packs;
    select coalesce(array_agg(x.set_id), '{}') into v_before_ids from public.cards_goals_progress(p_user, null) x where x.total > 0 and x.owned >= x.total and not x.claimed;

    v_packs_opened := w.packs_opened;
    for v_i in 1..v_n loop
      v_packno := v_packs_opened + v_i;
      v_bound := (p_source = 'shards' and v_kept_used > 0) or p_source = any (public.cards_bound_sources());
      v_golden := v_packno % 10 = 0;
      v_pity := public.cards_pity_count(p_user) >= 29 and public.cards_pity_pool();
      select array(select (e.value)::integer from jsonb_array_elements_text(p_draws -> (v_i - 1) -> 'c') e(value)) into v_cards;
      if cardinality(v_cards) <> 5 or array_position(v_cards, null) is not null then raise exception 'cards: pack'; end if;
      v_g := nullif(p_draws -> (v_i - 1) ->> 'g', '')::integer;
      v_u := nullif(p_draws -> (v_i - 1) ->> 'u', '')::integer;

      -- Card 5: the Gold card of the guarantee, else the golden pack's Holo-or-better card, else the plain fifth card (never Standard).
      if v_pity then
        if v_u is null then raise exception 'cards: pack'; end if;
        v_cards[5] := v_u;
      elsif v_golden then
        if v_g is null then raise exception 'cards: pack'; end if;
        v_cards[5] := v_g;
      end if;

      -- The checks: every card is in packs and in the pool of this pack kind (the guarantee and the golden rule may leave the pool only when the pool
      -- has no card to give), the fifth card is never Standard, a golden fifth card is Holo or better, a guaranteed one is Gold, a focus pack's
      -- cards 2 and 4 are the group's when the group has a card of their rarity.
      for v_k in 1..5 loop
        v_card := v_cards[v_k];
        select c.rarity, c.entity_id into v_c from public.cards_catalog c join public.cards_entities e on e.id = c.entity_id where c.card_no = v_card and c.in_packs and e.active;
        if not found then raise exception 'cards: pack'; end if;
        if not public.cards_in_pool(v_card, v_kind, v_group) then
          if not (v_k = 5 and v_pity and v_c.rarity = 'UR' and not public.cards_pool_has(v_kind, v_group, array['UR']))
             and not (v_k = 5 and v_golden and not v_pity and v_c.rarity in ('R', 'SR', 'UR', 'L') and not public.cards_pool_has(v_kind, v_group, array['R', 'SR', 'UR', 'L'])) then
            raise exception 'cards: pack';
          end if;
        end if;
        if v_k = 5 then
          if v_c.rarity = 'C' then raise exception 'cards: pack'; end if;
          if v_pity and v_c.rarity <> 'UR' then raise exception 'cards: pack'; end if;
          if v_golden and not v_pity and v_c.rarity not in ('R', 'SR', 'UR', 'L') and public.cards_pool_has(v_kind, v_group, array['R', 'SR', 'UR', 'L']) then raise exception 'cards: pack'; end if;
        end if;
        if p_source = 'focus' and v_k in (2, 4) then
          if not exists (select 1 from public.cards_catalog c join public.cards_entities e on e.id = c.entity_id where c.card_no = v_card and (c.entity_id = p_focus or e.group_id = p_focus))
             and exists (select 1 from public.cards_catalog c join public.cards_entities e on e.id = c.entity_id
                          where c.rarity = v_c.rarity and c.in_packs and e.active and (c.entity_id = p_focus or e.group_id = p_focus)) then
            raise exception 'cards: pack';
          end if;
        end if;
      end loop;

      -- The pack: swap a group half for its other half when the player owns exactly one (cards of this pack stored before count), store, count.
      v_seen := '{}';
      v_panos := '{}';
      v_newn := 0;
      v_cards_out := '[]'::jsonb;
      for v_k in 1..5 loop
        v_card := v_cards[v_k];
        -- lot LAUNCH-POLISH-3, fewer new cards and no repeat: a card may become a card of the same rarity the player owned before this pack (not for the
        -- Gold guarantee nor the golden fifth card), and a card already out in this pack is redrawn among the other cards of its rarity, when it has some
        v_pick := public.cards_dup_pick(p_user, v_card, v_kind, v_group, case when p_source = 'focus' and v_k in (2, 4) then p_focus else null end,
                                        v_cards[1:v_k - 1], v_k = 5 and (v_pity or v_golden));
        if v_pick <> v_card then
          v_card := v_pick;
          v_cards[v_k] := v_pick;
        end if;
        select c.entity_id, c.rarity, c.part into v_c from public.cards_catalog c where c.card_no = v_card;
        -- lot 7, the missing part rule: a part the player owns, while another part of the same photo (entity and rarity) in packs is missing, becomes
        -- the lowest-numbered missing part (cards of this pack stored before count as owned)
        if v_c.part > 0 then
          v_pick := null;
          if exists (select 1 from public.cards_owned o where o.user_id = p_user and o.card_no = v_card) then
            select h.card_no into v_pick from public.cards_catalog h
             where h.entity_id = v_c.entity_id and h.rarity = v_c.rarity and h.part > 0 and h.in_packs
               and not exists (select 1 from public.cards_owned o where o.user_id = p_user and o.card_no = h.card_no)
             order by h.part limit 1;
            if v_pick is not null then
              v_card := v_pick;
              v_cards[v_k] := v_pick;
              select c.entity_id, c.rarity, c.part into v_c from public.cards_catalog c where c.card_no = v_card;
            end if;
          end if;
        end if;
        v_new := not exists (select 1 from public.cards_owned o where o.user_id = p_user and o.card_no = v_card);
        v_pair := false;
        if v_new and v_c.part > 0 then
          -- the last missing part: the photo has other parts and the player owns every one of them
          v_pair := exists (select 1 from public.cards_catalog h where h.entity_id = v_c.entity_id and h.rarity = v_c.rarity and h.part > 0 and h.card_no <> v_card)
                    and not exists (select 1 from public.cards_catalog h
                                     where h.entity_id = v_c.entity_id and h.rarity = v_c.rarity and h.part > 0 and h.card_no <> v_card
                                       and not exists (select 1 from public.cards_owned o where o.user_id = p_user and o.card_no = h.card_no));
        end if;
        if v_new then v_newn := v_newn + 1; end if;
        insert into public.cards_owned as o (user_id, card_no, copies, first_at, last_at, first_pack_no, first_source, seen, bound)
        values (p_user, v_card, 1, p_now, p_now, v_packno, 'pack', false, case when v_bound then 1 else 0 end)
        on conflict (user_id, card_no) do update set copies = o.copies + 1, last_at = p_now, bound = o.bound + case when v_bound then 1 else 0 end;
        -- lot 7: the card that completes its set gives the panorama, once (its row is written with the pack, below)
        v_pano := null;
        if v_pair then
          select pa.pano_no into v_pano from public.cards_panoramas pa
           where pa.entity_id = v_c.entity_id and pa.rarity = v_c.rarity
             and not exists (select 1 from public.cards_panoramas_owned po where po.user_id = p_user and po.pano_no = pa.pano_no);
          if v_pano is not null then v_panos := v_panos || v_pano; end if;
        end if;
        v_cards_out := v_cards_out || jsonb_build_array(jsonb_build_object('n', v_card, 'isNew', v_new, 'completesPair', v_pair,
                                                                           'golden', v_k = 5 and v_golden, 'guarantee', v_k = 5 and v_pity)
                                                         || case when v_pano is not null then jsonb_build_object('pano', v_pano) else '{}'::jsonb end);
      end loop;
      delete from public.cards_wishlist where user_id = p_user and card_no = any (v_cards);

      insert into public.cards_packs (user_id, source, cards, opened_at, focus, new_count, seq, theme, golden, guarantee, batch, bound)
      values (p_user, case when p_source = 'focus' then 'stock' else p_source end, v_cards, p_now, case when p_source = 'focus' then p_focus else null end,
              v_newn, v_packno, case when p_source = 'daily' then 'daily' when p_source = 'focus' then 'focus' else v_theme end, v_golden, v_pity,
              case when v_n > 1 then v_batch else null end, v_bound)
      returning id into v_pack;
      if cardinality(v_panos) > 0 then
        insert into public.cards_panoramas_owned (user_id, pano_no, source, pack_id)
        select p_user, x.p, 'pack', v_pack from unnest(v_panos) as x(p)
        on conflict (user_id, pano_no) do nothing;
      end if;
      v_pack_ids := v_pack_ids || to_jsonb(v_pack::text);
      v_out := v_out || jsonb_build_array(jsonb_build_object(
        'id', v_pack, 'pack_no', v_packno, 'source', p_source, 'theme', case when p_source = 'daily' then 'daily' when p_source = 'focus' then 'focus' else v_theme end,
        'group', v_group, 'golden', v_golden, 'guarantee', v_pity, 'cards', v_cards_out, 'new_count', v_newn, 'panoramas', to_jsonb(v_panos), 'bound', v_bound));
    end loop;

    select count(*) into v_owned_after from public.cards_owned o join public.cards_catalog c on c.card_no = o.card_no where o.user_id = p_user and c.in_packs;
    select coalesce(array_agg(x.set_id), '{}') into v_after_ids from public.cards_goals_progress(p_user, null) x where x.total > 0 and x.owned >= x.total and not x.claimed;
    select coalesce(jsonb_agg(jsonb_build_object('id', x.set_id, 'name', coalesce(x.name, case x.kind when 'solo' then 'Soloists' when 'holo' then 'Every Holo card' when 'gold' then 'Every Gold card' else 'Debut ' || x.name end), 'packs', x.packs)
                             order by x.set_id), '[]'::jsonb)
      into v_fin from public.cards_goals_progress(p_user, null) x
     where x.set_id = any (v_after_ids) and not (x.set_id = any (v_before_ids));

    update public.cards_wallets
       set stock = v_stock, anchor = v_anchor, paris_day = v_today, ads_today = v_ads, bonus_today = v_bonus, timer_today = v_timer, shards = v_shards, shards_kept = v_kept,
           packs_opened = packs_opened + v_n, seen_at = p_now, version = version + 1, updated_at = p_now
     where user_id = p_user;

    v_res := jsonb_build_object('replayed', false, 'packs', v_out, 'finished', v_fin, 'owned_before', v_owned_before, 'owned_after', v_owned_after);
    insert into public.cards_idem (user_id, idem_key, op, response, created_at) values (p_user, p_key, v_op, v_res, p_now);
    insert into public.cards_audit (user_id, kind, idem_key, detail, created_at)
    values (p_user, 'open', p_key, jsonb_build_object('source', p_source, 'theme', v_theme, 'focus', p_focus, 'packs', v_pack_ids, 'batch', case when v_n > 1 then v_batch else null end,
                                                       'stock_after', v_stock, 'shards_after', v_shards, 'kept_used', v_kept_used), p_now);
    return v_res;
  end
  $f$;

  -- cards_craft: the live body (L41, checked by the guard) with the free shards rule. The price line of the live body is kept as it is.
  select prosrc into v_src from pg_proc where oid = to_regprocedure('public.cards_craft(uuid, text, integer, timestamptz, integer)');
  v_price := substring(v_src from 'v_cost := case v_rarity when [^;]*;');
  if v_price is null then raise exception '127-trade-provenance: cards_craft() holds no price list, nothing changed'; end if;
  execute replace($o1c$
  create or replace function public.cards_craft(p_user uuid, p_key text, p_card_no integer, p_now timestamptz default now(), p_timer_cap integer default 40)
    returns jsonb
    language plpgsql security definer set search_path = public
    as $f$
  -- 127 (trade provenance): a craft is paid with free shards only (shards - shards_kept); kept shards open packs and nothing else
  declare
    w public.cards_wallets%rowtype;
    v_today date := (p_now at time zone 'Europe/Paris')::date;
    r jsonb;
    v_rarity text;
    v_cost integer;
    v_packno integer;
    v_hit public.cards_idem%rowtype;
    v_op text := 'craft:' || coalesce(p_card_no::text, '');
    v_before text[];
    v_after text[];
    v_fin jsonb;
    v_out jsonb;
    v_ent text;
    v_part smallint;
    v_pano integer;
  begin
    if p_user is null then raise exception 'cards: user'; end if;
    if p_key is null or length(p_key) not between 8 and 64 then raise exception 'cards: key'; end if;
    select c.rarity, c.entity_id, c.part into v_rarity, v_ent, v_part
      from public.cards_catalog c join public.cards_entities e on e.id = c.entity_id
     where c.card_no = p_card_no and c.in_packs and e.active;
    if v_rarity is null then raise exception 'cards: card'; end if;
    insert into public.cards_wallets (user_id, stock, anchor, paris_day, ads_today, bonus_today, shards, version, updated_at)
    values (p_user, 5, p_now, v_today, 0, 0, 0, 0, p_now)
    on conflict (user_id) do nothing;
    select * into w from public.cards_wallets where user_id = p_user for update;
    select * into v_hit from public.cards_idem where user_id = p_user and idem_key = p_key;
    if found then
      if v_hit.op <> v_op then raise exception 'cards: idem_conflict'; end if;
      return v_hit.response || jsonb_build_object('replayed', true);
    end if;
    if v_rarity = 'L' then raise exception 'cards: no_craft'; end if;
    v_cost := case v_rarity when 'C' then 10 when 'U' then 20 when 'R' then 50 when 'SR' then 120 else 300 end;
    if exists (select 1 from public.cards_owned o where o.user_id = p_user and o.card_no = p_card_no) then raise exception 'cards: owned'; end if;
    if w.shards - w.shards_kept < v_cost then raise exception 'cards: shards'; end if;

    select coalesce(array_agg(x.set_id), '{}') into v_before from public.cards_goals_progress(p_user, null) x where x.total > 0 and x.owned >= x.total and not x.claimed;
    r := public.cards_roll(w.stock, w.anchor, w.paris_day, w.ads_today, w.bonus_today, p_now, w.timer_today, p_timer_cap, 5, w.seen_at + interval '2 hours');
    v_packno := w.packs_opened;
    update public.cards_wallets
       set shards = shards - v_cost, stock = (r ->> 'stock')::integer, anchor = case when (r ->> 'paused')::boolean then p_now else (r ->> 'anchor')::timestamptz end,
           paris_day = v_today, ads_today = (r ->> 'ads_today')::integer, bonus_today = (r ->> 'bonus_today')::integer, timer_today = (r ->> 'timer_today')::integer,
           seen_at = p_now, version = version + 1, updated_at = p_now
     where user_id = p_user;
    insert into public.cards_owned (user_id, card_no, copies, first_at, last_at, first_pack_no, first_source, seen)
    values (p_user, p_card_no, 1, p_now, p_now, v_packno, 'craft', false);
    insert into public.cards_crafts (user_id, card_no, rarity, cost, crafted_at) values (p_user, p_card_no, v_rarity, v_cost, p_now);
    delete from public.cards_wishlist where user_id = p_user and card_no = p_card_no;
    -- lot 7: the crafted part was the last missing one of its photo: the panorama, once
    v_pano := null;
    if v_part > 0 and not exists (select 1 from public.cards_catalog h where h.entity_id = v_ent and h.rarity = v_rarity and h.part > 0
                                     and not exists (select 1 from public.cards_owned o where o.user_id = p_user and o.card_no = h.card_no)) then
      select pa.pano_no into v_pano from public.cards_panoramas pa
       where pa.entity_id = v_ent and pa.rarity = v_rarity
         and not exists (select 1 from public.cards_panoramas_owned po where po.user_id = p_user and po.pano_no = pa.pano_no);
      if v_pano is not null then
        insert into public.cards_panoramas_owned (user_id, pano_no, source, pack_id) values (p_user, v_pano, 'craft', null)
        on conflict (user_id, pano_no) do nothing;
      end if;
    end if;
    select coalesce(array_agg(x.set_id), '{}') into v_after from public.cards_goals_progress(p_user, null) x where x.total > 0 and x.owned >= x.total and not x.claimed;
    select coalesce(jsonb_agg(jsonb_build_object('id', x.set_id, 'name', coalesce(x.name, case x.kind when 'solo' then 'Soloists' when 'holo' then 'Every Holo card' when 'gold' then 'Every Gold card' else 'Debut ' || x.name end), 'packs', x.packs)
                             order by x.set_id), '[]'::jsonb)
      into v_fin from public.cards_goals_progress(p_user, null) x where x.set_id = any (v_after) and not (x.set_id = any (v_before));
    v_out := jsonb_build_object('replayed', false, 'card_no', p_card_no, 'rarity', v_rarity, 'cost', v_cost, 'shards', w.shards - v_cost, 'free_shards', w.shards - w.shards_kept - v_cost, 'finished', v_fin, 'pano', v_pano);
    insert into public.cards_idem (user_id, idem_key, op, response, created_at) values (p_user, p_key, v_op, v_out, p_now);
    insert into public.cards_audit (user_id, kind, idem_key, detail, created_at) values (p_user, 'craft', p_key, jsonb_build_object('card_no', p_card_no, 'cost', v_cost), p_now);
    return v_out;
  end
  $f$;
$o1c$, 'v_cost := case v_rarity when ''C'' then 10 when ''U'' then 20 when ''R'' then 50 when ''SR'' then 120 else 300 end;', v_price);

  create or replace function public.cards_recycle(p_user uuid, p_key text, p_n integer default null, p_now timestamptz default now(), p_timer_cap integer default 40)
    returns jsonb
    language plpgsql security definer set search_path = public
    as $f$
  -- 127 (trade provenance): recycling takes kept copies first, and the shards of a kept copy are kept shards
  declare
    w public.cards_wallets%rowtype;
    v_today date := (p_now at time zone 'Europe/Paris')::date;
    r jsonb;
    v_op text := 'recycle:' || coalesce(p_n::text, 'bulk');
    v_hit public.cards_idem%rowtype;
    v_recycled integer := 0;
    v_shards integer := 0;
    v_locked integer := 0;
    v_gold integer := 0;
    v_row record;
    v_out jsonb;
    v_kept integer := 0;
  begin
    if p_user is null then raise exception 'cards: user'; end if;
    if p_key is null or length(p_key) not between 8 and 64 then raise exception 'cards: key'; end if;
    insert into public.cards_wallets (user_id, stock, anchor, paris_day, ads_today, bonus_today, shards, version, updated_at)
    values (p_user, 5, p_now, v_today, 0, 0, 0, 0, p_now)
    on conflict (user_id) do nothing;
    select * into w from public.cards_wallets where user_id = p_user for update;
    select * into v_hit from public.cards_idem where user_id = p_user and idem_key = p_key;
    if found then
      if v_hit.op <> v_op then raise exception 'cards: idem_conflict'; end if;
      return v_hit.response || jsonb_build_object('replayed', true);
    end if;

    if p_n is not null then
      select o.copies, o.locked, c.rarity, o.bound into v_row from public.cards_owned o join public.cards_catalog c on c.card_no = o.card_no where o.user_id = p_user and o.card_no = p_n;
      if not found then raise exception 'cards: notowned'; end if;
      if v_row.locked then raise exception 'cards: locked'; end if;
      if v_row.copies < 2 then raise exception 'cards: lastcopy'; end if;
      update public.cards_owned set copies = copies - 1, bound = greatest(0, least(bound, copies) - 1) where user_id = p_user and card_no = p_n;
      v_recycled := 1;
      v_shards := case v_row.rarity when 'C' then 1 when 'U' then 2 when 'R' then 5 when 'SR' then 12 when 'UR' then 30 else 80 end;
      if v_row.bound >= 1 then v_kept := v_shards; end if;
    else
      select coalesce(sum(case when c.rarity in ('UR', 'L') then o.copies - 1 else 0 end), 0)::integer,
             coalesce(sum(case when c.rarity not in ('UR', 'L') and o.locked then o.copies - 1 else 0 end), 0)::integer
        into v_gold, v_locked
        from public.cards_owned o join public.cards_catalog c on c.card_no = o.card_no where o.user_id = p_user and o.copies > 1;
      select coalesce(sum(o.copies - 1), 0)::integer,
             coalesce(sum((o.copies - 1) * case c.rarity when 'C' then 1 when 'U' then 2 when 'R' then 5 else 12 end), 0)::integer,
             coalesce(sum(greatest(0, least(o.bound, o.copies) - 1) * case c.rarity when 'C' then 1 when 'U' then 2 when 'R' then 5 else 12 end), 0)::integer
        into v_recycled, v_shards, v_kept
        from public.cards_owned o join public.cards_catalog c on c.card_no = o.card_no
       where o.user_id = p_user and o.copies > 1 and not o.locked and c.rarity not in ('UR', 'L');
      if v_recycled < 1 then raise exception 'cards: nothing'; end if;
      update public.cards_owned o set copies = 1, bound = least(o.bound, 1)
        from public.cards_catalog c
       where c.card_no = o.card_no and o.user_id = p_user and o.copies > 1 and not o.locked and c.rarity not in ('UR', 'L');
    end if;

    r := public.cards_roll(w.stock, w.anchor, w.paris_day, w.ads_today, w.bonus_today, p_now, w.timer_today, p_timer_cap, 5, w.seen_at + interval '2 hours');
    update public.cards_wallets
       set shards = shards + v_shards, shards_kept = shards_kept + v_kept, stock = (r ->> 'stock')::integer, anchor = case when (r ->> 'paused')::boolean then p_now else (r ->> 'anchor')::timestamptz end,
           paris_day = v_today, ads_today = (r ->> 'ads_today')::integer, bonus_today = (r ->> 'bonus_today')::integer, timer_today = (r ->> 'timer_today')::integer,
           seen_at = p_now, version = version + 1, updated_at = p_now
     where user_id = p_user;
    v_out := jsonb_build_object('replayed', false, 'recycled', v_recycled, 'shards', v_shards, 'shards_total', w.shards + v_shards,
                                'skipped', jsonb_build_object('locked', v_locked, 'goldAndFullArt', v_gold));
    insert into public.cards_idem (user_id, idem_key, op, response, created_at) values (p_user, p_key, v_op, v_out, p_now);
    insert into public.cards_audit (user_id, kind, idem_key, detail, created_at) values (p_user, 'recycle', p_key, v_out, p_now);
    return v_out;
  end
  $f$;

  revoke all on function public.cards_bound_sources() from public, anon, authenticated;
  revoke all on function public.cards_ad_reward() from public, anon, authenticated;
  revoke all on function public.cards_ad_shards_grant(uuid, text, text, timestamptz, integer, integer) from public, anon, authenticated;
  grant execute on function public.cards_bound_sources() to service_role;
  grant execute on function public.cards_ad_reward() to service_role;
  grant execute on function public.cards_ad_shards_grant(uuid, text, text, timestamptz, integer, integer) to service_role;

  -- cards_admin_stats: the body of 128 (checked by the guard) becomes the body of 127 (the ads are counted once).
  create or replace function public.cards_admin_stats(
      p_search text default null, p_window text default 'all', p_ads text default 'any', p_min_packs integer default 0,
      p_sort text default 'last_seen', p_dir text default 'desc', p_limit integer default 50, p_offset integer default 0)
    returns jsonb
    language plpgsql stable security definer set search_path = public
    as $f$
  -- 127 (trade provenance): a shard ad is one granted event and one audit row (the audit row has the key kept in its detail): the audit rows with that key are not counted again
  declare
    v_now timestamptz := now();
    v_today timestamptz := ((now() at time zone 'Europe/Paris')::date)::timestamp at time zone 'Europe/Paris';
    v_window text := coalesce(p_window, 'all');
    v_ads text := coalesce(p_ads, 'any');
    v_sort text := coalesce(p_sort, 'last_seen');
    v_dir text := lower(coalesce(p_dir, 'desc'));
    v_min integer := greatest(coalesce(p_min_packs, 0), 0);
    v_lim integer := greatest(1, least(coalesce(p_limit, 50), 200));
    v_off integer := greatest(coalesce(p_offset, 0), 0);
    v_since timestamptz;
    v_like text;
    v_in_packs integer;
    v_out jsonb;
  begin
    if v_window not in ('all', '24h', '7d', '30d') then raise exception 'cards_admin_stats: window'; end if;
    if v_ads not in ('any', 'yes', 'no') then raise exception 'cards_admin_stats: ads'; end if;
    if v_dir not in ('asc', 'desc') then raise exception 'cards_admin_stats: dir'; end if;
    if v_sort not in ('username', 'first_seen', 'last_seen', 'last_pack', 'level', 'packs', 'packs_7d', 'src_stock', 'src_focus', 'src_daily', 'src_shards', 'src_bonus',
                      'src_ad', 'golden', 'guarantee', 'cards', 'pct', 'copies', 'dupes', 'shards', 'ads', 'crafted', 'recycled') then
      raise exception 'cards_admin_stats: sort';
    end if;
    v_since := case v_window when '24h' then v_now - interval '24 hours' when '7d' then v_now - interval '7 days' when '30d' then v_now - interval '30 days' else null end;
    v_like := case when p_search is null or btrim(p_search) = '' then null
                   else '%' || replace(replace(replace(lower(left(btrim(p_search), 64)), '\', '\\'), '%', '\%'), '_', '\_') || '%' end;
    select count(*) into v_in_packs from public.cards_catalog c where c.in_packs;

    with
    pk as (
      select k.user_id,
             count(*)::integer as packs,
             count(*) filter (where k.opened_at >= v_now - interval '7 days')::integer as packs_7d,
             count(*) filter (where k.source = 'stock' and k.focus is null)::integer as src_stock,
             count(*) filter (where k.source = 'stock' and k.focus is not null)::integer as src_focus,
             count(*) filter (where k.source = 'daily')::integer as src_daily,
             count(*) filter (where k.source = 'shards')::integer as src_shards,
             count(*) filter (where k.source = 'bonus')::integer as src_bonus,
             count(*) filter (where k.source = 'ad')::integer as src_ad,
             count(*) filter (where k.golden)::integer as golden,
             count(*) filter (where k.guarantee)::integer as guarantee,
             max(k.opened_at) as last_pack
        from public.cards_packs k group by k.user_id),
    ow as (
      select o.user_id,
             count(*)::integer as cards,
             (count(*) filter (where c.in_packs))::integer as cards_in_packs,
             sum(o.copies)::integer as copies
        from public.cards_owned o join public.cards_catalog c on c.card_no = o.card_no group by o.user_id),
    ae as (select e.user_id, count(*)::integer as n from public.cards_ad_events e where e.granted group by e.user_id),
    sa as (select a.user_id, count(*)::integer as n from public.cards_audit a where a.kind = 'ad' and a.detail -> 'kept' is null group by a.user_id),
    cr as (select x.user_id, count(*)::integer as n from public.cards_crafts x group by x.user_id),
    rc as (select a.user_id, coalesce(sum((a.detail ->> 'recycled')::integer), 0)::integer as n from public.cards_audit a where a.kind = 'recycle' group by a.user_id),
    base as (
      select nullif(btrim(pr.username), '') as username,
             w.created_at as first_seen, w.seen_at as last_seen, pk.last_pack,
             1 + coalesce(ow.cards, 0) / 10 as level,
             coalesce(pk.packs, 0) as packs, coalesce(pk.packs_7d, 0) as packs_7d,
             coalesce(pk.src_stock, 0) as src_stock, coalesce(pk.src_focus, 0) as src_focus, coalesce(pk.src_daily, 0) as src_daily,
             coalesce(pk.src_shards, 0) as src_shards, coalesce(pk.src_bonus, 0) as src_bonus, coalesce(pk.src_ad, 0) as src_ad,
             coalesce(pk.golden, 0) as golden, coalesce(pk.guarantee, 0) as guarantee,
             coalesce(ow.cards, 0) as cards, coalesce(ow.cards_in_packs, 0) as cards_in_packs,
             case when v_in_packs > 0 then round(100.0 * coalesce(ow.cards_in_packs, 0) / v_in_packs, 1) else 0 end as pct,
             coalesce(ow.copies, 0) as copies, coalesce(ow.copies, 0) - coalesce(ow.cards, 0) as dupes,
             w.shards as shards, coalesce(ae.n, 0) + coalesce(sa.n, 0) as ads,
             coalesce(cr.n, 0) as crafted, coalesce(rc.n, 0) as recycled
        from public.cards_wallets w
        left join public.profiles pr on pr.id = w.user_id
        left join pk on pk.user_id = w.user_id
        left join ow on ow.user_id = w.user_id
        left join ae on ae.user_id = w.user_id
        left join sa on sa.user_id = w.user_id
        left join cr on cr.user_id = w.user_id
        left join rc on rc.user_id = w.user_id),
    flt as (
      select b.*,
             case v_sort
               when 'first_seen' then extract(epoch from b.first_seen) when 'last_seen' then extract(epoch from b.last_seen) when 'last_pack' then extract(epoch from b.last_pack)
               when 'level' then b.level when 'packs' then b.packs when 'packs_7d' then b.packs_7d when 'src_stock' then b.src_stock when 'src_focus' then b.src_focus
               when 'src_daily' then b.src_daily when 'src_shards' then b.src_shards when 'src_bonus' then b.src_bonus when 'src_ad' then b.src_ad
               when 'golden' then b.golden when 'guarantee' then b.guarantee when 'cards' then b.cards when 'pct' then b.pct when 'copies' then b.copies
               when 'dupes' then b.dupes when 'shards' then b.shards when 'ads' then b.ads when 'crafted' then b.crafted when 'recycled' then b.recycled
               else null end::numeric as sk
        from base b
       where (v_like is null or lower(b.username) like v_like escape '\')
         and (v_since is null or b.last_seen >= v_since)
         and (v_ads = 'any' or (v_ads = 'yes' and b.ads > 0) or (v_ads = 'no' and b.ads = 0))
         and b.packs >= v_min),
    ranked as (
      select f.*, row_number() over (
               order by case when v_dir = 'asc' then f.sk end asc nulls last, case when v_dir = 'desc' then f.sk end desc nulls last,
                        case when v_sort = 'username' and v_dir = 'asc' then lower(f.username) end asc nulls last,
                        case when v_sort = 'username' and v_dir = 'desc' then lower(f.username) end desc nulls last,
                        lower(f.username) asc nulls last, f.first_seen asc, f.packs desc) as rn
        from flt f)
    select jsonb_build_object(
             'totals', jsonb_build_object(
               'players', (select count(*) from base),
               'packs_total', (select count(*) from public.cards_packs),
               'packs_today', (select count(*) from public.cards_packs k where k.opened_at >= v_today),
               'packs_7d', (select count(*) from public.cards_packs k where k.opened_at >= v_now - interval '7 days'),
               'ads_total', (select count(*) from public.cards_ad_events e where e.granted) + (select count(*) from public.cards_audit a where a.kind = 'ad' and a.detail -> 'kept' is null),
               'ads_today', (select count(*) from public.cards_ad_events e where e.granted and e.created_at >= v_today) + (select count(*) from public.cards_audit a where a.kind = 'ad' and a.detail -> 'kept' is null and a.created_at >= v_today),
               'cards_in_packs', v_in_packs,
               'avg_pct', (select coalesce(round(avg(b.pct), 1), 0) from base b)),
             'total', (select count(*) from flt),
             'rows', coalesce((select jsonb_agg(jsonb_build_object(
                 'username', r.username, 'first_seen', r.first_seen, 'last_seen', r.last_seen, 'last_pack', r.last_pack, 'level', r.level,
                 'packs', r.packs, 'packs_7d', r.packs_7d, 'src_stock', r.src_stock, 'src_focus', r.src_focus, 'src_daily', r.src_daily,
                 'src_shards', r.src_shards, 'src_bonus', r.src_bonus, 'src_ad', r.src_ad, 'golden', r.golden, 'guarantee', r.guarantee,
                 'cards', r.cards, 'cards_in_packs', r.cards_in_packs, 'pct', r.pct, 'copies', r.copies, 'dupes', r.dupes, 'shards', r.shards,
                 'ads', r.ads, 'crafted', r.crafted, 'recycled', r.recycled) order by r.rn)
                 from ranked r where r.rn > v_off and r.rn <= v_off + v_lim), '[]'::jsonb),
             'limit', v_lim, 'offset', v_off, 'at', v_now)
      into v_out;
    return v_out;
  end
  $f$;

  -- Checks: the bodies are the expected ones, the constants are right, and no browser role can execute any of the six functions.
  if (select count(*) from pg_proc where oid in (to_regprocedure('public.cards_open(uuid, text, text, text, text, jsonb, timestamptz, integer, integer, integer)'), to_regprocedure('public.cards_craft(uuid, text, integer, timestamptz, integer)'), to_regprocedure('public.cards_recycle(uuid, text, integer, timestamptz, integer)'), to_regprocedure('public.cards_ad_shards_grant(uuid, text, text, timestamptz, integer, integer)'))
         and position('127 (trade provenance)' in prosrc) > 0) <> 4 then raise exception '127-trade-provenance: a function was not replaced, nothing changed'; end if;
  select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) into v_md5 from pg_proc where oid = to_regprocedure('public.cards_open(uuid, text, text, text, text, jsonb, timestamptz, integer, integer, integer)');
  if v_md5 <> '3c16d8a0b03ca9383714f53efc08110a' then raise exception '127-trade-provenance: cards_open() is not the expected new body (md5 %), nothing changed', v_md5; end if;
  select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) into v_md5 from pg_proc where oid = to_regprocedure('public.cards_craft(uuid, text, integer, timestamptz, integer)');
  if v_md5 <> 'da2772fe0c9eb7ed270457bbdacf06e3' then raise exception '127-trade-provenance: cards_craft() is not the expected new body (md5 %), nothing changed', v_md5; end if;
  select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) into v_md5 from pg_proc where oid = to_regprocedure('public.cards_recycle(uuid, text, integer, timestamptz, integer)');
  if v_md5 <> '6f1306476880efe6e5ddbd56c668f9ec' then raise exception '127-trade-provenance: cards_recycle() is not the expected new body (md5 %), nothing changed', v_md5; end if;
  select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) into v_md5 from pg_proc where oid = to_regprocedure('public.cards_admin_stats(text, text, text, integer, text, text, integer, integer)');
  if v_md5 <> 'd4553e063c2e5769ab96a15f3eec601b' then raise exception '127-trade-provenance: cards_admin_stats() is not the expected new body (md5 %), nothing changed', v_md5; end if;
  select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) into v_md5 from pg_proc where oid = to_regprocedure('public.cards_ad_shards_grant(uuid, text, text, timestamptz, integer, integer)');
  if v_md5 <> '0a18ab850409e9666bb6df1577231ea4' then raise exception '127-trade-provenance: cards_ad_shards_grant() is not the expected body (md5 %), nothing changed', v_md5; end if;
  select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) into v_md5 from pg_proc where oid = to_regprocedure('public.cards_ad_pack_grant(uuid, text, text, timestamptz, integer, integer)');
  if v_md5 <> 'f7cd44148d67b5cdae129678128745a1' then raise exception '127-trade-provenance: cards_ad_pack_grant() changed, nothing changed'; end if;
  if public.cards_ad_reward() <> 50 or public.cards_bound_sources() <> '{}'::text[] then raise exception '127-trade-provenance: a constant is wrong, nothing changed'; end if;
  if exists (select 1 from pg_proc pr where pr.pronamespace = 'public'::regnamespace and pr.proname in ('cards_ad_shards_grant', 'cards_ad_reward', 'cards_bound_sources', 'cards_open', 'cards_craft', 'cards_recycle', 'cards_admin_stats')
              and (has_function_privilege('anon', pr.oid, 'execute') or has_function_privilege('authenticated', pr.oid, 'execute'))) then
    raise exception '127-trade-provenance: a browser role can execute one of the seven functions, nothing changed';
  end if;
  raise notice '127-trade-provenance: an ad now gives 50 kept shards; kept shards open packs only and the cards of those packs are kept copies';
  end;
  notify pgrst, 'reload schema';
end $c127$;
