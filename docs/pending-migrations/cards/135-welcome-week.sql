-- 135-welcome-week.sql (KpopCards CARDS-UPGRADE-1, 2026-12-09; the seven welcome gifts)
--
-- What:   in ONE DO block:
--           cards_welcome                      NEW table: one row per gift taken (user_id, day 1 to 7, local_day, packs, shards, claimed_at); one gift per player and day number,
--                                              one gift per player and local day
--           cards_welcome_get(user, now)       NEW, the seven gifts, how many were taken, whether one is ready now, when the next one is, whether the week is done
--           cards_welcome_claim(user, key, now) NEW, takes the next gift: its packs go to the stack like cards_claim, its shards are free shards
--         The gifts (WELCOME_GIFTS): day 1: 2 packs, day 2: 2 packs, day 3: 50 shards, day 4: 3 packs, day 5: 100 shards, day 6: 3 packs, day 7: 5 packs and 100 shards.
--         One gift per local day played (the day of the player's zone, 131), never consecutive days required, never reset. Every account has the week once, old accounts included.
-- Why:    CARDS-UPGRADE-1, contract section 3.3 (decision D-12).
-- Rows:   0 rows changed when it runs.
-- Needs:  131 applied (cards_local_day, cards_credit).
-- Errors: exceptions starting "135-welcome-week:". The functions raise 'cards: user', key, welcome_done, welcome_today, idem_conflict. A second run changes nothing.
-- Verify: select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'cards_welcome';   expect 1
-- Verify: select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_welcome_get', 'cards_welcome_claim');   expect 2
-- Verify: select md5(string_agg(md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')), ',' order by proname)) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_welcome_get', 'cards_welcome_claim');   expect 9219b937f388aefb401c728ced7242b9
-- Verify: select bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_welcome_get', 'cards_welcome_claim');   expect f
-- Verify: select bool_and(has_function_privilege('service_role', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_welcome_get', 'cards_welcome_claim');   expect t
-- Verify: select count(*) from pg_tables where schemaname = 'public' and tablename = 'cards_welcome' and rowsecurity;   expect 1
-- Verify: select count(*) from public.cards_wallets where shards_kept > shards;   expect 0
-- Undo:   135-welcome-week.rollback.sql (drops both functions and the table; refused once a gift was taken)
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $c135$
declare
  v_tab integer;
  v_funcs integer;
begin
  perform set_config('lock_timeout', '5s', true);

  if to_regprocedure('public.cards_credit(uuid, integer, integer, timestamptz, integer)') is null or to_regprocedure('public.cards_local_day(uuid, timestamptz)') is null then
    raise exception '135-welcome-week: run 131-zone-and-group.sql first (cards_credit or cards_local_day is missing)';
  end if;
  select count(*) into v_tab from information_schema.tables where table_schema = 'public' and table_name = 'cards_welcome';
  select count(*) into v_funcs from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_welcome_get', 'cards_welcome_claim');
  if v_tab = 1 and v_funcs = 2 then
    raise notice '135-welcome-week: already applied, nothing changed';
    return;
  end if;
  if v_tab > 0 or v_funcs > 0 then
    raise exception '135-welcome-week: the state is mixed (% of 1 table, % of 2 functions), nothing changed', v_tab, v_funcs;
  end if;

  create table public.cards_welcome (
    user_id uuid not null constraint cards_welcome_user_id_fkey references auth.users(id) on delete cascade,
    day smallint not null constraint cards_welcome_day_check check (day between 1 and 7),
    local_day date not null,
    packs integer not null constraint cards_welcome_packs_check check (packs >= 0),
    shards integer not null constraint cards_welcome_shards_check check (shards >= 0),
    claimed_at timestamptz not null,
    constraint cards_welcome_pkey primary key (user_id, day),
    constraint cards_welcome_local_day_key unique (user_id, local_day)
  );
  alter table public.cards_welcome enable row level security;
  revoke all on table public.cards_welcome from public, anon, authenticated;
  grant all on table public.cards_welcome to service_role;

  create or replace function public.cards_welcome_get(p_user uuid, p_now timestamptz default now())
    returns jsonb
    language plpgsql stable security definer set search_path = public
    as $f$
  declare
    v_days jsonb;
    v_claimed integer;
    v_today date;
    v_used boolean;
    v_tz text;
  begin
    if p_user is null then raise exception 'cards: user'; end if;
    v_tz := public.cards_tz_of(p_user);
    v_today := public.cards_local_day(p_user, p_now);
    select coalesce(jsonb_agg(jsonb_build_object('day', g.day, 'packs', g.packs, 'shards', g.shards, 'claimed_at', t.claimed_at) order by g.day), '[]'::jsonb)
      into v_days
      from (values (1, 2, 0), (2, 2, 0), (3, 0, 50), (4, 3, 0), (5, 0, 100), (6, 3, 0), (7, 5, 100)) as g(day, packs, shards)
      left join public.cards_welcome t on t.user_id = p_user and t.day = g.day;
    select count(*) into v_claimed from public.cards_welcome t where t.user_id = p_user;
    v_used := exists (select 1 from public.cards_welcome t where t.user_id = p_user and t.local_day = v_today);
    return jsonb_build_object('days', v_days, 'claimed', v_claimed, 'ready_now', v_claimed < 7 and not v_used,
                              'next_at', case when v_claimed < 7 and v_used then (v_today + 1)::timestamp at time zone v_tz else null end,
                              'done', v_claimed >= 7);
  end
  $f$;

  create or replace function public.cards_welcome_claim(p_user uuid, p_key text, p_now timestamptz default now())
    returns jsonb
    language plpgsql security definer set search_path = public
    as $f$
  declare
    w public.cards_wallets%rowtype;
    v_today date := (p_now at time zone 'Europe/Paris')::date;
    v_local date;
    v_hit public.cards_idem%rowtype;
    v_claimed integer;
    v_day integer;
    v_packs integer;
    v_shards integer;
    c jsonb;
    v_out jsonb;
  begin
    if p_user is null then raise exception 'cards: user'; end if;
    if p_key is null or length(p_key) not between 8 and 64 then raise exception 'cards: key'; end if;
    insert into public.cards_wallets (user_id, stock, anchor, paris_day, ads_today, bonus_today, shards, version, updated_at)
    values (p_user, 5, p_now, v_today, 0, 0, 0, 0, p_now)
    on conflict (user_id) do nothing;
    select * into w from public.cards_wallets where user_id = p_user for update;
    select * into v_hit from public.cards_idem where user_id = p_user and idem_key = p_key;
    if found then
      if v_hit.op <> 'welcome' then raise exception 'cards: idem_conflict'; end if;
      return v_hit.response || jsonb_build_object('replayed', true);
    end if;
    select count(*) into v_claimed from public.cards_welcome t where t.user_id = p_user;
    if v_claimed >= 7 then raise exception 'cards: welcome_done'; end if;
    v_local := public.cards_local_day(p_user, p_now);
    if exists (select 1 from public.cards_welcome t where t.user_id = p_user and t.local_day = v_local) then raise exception 'cards: welcome_today'; end if;
    v_day := v_claimed + 1;
    select g.packs, g.shards into v_packs, v_shards
      from (values (1, 2, 0), (2, 2, 0), (3, 0, 50), (4, 3, 0), (5, 0, 100), (6, 3, 0), (7, 5, 100)) as g(day, packs, shards) where g.day = v_day;
    insert into public.cards_welcome (user_id, day, local_day, packs, shards, claimed_at) values (p_user, v_day, v_local, v_packs, v_shards, p_now);
    c := public.cards_credit(p_user, v_packs, v_shards, p_now);
    v_out := jsonb_build_object('day', v_day, 'packs', v_packs, 'shards', v_shards, 'replayed', false,
                                'stock_after', (c ->> 'stock_after')::integer, 'shards_after', (c ->> 'shards_after')::integer);
    insert into public.cards_idem (user_id, idem_key, op, response, created_at) values (p_user, p_key, 'welcome', v_out, p_now);
    insert into public.cards_audit (user_id, kind, idem_key, detail, created_at) values (p_user, 'claim', p_key, v_out || jsonb_build_object('target', 'welcome:' || v_day), p_now);
    return v_out;
  end
  $f$;

  revoke all on function public.cards_welcome_get(uuid, timestamptz) from public, anon, authenticated;
  revoke all on function public.cards_welcome_claim(uuid, text, timestamptz) from public, anon, authenticated;
  grant execute on function public.cards_welcome_get(uuid, timestamptz) to service_role;
  grant execute on function public.cards_welcome_claim(uuid, text, timestamptz) to service_role;

  if not exists (select 1 from pg_tables where schemaname = 'public' and tablename = 'cards_welcome' and rowsecurity) then
    raise exception '135-welcome-week: the new table has row level security off';
  end if;
  raise notice '135-welcome-week: the welcome week is in place';
  notify pgrst, 'reload schema';
end $c135$;
