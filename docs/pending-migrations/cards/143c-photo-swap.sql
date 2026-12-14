-- 143c-photo-swap.sql (Bunnyverse Cards, run O1, 2026-12-13; the photos of Yeosang and Mingi that Cards publish #5 refused)
--
-- What:   in ONE DO block:
--         1. idol:yeosang-ateez: the Esquire Korea photo was DELETED from Commons on 2026-11-21 as a copyright violation. Its two rows (the Holo card BV1-0142, in
--            the packs until now, and the Gold card BV1-1309, never published) become refused. Two rows of one new photo take their place: ATEEZ at Gimpo
--            International Airport, 2025-12-12, alone in the frame, CC BY 4.0, the licence read on the YouTube page of the video on 2026-12-13.
--         2. idol:mingi-ateez: the uploader replaced the October 2024 photo by the unedited image (same source, same CC BY 3.0, licence reviewed on Commons). The row
--            of the Era card BV1-0126, which has no file yet, takes the new file: sha1, size, framing.
-- Why:    a photo with no free licence must leave the game; and the publish workflow refuses a file that changed on Commons, as it must.
-- Scope:  the rules of 119 and 143 hold (no minor today or on the day of the photo, a free licence with a named author, one occasion per edition). No card is
--         renumbered or created, cards_owned is not touched (a player who owns BV1-0142 keeps the card, with the new photo), no XP, level, streak or badge.
--         Mingi's Stage card BV1-0124 keeps its published file (the earlier version of the same photo, same licence).
-- Rows:   2 photo rows refused, 2 added, 1 updated; 3 cards follow. BV1-0142 leaves the packs until the next Cards publish cuts its new file.
-- Needs:  143 applied. Apply after a backup, never between 23:50 and 00:30 UTC. Then merge the branch (lot9/photos.json lists the new photos) and run Cards publish
--         from main, with "kpopdle_commons" on "oui": Yeosang's Kpopdle face may come from the deleted photo, it moves to his next photo.
-- Verify: select count(*) from public.cards_photos where sha1 = '4a73f9a057c72eff60432b80aebe0ab28266e97a' and status in ('auto', 'approved');   expect 0
-- Verify: select slot, status, focal_x, focal_y, zoom from public.cards_photos where sha1 = '4e327151b8c6a6487c5882c5e1dd289e91824a03' order by slot;   expect 3 approved 80 30 null, 5 approved 70 25 130
-- Verify: select c.card_no, c.rarity, p.sha1 from public.cards_catalog c join public.cards_photos p on p.id = c.photo_id where c.entity_id = 'idol:yeosang-ateez' and c.rarity in ('R', 'UR') order by 1;   expect 142 R and 1309 UR, both 4e327151...
-- Verify: select c.card_no, p.sha1, p.source_width, p.source_height from public.cards_catalog c join public.cards_photos p on p.id = c.photo_id where c.entity_id = 'idol:mingi-ateez' and c.rarity = 'SR';   expect 126, 40f20a40..., 861, 1080
-- Verify: select count(*), min(card_no), max(card_no) from public.cards_catalog;   expect the same three values as before the file (1441, 1, 1441 on 2026-12-12)
-- Verify (after Cards publish): select card_no, in_packs from public.cards_catalog where card_no in (126, 142, 1309) order by 1;   expect true three times
-- Refuses: between 23:50 and 00:30 UTC; without 143; when a row is not the one described here (a message says which, nothing changed).
-- Undo:   143c-photo-swap.rollback.sql: the three cards leave the packs with no photo. It never brings back the deleted photo.
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run says "already applied" and changes nothing.

do $c143c$
declare
  v_utc time := (now() at time zone 'UTC')::time;
  v_y constant text := 'idol:yeosang-ateez';
  v_m constant text := 'idol:mingi-ateez';
  v_gone constant text := '4a73f9a057c72eff60432b80aebe0ab28266e97a';
  v_new constant text := '4e327151b8c6a6487c5882c5e1dd289e91824a03';
  v_mold constant text := '7189791b73ae80b30e929d4f67659377bb72ff2e';
  v_mnew constant text := '40f20a403f861b65fbb33584f5bc992485930dbf';
  v_note constant text := 'File 143c (2026-12-13): replaces the Esquire Korea photo, deleted from Commons as a copyright violation; licence read on the YouTube page';
  v_r bigint;
  v_ur bigint;
  v_nr bigint;
  v_nur bigint;
  v_row bigint;
  v_n integer;
begin
  perform set_config('lock_timeout', '5s', true);
  if v_utc >= time '23:50' or v_utc < time '00:30' then
    raise exception '143c-photo-swap: refused between 23:50 and 00:30 UTC (it is % UTC now), nothing changed', to_char(v_utc, 'HH24:MI');
  end if;
  if to_regclass('public.cards_ladder6_log') is null then
    raise exception '143c-photo-swap: 143-ladder6.sql is not applied, nothing changed';
  end if;
  if (select count(*) from public.cards_ladder6_log l where l.entity_id in (v_y, v_m)) <> 2 then
    raise exception '143c-photo-swap: 143-ladder6.sql left Yeosang or Mingi alone, nothing changed';
  end if;
  lock table public.cards_photos, public.cards_catalog in share row exclusive mode;

  if exists (select 1 from public.cards_photos p where p.sha1 = v_new) and exists (select 1 from public.cards_photos p where p.entity_id = v_m and p.sha1 = v_mnew) then
    raise notice '143c-photo-swap: already applied, nothing changed';
    return;
  end if;
  if exists (select 1 from public.cards_photos p where p.sha1 in (v_new, v_mnew)) then
    raise exception '143c-photo-swap: one of the two new files is already in cards_photos, nothing changed';
  end if;
  if exists (select 1 from public.cards_entities e where e.id in (v_y, v_m) and e.age_lock) then
    raise exception '143c-photo-swap: one of the two subjects is age locked, nothing changed';
  end if;

  -- 1. Yeosang. The two cards on the deleted photo, by their edition: Holo (R) and Gold (UR)
  select c.photo_id into v_r from public.cards_catalog c join public.cards_photos p on p.id = c.photo_id
   where c.entity_id = v_y and c.rarity = 'R' and to_jsonb(c) ->> 'variant' is null and p.sha1 = v_gone;
  select c.photo_id into v_ur from public.cards_catalog c join public.cards_photos p on p.id = c.photo_id
   where c.entity_id = v_y and c.rarity = 'UR' and to_jsonb(c) ->> 'variant' is null and p.sha1 = v_gone;
  if v_r is null or v_ur is null or v_r = v_ur then
    raise exception '143c-photo-swap: the Holo and Gold cards of Yeosang are not on the two rows of the deleted photo, nothing changed';
  end if;
  if exists (select 1 from public.cards_photos p where p.sha1 = v_gone and p.id not in (v_r, v_ur)) then
    raise exception '143c-photo-swap: a third row holds the deleted photo, nothing changed';
  end if;
  update public.cards_photos set status = 'rejected', review_note = 'File 143c (2026-12-13): deleted from Commons on 2026-11-21 as a copyright violation. Never use it again' where id in (v_r, v_ur);
  if exists (select 1 from public.cards_photos p where p.entity_id = v_y and p.slot in (3, 5) and p.status in ('auto', 'approved')) then
    raise exception '143c-photo-swap: slot 3 or 5 of Yeosang is held by another live photo, nothing changed';
  end if;
  insert into public.cards_photos (entity_id, slot, source, source_page, file_url, author, author_url, licence, licence_url, share_alike, checked_at, event_name, event_date,
                                   event_date_precision, event_precision, focal_x, focal_y, source_path, source_width, source_height, small_2x, status, review_note, sha1, quality,
                                   stage, news_only, parts, zoom)
  values (v_y, 3, 'commons', 'https://commons.wikimedia.org/wiki/File:2025-12-12_ATEEZ_at_Gimpo_International_Airport_05_(cropped).jpg', 'https://upload.wikimedia.org/wikipedia/commons/c/ca/2025-12-12_ATEEZ_at_Gimpo_International_Airport_05_%28cropped%29.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=original',
          '티비텐 TV10', null, 'CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0', false, date '2026-12-13', 'ATEEZ at Gimpo International Airport', date '2025-12-12',
          'day', 'day', 80, 30, null, 1839, 2160, false, 'approved', v_note, v_new, 3, false, false, null, null)
  returning id into v_nr;
  insert into public.cards_photos (entity_id, slot, source, source_page, file_url, author, author_url, licence, licence_url, share_alike, checked_at, event_name, event_date,
                                   event_date_precision, event_precision, focal_x, focal_y, source_path, source_width, source_height, small_2x, status, review_note, sha1, quality,
                                   stage, news_only, parts, zoom)
  select p.entity_id, 5, p.source, p.source_page, p.file_url, p.author, p.author_url, p.licence, p.licence_url, p.share_alike, p.checked_at, p.event_name, p.event_date,
         p.event_date_precision, p.event_precision, 70, 25, null, p.source_width, p.source_height, false, 'approved',
         v_note || '. A second framing of the same photo, the owner yes of 2026-12-10', p.sha1, p.quality, p.stage, p.news_only, null, 130
    from public.cards_photos p where p.id = v_nr
  returning id into v_nur;
  -- every card on the old rows follows, a card of another type included; none is in the packs before its file is cut
  update public.cards_catalog set photo_id = v_nr, small_2x = false, in_packs = false where entity_id = v_y and photo_id = v_r;
  update public.cards_catalog set photo_id = v_nur, small_2x = false, in_packs = false where entity_id = v_y and photo_id = v_ur;

  -- 2. Mingi. The row of his Era card (SR), which has no file yet, takes the new version of the same Commons file
  select c.photo_id into v_row from public.cards_catalog c join public.cards_photos p on p.id = c.photo_id
   where c.entity_id = v_m and c.rarity = 'SR' and to_jsonb(c) ->> 'variant' is null and p.sha1 = v_mold and p.storage_path is null and p.status = 'approved';
  if v_row is null then
    raise exception '143c-photo-swap: the Era card of Mingi is not on the unpublished row of his October 2024 photo, nothing changed';
  end if;
  -- the window of a person: 5.5:8.5 over the height, then the zoom: 861 x 1080 gives 698, then 612 pixels (under 640: no 2x file)
  update public.cards_photos
     set sha1 = v_mnew, source_width = 861, source_height = 1080, focal_x = 44, focal_y = 20, zoom = 114, small_2x = true, quality = 2, checked_at = date '2026-12-13',
         review_note = 'File 143c (2026-12-13): the unedited image put on Commons on 2026-12-06, same source and licence; a second framing of the photo of the Stage card, the owner yes of 2026-12-10'
   where id = v_row;
  update public.cards_catalog set small_2x = true where photo_id = v_row;

  -- the checks; a failure rolls the whole file back
  if exists (select 1 from public.cards_catalog c join public.cards_photos p on p.id = c.photo_id
             where c.entity_id in (v_y, v_m) and (p.entity_id <> c.entity_id or (c.in_packs and (p.status not in ('auto', 'approved') or (p.storage_path is null and p.source_path is null))))) then
    raise exception '143c-photo-swap: a card would be in the packs on a photo that is not live, has no file or is of another subject, nothing changed';
  end if;
  if exists (select 1 from public.cards_catalog c where c.entity_id in (v_y, v_m) and c.in_packs and c.photo_id is null) then
    raise exception '143c-photo-swap: a card would be in the packs with no photo, nothing changed';
  end if;
  if exists (select 1 from public.cards_catalog c where c.entity_id in (v_y, v_m) and c.photo_id is not null and to_jsonb(c) ->> 'variant' is null
             group by c.photo_id having count(distinct c.rarity) > 1) then
    raise exception '143c-photo-swap: a photo row would be on two editions, nothing changed';
  end if;
  if exists (select 1 from public.cards_photos p where p.sha1 = v_gone and p.status in ('auto', 'approved')) then
    raise exception '143c-photo-swap: the photo deleted from Commons would still be live, nothing changed';
  end if;
  select count(*) into v_n from public.cards_catalog c where c.photo_id in (v_nr, v_nur, v_row);
  if v_n < 3 then
    raise exception '143c-photo-swap: % cards follow instead of 3 or more, nothing changed', v_n;
  end if;
  raise notice '143c-photo-swap: Yeosang rows % and % refused, % and % added; Mingi row % updated; % cards wait for Cards publish', v_r, v_ur, v_nr, v_nur, v_row, v_n;
end $c143c$;
