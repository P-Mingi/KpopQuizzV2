-- 143-ladder6.rollback.sql (Bunnyverse Cards, lot CARDS-LADDER-6, 2026-12-11; undoes 143-ladder6.sql)
--
-- What:   in ONE DO block, for every subject of cards_ladder6_log whose rows are still the ones 143 wrote: gives back its cards (photo_id, in_packs, small_2x),
--         deletes the cards and panoramas 143 numbered, gives back its panoramas, its approved pending photos (status pending, review_note, file columns), its lock
--         reasons and its active flag, removes the photos 143 added (their files, if the workflow cut them, stay in the bucket until its cleanup) and deletes its
--         log row. A subject changed since 143, or one whose new card a player owns, is left alone with a notice and keeps its log row. When the log is empty the table
--         and the zoom column are dropped.
-- Scope:  the cards move back first, then the photos (the triggers of 002 and 103 then agree with the cards). No XP, level, streak or badge.
-- Verify: select to_regclass('public.cards_ladder6_log') is null;   expect t (f when a notice says a subject was left alone)
-- Verify: select count(*) from public.cards_catalog c join public.cards_photos p on p.id = c.photo_id where c.in_packs and p.status not in ('auto', 'approved');   expect 0
-- Refuses: between 23:50 and 00:30 UTC. A check after the writes that fails rolls the whole file back.
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $r143$
declare
  v_utc time := (now() at time zone 'UTC')::time;
  l record;
  u jsonb;
  o jsonb;
  x jsonb;
  y jsonb;
  v_ids jsonb;
  v_why text;
  v_no integer;
  v_done text[] := '{}';
  v_back integer := 0;
  v_left integer := 0;
begin
  perform set_config('lock_timeout', '5s', true);
  if v_utc >= time '23:50' or v_utc < time '00:30' then
    raise exception '143-ladder6 rollback: refused between 23:50 and 00:30 UTC (it is % UTC now), nothing changed', to_char(v_utc, 'HH24:MI');
  end if;
  if to_regclass('public.cards_ladder6_log') is null then
    raise notice '143-ladder6 rollback: nothing to undo (no cards_ladder6_log)';
    return;
  end if;
  lock table public.cards_photos, public.cards_catalog, public.cards_panoramas, public.cards_entities in share row exclusive mode;

  for l in select g.entity_id, g.old, g.new from public.cards_ladder6_log g order by g.entity_id loop
    u := l.new;
    o := l.old;
    v_ids := coalesce(u -> 'ids', '{}'::jsonb);
    v_why := null;
    -- a player owns a card or a panorama 143 numbered: the subject is left alone
    for v_no in select t.value::integer from jsonb_array_elements_text(u -> 'created') as t(value) loop
      if exists (select 1 from public.cards_owned w where w.card_no = v_no) then
        v_why := 'a player owns card BV1-' || lpad(v_no::text, 4, '0');
        exit;
      end if;
    end loop;
    if v_why is null and to_regclass('public.cards_panoramas_owned') is not null then
      for v_no in select t.value::integer from jsonb_array_elements_text(u -> 'created_panos') as t(value) loop
        if exists (select 1 from public.cards_panoramas_owned w where w.pano_no = v_no) then
          v_why := 'a player owns panorama P-' || lpad(v_no::text, 4, '0');
          exit;
        end if;
      end loop;
    end if;
    -- every row must still be the one 143 wrote
    if v_why is null then
      for x in select t.value from jsonb_array_elements(u -> 'editions') as t(value) loop
        if exists (select 1 from public.cards_catalog k where k.entity_id = l.entity_id and k.rarity = x ->> 'rarity' and to_jsonb(k) ->> 'variant' is null
                     and k.photo_id is distinct from (case when jsonb_typeof(x -> 'photo') = 'string' then (v_ids ->> (x ->> 'photo'))::bigint else (x ->> 'photo')::bigint end)) then
          v_why := 'the ' || (x ->> 'rarity') || ' edition';
          exit;
        end if;
      end loop;
    end if;
    if v_why is null then
      for x in select t.value from jsonb_array_elements(u -> 'approve') as t(value) loop
        if not exists (select 1 from public.cards_photos ph where ph.id = (x ->> 'id')::bigint and ph.status = 'approved') then
          v_why := 'photo ' || (x ->> 'id');
          exit;
        end if;
      end loop;
    end if;
    if v_why is null then
      for x in select t.value from jsonb_array_elements(u -> 'add') as t(value) loop
        if not exists (select 1 from public.cards_photos ph where ph.id = (v_ids ->> (x ->> 'key'))::bigint and ph.status = 'approved'
                         and ph.focal_x = (x ->> 'fx')::integer and ph.focal_y = (x ->> 'fy')::integer) then
          v_why := 'the new photo ' || (x ->> 'page');
          exit;
        end if;
      end loop;
    end if;
    if v_why is null and jsonb_typeof(u -> 'lock') = 'object'
       and not exists (select 1 from public.cards_entities e where e.id = l.entity_id and e.lock_reasons = u #> '{lock,new}') then
      v_why := 'the lock reasons';
    end if;
    if v_why is not null then
      v_left := v_left + 1;
      raise notice '143-ladder6 rollback: % left alone: % changed since 143', l.entity_id, v_why;
      continue;
    end if;
    -- the new panoramas and cards go first (a panorama points at its first card), then the cards 143 only moved are given back
    for v_no in select t.value::integer from jsonb_array_elements_text(u -> 'created_panos') as t(value) loop
      delete from public.cards_panoramas where pano_no = v_no;
    end loop;
    for v_no in select t.value::integer from jsonb_array_elements_text(u -> 'created') as t(value) loop
      delete from public.cards_catalog where card_no = v_no;
    end loop;
    for y in select t.value from jsonb_array_elements(o -> 'cards') as t(value) loop
      update public.cards_catalog set photo_id = (y ->> 'photo_id')::bigint, in_packs = (y ->> 'in_packs')::boolean, small_2x = (y ->> 'small_2x')::boolean
       where card_no = (y ->> 'no')::integer
         and (photo_id is distinct from (y ->> 'photo_id')::bigint or in_packs <> (y ->> 'in_packs')::boolean or small_2x <> (y ->> 'small_2x')::boolean);
    end loop;
    for y in select t.value from jsonb_array_elements(o -> 'panos') as t(value) loop
      update public.cards_panoramas set photo_id = (y ->> 'photo_id')::bigint where pano_no = (y ->> 'no')::integer and photo_id is distinct from (y ->> 'photo_id')::bigint;
    end loop;
    for y in select t.value from jsonb_array_elements(o -> 'photos') as t(value) loop
      update public.cards_photos set status = y ->> 'status', review_note = y ->> 'review_note', storage_path = y ->> 'storage_path',
             file_focal_x = (y ->> 'file_focal_x')::integer, file_focal_y = (y ->> 'file_focal_y')::integer, file_parts = (y ->> 'file_parts')::smallint,
             file_pano = (y ->> 'file_pano')::boolean
       where id = (y ->> 'id')::bigint;
    end loop;
    delete from public.cards_photos ph where ph.entity_id = l.entity_id
       and ph.id in (select (t.value)::text::bigint from jsonb_each(v_ids) as t(key, value));
    if jsonb_typeof(u -> 'lock') = 'object' then
      update public.cards_entities set lock_reasons = o -> 'lock_reasons' where id = l.entity_id;
    end if;
    update public.cards_entities set active = (o ->> 'active')::boolean where id = l.entity_id;
    delete from public.cards_ladder6_log where entity_id = l.entity_id;
    v_done := v_done || l.entity_id;
    v_back := v_back + 1;
  end loop;

  -- the checks of the subjects this run touched; a failure rolls the whole file back
  if exists (select 1 from public.cards_catalog c join public.cards_photos p on p.id = c.photo_id
             where c.entity_id = any (v_done) and c.in_packs and (p.status not in ('auto', 'approved') or (p.storage_path is null and p.source_path is null))) then
    raise exception '143-ladder6 rollback: a card would stay in the packs on a photo that is not live or has no file, nothing changed';
  end if;
  if exists (select 1 from public.cards_catalog c where c.entity_id = any (v_done) and c.in_packs and c.photo_id is null) then
    raise exception '143-ladder6 rollback: a card would be in the packs with no photo, nothing changed';
  end if;
  if exists (select 1 from public.cards_catalog c where c.entity_id = any (v_done) and c.photo_id is not null and to_jsonb(c) ->> 'variant' is null
             group by c.entity_id, c.photo_id having count(distinct c.rarity) > 1) then
    raise exception '143-ladder6 rollback: a photo row would be on two editions, nothing changed';
  end if;
  if exists (select 1 from public.cards_catalog c join public.cards_photos p on p.id = c.photo_id
             where c.entity_id = any (v_done) and p.entity_id <> c.entity_id) then
    raise exception '143-ladder6 rollback: a card would show a photo of another subject, nothing changed';
  end if;
  if exists (select 1 from public.cards_panoramas z join public.cards_catalog c on c.card_no = z.first_card
             where z.entity_id = any (v_done) and z.photo_id is distinct from c.photo_id) then
    raise exception '143-ladder6 rollback: a panorama would not follow its cards, nothing changed';
  end if;
  if exists (select 1 from public.cards_photos p where p.entity_id = any (v_done) and p.status in ('auto', 'approved')
             group by p.entity_id, p.slot having count(*) > 1) then
    raise exception '143-ladder6 rollback: two live photos would hold one slot, nothing changed';
  end if;
  if exists (select 1 from public.cards_photos p where p.entity_id = any (v_done) and p.sha1 is not null and p.status in ('auto', 'approved')
             group by p.entity_id, p.sha1 having count(*) > 2) then
    raise exception '143-ladder6 rollback: more than two live rows would hold one photo of a subject, nothing changed';
  end if;
  if exists (select 1 from public.cards_entities e where e.id = any (v_done) and e.age_lock) then
    raise exception '143-ladder6 rollback: a subject of an age locked pocket would be touched, nothing changed';
  end if;
  if (select count(*) from public.cards_catalog) > 0
     and (select min(card_no) <> 1 or count(*) <> max(card_no) from public.cards_catalog) then
    raise exception '143-ladder6 rollback: the card numbers would not be contiguous, nothing changed';
  end if;
  if (select count(*) from public.cards_panoramas) > 0
     and (select min(pano_no) <> 1 or count(*) <> max(pano_no) from public.cards_panoramas) then
    raise exception '143-ladder6 rollback: the panorama numbers would not be contiguous, nothing changed';
  end if;

  if not exists (select 1 from public.cards_ladder6_log) then
    drop table public.cards_ladder6_log;
    if not exists (select 1 from public.cards_photos where zoom is not null) then
      alter table public.cards_photos drop constraint if exists cards_photos_zoom_check;
      alter table public.cards_photos drop column if exists zoom;
    end if;
  end if;
  raise notice '143-ladder6 rollback: % subjects given back, % left alone', v_back, v_left;
end $r143$;
