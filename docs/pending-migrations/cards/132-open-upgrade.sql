-- 132-open-upgrade.sql (KpopCards CARDS-UPGRADE-1, 2026-12-09; the pack opening: bias free to pack 100, 1 to 5 stack packs, Full Art guarantee, conversion)
--
-- What:   in ONE DO block:
--           cards_open (12 arguments)   NEW, replaces the 10-argument one of 127 (dropped, its md5 checked first). Changes from the 127 body:
--                                         1 to 5 stack packs in one request (error pack otherwise, stack_short when the stack has fewer);
--                                         the bias is exempt for the player's first 100 packs (pack number = packs_opened + k, also inside one request);
--                                         the Full Art guarantee: the 100th pack since the last pack that held a Full Art card gives one as its 5th card
--                                         (counts as golden, satisfies the Gold guarantee), picked by cards_fa_pick;
--                                         p_auto = true: the copy number 2 or more of an unlocked card is not added, it gives the shards of its rarity
--                                         (kept shards when the pack is bound); a locked card keeps its copy;
--                                         the group pack (source focus) is a gift of the stored My group, once a local day, not taken from the stack;
--                                         the wished flag, the copy number, the variant filter (p_new_types), and the answer keys of the contract (section 3.4).
--           cards_copy_shards(rarity)   NEW, immutable, the shards a converted copy gives (C 1, U 2, R 5, SR 12, UR 30, L 80)
--           cards_is_variant(card)      NEW, true when the catalog row has a variant (the column comes with 141; false while it does not exist)
--           cards_variant_drawable(card, day, flag)  NEW, true when p_new_types is true and 141's cards_variant_open lists the card for the day (dynamic call: false before 141)
--           cards_fa_count(user)        NEW, packs since the last pack that held any Full Art card (scans the last 100 packs)
--           cards_fa_pick(user, pack)   NEW, the Full Art card of the guarantee: a wished one not owned, else a missing one of My group, else a missing one, else a random one
--         cards_dup_pick, cards_dup_bias, cards_pity_count are NOT replaced. The pack row keeps the 127 shape (a group pack: source stock, theme focus).
-- Why:    CARDS-UPGRADE-1, contract section 3.3 (decisions D-1 to D-7): the bias starts at pack 101, up to 5 packs open at once, the Full Art guarantee.
-- Rows:   0 rows changed.
-- Needs:  131 applied (cards_my_group, cards_focus_used_local), 126 (cards_dup_pick) and 127 (the body replaced). The body of the 10-argument cards_open must be the one of
--         127 (md5 3c16d8a0b03ca9383714f53efc08110a) or this file's own body is already there (md5 dab1e35d8f17c6bff5b6a0e0cb096128); any other body stops the file and nothing changes.
-- Errors: exceptions starting "132-open-upgrade:". The function raises 'cards: user', key, source, pack, theme, empty, stack_short, shards, bonus, daily_used, focus, focus_used,
--         group_none, idem_conflict (mapped by the web server). A second run changes nothing (notice "already applied").
-- Verify: select to_regprocedure('public.cards_open(uuid, text, text, text, text, jsonb, timestamptz, integer, integer, integer)') is null;   expect t
-- Verify: select to_regprocedure('public.cards_open(uuid, text, text, text, text, jsonb, timestamptz, integer, integer, integer, boolean, boolean)') is not null;   expect t
-- Verify: select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) = 'dab1e35d8f17c6bff5b6a0e0cb096128' from pg_proc where oid = to_regprocedure('public.cards_open(uuid, text, text, text, text, jsonb, timestamptz, integer, integer, integer, boolean, boolean)');   expect t
-- Verify: select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_open', 'cards_copy_shards', 'cards_is_variant', 'cards_variant_drawable', 'cards_fa_count', 'cards_fa_pick');   expect 6
-- Verify: select public.cards_copy_shards('L');   expect 80
-- Verify: select bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_open', 'cards_copy_shards', 'cards_is_variant', 'cards_variant_drawable', 'cards_fa_count', 'cards_fa_pick');   expect f
-- Verify: select bool_and(has_function_privilege('service_role', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_open', 'cards_copy_shards', 'cards_is_variant', 'cards_variant_drawable', 'cards_fa_count', 'cards_fa_pick');   expect t
-- Verify: select count(*) from public.cards_wallets where shards_kept > shards;   expect 0
-- Verify: select count(*) from public.cards_owned where bound > copies;   expect 0
-- Undo:   132-open-upgrade.rollback.sql (puts the 10-argument body of 127 back, md5 checked, drops the 12-argument function and the four helpers)
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $c132$
declare
  v_md5_10 text;
  v_md5_12 text;
begin
  perform set_config('lock_timeout', '5s', true);

  if to_regclass('public.cards_my_group') is null or to_regprocedure('public.cards_focus_used_local(uuid, timestamptz)') is null then
    raise exception '132-open-upgrade: run 131-zone-and-group.sql first (cards_my_group or cards_focus_used_local is missing)';
  end if;
  if to_regprocedure('public.cards_dup_pick(uuid, integer, text, text, text, integer[], boolean)') is null or to_regprocedure('public.cards_dup_bias()') is null then
    raise exception '132-open-upgrade: run 126-dup-bias.sql first';
  end if;
  select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) into v_md5_10 from pg_proc where oid = to_regprocedure('public.cards_open(uuid, text, text, text, text, jsonb, timestamptz, integer, integer, integer)');
  select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) into v_md5_12 from pg_proc where oid = to_regprocedure('public.cards_open(uuid, text, text, text, text, jsonb, timestamptz, integer, integer, integer, boolean, boolean)');
  if v_md5_12 = 'dab1e35d8f17c6bff5b6a0e0cb096128' and v_md5_10 is null then
    raise notice '132-open-upgrade: already applied, nothing changed';
    return;
  end if;
  if v_md5_12 is not null then
    raise exception '132-open-upgrade: the 12-argument cards_open is not this file''s body (md5 %), nothing changed', v_md5_12;
  end if;
  if v_md5_10 is null then
    raise exception '132-open-upgrade: run 127-trade-provenance.sql first (the 10-argument cards_open is missing)';
  end if;
  if v_md5_10 <> '3c16d8a0b03ca9383714f53efc08110a' then
    raise exception '132-open-upgrade: cards_open is not the body of 127 (md5 %, expected 3c16d8a0b03ca9383714f53efc08110a), nothing changed', v_md5_10;
  end if;

  create or replace function public.cards_copy_shards(p_rarity text)
    returns integer
    language sql immutable
    as $f$
      select case p_rarity when 'C' then 1 when 'U' then 2 when 'R' then 5 when 'SR' then 12 when 'UR' then 30 when 'L' then 80 else null end
    $f$;

  -- True when the catalog row carries a variant (141 adds the column; before it, no card is a variant).
  create or replace function public.cards_is_variant(p_card integer)
    returns boolean
    language plpgsql stable security definer set search_path = public
    as $f$
  declare
    v boolean;
  begin
    if not exists (select 1 from pg_attribute a where a.attrelid = 'public.cards_catalog'::regclass and a.attname = 'variant' and not a.attisdropped) then
      return false;
    end if;
    execute 'select variant is not null from public.cards_catalog where card_no = $1' into v using p_card;
    return coalesce(v, false);
  end
  $f$;

  -- True when a variant card may be drawn today: only with p_new_types, and only when 141 is applied and its gate cards_variant_open lists the card for the day.
  -- The call is dynamic so this file applies (and plans) before 141 exists; without 141 the answer is false and nothing else changes.
  create or replace function public.cards_variant_drawable(p_card integer, p_day date, p_new_types boolean)
    returns boolean
    language plpgsql stable security definer set search_path = public
    as $f$
  declare
    v boolean;
  begin
    if p_new_types is not true or p_card is null or p_day is null then return false; end if;
    if to_regprocedure('public.cards_variant_open(integer,date,boolean)') is null then return false; end if;
    execute 'select public.cards_variant_open($1, $2, $3)' into v using p_card, p_day, p_new_types;
    return coalesce(v, false);
  end
  $f$;

  -- Packs since the last pack that held any Full Art card (new or copy, converted or not), newest first, at most 100 are read.
  create or replace function public.cards_fa_count(p_user uuid)
    returns integer
    language plpgsql stable security definer set search_path = public
    as $f$
  declare
    r record;
    n integer := 0;
  begin
    for r in select p.cards from public.cards_packs p where p.user_id = p_user order by p.seq desc nulls last, p.opened_at desc, p.id desc limit 100 loop
      exit when exists (select 1 from public.cards_catalog c where c.card_no = any (r.cards) and c.rarity = 'L');
      n := n + 1;
    end loop;
    return n;
  end
  $f$;

  -- The Full Art card of the guarantee. pick: wish (a wished Full Art in packs and not owned), group (a missing one of My group), missing (any missing one), random (any).
  -- Uniform inside a rule, never a card already in p_pack. Null when no Full Art card is in packs.
  create or replace function public.cards_fa_pick(p_user uuid, p_pack integer[] default '{}')
    returns jsonb
    language plpgsql volatile security definer set search_path = public
    as $f$
  declare
    v_my text;
    v_card integer;
    v_pick text;
  begin
    select g.entity_id into v_my from public.cards_my_group g where g.user_id = p_user;
    select c.card_no into v_card from public.cards_catalog c join public.cards_entities e on e.id = c.entity_id
     where c.rarity = 'L' and c.in_packs and e.active and not (c.card_no = any (coalesce(p_pack, '{}')))
       and not exists (select 1 from public.cards_owned o where o.user_id = p_user and o.card_no = c.card_no)
       and exists (select 1 from public.cards_wishlist w where w.user_id = p_user and w.card_no = c.card_no)
     order by random() limit 1;
    if v_card is not null then v_pick := 'wish'; end if;
    if v_card is null and v_my is not null then
      select c.card_no into v_card from public.cards_catalog c join public.cards_entities e on e.id = c.entity_id
       where c.rarity = 'L' and c.in_packs and e.active and not (c.card_no = any (coalesce(p_pack, '{}')))
         and not exists (select 1 from public.cards_owned o where o.user_id = p_user and o.card_no = c.card_no)
         and (c.entity_id = v_my or e.group_id = v_my)
       order by random() limit 1;
      if v_card is not null then v_pick := 'group'; end if;
    end if;
    if v_card is null then
      select c.card_no into v_card from public.cards_catalog c join public.cards_entities e on e.id = c.entity_id
       where c.rarity = 'L' and c.in_packs and e.active and not (c.card_no = any (coalesce(p_pack, '{}')))
         and not exists (select 1 from public.cards_owned o where o.user_id = p_user and o.card_no = c.card_no)
       order by random() limit 1;
      if v_card is not null then v_pick := 'missing'; end if;
    end if;
    if v_card is null then
      select c.card_no into v_card from public.cards_catalog c join public.cards_entities e on e.id = c.entity_id
       where c.rarity = 'L' and c.in_packs and e.active and not (c.card_no = any (coalesce(p_pack, '{}')))
       order by random() limit 1;
      if v_card is not null then v_pick := 'random'; end if;
    end if;
    if v_card is null then return null; end if;
    return jsonb_build_object('card_no', v_card, 'pick', v_pick);
  end
  $f$;

  drop function public.cards_open(uuid, text, text, text, text, jsonb, timestamptz, integer, integer, integer);
  create or replace function public.cards_open(
      p_user uuid, p_key text, p_source text, p_theme text, p_focus text, p_draws jsonb, p_now timestamptz default now(),
      p_ads_limit integer default 10, p_bonus_cap integer default 3, p_timer_cap integer default 40,
      p_auto boolean default false, p_new_types boolean default false)
    returns jsonb
    language plpgsql security definer set search_path = public
    as $f$
  -- 132 (open upgrade, CARDS-UPGRADE-1): the body of 127 with 1 to 5 stack packs, the bias free through pack 100, the Full Art guarantee at the 100th pack,
  -- the automatic conversion of a copy (p_auto), the wished flag, the group pack on the player's local day (a gift, not from the stack) and the variant filter.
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
    v_fa jsonb;
    v_fa_fire boolean := false;
    v_fa_kind text;
    v_fa_since integer := 0;
    v_fa_n integer;
    v_has_var boolean;
    v_has_vopen boolean;
    v_fa_left integer;
    v_my text;
    v_copy integer;
    v_locked boolean;
    v_conv boolean;
    v_cshards integer;
    v_wished boolean;
    v_ps integer;
    v_pk integer;
    v_tc integer := 0;
    v_ts integer := 0;
    v_tk integer := 0;
  begin
    if p_user is null then raise exception 'cards: user'; end if;
    if p_key is null or length(p_key) not between 8 and 64 then raise exception 'cards: key'; end if;
    if p_source is null or p_source not in ('stock', 'daily', 'focus', 'shards', 'bonus') then raise exception 'cards: source'; end if;
    if p_draws is null or jsonb_typeof(p_draws) <> 'array' then raise exception 'cards: pack'; end if;
    v_n := jsonb_array_length(p_draws);
    if v_n not between 1 and 5 or (v_n > 1 and p_source <> 'stock') then raise exception 'cards: pack'; end if;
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
      -- The group pack: a gift of My group, once a local day, not taken from the stack (132). The server always sends the stored group.
      select g.entity_id into v_my from public.cards_my_group g where g.user_id = p_user;
      if not found then raise exception 'cards: group_none'; end if;
      if p_focus is distinct from v_my then raise exception 'cards: pack'; end if;
      if not exists (select 1 from public.cards_entities where id = p_focus and kind = 'group' and active) then raise exception 'cards: focus'; end if;
      if public.cards_focus_used_local(p_user, p_now) then raise exception 'cards: focus_used'; end if;
      v_kind := 'all';
      v_group := p_focus;
    end if;

    select count(*) into v_owned_before from public.cards_owned o join public.cards_catalog c on c.card_no = o.card_no where o.user_id = p_user and c.in_packs;
    select coalesce(array_agg(x.set_id), '{}') into v_before_ids from public.cards_goals_progress(p_user, null) x where x.total > 0 and x.owned >= x.total and not x.claimed;

    v_packs_opened := w.packs_opened;
    -- constant for the whole request, looked up once (not per card): the Full Art window of the player, whether the variant column exists (141), whether 141's gate is usable
    v_fa_n := public.cards_fa_count(p_user);
    v_has_var := exists (select 1 from pg_attribute a where a.attrelid = 'public.cards_catalog'::regclass and a.attname = 'variant' and not a.attisdropped);
    v_has_vopen := p_new_types is true and to_regprocedure('public.cards_variant_open(integer,date,boolean)') is not null;
    for v_i in 1..v_n loop
      v_packno := v_packs_opened + v_i;
      v_bound := (p_source = 'shards' and v_kept_used > 0) or p_source = any (public.cards_bound_sources());
      v_golden := v_packno % 10 = 0;
      v_pity := public.cards_pity_count(p_user) >= 29 and public.cards_pity_pool();
      select array(select (e.value)::integer from jsonb_array_elements_text(p_draws -> (v_i - 1) -> 'c') e(value)) into v_cards;
      if cardinality(v_cards) <> 5 or array_position(v_cards, null) is not null then raise exception 'cards: pack'; end if;
      v_g := nullif(p_draws -> (v_i - 1) ->> 'g', '')::integer;
      v_u := nullif(p_draws -> (v_i - 1) ->> 'u', '')::integer;

      -- The Full Art guarantee (132): the 100th pack since the last pack that held a Full Art card gives one as its fifth card, when a Full Art card is in packs.
      -- It counts as golden and satisfies the Gold guarantee of the same pack (a Full Art card is Gold or better).
      v_fa_fire := false;
      v_fa_kind := null;
      if v_fa_n + 1 >= 100 then
        v_fa := public.cards_fa_pick(p_user, v_cards[1:4]);
        if v_fa is not null then
          v_fa_fire := true;
          v_fa_kind := v_fa ->> 'pick';
          v_cards[5] := (v_fa ->> 'card_no')::integer;
          v_golden := true;
        end if;
      end if;

      -- Card 5: the Full Art card of its guarantee, else the Gold card of the guarantee, else the golden pack's Holo-or-better card, else the plain fifth card (never Standard).
      if v_fa_fire then
        null;
      elsif v_pity then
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
        select c.rarity, c.entity_id into v_c from public.cards_catalog c join public.cards_entities e on e.id = c.entity_id where c.card_no = v_card and (c.in_packs or case when v_has_vopen then public.cards_variant_drawable(c.card_no, v_today, p_new_types) else false end) and e.active;
        if not found then raise exception 'cards: pack'; end if;
        if not p_new_types and v_has_var and public.cards_is_variant(v_card) then raise exception 'cards: pack'; end if;
        if not public.cards_in_pool(v_card, v_kind, v_group) and not (case when v_has_vopen then public.cards_variant_drawable(v_card, v_today, p_new_types) else false end) then
          if not (v_k = 5 and v_fa_fire)
             and not (v_k = 5 and v_pity and v_c.rarity = 'UR' and not public.cards_pool_has(v_kind, v_group, array['UR']))
             and not (v_k = 5 and v_golden and not v_pity and v_c.rarity in ('R', 'SR', 'UR', 'L') and not public.cards_pool_has(v_kind, v_group, array['R', 'SR', 'UR', 'L'])) then
            raise exception 'cards: pack';
          end if;
        end if;
        if v_k = 5 then
          if v_c.rarity = 'C' then raise exception 'cards: pack'; end if;
          if v_pity and v_c.rarity <> 'UR' and not (v_fa_fire and v_c.rarity = 'L') then raise exception 'cards: pack'; end if;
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
      v_ps := 0;
      v_pk := 0;
      v_cards_out := '[]'::jsonb;
      for v_k in 1..5 loop
        v_card := v_cards[v_k];
        -- lot LAUNCH-POLISH-3, fewer new cards and no repeat: a card may become a card of the same rarity the player owned before this pack (not for the
        -- Gold guarantee nor the golden fifth card), and a card already out in this pack is redrawn among the other cards of its rarity, when it has some
        -- the Full Art card of the guarantee is chosen again among the final first four cards (a swap above may have changed them)
        if v_k = 5 and v_fa_fire then
          v_fa := public.cards_fa_pick(p_user, v_cards[1:4]);
          if v_fa is not null then
            v_cards[5] := (v_fa ->> 'card_no')::integer;
            v_card := v_cards[5];
            v_fa_kind := v_fa ->> 'pick';
          end if;
        end if;
        -- 132: the bias is exempt for the first 100 packs of the player (the repeat check is not)
        v_pick := public.cards_dup_pick(p_user, v_card, v_kind, v_group, case when p_source = 'focus' and v_k in (2, 4) then p_focus else null end,
                                        v_cards[1:v_k - 1], (v_k = 5 and (v_pity or v_golden)) or v_packno <= 100);
        if v_pick <> v_card and (p_new_types or not (v_has_var and public.cards_is_variant(v_pick))) then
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
        -- 132: the copy this card is for the player; with p_auto, copy 2 or more of an unlocked card is not added, it gives the shards of its rarity
        -- (kept shards when the pack is bound). The wished flag is read before the wishlist row is removed.
        select o.copies, o.locked into v_copy, v_locked from public.cards_owned o where o.user_id = p_user and o.card_no = v_card;
        if v_copy is null then v_copy := 1; v_locked := false; else v_copy := v_copy + 1; end if;
        v_wished := exists (select 1 from public.cards_wishlist wl where wl.user_id = p_user and wl.card_no = v_card);
        v_conv := p_auto and v_copy >= 2 and not coalesce(v_locked, false);
        v_cshards := 0;
        if v_conv then
          v_cshards := public.cards_copy_shards(v_c.rarity);
          v_shards := v_shards + v_cshards;
          v_ps := v_ps + v_cshards;
          v_tc := v_tc + 1;
          v_ts := v_ts + v_cshards;
          if v_bound then
            v_kept := v_kept + v_cshards;
            v_pk := v_pk + v_cshards;
            v_tk := v_tk + v_cshards;
          end if;
        else
          insert into public.cards_owned as o (user_id, card_no, copies, first_at, last_at, first_pack_no, first_source, seen, bound)
          values (p_user, v_card, 1, p_now, p_now, v_packno, 'pack', false, case when v_bound then 1 else 0 end)
          on conflict (user_id, card_no) do update set copies = o.copies + 1, last_at = p_now, bound = o.bound + case when v_bound then 1 else 0 end;
        end if;
        -- lot 7: the card that completes its set gives the panorama, once (its row is written with the pack, below)
        v_pano := null;
        if v_pair then
          select pa.pano_no into v_pano from public.cards_panoramas pa
           where pa.entity_id = v_c.entity_id and pa.rarity = v_c.rarity
             and not exists (select 1 from public.cards_panoramas_owned po where po.user_id = p_user and po.pano_no = pa.pano_no);
          if v_pano is not null then v_panos := v_panos || v_pano; end if;
        end if;
        v_cards_out := v_cards_out || jsonb_build_array(jsonb_build_object('n', v_card, 'isNew', v_new, 'completesPair', v_pair,
                                                                           'golden', v_k = 5 and v_golden, 'guarantee', v_k = 5 and v_pity,
                                                                           'copy', v_copy, 'converted', v_conv, 'shards', v_cshards, 'kept', v_conv and v_bound, 'wished', v_wished,
                                                                           'fa_guarantee', v_k = 5 and v_fa_fire, 'fa_pick', case when v_k = 5 and v_fa_fire then v_fa_kind else null end)
                                                         || case when v_pano is not null then jsonb_build_object('pano', v_pano) else '{}'::jsonb end);
      end loop;
      delete from public.cards_wishlist where user_id = p_user and card_no = any (v_cards);

      insert into public.cards_packs (user_id, source, cards, opened_at, focus, new_count, seq, theme, golden, guarantee, batch, bound)
      values (p_user, case when p_source = 'focus' then 'stock' else p_source end, v_cards, p_now, case when p_source = 'focus' then p_focus else null end,
              v_newn, v_packno, case when p_source = 'daily' then 'daily' when p_source = 'focus' then 'focus' else v_theme end, v_golden, v_pity,
              case when v_n > 1 then v_batch else null end, v_bound)
      returning id into v_pack;
      v_fa_n := public.cards_fa_count(p_user);
      v_fa_since := least(99, v_fa_n);
      if cardinality(v_panos) > 0 then
        insert into public.cards_panoramas_owned (user_id, pano_no, source, pack_id)
        select p_user, x.p, 'pack', v_pack from unnest(v_panos) as x(p)
        on conflict (user_id, pano_no) do nothing;
      end if;
      v_pack_ids := v_pack_ids || to_jsonb(v_pack::text);
      v_out := v_out || jsonb_build_array(jsonb_build_object(
        'id', v_pack, 'pack_no', v_packno, 'source', p_source, 'theme', case when p_source = 'daily' then 'daily' when p_source = 'focus' then 'focus' else v_theme end,
        'group', v_group, 'golden', v_golden, 'guarantee', v_pity, 'cards', v_cards_out, 'new_count', v_newn, 'panoramas', to_jsonb(v_panos), 'bound', v_bound,
        'fa_guarantee', v_fa_fire, 'fa_since', v_fa_since, 'bias', case when v_packno <= 100 then 0 else public.cards_dup_bias() end, 'shards_gained', v_ps, 'kept_gained', v_pk));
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

    v_fa_left := case when exists (select 1 from public.cards_catalog c join public.cards_entities e on e.id = c.entity_id where c.rarity = 'L' and c.in_packs and e.active)
                      then greatest(1, 100 - v_fa_since) else null end;
    v_res := jsonb_build_object('replayed', false, 'packs', v_out, 'finished', v_fin, 'owned_before', v_owned_before, 'owned_after', v_owned_after,
                                'fa_since', v_fa_since, 'fa_left', v_fa_left, 'shards', v_shards, 'shards_kept', v_kept, 'auto', p_auto);
    insert into public.cards_idem (user_id, idem_key, op, response, created_at) values (p_user, p_key, v_op, v_res, p_now);
    insert into public.cards_audit (user_id, kind, idem_key, detail, created_at)
    values (p_user, 'open', p_key, jsonb_build_object('source', p_source, 'theme', v_theme, 'focus', p_focus, 'packs', v_pack_ids, 'batch', case when v_n > 1 then v_batch else null end,
                                                       'stock_after', v_stock, 'shards_after', v_shards, 'kept_used', v_kept_used,
                                                       'auto', p_auto, 'converted', v_tc, 'shards_gained', v_ts, 'kept_gained', v_tk), p_now);
    return v_res;
  end
  $f$;

  revoke all on function public.cards_copy_shards(text) from public, anon, authenticated;
  revoke all on function public.cards_is_variant(integer) from public, anon, authenticated;
  revoke all on function public.cards_variant_drawable(integer, date, boolean) from public, anon, authenticated;
  revoke all on function public.cards_fa_count(uuid) from public, anon, authenticated;
  revoke all on function public.cards_fa_pick(uuid, integer[]) from public, anon, authenticated;
  revoke all on function public.cards_open(uuid, text, text, text, text, jsonb, timestamptz, integer, integer, integer, boolean, boolean) from public, anon, authenticated;
  grant execute on function public.cards_copy_shards(text) to service_role;
  grant execute on function public.cards_is_variant(integer) to service_role;
  grant execute on function public.cards_variant_drawable(integer, date, boolean) to service_role;
  grant execute on function public.cards_fa_count(uuid) to service_role;
  grant execute on function public.cards_fa_pick(uuid, integer[]) to service_role;
  grant execute on function public.cards_open(uuid, text, text, text, text, jsonb, timestamptz, integer, integer, integer, boolean, boolean) to service_role;

  select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) into v_md5_12 from pg_proc where oid = to_regprocedure('public.cards_open(uuid, text, text, text, text, jsonb, timestamptz, integer, integer, integer, boolean, boolean)');
  if v_md5_12 is distinct from 'dab1e35d8f17c6bff5b6a0e0cb096128' or to_regprocedure('public.cards_open(uuid, text, text, text, text, jsonb, timestamptz, integer, integer, integer)') is not null then
    raise exception '132-open-upgrade: cards_open was not replaced as expected (md5 %), nothing changed', v_md5_12;
  end if;
  raise notice '132-open-upgrade: cards_open now opens 1 to 5 stack packs, the bias starts at pack 101 and the Full Art guarantee is on';
  notify pgrst, 'reload schema';
end $c132$;
