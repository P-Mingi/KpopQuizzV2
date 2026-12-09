-- 138-collector.rollback.sql (KpopCards CARDS-UPGRADE-1, 2026-12-09; the undo of 138)
--
-- What:   in ONE DO block, puts the body of 104 back into cards_wish (md5 50d2438fff746bd6f5471da003c80428 checked after: the wishlist holds 50 cards again for NEW wishes; a list
--         that already holds more keeps its cards), drops cards_wishlist, cards_toploaders_get, cards_toploaders_set, cards_pano_star, the table cards_toploaders
--         and the column cards_panoramas_owned.starred.
-- Why:    the lever back. REFUSED (exception, nothing changed) once a toploader row exists or a panorama is starred (the message names the counts).
-- Rows:   0 rows deleted when it runs (it refuses otherwise).
-- Verify: select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) = '50d2438fff746bd6f5471da003c80428' from pg_proc where oid = to_regprocedure('public.cards_wish(uuid, integer, boolean, timestamptz)');   expect t
-- Verify: select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_wishlist', 'cards_toploaders_get', 'cards_toploaders_set', 'cards_pano_star');   expect 0
-- Verify: select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'cards_toploaders';   expect 0
-- Verify: select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'cards_panoramas_owned' and column_name = 'starred';   expect 0
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $c138r$
declare
  v_md5 text;
  v_top bigint := 0;
  v_star bigint := 0;
begin
  perform set_config('lock_timeout', '5s', true);

  select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) into v_md5 from pg_proc where oid = to_regprocedure('public.cards_wish(uuid, integer, boolean, timestamptz)');
  if v_md5 is null then
    raise exception '138-collector.rollback: cards_wish is missing, nothing changed';
  end if;
  if v_md5 = '50d2438fff746bd6f5471da003c80428' and to_regclass('public.cards_toploaders') is null then
    raise notice '138-collector.rollback: already rolled back, nothing changed';
    return;
  end if;
  if v_md5 <> 'd8c4f04e5c90bb6432f64b7ce00a9bf2' then
    raise exception '138-collector.rollback: cards_wish is not the body of 138 (md5 %), nothing changed', v_md5;
  end if;
  if to_regclass('public.cards_toploaders') is not null then select count(*) into v_top from public.cards_toploaders; end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'cards_panoramas_owned' and column_name = 'starred') then
    execute 'select count(*) from public.cards_panoramas_owned where starred' into v_star;
  end if;
  if v_top + v_star > 0 then
    raise exception '138-collector.rollback: refused, it would lose player data (% toploader cards, % starred panoramas), nothing changed', v_top, v_star;
  end if;

  create or replace function public.cards_wish(p_user uuid, p_card_no integer, p_on boolean, p_now timestamptz default now())
    returns jsonb
    language plpgsql security definer set search_path = public
    as $f$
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
        if v_n >= 50 then raise exception 'cards: wish_limit'; end if;
        insert into public.cards_wishlist (user_id, card_no, added_at) values (p_user, p_card_no, p_now);
      end if;
    else
      delete from public.cards_wishlist where user_id = p_user and card_no = p_card_no;
    end if;
    select count(*) into v_n from public.cards_wishlist x where x.user_id = p_user;
    return jsonb_build_object('on', exists (select 1 from public.cards_wishlist x where x.user_id = p_user and x.card_no = p_card_no), 'count', v_n);
  end
  $f$;
  revoke all on function public.cards_wish(uuid, integer, boolean, timestamptz) from public, anon, authenticated;
  grant execute on function public.cards_wish(uuid, integer, boolean, timestamptz) to service_role;
  drop function if exists public.cards_pano_star(uuid, integer, boolean);
  drop function if exists public.cards_toploaders_set(uuid, integer[]);
  drop function if exists public.cards_toploaders_get(uuid);
  drop function if exists public.cards_wishlist(uuid);
  drop table if exists public.cards_toploaders;
  alter table public.cards_panoramas_owned drop column if exists starred;

  select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) into v_md5 from pg_proc where oid = to_regprocedure('public.cards_wish(uuid, integer, boolean, timestamptz)');
  if v_md5 is distinct from '50d2438fff746bd6f5471da003c80428' then
    raise exception '138-collector.rollback: the body put back is not the one of 104 (md5 %), nothing changed', v_md5;
  end if;
  raise notice '138-collector.rollback: cards_wish is the one of 104 again';
  notify pgrst, 'reload schema';
end $c138r$;
