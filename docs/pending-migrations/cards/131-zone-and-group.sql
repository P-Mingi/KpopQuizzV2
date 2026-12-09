-- 131-zone-and-group.sql (KpopCards CARDS-UPGRADE-1, 2026-12-09; the player's zone, local days, My group and the starter goal)
--
-- What:   in ONE DO block:
--           cards_prefs.tz, cards_prefs.tz_set_at   NEW columns (text null = Europe/Paris, timestamptz null): the IANA zone of the player, set only to a name of
--                                                   pg_timezone_names, changeable once in 20 hours
--           cards_my_group                          NEW table, one row per player: the group chosen (entity_id), set_at (a change waits 7 days, the first choice is free)
--           cards_starter_claims                    NEW table, one row per player and group: the starter goal was paid once
--           cards_tz_of, cards_local_day, cards_tz_set                                   NEW, the zone and the local day
--           cards_group_options, cards_my_group_get, cards_my_group_set                  NEW, groups with at least 10 cards in packs (never a soloist)
--           cards_focus_used_local, cards_starter_goal, cards_starter_claim              NEW, the group pack once per local day, the starter goal and its 2 packs
--           cards_credit                                                                 NEW helper: packs to the stack and free shards, like cards_claim (131 to 137 use it)
--         cards_open is NOT touched here (132 replaces it). A group answers as { id, slug, name }: the slug is the id without its "group:" prefix.
-- Why:    CARDS-UPGRADE-1, contract sections 3.1 to 3.3 (decisions D-8, D-9, D-10, D-11): "local" rules need a zone the server trusts.
-- Rows:   0 rows changed. No policy and no grant of a browser role: every function is for the service role only, both tables have RLS on and no policy.
-- Needs:  127 applied (cards_wallets.shards_kept), 107 (cards_prefs), 110 (cards_packs.theme). Refuses with an exception that says what to apply first.
-- Errors: exceptions starting "131-zone-and-group:" (prerequisite or mixed state). A second run changes nothing (notice "already applied").
--         The functions raise 'cards: user', 'cards: key', 'cards: zone', 'cards: group_unknown', 'cards: group_locked', 'cards: group_none', 'cards: starter_not_done',
--         'cards: idem_conflict' (the web server maps them to ErrorCode).
-- Verify: select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'cards_prefs' and column_name in ('tz', 'tz_set_at');   expect 2
-- Verify: select count(*) from information_schema.tables where table_schema = 'public' and table_name in ('cards_my_group', 'cards_starter_claims');   expect 2
-- Verify: select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_credit', 'cards_tz_of', 'cards_local_day', 'cards_tz_set', 'cards_group_options', 'cards_my_group_get', 'cards_my_group_set', 'cards_focus_used_local', 'cards_starter_goal', 'cards_starter_claim');   expect 10
-- Verify: select md5(string_agg(md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')), ',' order by proname)) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_credit', 'cards_tz_of', 'cards_local_day', 'cards_tz_set', 'cards_group_options', 'cards_my_group_get', 'cards_my_group_set', 'cards_focus_used_local', 'cards_starter_goal', 'cards_starter_claim');   expect 839fd2896f7e9659c9687c3e569fe741
-- Verify: select bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_credit', 'cards_tz_of', 'cards_local_day', 'cards_tz_set', 'cards_group_options', 'cards_my_group_get', 'cards_my_group_set', 'cards_focus_used_local', 'cards_starter_goal', 'cards_starter_claim');   expect f
-- Verify: select bool_and(has_function_privilege('service_role', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_credit', 'cards_tz_of', 'cards_local_day', 'cards_tz_set', 'cards_group_options', 'cards_my_group_get', 'cards_my_group_set', 'cards_focus_used_local', 'cards_starter_goal', 'cards_starter_claim');   expect t
-- Verify: select count(*) from pg_tables where schemaname = 'public' and tablename in ('cards_my_group', 'cards_starter_claims') and rowsecurity;   expect 2
-- Verify: select count(*) from public.cards_wallets where shards_kept > shards;   expect 0
-- Verify: select count(*) from public.cards_owned where bound > copies;   expect 0
-- Verify: select count(*) from public.cards_prefs where tz is not null;   expect 0
-- Undo:   131-zone-and-group.rollback.sql (drops what this file made; refused once a player has a zone, a group or a starter claim, and while 132 is applied)
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $c131$
declare
  v_cols integer;
  v_tabs integer;
  v_funcs integer;
begin
  perform set_config('lock_timeout', '5s', true);

  if to_regclass('public.cards_prefs') is null or to_regclass('public.cards_entities') is null or to_regclass('public.cards_catalog') is null
     or to_regclass('public.cards_owned') is null or to_regclass('public.cards_idem') is null or to_regclass('public.cards_audit') is null then
    raise exception '131-zone-and-group: run 001 to 110 first (a cards table is missing)';
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'cards_wallets' and column_name = 'shards_kept') then
    raise exception '131-zone-and-group: run 127-trade-provenance.sql first (cards_wallets.shards_kept is missing)';
  end if;

  select count(*) into v_cols from information_schema.columns where table_schema = 'public' and table_name = 'cards_prefs' and column_name in ('tz', 'tz_set_at');
  select count(*) into v_tabs from information_schema.tables where table_schema = 'public' and table_name in ('cards_my_group', 'cards_starter_claims');
  select count(*) into v_funcs from pg_proc where pronamespace = 'public'::regnamespace
     and proname in ('cards_credit', 'cards_tz_of', 'cards_local_day', 'cards_tz_set', 'cards_group_options', 'cards_my_group_get', 'cards_my_group_set', 'cards_focus_used_local', 'cards_starter_goal', 'cards_starter_claim');
  if v_cols = 2 and v_tabs = 2 and v_funcs = 10 then
    raise notice '131-zone-and-group: already applied, nothing changed';
    return;
  end if;
  if v_cols > 0 or v_tabs > 0 or v_funcs > 0 then
    raise exception '131-zone-and-group: the state is mixed (% of 2 columns, % of 2 tables, % of 10 functions), nothing changed', v_cols, v_tabs, v_funcs;
  end if;

  alter table public.cards_prefs add column tz text;
  alter table public.cards_prefs add constraint cards_prefs_tz_check check (tz is null or length(tz) between 1 and 64);
  alter table public.cards_prefs add column tz_set_at timestamptz;

  create table public.cards_my_group (
    user_id uuid constraint cards_my_group_pkey primary key constraint cards_my_group_user_id_fkey references auth.users(id) on delete cascade,
    entity_id text not null constraint cards_my_group_entity_id_fkey references public.cards_entities(id),
    set_at timestamptz not null
  );
  alter table public.cards_my_group enable row level security;
  revoke all on table public.cards_my_group from public, anon, authenticated;
  grant all on table public.cards_my_group to service_role;

  create table public.cards_starter_claims (
    user_id uuid not null constraint cards_starter_claims_user_id_fkey references auth.users(id) on delete cascade,
    entity_id text not null constraint cards_starter_claims_entity_id_fkey references public.cards_entities(id),
    packs integer not null constraint cards_starter_claims_packs_check check (packs between 1 and 10),
    claimed_at timestamptz not null,
    constraint cards_starter_claims_pkey primary key (user_id, entity_id)
  );
  alter table public.cards_starter_claims enable row level security;
  revoke all on table public.cards_starter_claims from public, anon, authenticated;
  grant all on table public.cards_starter_claims to service_role;

  -- Packs to the stack and free shards, the way cards_claim pays them (the stack may pass its cap of 5, never 500). The caller keeps its own idempotency key.
  create or replace function public.cards_credit(p_user uuid, p_packs integer, p_shards integer, p_now timestamptz default now(), p_timer_cap integer default 40)
    returns jsonb
    language plpgsql security definer set search_path = public
    as $f$
  declare
    w public.cards_wallets%rowtype;
    v_today date := (p_now at time zone 'Europe/Paris')::date;
    r jsonb;
    v_stock integer;
  begin
    if p_user is null or p_packs is null or p_shards is null or p_packs < 0 or p_shards < 0 then raise exception 'cards: user'; end if;
    insert into public.cards_wallets (user_id, stock, anchor, paris_day, ads_today, bonus_today, shards, version, updated_at)
    values (p_user, 5, p_now, v_today, 0, 0, 0, 0, p_now)
    on conflict (user_id) do nothing;
    select * into w from public.cards_wallets where user_id = p_user for update;
    r := public.cards_roll(w.stock, w.anchor, w.paris_day, w.ads_today, w.bonus_today, p_now, w.timer_today, p_timer_cap);
    v_stock := least(500, (r ->> 'stock')::integer + p_packs);
    update public.cards_wallets
       set stock = v_stock, anchor = (r ->> 'anchor')::timestamptz, paris_day = v_today, ads_today = (r ->> 'ads_today')::integer, bonus_today = (r ->> 'bonus_today')::integer,
           timer_today = (r ->> 'timer_today')::integer, shards = shards + p_shards, version = version + 1, updated_at = p_now
     where user_id = p_user;
    return jsonb_build_object('stock_after', v_stock, 'shards_after', w.shards + p_shards, 'kept_after', w.shards_kept);
  end
  $f$;

  create or replace function public.cards_tz_of(p_user uuid)
    returns text
    language sql stable security definer set search_path = public
    as $f$
      select coalesce((select p.tz from public.cards_prefs p where p.user_id = p_user), 'Europe/Paris')
    $f$;

  create or replace function public.cards_local_day(p_user uuid, p_now timestamptz)
    returns date
    language sql stable security definer set search_path = public
    as $f$
      select (p_now at time zone public.cards_tz_of(p_user))::date
    $f$;

  -- The browser sends its zone on every lobby load: an unchanged zone, or a second change within 20 hours, answers changed false (no error).
  create or replace function public.cards_tz_set(p_user uuid, p_tz text, p_now timestamptz default now())
    returns jsonb
    language plpgsql security definer set search_path = public
    as $f$
  declare
    pr public.cards_prefs%rowtype;
    v_cur text;
  begin
    if p_user is null then raise exception 'cards: user'; end if;
    if p_tz is null or length(p_tz) not between 1 and 64 or not exists (select 1 from pg_timezone_names z where z.name = p_tz) then raise exception 'cards: zone'; end if;
    insert into public.cards_prefs (user_id) values (p_user) on conflict (user_id) do nothing;
    select * into pr from public.cards_prefs where user_id = p_user for update;
    v_cur := coalesce(pr.tz, 'Europe/Paris');
    if p_tz = v_cur then
      return jsonb_build_object('zone', v_cur, 'changed', false, 'next_change_at', null);
    end if;
    if pr.tz_set_at is not null and p_now < pr.tz_set_at + interval '20 hours' then
      return jsonb_build_object('zone', v_cur, 'changed', false, 'next_change_at', pr.tz_set_at + interval '20 hours');
    end if;
    update public.cards_prefs set tz = p_tz, tz_set_at = p_now, updated_at = p_now where user_id = p_user;
    return jsonb_build_object('zone', p_tz, 'changed', true, 'next_change_at', p_now + interval '20 hours');
  end
  $f$;

  -- The groups a player can choose: active groups (never a soloist) with at least 10 cards in packs, the group's own cards plus its members'. Sorted by name.
  create or replace function public.cards_group_options()
    returns jsonb
    language sql stable security definer set search_path = public
    as $f$
      select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'slug', substr(g.id, 7), 'name', g.name, 'cards', g.cards, 'members', g.members) order by g.name, g.id), '[]'::jsonb)
        from (
          select e.id, e.name,
                 (select count(*) from public.cards_catalog c join public.cards_entities x on x.id = c.entity_id
                   where c.in_packs and x.active and (x.id = e.id or x.group_id = e.id))::integer as cards,
                 (select count(distinct x.id) from public.cards_entities x join public.cards_catalog c on c.entity_id = x.id and c.in_packs
                   where x.active and x.kind = 'idol' and x.group_id = e.id)::integer as members
            from public.cards_entities e where e.kind = 'group' and e.active
        ) g
       where g.cards >= 10
    $f$;

  -- The starter goal of a group: the Standard (rarity C) of each member in packs plus the group's own Standard. missing: the members first (catalog order), the group last.
  create or replace function public.cards_starter_goal(p_user uuid, p_group text)
    returns jsonb
    language sql stable security definer set search_path = public
    as $f$
      with ents as (
        select x.id, x.sort_key, (x.id = p_group) as is_group,
               (select min(c.card_no) from public.cards_catalog c where c.entity_id = x.id and c.rarity = 'C' and c.in_packs) as cno
          from public.cards_entities x
         where x.active and (x.id = p_group or (x.group_id = p_group and x.kind = 'idol'))
      ), goal as (
        select g.*, exists (select 1 from public.cards_owned o join public.cards_catalog c on c.card_no = o.card_no
                             where o.user_id = p_user and c.entity_id = g.id and c.rarity = 'C' and c.in_packs) as has
          from ents g where g.cno is not null
      )
      select jsonb_build_object(
               'owned', count(*) filter (where has), 'total', count(*),
               'done', count(*) > 0 and count(*) filter (where not has) = 0,
               'claimed', exists (select 1 from public.cards_starter_claims s where s.user_id = p_user and s.entity_id = p_group),
               'reward_packs', 2,
               'missing', coalesce(jsonb_agg(cno order by is_group, sort_key, id) filter (where not has), '[]'::jsonb))
        from goal
    $f$;

  create or replace function public.cards_focus_used_local(p_user uuid, p_now timestamptz default now())
    returns boolean
    language sql stable security definer set search_path = public
    as $f$
      select exists (select 1 from public.cards_packs p
       where p.user_id = p_user and p.theme = 'focus'
         and p.opened_at >= (public.cards_local_day(p_user, p_now))::timestamp at time zone public.cards_tz_of(p_user)
         and p.opened_at < (public.cards_local_day(p_user, p_now) + 1)::timestamp at time zone public.cards_tz_of(p_user))
    $f$;

  create or replace function public.cards_my_group_get(p_user uuid, p_now timestamptz default now())
    returns jsonb
    language plpgsql stable security definer set search_path = public
    as $f$
  declare
    mg public.cards_my_group%rowtype;
    v_tz text;
    v_next timestamptz;
    v_name text;
  begin
    if p_user is null then raise exception 'cards: user'; end if;
    v_tz := public.cards_tz_of(p_user);
    v_next := (public.cards_local_day(p_user, p_now) + 1)::timestamp at time zone v_tz;
    select * into mg from public.cards_my_group where user_id = p_user;
    if not found then
      return jsonb_build_object('group', null, 'set_at', null, 'change_from', null, 'pack_ready', false, 'next_at', v_next, 'zone', v_tz, 'starter', null);
    end if;
    select e.name into v_name from public.cards_entities e where e.id = mg.entity_id;
    return jsonb_build_object('group', jsonb_build_object('id', mg.entity_id, 'slug', substr(mg.entity_id, 7), 'name', v_name), 'set_at', mg.set_at,
                              'change_from', case when mg.set_at + interval '7 days' > p_now then mg.set_at + interval '7 days' else null end,
                              'pack_ready', not public.cards_focus_used_local(p_user, p_now), 'next_at', v_next, 'zone', v_tz,
                              'starter', public.cards_starter_goal(p_user, mg.entity_id));
  end
  $f$;

  create or replace function public.cards_my_group_set(p_user uuid, p_entity text, p_now timestamptz default now())
    returns jsonb
    language plpgsql security definer set search_path = public
    as $f$
  declare
    w public.cards_wallets%rowtype;
    mg public.cards_my_group%rowtype;
    v_today date := (p_now at time zone 'Europe/Paris')::date;
  begin
    if p_user is null then raise exception 'cards: user'; end if;
    insert into public.cards_wallets (user_id, stock, anchor, paris_day, ads_today, bonus_today, shards, version, updated_at)
    values (p_user, 5, p_now, v_today, 0, 0, 0, 0, p_now)
    on conflict (user_id) do nothing;
    select * into w from public.cards_wallets where user_id = p_user for update;
    if p_entity is null or not exists (select 1 from jsonb_array_elements(public.cards_group_options()) o where o ->> 'id' = p_entity) then raise exception 'cards: group_unknown'; end if;
    select * into mg from public.cards_my_group where user_id = p_user;
    if found then
      if mg.entity_id = p_entity then return public.cards_my_group_get(p_user, p_now); end if;
      if mg.set_at + interval '7 days' > p_now then raise exception 'cards: group_locked'; end if;
      update public.cards_my_group set entity_id = p_entity, set_at = p_now where user_id = p_user;
    else
      insert into public.cards_my_group (user_id, entity_id, set_at) values (p_user, p_entity, p_now);
    end if;
    return public.cards_my_group_get(p_user, p_now);
  end
  $f$;

  create or replace function public.cards_starter_claim(p_user uuid, p_key text, p_now timestamptz default now())
    returns jsonb
    language plpgsql security definer set search_path = public
    as $f$
  declare
    w public.cards_wallets%rowtype;
    v_today date := (p_now at time zone 'Europe/Paris')::date;
    v_hit public.cards_idem%rowtype;
    mg public.cards_my_group%rowtype;
    g jsonb;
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
      if v_hit.op <> 'starter' then raise exception 'cards: idem_conflict'; end if;
      return v_hit.response || jsonb_build_object('replayed', true);
    end if;
    select * into mg from public.cards_my_group where user_id = p_user;
    if not found then raise exception 'cards: group_none'; end if;
    g := public.cards_starter_goal(p_user, mg.entity_id);
    if not (g ->> 'done')::boolean or (g ->> 'claimed')::boolean then raise exception 'cards: starter_not_done'; end if;
    insert into public.cards_starter_claims (user_id, entity_id, packs, claimed_at) values (p_user, mg.entity_id, 2, p_now);
    c := public.cards_credit(p_user, 2, 0, p_now);
    v_out := jsonb_build_object('packs', 2, 'replayed', false, 'stock_after', (c ->> 'stock_after')::integer);
    insert into public.cards_idem (user_id, idem_key, op, response, created_at) values (p_user, p_key, 'starter', v_out, p_now);
    insert into public.cards_audit (user_id, kind, idem_key, detail, created_at) values (p_user, 'claim', p_key, v_out || jsonb_build_object('target', 'starter:' || mg.entity_id), p_now);
    return v_out;
  end
  $f$;

  revoke all on function public.cards_credit(uuid, integer, integer, timestamptz, integer) from public, anon, authenticated;
  revoke all on function public.cards_tz_of(uuid) from public, anon, authenticated;
  revoke all on function public.cards_local_day(uuid, timestamptz) from public, anon, authenticated;
  revoke all on function public.cards_tz_set(uuid, text, timestamptz) from public, anon, authenticated;
  revoke all on function public.cards_group_options() from public, anon, authenticated;
  revoke all on function public.cards_starter_goal(uuid, text) from public, anon, authenticated;
  revoke all on function public.cards_focus_used_local(uuid, timestamptz) from public, anon, authenticated;
  revoke all on function public.cards_my_group_get(uuid, timestamptz) from public, anon, authenticated;
  revoke all on function public.cards_my_group_set(uuid, text, timestamptz) from public, anon, authenticated;
  revoke all on function public.cards_starter_claim(uuid, text, timestamptz) from public, anon, authenticated;
  grant execute on function public.cards_credit(uuid, integer, integer, timestamptz, integer) to service_role;
  grant execute on function public.cards_tz_of(uuid) to service_role;
  grant execute on function public.cards_local_day(uuid, timestamptz) to service_role;
  grant execute on function public.cards_tz_set(uuid, text, timestamptz) to service_role;
  grant execute on function public.cards_group_options() to service_role;
  grant execute on function public.cards_starter_goal(uuid, text) to service_role;
  grant execute on function public.cards_focus_used_local(uuid, timestamptz) to service_role;
  grant execute on function public.cards_my_group_get(uuid, timestamptz) to service_role;
  grant execute on function public.cards_my_group_set(uuid, text, timestamptz) to service_role;
  grant execute on function public.cards_starter_claim(uuid, text, timestamptz) to service_role;

  if exists (select 1 from pg_tables where schemaname = 'public' and tablename in ('cards_my_group', 'cards_starter_claims') and not rowsecurity) then
    raise exception '131-zone-and-group: a new table has row level security off';
  end if;
  raise notice '131-zone-and-group: the zone, My group and the starter goal are in place';
  notify pgrst, 'reload schema';
end $c131$;
