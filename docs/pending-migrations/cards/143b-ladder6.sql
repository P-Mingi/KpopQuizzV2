-- 143b-ladder6.sql (Bunnyverse Cards, lot CARDS-LADDER-6 of run O1, 2026-12-12; the two subjects 143 left alone: Seungkwan and The8)
--
-- What:   in ONE DO block, the units of 143-ladder6.sql for idol:seungkwan-seventeen (Gold, Full Art) and idol:the8-seventeen (Era, Gold, Full Art), word for
--         word but for the status of one photo of each subject: 1020 and 1165 are expected rejected, no longer pending. 5 photo rows (1 new Commons photo,
--         4 second framings of a photo the subject already has), 5 new cards numbered AT APPLY TIME (max + 1), the lock reasons of both subjects emptied.
-- Why:    143 was planned on the export of 2026-12-10, before 142. 142 refused 1020 and 1165 (two duo photos with no card and no file), so the rows of both
--         subjects had changed and 143 left them alone ("changed since the export"). The plan does not use these two photos: nothing else differs.
-- Scope:  the rules of 119 and of 143 hold (no minor, a free Commons licence with a named author, one occasion per edition, never a new photo of the day of
--         a live photo; a second framing is the same photo, owner yes of 2026-12-10). No card is renumbered, cards_owned is not touched, no XP, level, streak or badge.
-- Rows:   2 subjects, 5 photo rows (2 with a zoom), 5 new cards. After the file on the state of 2026-12-12: 1441 numbered cards.
-- Needs:  142 and 143 applied. Apply after a backup, never between 23:50 and 00:30 UTC. Then run the publish workflow (Cards publish): lot9/photos.json already
--         lists these 5 photos, it cuts them and their cards enter the packs.
-- Verify: select count(*) from public.cards_ladder6_log;   expect 111 (109 of 143 and these 2)
-- Verify: select count(*), min(card_no), max(card_no) from public.cards_catalog;   expect 1441, 1, 1441
-- Verify: select entity_id, string_agg(rarity, ' ' order by card_no) from public.cards_catalog where card_no > 1436 group by 1 order by 1;   expect idol:seungkwan-seventeen UR L, idol:the8-seventeen SR UR L
-- Verify: select id, lock_reasons from public.cards_entities where id in ('idol:seungkwan-seventeen', 'idol:the8-seventeen') order by id;   expect {} twice
-- Verify: select id, status from public.cards_photos where id in (1020, 1165) order by id;   expect rejected twice (not touched)
-- Verify: select count(*) from (select entity_id, sha1 from public.cards_photos where status in ('auto', 'approved') and sha1 is not null group by 1, 2 having count(*) > 2) x;   expect 0
-- Verify: select count(*) from public.cards_catalog c join public.cards_photos p on p.id = c.photo_id where c.in_packs and p.status not in ('auto', 'approved');   expect 0
-- Verify: select count(*) from public.cards_catalog c join public.cards_photos p on p.id = c.photo_id where p.entity_id <> c.entity_id;   expect 0
-- Verify (after Cards publish): select count(*) from public.cards_catalog where card_no > 1436 and in_packs;   expect 5
-- Refuses: as 143: between 23:50 and 00:30 UTC, without 142, and it leaves a subject alone with a notice when one of its rows changed again. The checks of 143
--          run after the writes; one that fails rolls the whole file back.
-- Undo:   143b-ladder6.rollback.sql (these two subjects only). 143-ladder6.rollback.sql, run later, also gives these two back: same log table.
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run says "already applied" and changes nothing.

do $c143b$
declare
  v_utc time := (now() at time zone 'UTC')::time;
  v_data constant jsonb := $l6${"checked_on":"2026-12-12","export":"the units of 143-ladder6.sql, with photos 1020 and 1165 refused by 142","units":[{"entity":"idol:seungkwan-seventeen","photos":[{"id":1015,"status":"auto","slot":1,"fx":50,"fy":30},{"id":1016,"status":"auto","slot":2,"fx":50,"fy":30},{"id":1017,"status":"auto","slot":3,"fx":50,"fy":30},{"id":1018,"status":"pending","slot":4,"fx":50,"fy":30},{"id":1019,"status":"auto","slot":5,"fx":50,"fy":30},{"id":1020,"status":"rejected","slot":6,"fx":50,"fy":30}],"cards":[{"no":998,"rarity":"C","part":0,"photo":1019,"in_packs":true},{"no":999,"rarity":"U","part":0,"photo":1015,"in_packs":true},{"no":1000,"rarity":"R","part":0,"photo":1016,"in_packs":true},{"no":1001,"rarity":"SR","part":0,"photo":1017,"in_packs":true}],"panos":[],"lock":{"old":{"L":"photo","UR":"photo"},"new":{}},"activate":false,"approve":[],"add":[{"key":"seungkwan-seventeen-n1","slot":4,"page":"https://commons.wikimedia.org/wiki/File:Seungkwan_Follow_240330.jpg","url":"https://upload.wikimedia.org/wikipedia/commons/5/51/Seungkwan_Follow_240330.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=original","sha1":"71a2d5109cfcd54ffbfe8fddccbb1f484958e380","author":"Seventeen","author_url":null,"licence":"CC BY 3.0","licence_url":"https://creativecommons.org/licenses/by/3.0","share_alike":false,"date":"2024-04-15","event":"Seungkwan Follow 240330","stage":true,"quality":3,"fx":50,"fy":30,"zoom":null,"width":589,"height":828,"parts":null,"twin":false,"note":"Ladder 6 (143): eye review 2026-12-11, look 3"},{"key":"seungkwan-seventeen-t1","slot":6,"page":"https://commons.wikimedia.org/wiki/File:Glasto24_28_300624_(99_of_545)_(53838092830).jpg","url":"https://upload.wikimedia.org/wikipedia/commons/9/91/Glasto24_28_300624_%2899_of_545%29_%2853838092830%29.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=original","sha1":"7e0f8324b53700aa7e00d55b214f22ba05218a70","author":"Raph_PH","author_url":"https://www.flickr.com/people/69880995@N04","licence":"CC BY 2.0","licence_url":"https://creativecommons.org/licenses/by/2.0","share_alike":false,"date":"2024-06-28","event":"Seventeen - Glastonbury Festival 2024","stage":true,"quality":4,"fx":43,"fy":30,"zoom":null,"width":6000,"height":3393,"parts":null,"twin":true,"note":"Ladder 6 (143): a second framing of the same photo (centre shift or zoom), the owner yes of 2026-12-10"}],"editions":[{"rarity":"UR","photo":"seungkwan-seventeen-n1"},{"rarity":"L","photo":"seungkwan-seventeen-t1"}],"final":["C","U","R","SR","UR","L"]},{"entity":"idol:the8-seventeen","photos":[{"id":1160,"status":"rejected","slot":1,"fx":50,"fy":30},{"id":1161,"status":"auto","slot":2,"fx":50,"fy":30},{"id":1162,"status":"auto","slot":3,"fx":50,"fy":30},{"id":1163,"status":"pending","slot":4,"fx":50,"fy":30},{"id":1164,"status":"pending","slot":5,"fx":50,"fy":30},{"id":1165,"status":"rejected","slot":6,"fx":50,"fy":30},{"id":1465,"status":"approved","slot":1,"fx":50,"fy":30}],"cards":[{"no":1002,"rarity":"C","part":0,"photo":1162,"in_packs":true},{"no":1003,"rarity":"U","part":0,"photo":1465,"in_packs":true},{"no":1004,"rarity":"R","part":0,"photo":1161,"in_packs":true}],"panos":[],"lock":{"old":{"L":"photo","SR":"photo","UR":"photo"},"new":{}},"activate":false,"approve":[],"add":[{"key":"the8-seventeen-t1","slot":4,"page":"https://commons.wikimedia.org/wiki/File:THE_8_210925.png","url":"https://upload.wikimedia.org/wikipedia/commons/7/7c/THE_8_210925.png?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=original","sha1":"955d93ff516d0212aa2cc085be4bdd0887c08895","author":"SEVENTEEN","author_url":null,"licence":"CC BY 3.0","licence_url":"https://creativecommons.org/licenses/by/3.0","share_alike":false,"date":"2021-09-25","event":"Weverse ShinhanCard X SEVENTEEN Photo Shoot BEHIND","stage":false,"quality":2,"fx":28,"fy":30,"zoom":null,"width":1078,"height":1078,"parts":null,"twin":true,"note":"Ladder 6 (143): a second framing of the same photo (centre shift or zoom), the owner yes of 2026-12-10"},{"key":"the8-seventeen-t2","slot":5,"page":"https://commons.wikimedia.org/wiki/File:170604_The8.png","url":"https://upload.wikimedia.org/wikipedia/commons/7/7d/170604_The8.png?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=original","sha1":"515bba3025b18679fab698f65d4694cec1d6dd00","author":"AFFECTION","author_url":"http://affection1004.tistory.com/","licence":"CC BY 4.0","licence_url":"https://creativecommons.org/licenses/by/4.0","share_alike":false,"date":"2017-06-04","event":"170604 Gwanghwamun fan signing","stage":false,"quality":2,"fx":50,"fy":30,"zoom":114,"width":866,"height":1299,"parts":null,"twin":true,"note":"Ladder 6 (143): a second framing of the same photo (centre shift or zoom), the owner yes of 2026-12-10"},{"key":"the8-seventeen-t3","slot":6,"page":"https://commons.wikimedia.org/wiki/File:The8_-_2016_Gaon_Chart_K-pop_Awards_red_carpet.jpg","url":"https://upload.wikimedia.org/wikipedia/commons/4/4c/The8_-_2016_Gaon_Chart_K-pop_Awards_red_carpet.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=original","sha1":"d3c901b13e612a171dde7d04b33c1758408ecbad","author":"SHAQ Photo","author_url":"http://shaq32.tistory.com/","licence":"CC BY 4.0","licence_url":"https://creativecommons.org/licenses/by/4.0","share_alike":false,"date":"2016-02-17","event":"The8 on the red carpet of the Gaon Chart K-pop Awards, on February 17, 2016.","stage":false,"quality":3,"fx":50,"fy":30,"zoom":114,"width":1314,"height":1995,"parts":null,"twin":true,"note":"Ladder 6 (143): a second framing of the same photo (centre shift or zoom), the owner yes of 2026-12-10"}],"editions":[{"rarity":"SR","photo":"the8-seventeen-t1"},{"rarity":"UR","photo":"the8-seventeen-t2"},{"rarity":"L","photo":"the8-seventeen-t3"}],"final":["C","U","R","SR","UR","L"]}]}$l6$;
  u jsonb;
  x jsonb;
  e jsonb;
  rp record;
  v_entity text;
  v_kind text;
  v_why text;
  v_id bigint;
  v_ids jsonb;
  v_old jsonb;
  v_status text;
  v_np integer;
  v_cw integer;
  v_small boolean;
  v_in boolean;
  v_no integer;
  v_first integer;
  v_pano integer;
  v_rarity text;
  v_part integer;
  v_old_photo bigint;
  v_created integer[];
  v_createdp integer[];
  v_kept jsonb;
  v_has_variant boolean;
  v_done text[] := '{}';
  v_applied integer := 0;
  v_already integer := 0;
  v_left integer := 0;
  v_added integer := 0;
  v_zoomed integer := 0;
  v_approved integer := 0;
  v_cards integer := 0;
  v_new_cards integer := 0;
  v_panos integer := 0;
  v_locks integer := 0;
  v_active integer := 0;
begin
  perform set_config('lock_timeout', '5s', true);
  if v_utc >= time '23:50' or v_utc < time '00:30' then
    raise exception '143b-ladder6: refused between 23:50 and 00:30 UTC (it is % UTC now), nothing changed', to_char(v_utc, 'HH24:MI');
  end if;
  if to_regclass('public.cards_photos') is null or to_regclass('public.cards_catalog') is null or to_regclass('public.cards_entities') is null
     or to_regclass('public.cards_panoramas') is null
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'cards_photos' and column_name = 'parts')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'cards_entities' and column_name = 'age_lock') then
    raise exception '143b-ladder6: the cards tables of 001 to 118 are missing (cards_panoramas, cards_photos.parts, cards_entities.age_lock), nothing changed';
  end if;
  if to_regclass('public.cards_photodata1_log') is null then
    raise exception '143b-ladder6: 142-photo-data-1.sql is not applied (no cards_photodata1_log): apply 142 first, nothing changed';
  end if;
  v_has_variant := exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'cards_catalog' and column_name = 'variant');

  -- the zoom of a fallback framing: additive, null is today's widest window
  alter table public.cards_photos add column if not exists zoom smallint;
  if not exists (select 1 from pg_constraint where conrelid = 'public.cards_photos'::regclass and conname = 'cards_photos_zoom_check') then
    alter table public.cards_photos add constraint cards_photos_zoom_check check (zoom is null or zoom between 101 and 250);
  end if;
  create table if not exists public.cards_ladder6_log (
    entity_id text constraint cards_ladder6_log_pkey primary key,
    applied_at timestamptz not null default now(),
    old jsonb not null,
    new jsonb not null
  );
  alter table public.cards_ladder6_log enable row level security;
  revoke all on table public.cards_ladder6_log from public, anon, authenticated;
  grant all on table public.cards_ladder6_log to service_role;
  -- nothing else writes these tables while the file reads and writes them (a publish PATCH, an append, the admin)
  lock table public.cards_photos, public.cards_catalog, public.cards_panoramas, public.cards_entities in share row exclusive mode;

  for u in select t.value from jsonb_array_elements(v_data -> 'units') as t(value) loop
    v_entity := u ->> 'entity';
    if exists (select 1 from public.cards_ladder6_log l where l.entity_id = v_entity) then
      v_already := v_already + 1;
      continue;
    end if;
    v_why := null;
    if not exists (select 1 from public.cards_entities e where e.id = v_entity) then
      v_why := 'the subject (it is not in cards_entities)';
    elsif exists (select 1 from public.cards_entities e where e.id = v_entity and e.age_lock) then
      v_why := 'the age lock (the pocket is locked)';
    end if;
    -- every row of the subject must still be the one the export showed
    if v_why is null and (select count(*) from public.cards_photos ph where ph.entity_id = v_entity) <> jsonb_array_length(u -> 'photos') then
      v_why := 'its photos (one more or one less)';
    end if;
    if v_why is null then
      for x in select t.value from jsonb_array_elements(u -> 'photos') as t(value) loop
        if not exists (select 1 from public.cards_photos ph where ph.id = (x ->> 'id')::bigint and ph.entity_id = v_entity and ph.status = x ->> 'status'
                         and ph.slot = (x ->> 'slot')::integer and ph.focal_x = (x ->> 'fx')::integer and ph.focal_y = (x ->> 'fy')::integer) then
          v_why := 'photo ' || (x ->> 'id');
          exit;
        end if;
      end loop;
    end if;
    if v_why is null and (select count(*) from public.cards_catalog k where k.entity_id = v_entity and to_jsonb(k) ->> 'variant' is null) <> jsonb_array_length(u -> 'cards') then
      v_why := 'its cards (one more or one less)';
    end if;
    if v_why is null then
      for x in select t.value from jsonb_array_elements(u -> 'cards') as t(value) loop
        if not exists (select 1 from public.cards_catalog k where k.card_no = (x ->> 'no')::integer and k.entity_id = v_entity and k.rarity = x ->> 'rarity'
                         and k.part = (x ->> 'part')::integer and k.photo_id is not distinct from (x ->> 'photo')::bigint and k.in_packs = (x ->> 'in_packs')::boolean
                         and to_jsonb(k) ->> 'variant' is null) then
          v_why := 'card BV1-' || lpad(x ->> 'no', 4, '0');
          exit;
        end if;
      end loop;
    end if;
    if v_why is null and (select count(*) from public.cards_panoramas z where z.entity_id = v_entity) <> jsonb_array_length(u -> 'panos') then
      v_why := 'its panoramas (one more or one less)';
    end if;
    if v_why is null then
      for x in select t.value from jsonb_array_elements(u -> 'panos') as t(value) loop
        if not exists (select 1 from public.cards_panoramas z where z.pano_no = (x ->> 'no')::integer and z.entity_id = v_entity
                         and z.photo_id is not distinct from (x ->> 'photo')::bigint) then
          v_why := 'panorama P-' || lpad(x ->> 'no', 4, '0');
          exit;
        end if;
      end loop;
    end if;
    if v_why is null and jsonb_typeof(u -> 'lock') = 'object'
       and not exists (select 1 from public.cards_entities e where e.id = v_entity and e.lock_reasons = u #> '{lock,old}') then
      v_why := 'the lock reasons';
    end if;
    if v_why is null and (u ->> 'activate')::boolean and exists (select 1 from public.cards_entities e where e.id = v_entity and e.active) then
      v_why := 'its active flag (it is already active)';
    end if;
    if v_why is null then
      for x in select t.value from jsonb_array_elements(u -> 'approve') as t(value) loop
        if not exists (select 1 from public.cards_photos ph where ph.id = (x ->> 'id')::bigint and ph.entity_id = v_entity and ph.status = 'pending') then
          v_why := 'photo ' || (x ->> 'id') || ' (no longer pending)';
          exit;
        end if;
      end loop;
    end if;
    if v_why is null then
      for x in select t.value from jsonb_array_elements(u -> 'add') as t(value) loop
        if (x ->> 'twin')::boolean then
          -- a fallback row: its photo must already be the subject's, held by exactly one row
          if (select count(*) from public.cards_photos ph where ph.entity_id = v_entity and ph.sha1 = x ->> 'sha1') <> 1 then
            v_why := 'the photo of the fallback row ' || (x ->> 'key') || ' (not held by exactly one row)';
            exit;
          end if;
        elsif exists (select 1 from public.cards_photos ph where ph.source_page = x ->> 'page' or ph.sha1 = x ->> 'sha1') then
          v_why := 'the new photo ' || (x ->> 'page') || ' is already in cards_photos';
          exit;
        end if;
        if exists (select 1 from public.cards_photos ph where ph.entity_id = v_entity and ph.slot = (x ->> 'slot')::integer and ph.status in ('auto', 'approved')) then
          v_why := 'slot ' || (x ->> 'slot') || ' is held by a live photo';
          exit;
        end if;
      end loop;
    end if;
    if v_why is not null then
      v_left := v_left + 1;
      raise notice '143b-ladder6: % left alone: % changed since the export', v_entity, v_why;
      continue;
    end if;

    -- the rows before
    v_old := jsonb_build_object(
      'photos', (select coalesce(jsonb_agg(jsonb_build_object('id', ph.id, 'status', ph.status, 'review_note', ph.review_note, 'storage_path', ph.storage_path,
                   'file_focal_x', ph.file_focal_x, 'file_focal_y', ph.file_focal_y, 'file_parts', ph.file_parts, 'file_pano', ph.file_pano) order by ph.id), '[]'::jsonb)
                 from public.cards_photos ph where ph.id in (select (y.value ->> 'id')::bigint from jsonb_array_elements(u -> 'approve') as y(value))),
      'cards', (select coalesce(jsonb_agg(jsonb_build_object('no', k.card_no, 'photo_id', k.photo_id, 'in_packs', k.in_packs, 'small_2x', k.small_2x) order by k.card_no), '[]'::jsonb)
                from public.cards_catalog k where k.entity_id = v_entity and to_jsonb(k) ->> 'variant' is null),
      'panos', (select coalesce(jsonb_agg(jsonb_build_object('no', z.pano_no, 'photo_id', z.photo_id) order by z.pano_no), '[]'::jsonb)
                from public.cards_panoramas z where z.entity_id = v_entity),
      'lock_reasons', (select e.lock_reasons from public.cards_entities e where e.id = v_entity),
      'active', (select e.active from public.cards_entities e where e.id = v_entity));
    select e2.kind into v_kind from public.cards_entities e2 where e2.id = v_entity;
    v_created := '{}';
    v_createdp := '{}';
    v_kept := '[]'::jsonb;

    -- 1. the new photos (approved, no file yet: the publish workflow cuts them); a fallback row is a second row of a photo of the subject
    v_ids := '{}'::jsonb;
    for x in select t.value from jsonb_array_elements(u -> 'add') as t(value) loop
      v_np := case when v_kind = 'group' then (x ->> 'parts')::integer else 1 end;
      v_cw := floor(least((x ->> 'width')::numeric, (x ->> 'height')::numeric * v_np * 5.5 / 8.5))::integer;
      if v_kind <> 'group' and (x ->> 'zoom') is not null then v_cw := floor(v_cw * 100.0 / (x ->> 'zoom')::integer)::integer; end if;
      insert into public.cards_photos (entity_id, slot, source, source_page, file_url, author, author_url, licence, licence_url, share_alike,
                                       checked_at, event_name, event_date, event_date_precision, event_precision, focal_x, focal_y, source_path,
                                       source_width, source_height, small_2x, status, review_note, sha1, quality, stage, news_only, parts, zoom)
      values (v_entity, (x ->> 'slot')::integer, 'commons', x ->> 'page', x ->> 'url', x ->> 'author', x ->> 'author_url', x ->> 'licence',
              x ->> 'licence_url', (x ->> 'share_alike')::boolean, (v_data ->> 'checked_on')::date, x ->> 'event', (x ->> 'date')::date, 'day', 'day',
              (x ->> 'fx')::integer, (x ->> 'fy')::integer, null, (x ->> 'width')::integer, (x ->> 'height')::integer, v_cw / v_np < 640,
              'approved', x ->> 'note', x ->> 'sha1', (x ->> 'quality')::smallint, (x ->> 'stage')::boolean, false,
              case when v_kind = 'group' then (x ->> 'parts')::smallint else null end, (x ->> 'zoom')::smallint)
      returning id into v_id;
      v_ids := v_ids || jsonb_build_object(x ->> 'key', v_id);
      v_added := v_added + 1;
      if (x ->> 'zoom') is not null then v_zoomed := v_zoomed + 1; end if;
    end loop;
    -- 2. the pending photos the lot accepts (the workflow cuts them too)
    for x in select t.value from jsonb_array_elements(u -> 'approve') as t(value) loop
      update public.cards_photos set status = 'approved', review_note = x ->> 'note' where id = (x ->> 'id')::bigint;
      v_approved := v_approved + 1;
    end loop;

    -- 3. the editions, C U R SR UR L: a numbered card keeps its number, any other is numbered now (max + 1)
    for e in select t.value from jsonb_array_elements(u -> 'editions') as t(value) loop
      v_rarity := e ->> 'rarity';
      v_id := case when jsonb_typeof(e -> 'photo') = 'string' then (v_ids ->> (e ->> 'photo'))::bigint else (e ->> 'photo')::bigint end;
      select ph.status, ph.parts, ph.source_width, ph.source_height, ph.zoom, ph.storage_path, ph.source_path into rp from public.cards_photos ph where ph.id = v_id;
      v_np := case when v_kind = 'group' then (e ->> 'parts')::integer else 1 end;
      v_cw := floor(least(rp.source_width::numeric, rp.source_height::numeric * (case when v_kind = 'group' then v_np * 5.5 else 5.5 end) / 8.5))::integer;
      if v_kind <> 'group' and rp.zoom is not null then v_cw := floor(v_cw * 100.0 / rp.zoom)::integer; end if;
      v_in := rp.status in ('auto', 'approved') and (rp.storage_path is not null or rp.source_path is not null);
      v_first := null;
      for v_part in select g from generate_series(case when v_kind = 'group' then 1 else 0 end, case when v_kind = 'group' then v_np else 0 end) as g loop
        v_small := case when v_kind = 'group' then (v_cw * v_part / v_np - v_cw * (v_part - 1) / v_np) < 640 else v_cw < 640 end;
        select k.card_no, k.photo_id into v_no, v_old_photo from public.cards_catalog k
         where k.entity_id = v_entity and k.rarity = v_rarity and k.part = v_part and to_jsonb(k) ->> 'variant' is null;
        if found then
          update public.cards_catalog set photo_id = v_id, small_2x = v_small, in_packs = v_in where card_no = v_no;
          v_kept := v_kept || to_jsonb(v_no);
          -- a card of another type that shows the photo of this standard card follows it (141)
          if v_has_variant and v_rarity = 'C' then
            execute 'update public.cards_catalog set photo_id = $1, small_2x = $2 where entity_id = $3 and variant is not null and photo_id is not distinct from $4'
              using v_id, v_small, v_entity, v_old_photo;
          end if;
        else
          v_no := (select coalesce(max(card_no), 0) + 1 from public.cards_catalog);
          insert into public.cards_catalog (card_no, num, entity_id, rarity, edition, photo_id, in_packs, part, small_2x)
          values (v_no, 'BV1-' || lpad(v_no::text, 4, '0'), v_entity, v_rarity, case v_rarity when 'C' then 'std' when 'U' then 'stage' when 'R' then 'holo' when 'SR' then 'era' when 'UR' then 'gold' else 'full' end, v_id, v_in, v_part, v_small);
          v_created := v_created || v_no;
          v_new_cards := v_new_cards + 1;
        end if;
        if v_part <= 1 then v_first := v_no; end if;
        v_cards := v_cards + 1;
      end loop;
      -- the panorama of a group edition follows the photo of its first card
      if v_kind = 'group' then
        if exists (select 1 from public.cards_panoramas z where z.entity_id = v_entity and z.rarity = v_rarity) then
          update public.cards_panoramas set photo_id = v_id where entity_id = v_entity and rarity = v_rarity and photo_id is distinct from v_id;
        else
          v_pano := (select coalesce(max(pano_no), 0) + 1 from public.cards_panoramas);
          insert into public.cards_panoramas (pano_no, num, entity_id, rarity, edition, photo_id, parts, first_card)
          values (v_pano, 'P-' || lpad(v_pano::text, 4, '0'), v_entity, v_rarity, case v_rarity when 'C' then 'std' when 'U' then 'stage' when 'R' then 'holo' when 'SR' then 'era' when 'UR' then 'gold' else 'full' end, v_id, v_np, v_first);
          v_createdp := v_createdp || v_pano;
          v_panos := v_panos + 1;
        end if;
      end if;
    end loop;
    -- 4. an edition that comes back loses its lock reason
    if jsonb_typeof(u -> 'lock') = 'object' then
      update public.cards_entities set lock_reasons = u #> '{lock,new}' where id = v_entity;
      v_locks := v_locks + 1;
    end if;
    -- 5. an idol with its six editions becomes active
    if (u ->> 'activate')::boolean then
      update public.cards_entities set active = true where id = v_entity;
      v_active := v_active + 1;
    end if;
    -- 6. the subject holds every edition the unit promised, each with a photo
    for v_rarity in select t.value from jsonb_array_elements_text(u -> 'final') as t(value) loop
      if not exists (select 1 from public.cards_catalog k where k.entity_id = v_entity and k.rarity = v_rarity and k.photo_id is not null and to_jsonb(k) ->> 'variant' is null) then
        raise exception '143b-ladder6: % would not hold its % edition with a photo, nothing changed', v_entity, v_rarity;
      end if;
    end loop;
    insert into public.cards_ladder6_log (entity_id, old, new)
    values (v_entity, v_old, u || jsonb_build_object('ids', v_ids, 'created', to_jsonb(v_created), 'created_panos', to_jsonb(v_createdp), 'kept', v_kept));
    v_done := v_done || v_entity;
    v_applied := v_applied + 1;
  end loop;

  -- the checks of the subjects this run touched; a failure rolls the whole file back
  if exists (select 1 from public.cards_catalog c join public.cards_photos p on p.id = c.photo_id
             where c.entity_id = any (v_done) and c.in_packs and (p.status not in ('auto', 'approved') or (p.storage_path is null and p.source_path is null))) then
    raise exception '143b-ladder6: a card would stay in the packs on a photo that is not live or has no file, nothing changed';
  end if;
  if exists (select 1 from public.cards_catalog c where c.entity_id = any (v_done) and c.in_packs and c.photo_id is null) then
    raise exception '143b-ladder6: a card would be in the packs with no photo, nothing changed';
  end if;
  if exists (select 1 from public.cards_catalog c where c.entity_id = any (v_done) and c.photo_id is not null and to_jsonb(c) ->> 'variant' is null
             group by c.entity_id, c.photo_id having count(distinct c.rarity) > 1) then
    raise exception '143b-ladder6: a photo row would be on two editions, nothing changed';
  end if;
  if exists (select 1 from public.cards_catalog c join public.cards_photos p on p.id = c.photo_id
             where c.entity_id = any (v_done) and p.entity_id <> c.entity_id) then
    raise exception '143b-ladder6: a card would show a photo of another subject, nothing changed';
  end if;
  if exists (select 1 from public.cards_panoramas z join public.cards_catalog c on c.card_no = z.first_card
             where z.entity_id = any (v_done) and z.photo_id is distinct from c.photo_id) then
    raise exception '143b-ladder6: a panorama would not follow its cards, nothing changed';
  end if;
  if exists (select 1 from public.cards_photos p where p.entity_id = any (v_done) and p.status in ('auto', 'approved')
             group by p.entity_id, p.slot having count(*) > 1) then
    raise exception '143b-ladder6: two live photos would hold one slot, nothing changed';
  end if;
  if exists (select 1 from public.cards_photos p where p.entity_id = any (v_done) and p.sha1 is not null and p.status in ('auto', 'approved')
             group by p.entity_id, p.sha1 having count(*) > 2) then
    raise exception '143b-ladder6: more than two live rows would hold one photo of a subject, nothing changed';
  end if;
  if exists (select 1 from public.cards_entities e where e.id = any (v_done) and e.age_lock) then
    raise exception '143b-ladder6: a subject of an age locked pocket would be touched, nothing changed';
  end if;
  if (select count(*) from public.cards_catalog) > 0
     and (select min(card_no) <> 1 or count(*) <> max(card_no) from public.cards_catalog) then
    raise exception '143b-ladder6: the card numbers would not be contiguous, nothing changed';
  end if;
  if (select count(*) from public.cards_panoramas) > 0
     and (select min(pano_no) <> 1 or count(*) <> max(pano_no) from public.cards_panoramas) then
    raise exception '143b-ladder6: the panorama numbers would not be contiguous, nothing changed';
  end if;
  -- never the same framing twice: two cards of one subject on rows of one photo must differ by the 12 percent rule of the script (width, or centre, with
  -- the face point inside both windows); the windows are the ones card-geometry.mjs cuts (a person, the 5.5:8.5 window, its zoom)
  if exists (
    with fr as (
      select c.card_no, c.entity_id, p.sha1, p.id as pid, p.source_width as w, p.source_height as h,
             case when coalesce(p.zoom, 100) > 100 then floor(floor(least(p.source_width::numeric, p.source_height * 5.5 / 8.5)) * 100 / p.zoom) else floor(least(p.source_width::numeric, p.source_height * 5.5 / 8.5)) end as cw,
             p.focal_x, p.focal_y
        from public.cards_catalog c join public.cards_photos p on p.id = c.photo_id
       where c.entity_id = any (v_done) and p.sha1 is not null and to_jsonb(c) ->> 'variant' is null and c.part = 0),
    bx as (
      select fr.*, round(fr.cw / (5.5 / 8.5)) as ch from fr),
    pos as (
      select bx.*, round((w - cw) * focal_x / 100.0) as lx, round((h - ch) * focal_y / 100.0) as ty from bx)
    select 1 from pos a join pos b on a.entity_id = b.entity_id and a.sha1 = b.sha1 and a.pid < b.pid
     where not (
       -- the face point is the one of the wider window (the first one on a tie), inside both windows
       (case when a.cw >= b.cw then a.lx + a.cw * 0.5 else b.lx + b.cw * 0.5 end) between greatest(a.lx, b.lx) and least(a.lx + a.cw, b.lx + b.cw)
       and (case when a.cw >= b.cw then a.ty + a.ch * 0.3 else b.ty + b.ch * 0.3 end) between greatest(a.ty, b.ty) and least(a.ty + a.ch, b.ty + b.ch)
       and (abs(a.cw - b.cw) >= 0.12 * greatest(a.cw, b.cw)
            or abs((a.lx + a.cw / 2) - (b.lx + b.cw / 2)) >= 0.12 * least(a.cw, b.cw)
            or abs((a.ty + a.ch / 2) - (b.ty + b.ch / 2)) >= 0.12 * least(a.ch, b.ch)))) then
    raise exception '143b-ladder6: two cards of a subject would show the same framing of one photo, nothing changed';
  end if;

  if v_applied = 0 and v_already > 0 and v_left = 0 then
    raise notice '143b-ladder6: already applied (% subjects), nothing changed', v_already;
  end if;
  raise notice '143b-ladder6: % subjects applied, % already applied, % left alone (changed since the export)', v_applied, v_already, v_left;
  raise notice '143b-ladder6: new photos %, of them fallback zoom rows %, pending photos approved %', v_added, v_zoomed, v_approved;
  raise notice '143b-ladder6: cards with a photo %, of them new numbers %, new panoramas %, lock reasons %, idols activated %', v_cards, v_new_cards, v_panos, v_locks, v_active;
end $c143b$;
