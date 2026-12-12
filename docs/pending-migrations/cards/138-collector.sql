-- 138-collector.sql (KpopCards CARDS-UPGRADE-1, 2026-12-09; the wishlist of 100, the toploaders and the starred panoramas)
--
-- What:   in ONE DO block:
--           cards_wish                 replaced (md5 checked first): the body of 104 except that the wishlist holds 100 cards (the error wish_limit stays)
--           cards_wishlist(user)       NEW, the wishlist in the order the cards were wished: { card_no, in_packs, price } (the price is the craft price, null when not in packs)
--           cards_toploaders           NEW table: up to 3 owned cards shown on the player's page, in order (user_id, slot 1 to 3, card_no)
--           cards_toploaders_get(user), cards_toploaders_set(user, cards)   NEW, 0 to 3 distinct owned cards
--           cards_panoramas_owned.starred   NEW column (boolean, false): the panoramas the player shows first
--           cards_pano_star(user, pano, on) NEW, stars or unstars an owned panorama
--         cards_profile of 112 is not replaced: the web server merges the toploaders into the player page.
-- Why:    CARDS-UPGRADE-1, contract section 3.3 (decisions D-22 to D-24): a collector keeps a longer list and shows a few cards.
-- Rows:   0 rows changed (the new column is false on every row).
-- Needs:  133 applied (cards_craft_price) and the body of cards_wish must be the one of 104 (md5 50d2438fff746bd6f5471da003c80428) or this file's own (md5 d8c4f04e5c90bb6432f64b7ce00a9bf2); any other body stops the file
--         with an exception and nothing changes.
-- Errors: exceptions starting "138-collector:". The functions raise 'cards: user', card, owned, wish_limit, not_owned, pack. A second run changes nothing.
-- Verify: select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'cards_panoramas_owned' and column_name = 'starred';   expect 1
-- Verify: select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'cards_toploaders';   expect 1
-- Verify: select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) = 'd8c4f04e5c90bb6432f64b7ce00a9bf2' from pg_proc where oid = to_regprocedure('public.cards_wish(uuid, integer, boolean, timestamptz)');   expect t
-- Verify: select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_wish', 'cards_wishlist', 'cards_toploaders_get', 'cards_toploaders_set', 'cards_pano_star');   expect 5
-- Verify: select md5(string_agg(md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')), ',' order by proname)) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_wishlist', 'cards_toploaders_get', 'cards_toploaders_set', 'cards_pano_star');   expect 77e42050f22151af8e734ae94c958577
-- Verify: select bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_wish', 'cards_wishlist', 'cards_toploaders_get', 'cards_toploaders_set', 'cards_pano_star');   expect f
-- Verify: select bool_and(has_function_privilege('service_role', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_wish', 'cards_wishlist', 'cards_toploaders_get', 'cards_toploaders_set', 'cards_pano_star');   expect t
-- Verify: select count(*) from pg_tables where schemaname = 'public' and tablename = 'cards_toploaders' and rowsecurity;   expect 1
-- Verify: select count(*) from public.cards_wallets where shards_kept > shards;   expect 0
-- Undo:   138-collector.rollback.sql (puts the body of 104 back, drops the functions, the table and the column; refused once a toploader or a starred panorama exists)
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $c138$
declare
  v_md5 text;
  v_col integer;
  v_tab integer;
  v_funcs integer;
begin
  perform set_config('lock_timeout', '5s', true);

  if to_regclass('public.cards_panoramas_owned') is null or to_regclass('public.cards_wishlist') is null or to_regclass('public.cards_owned') is null then
    raise exception '138-collector: run 001 to 110 first (a cards table is missing)';
  end if;
  if to_regprocedure('public.cards_craft_price(text)') is null then
    raise exception '138-collector: run 133-craft-prices.sql first (cards_craft_price is missing)';
  end if;
  select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) into v_md5 from pg_proc where oid = to_regprocedure('public.cards_wish(uuid, integer, boolean, timestamptz)');
  if v_md5 is null then
    raise exception '138-collector: cards_wish is missing, run 104-economy.sql first';
  end if;
  select count(*) into v_col from information_schema.columns where table_schema = 'public' and table_name = 'cards_panoramas_owned' and column_name = 'starred';
  select count(*) into v_tab from information_schema.tables where table_schema = 'public' and table_name = 'cards_toploaders';
  select count(*) into v_funcs from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_wishlist', 'cards_toploaders_get', 'cards_toploaders_set', 'cards_pano_star');
  if v_md5 = 'd8c4f04e5c90bb6432f64b7ce00a9bf2' and v_col = 1 and v_tab = 1 and v_funcs = 4 then
    raise notice '138-collector: already applied, nothing changed';
    return;
  end if;
  if v_md5 <> '50d2438fff746bd6f5471da003c80428' then
    raise exception '138-collector: cards_wish is not the body of 104 (md5 %), nothing changed', v_md5;
  end if;
  if v_col > 0 or v_tab > 0 or v_funcs > 0 then
    raise exception '138-collector: the state is mixed (% of 1 column, % of 1 table, % of 4 functions), nothing changed', v_col, v_tab, v_funcs;
  end if;

  alter table public.cards_panoramas_owned add column starred boolean not null default false;

  create table public.cards_toploaders (
    user_id uuid not null constraint cards_toploaders_user_id_fkey references auth.users(id) on delete cascade,
    slot smallint not null constraint cards_toploaders_slot_check check (slot between 1 and 3),
    card_no integer not null constraint cards_toploaders_card_no_fkey references public.cards_catalog(card_no),
    constraint cards_toploaders_pkey primary key (user_id, slot),
    constraint cards_toploaders_card_key unique (user_id, card_no)
  );
  alter table public.cards_toploaders enable row level security;
  revoke all on table public.cards_toploaders from public, anon, authenticated;
  grant all on table public.cards_toploaders to service_role;

  create or replace function public.cards_wish(p_user uuid, p_card_no integer, p_on boolean, p_now timestamptz default now())
    returns jsonb
    language plpgsql security definer set search_path = public
    as $f$
  -- 138 (collector, CARDS-UPGRADE-1): the wishlist holds 100 cards (104 had 50)
  declare
    w public.cards_wallets%rowtype;
    v_today date := (p_now at time zone 'Europe/Paris')::date;
    v_n integer;
  begin
    if p_user is null then raise exception 'cards: user'; end if;
    -- The wallet row is the lock that serialises a player's writes (the 50 limit cannot be passed by two requests at once).
    insert into public.cards_wallets (user_id, stock, anchor, paris_day, ads_today, bonus_today, shards, version, updated_at)
    values (p_user, 5, p_now, v_today, 0, 0, 0, 0, p_now)
    on conflict (user_id) do nothing;
    select * into w from public.cards_wallets where user_id = p_user for update;
    if coalesce(p_on, false) then
      if not exists (select 1 from public.cards_catalog c join public.cards_entities e on e.id = c.entity_id where c.card_no = p_card_no and c.in_packs and e.active) then
        raise exception 'cards: card';
      end if;
      if exists (select 1 from public.cards_owned o where o.user_id = p_user and o.card_no = p_card_no) then raise exception 'cards: owned'; end if;
      if not exists (select 1 from public.cards_wishlist x where x.user_id = p_user and x.card_no = p_card_no) then
        select count(*) into v_n from public.cards_wishlist x where x.user_id = p_user;
        if v_n >= 100 then raise exception 'cards: wish_limit'; end if;
        insert into public.cards_wishlist (user_id, card_no, added_at) values (p_user, p_card_no, p_now);
      end if;
    else
      delete from public.cards_wishlist where user_id = p_user and card_no = p_card_no;
    end if;
    select count(*) into v_n from public.cards_wishlist x where x.user_id = p_user;
    return jsonb_build_object('on', exists (select 1 from public.cards_wishlist x where x.user_id = p_user and x.card_no = p_card_no), 'count', v_n);
  end
  $f$;

  create or replace function public.cards_wishlist(p_user uuid)
    returns jsonb
    language plpgsql stable security definer set search_path = public
    as $f$
  begin
    if p_user is null then raise exception 'cards: user'; end if;
    return coalesce((select jsonb_agg(jsonb_build_object('card_no', x.card_no, 'in_packs', x.in_packs,
                                                         'price', case when x.in_packs then public.cards_craft_price(x.rarity) else null end) order by x.added_at, x.card_no)
                       from (select w.card_no, w.added_at, c.rarity, (c.in_packs and e.active) as in_packs
                               from public.cards_wishlist w join public.cards_catalog c on c.card_no = w.card_no join public.cards_entities e on e.id = c.entity_id
                              where w.user_id = p_user) x), '[]'::jsonb);
  end
  $f$;

  create or replace function public.cards_toploaders_get(p_user uuid)
    returns integer[]
    language sql stable security definer set search_path = public
    as $f$
      select coalesce(array_agg(t.card_no order by t.slot), '{}'::integer[]) from public.cards_toploaders t where t.user_id = p_user
    $f$;

  create or replace function public.cards_toploaders_set(p_user uuid, p_cards integer[])
    returns integer[]
    language plpgsql security definer set search_path = public
    as $f$
  declare
    v_today date := (now() at time zone 'Europe/Paris')::date;
    v_cards integer[] := coalesce(p_cards, '{}'::integer[]);
    v_i integer;
  begin
    if p_user is null then raise exception 'cards: user'; end if;
    if cardinality(v_cards) > 3 or array_position(v_cards, null) is not null then raise exception 'cards: pack'; end if;
    if (select count(distinct x) from unnest(v_cards) as x) <> cardinality(v_cards) then raise exception 'cards: pack'; end if;
    insert into public.cards_wallets (user_id, stock, anchor, paris_day, ads_today, bonus_today, shards, version, updated_at)
    values (p_user, 5, now(), v_today, 0, 0, 0, 0, now())
    on conflict (user_id) do nothing;
    perform 1 from public.cards_wallets where user_id = p_user for update;
    if exists (select 1 from unnest(v_cards) as x where not exists (select 1 from public.cards_owned o where o.user_id = p_user and o.card_no = x)) then raise exception 'cards: not_owned'; end if;
    delete from public.cards_toploaders where user_id = p_user;
    for v_i in 1..cardinality(v_cards) loop
      insert into public.cards_toploaders (user_id, slot, card_no) values (p_user, v_i, v_cards[v_i]);
    end loop;
    return public.cards_toploaders_get(p_user);
  end
  $f$;

  create or replace function public.cards_pano_star(p_user uuid, p_pano integer, p_on boolean)
    returns jsonb
    language plpgsql security definer set search_path = public
    as $f$
  declare
    v_today date := (now() at time zone 'Europe/Paris')::date;
    n integer;
  begin
    if p_user is null then raise exception 'cards: user'; end if;
    insert into public.cards_wallets (user_id, stock, anchor, paris_day, ads_today, bonus_today, shards, version, updated_at)
    values (p_user, 5, now(), v_today, 0, 0, 0, 0, now())
    on conflict (user_id) do nothing;
    perform 1 from public.cards_wallets where user_id = p_user for update;
    update public.cards_panoramas_owned set starred = coalesce(p_on, false) where user_id = p_user and pano_no = p_pano;
    get diagnostics n = row_count;
    if n = 0 then raise exception 'cards: not_owned'; end if;
    return jsonb_build_object('p', p_pano, 'on', coalesce(p_on, false),
                              'starred', (select count(*) from public.cards_panoramas_owned po where po.user_id = p_user and po.starred)::integer);
  end
  $f$;

  revoke all on function public.cards_wish(uuid, integer, boolean, timestamptz) from public, anon, authenticated;
  revoke all on function public.cards_wishlist(uuid) from public, anon, authenticated;
  revoke all on function public.cards_toploaders_get(uuid) from public, anon, authenticated;
  revoke all on function public.cards_toploaders_set(uuid, integer[]) from public, anon, authenticated;
  revoke all on function public.cards_pano_star(uuid, integer, boolean) from public, anon, authenticated;
  grant execute on function public.cards_wish(uuid, integer, boolean, timestamptz) to service_role;
  grant execute on function public.cards_wishlist(uuid) to service_role;
  grant execute on function public.cards_toploaders_get(uuid) to service_role;
  grant execute on function public.cards_toploaders_set(uuid, integer[]) to service_role;
  grant execute on function public.cards_pano_star(uuid, integer, boolean) to service_role;

  select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) into v_md5 from pg_proc where oid = to_regprocedure('public.cards_wish(uuid, integer, boolean, timestamptz)');
  if v_md5 is distinct from 'd8c4f04e5c90bb6432f64b7ce00a9bf2' then
    raise exception '138-collector: cards_wish was not replaced as expected (md5 %), nothing changed', v_md5;
  end if;
  if not exists (select 1 from pg_tables where schemaname = 'public' and tablename = 'cards_toploaders' and rowsecurity) then
    raise exception '138-collector: the new table has row level security off';
  end if;
  raise notice '138-collector: the wishlist holds 100 cards, toploaders and starred panoramas are in place';
  notify pgrst, 'reload schema';
end $c138$;
