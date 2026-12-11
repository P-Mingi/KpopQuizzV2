-- 142-photo-data-1.rollback.sql (Bunnyverse Cards, lot PHOTO-DATA-1 of run O1, 2026-12-09; undoes 142-photo-data-1.sql)
--
-- What:   in ONE DO block, for every row of cards_photodata1_log whose photo, card or subject is still what 142 wrote: gives it back its values
--         before 142 (a photo: status, review_note, storage_path, file_focal_x, file_focal_y; a card: photo_id, in_packs, small_2x; a subject:
--         lock_reasons), then deletes its log row. A row changed since 142 is left alone with a notice and keeps its log row; the table is dropped
--         once it is empty. The files of the bucket are not touched (142 touched none).
-- Order:  the photos first, then the cards, then the subject. Photo 321 is live again before BV1-0518 points at it, so the trigger
--         cards_photos_ready never takes a card out of the packs that this file puts back.
-- Verify: select to_regclass('public.cards_photodata1_log');   expect null (or the table, holding only the rows changed since 142)
-- Verify: select card_no, photo_id, in_packs from public.cards_catalog where card_no between 518 and 523 order by card_no;   expect 518 321 t, 519 319 t, 520 1376 t, 521 320 t, 522 322 t, 523 318 t
-- Verify: select count(*) from (select storage_path from public.cards_photos where storage_path is not null group by storage_path having count(*) > 1) x;   expect 117 (the stems shared before 142)
-- Refuses: between 23:50 and 00:30 UTC. A check after the writes that fails (a card in the packs with no photo or on a photo that is not live)
--          rolls the whole rollback back: then undo by hand what changed since 142 and run it again.
-- o1-transaction: single, ONE DO block. A second run changes nothing.

do $c142r$
declare
  v_utc time := (now() at time zone 'UTC')::time;
  l record;
  v_cur jsonb;
  v_done integer := 0;
  v_left integer := 0;
begin
  perform set_config('lock_timeout', '5s', true);
  if v_utc >= time '23:50' or v_utc < time '00:30' then
    raise exception '142-photo-data-1 rollback: refused between 23:50 and 00:30 UTC (it is % UTC now), nothing changed', to_char(v_utc, 'HH24:MI');
  end if;
  if to_regclass('public.cards_photodata1_log') is null then
    raise notice '142-photo-data-1 rollback: nothing to undo (no cards_photodata1_log)';
    return;
  end if;

  for l in select * from public.cards_photodata1_log
            order by case kind when 'photo' then 1 when 'card' then 2 else 3 end, ref loop
    if l.kind = 'photo' then
      select jsonb_build_object('status', ph.status, 'review_note', ph.review_note, 'storage_path', ph.storage_path,
               'file_focal_x', ph.file_focal_x, 'file_focal_y', ph.file_focal_y) into v_cur
        from public.cards_photos ph where ph.id = l.ref::bigint;
    elsif l.kind = 'card' then
      select jsonb_build_object('photo_id', k.photo_id, 'in_packs', k.in_packs, 'small_2x', k.small_2x) into v_cur
        from public.cards_catalog k where k.card_no = l.ref::integer;
    else
      select jsonb_build_object('lock_reasons', e.lock_reasons) into v_cur from public.cards_entities e where e.id = l.ref;
    end if;
    if v_cur is null or l.new is null or v_cur is distinct from l.new then
      v_left := v_left + 1;
      raise notice '142-photo-data-1 rollback: % % left alone: changed since 142', l.kind, l.ref;
      continue;
    end if;
    if l.kind = 'photo' then
      update public.cards_photos set status = l.old ->> 'status', review_note = l.old ->> 'review_note', storage_path = l.old ->> 'storage_path',
             file_focal_x = (l.old ->> 'file_focal_x')::integer, file_focal_y = (l.old ->> 'file_focal_y')::integer
       where id = l.ref::bigint;
    elsif l.kind = 'card' then
      update public.cards_catalog set photo_id = (l.old ->> 'photo_id')::bigint, in_packs = (l.old ->> 'in_packs')::boolean,
             small_2x = (l.old ->> 'small_2x')::boolean
       where card_no = l.ref::integer;
    else
      update public.cards_entities set lock_reasons = l.old -> 'lock_reasons' where id = l.ref;
    end if;
    delete from public.cards_photodata1_log where kind = l.kind and ref = l.ref;
    v_done := v_done + 1;
  end loop;

  if exists (select 1 from public.cards_catalog c left join public.cards_photos ph on ph.id = c.photo_id
              where c.in_packs and (ph.id is null or ph.status not in ('auto', 'approved'))) then
    raise exception '142-photo-data-1 rollback: a card would be in the packs with no photo or on a photo that is not live (nothing is changed)';
  end if;

  if v_left = 0 then
    drop table public.cards_photodata1_log;
    raise notice '142-photo-data-1 rollback: % rows given back; cards_photodata1_log dropped', v_done;
  else
    raise notice '142-photo-data-1 rollback: % rows given back; % left alone (changed since 142), kept in public.cards_photodata1_log', v_done, v_left;
  end if;
end $c142r$;
