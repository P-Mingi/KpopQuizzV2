-- 133-craft-prices.sql (KpopCards CARDS-UPGRADE-1, 2026-12-09; the new craft prices and a craftable Full Art card)
--
-- What:   in ONE DO block:
--           cards_craft_price(rarity)   NEW, immutable: C 100, U 150, R 300, SR 600, UR 1500, L 6400, else null
--           cards_crafts                the rarity check also accepts 'L' (the craft log of 104 stopped at UR)
--           cards_craft                 replaced (md5 checked first): the body of 127 except that the price comes from cards_craft_price and a Full Art card (L) can be
--                                       crafted; the error no_craft stays for a card whose rarity has no price. A craft is still paid with FREE shards only
--                                       (shards - shards_kept): kept shards never craft, at every price. Same signature, same answer keys.
-- Why:    CARDS-UPGRADE-1, contract section 3.3 (decision D-2): the prices fall by a half or more and the Full Art card becomes a goal.
-- Rows:   0 rows changed.
-- Needs:  127 applied. The body of cards_craft must be the one of 127 (md5 da2772fe0c9eb7ed270457bbdacf06e3), the one the 127 rollback writes (md5 ea8e4cc60af29f1fd3605380d44e977b) or this file's own (md5 69b2286748dce0a459320e93936102fc);
--         any other body stops the file with an exception and nothing changes.
-- Errors: exceptions starting "133-craft-prices:". The function raises 'cards: user', key, card, no_craft, owned, shards, idem_conflict. A second run changes nothing.
-- Verify: select public.cards_craft_price('L');   expect 6400
-- Verify: select public.cards_craft_price('C') || ',' || public.cards_craft_price('U') || ',' || public.cards_craft_price('R') || ',' || public.cards_craft_price('SR') || ',' || public.cards_craft_price('UR');   expect 100,150,300,600,1500
-- Verify: select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) = '69b2286748dce0a459320e93936102fc' from pg_proc where oid = to_regprocedure('public.cards_craft(uuid, text, integer, timestamptz, integer)');   expect t
-- Verify: select bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_craft', 'cards_craft_price');   expect f
-- Verify: select bool_and(has_function_privilege('service_role', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_craft', 'cards_craft_price');   expect t
-- Verify: select count(*) from public.cards_wallets where shards_kept > shards;   expect 0
-- Verify: select count(*) from public.cards_owned where bound > copies;   expect 0
-- Undo:   133-craft-prices.rollback.sql (puts the body of 127 back, md5 checked, drops cards_craft_price)
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $c133$
declare
  v_md5 text;
begin
  perform set_config('lock_timeout', '5s', true);

  if to_regprocedure('public.cards_craft(uuid, text, integer, timestamptz, integer)') is null then
    raise exception '133-craft-prices: run 127-trade-provenance.sql first (cards_craft is missing)';
  end if;
  select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) into v_md5 from pg_proc where oid = to_regprocedure('public.cards_craft(uuid, text, integer, timestamptz, integer)');
  if v_md5 = '69b2286748dce0a459320e93936102fc' and to_regprocedure('public.cards_craft_price(text)') is not null then
    raise notice '133-craft-prices: already applied, nothing changed';
    return;
  end if;
  if v_md5 not in ('da2772fe0c9eb7ed270457bbdacf06e3', 'ea8e4cc60af29f1fd3605380d44e977b') then
    raise exception '133-craft-prices: cards_craft is not the body of 127 (md5 %), nothing changed', v_md5;
  end if;

  alter table public.cards_crafts drop constraint if exists cards_crafts_rarity_check;
  alter table public.cards_crafts add constraint cards_crafts_rarity_check check (rarity in ('C', 'U', 'R', 'SR', 'UR', 'L'));

  create or replace function public.cards_craft_price(p_rarity text)
    returns integer
    language sql immutable
    as $f$
      select case p_rarity when 'C' then 100 when 'U' then 150 when 'R' then 300 when 'SR' then 600 when 'UR' then 1500 when 'L' then 6400 else null end
    $f$;

  create or replace function public.cards_craft(p_user uuid, p_key text, p_card_no integer, p_now timestamptz default now(), p_timer_cap integer default 40)
    returns jsonb
    language plpgsql security definer set search_path = public
    as $f$
  -- 133 (craft prices, CARDS-UPGRADE-1): the prices come from cards_craft_price and a Full Art card is craftable.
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
    v_cost := public.cards_craft_price(v_rarity);
    if v_cost is null then raise exception 'cards: no_craft'; end if;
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

  revoke all on function public.cards_craft_price(text) from public, anon, authenticated;
  revoke all on function public.cards_craft(uuid, text, integer, timestamptz, integer) from public, anon, authenticated;
  grant execute on function public.cards_craft_price(text) to service_role;
  grant execute on function public.cards_craft(uuid, text, integer, timestamptz, integer) to service_role;

  select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) into v_md5 from pg_proc where oid = to_regprocedure('public.cards_craft(uuid, text, integer, timestamptz, integer)');
  if v_md5 is distinct from '69b2286748dce0a459320e93936102fc' then
    raise exception '133-craft-prices: cards_craft was not replaced as expected (md5 %), nothing changed', v_md5;
  end if;
  raise notice '133-craft-prices: the craft prices are 100, 150, 300, 600, 1500 and 6400 (Full Art)';
  notify pgrst, 'reload schema';
end $c133$;
