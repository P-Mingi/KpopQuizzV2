-- 131-zone-and-group.rollback.sql (KpopCards CARDS-UPGRADE-1, 2026-12-09; the undo of 131)
--
-- What:   in ONE DO block, drops the ten functions, the two tables and the two columns that 131-zone-and-group.sql made.
-- Why:    the lever back. REFUSED (exception, nothing changed) when player data would be lost: a group chosen or a starter goal claimed (the message names the count),
--         and while 132-open-upgrade.sql, 135-welcome-week.sql, 136-wait-game.sql or 137-invites.sql is applied (roll 138 down to 132 back first: cards_open reads
--         cards_my_group and the others credit through cards_credit and cards_local_day). A stored time zone is a preference, not player data (the lobby posts it on
--         every load): it does not stop the rollback, it is dropped with a notice that says how many were.
-- Rows:   0 rows deleted when it runs (it refuses otherwise).
-- Verify: select count(*) from information_schema.tables where table_schema = 'public' and table_name in ('cards_my_group', 'cards_starter_claims');   expect 0
-- Verify: select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'cards_prefs' and column_name in ('tz', 'tz_set_at');   expect 0
-- Verify: select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_credit', 'cards_tz_of', 'cards_local_day', 'cards_tz_set', 'cards_group_options', 'cards_my_group_get', 'cards_my_group_set', 'cards_focus_used_local', 'cards_starter_goal', 'cards_starter_claim');   expect 0
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $c131r$
declare
  v_groups bigint := 0;
  v_claims bigint := 0;
  v_zones bigint := 0;
begin
  perform set_config('lock_timeout', '5s', true);

  if to_regclass('public.cards_my_group') is null and to_regclass('public.cards_starter_claims') is null
     and not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'cards_prefs' and column_name = 'tz') then
    raise notice '131-zone-and-group.rollback: already rolled back, nothing changed';
    return;
  end if;
  if to_regprocedure('public.cards_open(uuid, text, text, text, text, jsonb, timestamptz, integer, integer, integer, boolean, boolean)') is not null then
    raise exception '131-zone-and-group.rollback: 132-open-upgrade is still applied (cards_open reads cards_my_group): roll 138 down to 132 back first, nothing changed';
  end if;
  if to_regprocedure('public.cards_welcome_claim(uuid, text, timestamptz)') is not null or to_regprocedure('public.cards_wait_start(uuid, text, timestamptz)') is not null
     or to_regprocedure('public.cards_invite_accept(uuid, text, text, timestamptz)') is not null then
    raise exception '131-zone-and-group.rollback: 135-welcome-week, 136-wait-game or 137-invites is still applied (they use cards_credit and cards_local_day): roll 138 down to 135 back first, nothing changed';
  end if;
  if to_regclass('public.cards_my_group') is not null then select count(*) into v_groups from public.cards_my_group; end if;
  if to_regclass('public.cards_starter_claims') is not null then select count(*) into v_claims from public.cards_starter_claims; end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'cards_prefs' and column_name = 'tz') then
    execute 'select count(*) from public.cards_prefs where tz is not null' into v_zones;
  end if;
  if v_groups + v_claims > 0 then
    raise exception '131-zone-and-group.rollback: refused, it would lose player data (% groups chosen, % starter claims), nothing changed', v_groups, v_claims;
  end if;
  if v_zones > 0 then
    raise notice '131-zone-and-group.rollback: % stored time zones are dropped (a zone is a preference: each player falls back to Europe/Paris)', v_zones;
  end if;

  drop function if exists public.cards_starter_claim(uuid, text, timestamptz);
  drop function if exists public.cards_my_group_set(uuid, text, timestamptz);
  drop function if exists public.cards_my_group_get(uuid, timestamptz);
  drop function if exists public.cards_focus_used_local(uuid, timestamptz);
  drop function if exists public.cards_starter_goal(uuid, text);
  drop function if exists public.cards_group_options();
  drop function if exists public.cards_tz_set(uuid, text, timestamptz);
  drop function if exists public.cards_local_day(uuid, timestamptz);
  drop function if exists public.cards_tz_of(uuid);
  drop function if exists public.cards_credit(uuid, integer, integer, timestamptz, integer);
  drop table if exists public.cards_starter_claims;
  drop table if exists public.cards_my_group;
  alter table public.cards_prefs drop constraint if exists cards_prefs_tz_check;
  alter table public.cards_prefs drop column if exists tz_set_at;
  alter table public.cards_prefs drop column if exists tz;
  raise notice '131-zone-and-group.rollback: 131 is undone';
  notify pgrst, 'reload schema';
end $c131r$;
