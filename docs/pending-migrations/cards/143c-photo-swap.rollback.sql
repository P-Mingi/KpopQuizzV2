-- 143c-photo-swap.rollback.sql (Bunnyverse Cards, run O1, 2026-12-13; undoes 143c-photo-swap.sql)
--
-- What:   the two airport rows of idol:yeosang-ateez go, his Holo and Gold cards stay numbered with no photo and leave the packs; Mingi's Era row takes back the recorded
--         file of 143 (unpublished: the workflow refuses it again). It NEVER brings back the photo deleted from Commons: its two rows stay refused.
-- Verify: select card_no, photo_id, in_packs from public.cards_catalog where entity_id = 'idol:yeosang-ateez' and rarity in ('R', 'UR') order by 1;   expect 142 and 1309, null, false
-- Verify: select count(*) from public.cards_photos where sha1 in ('4e327151b8c6a6487c5882c5e1dd289e91824a03', '40f20a403f861b65fbb33584f5bc992485930dbf');   expect 0
-- Refuses: between 23:50 and 00:30 UTC. A check after the writes that fails rolls the whole file back.
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $r143c$
declare
  v_utc time := (now() at time zone 'UTC')::time;
  v_y constant text := 'idol:yeosang-ateez';
  v_m constant text := 'idol:mingi-ateez';
  v_gone constant text := '4a73f9a057c72eff60432b80aebe0ab28266e97a';
  v_ids bigint[];
begin
  perform set_config('lock_timeout', '5s', true);
  if v_utc >= time '23:50' or v_utc < time '00:30' then
    raise exception '143c-photo-swap rollback: refused between 23:50 and 00:30 UTC (it is % UTC now), nothing changed', to_char(v_utc, 'HH24:MI');
  end if;
  lock table public.cards_photos, public.cards_catalog in share row exclusive mode;
  select coalesce(array_agg(p.id), '{}') into v_ids from public.cards_photos p where p.entity_id = v_y and p.sha1 = '4e327151b8c6a6487c5882c5e1dd289e91824a03';
  if cardinality(v_ids) = 0 and not exists (select 1 from public.cards_photos p where p.entity_id = v_m and p.sha1 = '40f20a403f861b65fbb33584f5bc992485930dbf') then
    raise notice '143c-photo-swap rollback: nothing to undo';
    return;
  end if;
  update public.cards_catalog set photo_id = null, in_packs = false, small_2x = false where photo_id = any (v_ids);
  delete from public.cards_photos where id = any (v_ids);
  update public.cards_catalog set in_packs = false, small_2x = false where photo_id in (select p.id from public.cards_photos p where p.entity_id = v_m and p.sha1 = '40f20a403f861b65fbb33584f5bc992485930dbf');
  update public.cards_photos
     set sha1 = '7189791b73ae80b30e929d4f67659377bb72ff2e', source_width = 2160, source_height = 3008, focal_x = 50, focal_y = 30, zoom = 114, small_2x = false, quality = 3,
         storage_path = null, file_focal_x = null, file_focal_y = null
   where entity_id = v_m and sha1 = '40f20a403f861b65fbb33584f5bc992485930dbf';

  -- the checks; a failure rolls the whole file back
  if exists (select 1 from public.cards_catalog c join public.cards_photos p on p.id = c.photo_id
             where c.entity_id in (v_y, v_m) and (p.entity_id <> c.entity_id or (c.in_packs and (p.status not in ('auto', 'approved') or (p.storage_path is null and p.source_path is null))))) then
    raise exception '143c-photo-swap rollback: a card would be in the packs on a photo that is not live, has no file or is of another subject, nothing changed';
  end if;
  if exists (select 1 from public.cards_catalog c where c.entity_id in (v_y, v_m) and c.in_packs and c.photo_id is null) then
    raise exception '143c-photo-swap rollback: a card would be in the packs with no photo, nothing changed';
  end if;
  if exists (select 1 from public.cards_catalog c where c.entity_id in (v_y, v_m) and c.photo_id is not null and to_jsonb(c) ->> 'variant' is null
             group by c.photo_id having count(distinct c.rarity) > 1) then
    raise exception '143c-photo-swap rollback: a photo row would be on two editions, nothing changed';
  end if;
  if exists (select 1 from public.cards_photos p where p.sha1 = v_gone and p.status in ('auto', 'approved')) then
    raise exception '143c-photo-swap rollback: the photo deleted from Commons would still be live, nothing changed';
  end if;
  raise notice '143c-photo-swap rollback: % rows of Yeosang removed, Mingi put back', cardinality(v_ids);
end $r143c$;
