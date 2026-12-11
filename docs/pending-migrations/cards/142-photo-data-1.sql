-- 142-photo-data-1.sql (Bunnyverse Cards, lot PHOTO-DATA-1 of run O1, 2026-12-09; the credit shown on a card is the credit of the file it shows)
--
-- What:   in ONE DO block, from the read-only check of 2026-12-09 (docs/o1/reports/CARDS/PHOTO-DATA-1.md):
--           A. photo 321 (idol:chaeryeong-itzy, slot 4, Commons "18052026_ITZY_YUNA_1.png") leaves (status rejected, review_note says why): on Commons
--              the title of the file, its category and its structured data (depicts) name another member, only its description names the subject,
--              and its licence review was opened again on 2026-11-25. The subject keeps 5 good photos for 6 editions, so by the owner's rule of
--              2026-11-17 (119: the best looking photo on the rarest edition kept, the editions that leave are the RAREST) its Full Art leaves the
--              packs and the photos move up one edition, in the order 119 and 123 gave them:
--                BV1-0518 (C)  321 -> 1376      BV1-0520 (R)  1376 -> 320      BV1-0521 (SR)  320 -> 322
--                BV1-0522 (UR) 322 -> 318       BV1-0523 (L)  318 -> none, out of the packs, lock reason "photo"
--                BV1-0519 (U)  keeps 319 (the on-stage photo)
--              A card of another type on photo 321 (141 gives a birthday or debut card the photo of the standard card) takes the new photo of
--              BV1-0518, so it still shows the photo of the standard card.
--           B. the pending photos 1020 (idol:seungkwan-seventeen) and 1165 (idol:the8-seventeen) are refused: the name of each Commons file names
--              two members (a duo photo). Neither has a card or a file.
--           C. every photo that is not live (a status other than auto and approved) gives up storage_path, file_focal_x and file_focal_y. 260
--              refused rows held a stem, 117 of them the stem of a live photo: 123-refill put a new photo in the slot and at the focal point of a
--              refused one, so both rows named the same files (the publish workflow cut the new photo over them on 2026-11-20). After this file
--              only a live photo names a stem, and a refused photo approved again is cut again by the publish workflow instead of naming the
--              files of another photo.
--           new table cards_photodata1_log: one row per photo, card and subject this file changes (the values before and after), RLS on, no
--           policy, service_role only.
-- Why:    owner request PHOTO-DATA-1 of 2026-12-09: a stem held by two rows of cards_photos, and a card whose source file names another member.
-- Scope:  owned copies follow the card number (cards_owned is not touched): an owner of BV1-0523 keeps it in the binder as "New photo coming"
--         (124), the owners of the four other cards see the photo that moved there. No XP, level, streak, badge or set claim is read or
--         written. No file of the bucket is touched: every photo that moves keeps its files, so the publish workflow has nothing to cut.
--         The triggers of cards_photos fire as an admin's reject does: the cards move first, then the photos change.
-- Rows:   on the data of 2026-12-09: 263 photos (321, 1020 and 1165 refused, 260 refused rows lose their stem), 5 cards, 1 subject.
--         After the file: photos approved 351, auto 631, pending 176, rejected 281; 1263 numbered cards, 1049 of them in the packs.
-- Needs:  102 (cards_catalog.small_2x), 103 (cards_entities.lock_reasons, the trigger cards_photos_ready). Independent of 127 to 141: before or
--         after 141 it gives the same result. Never between 23:50 and 00:30 UTC.
-- Verify: select count(*) from public.cards_photodata1_log;   expect 269 (one more per card of another type on photo 321 when 141 is applied first; fewer when a notice says a part was left alone)
-- Verify: select status, count(*) from public.cards_photos group by status order by status;   expect approved 351, auto 631, pending 176, rejected 281
-- Verify: select count(*) from (select storage_path from public.cards_photos where storage_path is not null group by storage_path having count(*) > 1) x;   expect 0
-- Verify: select count(*) from public.cards_photos where status not in ('auto', 'approved') and (storage_path is not null or file_focal_x is not null or file_focal_y is not null);   expect 0
-- Verify: select card_no, rarity, photo_id, in_packs from public.cards_catalog where card_no between 518 and 523 order by card_no;   expect 518 C 1376 t, 519 U 319 t, 520 R 320 t, 521 SR 322 t, 522 UR 318 t, 523 L null f
-- Verify: select lock_reasons from public.cards_entities where id = 'idol:chaeryeong-itzy';   expect {"L": "photo"}
-- Verify: select count(*) from public.cards_catalog where photo_id = 321;   expect 0
-- Verify: select id, status from public.cards_photos where id in (321, 1020, 1165) order by id;   expect 321 rejected, 1020 rejected, 1165 rejected
-- Verify: select count(*) from public.cards_catalog where in_packs;   expect 1049
-- Verify: select count(*) from public.cards_catalog where in_packs and photo_id is null;   expect 0
-- Verify: select count(*) from public.cards_catalog c join public.cards_photos p on p.id = c.photo_id where c.in_packs and p.status not in ('auto', 'approved');   expect 0
-- Verify: select relrowsecurity, has_table_privilege('anon', 'public.cards_photodata1_log', 'select'), has_table_privilege('authenticated', 'public.cards_photodata1_log', 'select') from pg_class where oid = 'public.cards_photodata1_log'::regclass;   expect t, f, f
-- Refuses: between 23:50 and 00:30 UTC; when 102 or 103 is not applied. Part A is left alone with a notice when a row of the subject changed
--          since the check of 2026-12-09 (a photo, a card or the lock reasons); a pending photo of part B that is no longer pending, or that has a
--          card, is left alone the same way. A check after the writes that fails (a stem held by two rows, a refused photo that names a stem, a
--          card in the packs on a photo that is not live or with no photo, a card on a photo of another subject, a photo on two editions of the
--          subject) rolls the whole file back.
-- Undo:   142-photo-data-1.rollback.sql (gives every logged row its values back while it is still what this file wrote, then drops the table).
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $c142$
declare
  v_utc time := (now() at time zone 'UTC')::time;
  v_data constant jsonb := $pd${
    "checked_on": "2026-12-09",
    "subject": {
      "entity": "idol:chaeryeong-itzy",
      "photo": {"id": 321, "old": "auto", "page": "https://commons.wikimedia.org/wiki/File:18052026_ITZY_YUNA_1.png",
                "note": "PHOTO-DATA-1 2026-12-09 (file 142), replaced: on Commons the title of the file, its category and its structured data (depicts) name another member, only its description names the subject; its licence review was opened again on 2026-11-25"},
      "live": [318, 319, 320, 322, 1376],
      "cards": [
        {"no": 518, "rarity": "C", "old": 321, "new": 1376},
        {"no": 519, "rarity": "U", "old": 319, "new": 319},
        {"no": 520, "rarity": "R", "old": 1376, "new": 320},
        {"no": 521, "rarity": "SR", "old": 320, "new": 322},
        {"no": 522, "rarity": "UR", "old": 322, "new": 318},
        {"no": 523, "rarity": "L", "old": 318, "new": null}
      ],
      "lock": {"old": {}, "new": {"L": "photo"}}
    },
    "pending": [
      {"id": 1020, "entity": "idol:seungkwan-seventeen", "page": "https://commons.wikimedia.org/wiki/File:DK_SK_Serenade_1.jpg",
       "note": "PHOTO-DATA-1 2026-12-09 (file 142), refused: the name of the Commons file names two members (a duo photo)"},
      {"id": 1165, "entity": "idol:the8-seventeen", "page": "https://commons.wikimedia.org/wiki/File:Yoon_Jeong-han,_Xu_Minghao_during_a_fan_signing_event_in_June_2017.png",
       "note": "PHOTO-DATA-1 2026-12-09 (file 142), refused: the name of the Commons file names two members (a duo photo)"}
    ]
  }$pd$;
  s constant jsonb := v_data -> 'subject';
  v_entity text := s ->> 'entity';
  v_pid bigint := (s #>> '{photo,id}')::bigint;
  v_nos integer[] := array(select (x ->> 'no')::integer from jsonb_array_elements(s -> 'cards') as t(x));
  v_cnew bigint := (select (x ->> 'new')::bigint from jsonb_array_elements(s -> 'cards') as t(x) where x ->> 'rarity' = 'C');
  x jsonb;
  p record;
  rp record;
  v_why text;
  v_small boolean;
  v_in boolean;
  v_a text := 'left alone';
  v_moved integer := 0;
  v_out integer := 0;
  v_other integer := 0;
  v_refused integer := 0;
  v_already integer := 0;
  v_left integer := 0;
  v_cleared integer := 0;
begin
  perform set_config('lock_timeout', '5s', true);
  if v_utc >= time '23:50' or v_utc < time '00:30' then
    raise exception '142-photo-data-1: refused between 23:50 and 00:30 UTC (it is % UTC now), nothing changed', to_char(v_utc, 'HH24:MI');
  end if;
  if to_regclass('public.cards_photos') is null or to_regclass('public.cards_catalog') is null or to_regclass('public.cards_entities') is null
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'cards_catalog' and column_name = 'small_2x')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'cards_entities' and column_name = 'lock_reasons') then
    raise exception '142-photo-data-1: the cards tables of 102 and 103 are missing (cards_catalog.small_2x, cards_entities.lock_reasons), nothing changed';
  end if;

  -- The log the rollback reads. RLS on and no policy; never readable by the browser roles; the service role keeps its grant.
  create table if not exists public.cards_photodata1_log (
    kind text not null constraint cards_photodata1_log_kind_check check (kind in ('photo', 'card', 'subject')),
    ref text not null,
    old jsonb not null,
    new jsonb,
    logged_at timestamptz not null default now(),
    constraint cards_photodata1_log_pkey primary key (kind, ref)
  );
  alter table public.cards_photodata1_log enable row level security;
  revoke all on table public.cards_photodata1_log from public, anon, authenticated;
  grant select, insert, update, delete on table public.cards_photodata1_log to service_role;

  -- A. the photo that names another member, and the editions of its subject by the owner's rule
  select ph.* into p from public.cards_photos ph where ph.id = v_pid for update;
  if not found then
    v_why := 'photo ' || v_pid || ' is missing';
  elsif p.status = 'rejected' and p.review_note = s #>> '{photo,note}' then
    v_a := 'already applied';
  elsif p.entity_id <> v_entity or p.status <> s #>> '{photo,old}' or p.source_page <> s #>> '{photo,page}' then
    v_why := 'photo ' || v_pid;
  end if;
  if v_why is null and v_a <> 'already applied' then
    for x in select t.value from jsonb_array_elements(s -> 'cards') as t(value) loop
      if not exists (select 1 from public.cards_catalog k where k.card_no = (x ->> 'no')::integer and k.entity_id = v_entity
                       and k.rarity = x ->> 'rarity' and k.photo_id is not distinct from (x ->> 'old')::bigint) then
        v_why := 'BV1-' || lpad(x ->> 'no', 4, '0');
        exit;
      end if;
    end loop;
  end if;
  if v_why is null and v_a <> 'already applied' then
    for x in select t.value from jsonb_array_elements(s -> 'live') as t(value) loop
      if not exists (select 1 from public.cards_photos ph where ph.id = (x #>> '{}')::bigint and ph.entity_id = v_entity
                       and ph.status in ('auto', 'approved') and (ph.storage_path is not null or ph.source_path is not null)) then
        v_why := 'photo ' || (x #>> '{}');
        exit;
      end if;
    end loop;
  end if;
  if v_why is null and v_a <> 'already applied'
     and not exists (select 1 from public.cards_entities e where e.id = v_entity and e.lock_reasons = s #> '{lock,old}') then
    v_why := 'the lock reasons';
  end if;
  if v_why is not null then
    v_left := v_left + 1;
    raise notice '142-photo-data-1: % left alone: % changed since the check of 2026-12-09', v_entity, v_why;
  elsif v_a = 'already applied' then
    v_already := v_already + 1;
  else
    -- the rows before
    insert into public.cards_photodata1_log (kind, ref, old)
    select 'photo', ph.id::text, jsonb_build_object('status', ph.status, 'review_note', ph.review_note, 'storage_path', ph.storage_path,
             'file_focal_x', ph.file_focal_x, 'file_focal_y', ph.file_focal_y)
      from public.cards_photos ph where ph.id = v_pid
    on conflict (kind, ref) do nothing;
    insert into public.cards_photodata1_log (kind, ref, old)
    select 'card', k.card_no::text, jsonb_build_object('photo_id', k.photo_id, 'in_packs', k.in_packs, 'small_2x', k.small_2x)
      from public.cards_catalog k
     where k.card_no in (select (y ->> 'no')::integer from jsonb_array_elements(s -> 'cards') as t(y) where (y ->> 'old') is distinct from (y ->> 'new'))
        or (k.photo_id = v_pid and k.card_no <> all (v_nos))
    on conflict (kind, ref) do nothing;
    insert into public.cards_photodata1_log (kind, ref, old)
    select 'subject', e.id, jsonb_build_object('lock_reasons', e.lock_reasons) from public.cards_entities e where e.id = v_entity
    on conflict (kind, ref) do nothing;

    -- 1. the numbered cards: the new photo (or none, out of the packs), the 2x flag of the new photo, in the packs when it has something to show
    for x in select t.value from jsonb_array_elements(s -> 'cards') as t(value) loop
      continue when (x ->> 'old') is not distinct from (x ->> 'new');
      if x ->> 'new' is null then
        update public.cards_catalog set photo_id = null, in_packs = false where card_no = (x ->> 'no')::integer;
        v_out := v_out + 1;
      else
        select ph.status, ph.source_width, ph.source_height, ph.storage_path, ph.source_path into rp
          from public.cards_photos ph where ph.id = (x ->> 'new')::bigint;
        v_small := floor(least(rp.source_width::numeric, rp.source_height::numeric * 5.5 / 8.5)) < 640;
        v_in := rp.status in ('auto', 'approved') and (rp.storage_path is not null or rp.source_path is not null);
        update public.cards_catalog set photo_id = (x ->> 'new')::bigint, small_2x = v_small, in_packs = v_in where card_no = (x ->> 'no')::integer;
        v_moved := v_moved + 1;
      end if;
    end loop;
    -- 2. a card of another type on the photo that leaves takes the new photo of the standard card (its in_packs is left as it is)
    select ph.source_width, ph.source_height into rp from public.cards_photos ph where ph.id = v_cnew;
    v_small := floor(least(rp.source_width::numeric, rp.source_height::numeric * 5.5 / 8.5)) < 640;
    update public.cards_catalog set photo_id = v_cnew, small_2x = v_small where photo_id = v_pid and card_no <> all (v_nos);
    get diagnostics v_other = row_count;
    -- 3. the photo leaves (no card points at it any more)
    update public.cards_photos set status = 'rejected', review_note = s #>> '{photo,note}' where id = v_pid;
    v_refused := v_refused + 1;
    -- 4. why the dropped edition is missing
    update public.cards_entities set lock_reasons = s #> '{lock,new}' where id = v_entity;
    v_a := 'applied';
  end if;

  -- B. the pending duo photos
  for x in select t.value from jsonb_array_elements(v_data -> 'pending') as t(value) loop
    select ph.* into p from public.cards_photos ph where ph.id = (x ->> 'id')::bigint for update;
    if not found then
      v_left := v_left + 1;
      raise notice '142-photo-data-1: photo % left alone: it is missing', x ->> 'id';
    elsif p.status = 'rejected' and p.review_note = x ->> 'note' then
      v_already := v_already + 1;
    elsif p.status <> 'pending' or p.entity_id <> x ->> 'entity' or p.source_page <> x ->> 'page'
          or exists (select 1 from public.cards_catalog k where k.photo_id = p.id) then
      v_left := v_left + 1;
      raise notice '142-photo-data-1: photo % left alone: it changed since the check of 2026-12-09 (no longer pending, or with a card)', x ->> 'id';
    else
      insert into public.cards_photodata1_log (kind, ref, old)
      values ('photo', p.id::text, jsonb_build_object('status', p.status, 'review_note', p.review_note, 'storage_path', p.storage_path,
                'file_focal_x', p.file_focal_x, 'file_focal_y', p.file_focal_y))
      on conflict (kind, ref) do nothing;
      update public.cards_photos set status = 'rejected', review_note = x ->> 'note' where id = p.id;
      v_refused := v_refused + 1;
    end if;
  end loop;

  -- C. only a live photo names a stem
  insert into public.cards_photodata1_log (kind, ref, old)
  select 'photo', ph.id::text, jsonb_build_object('status', ph.status, 'review_note', ph.review_note, 'storage_path', ph.storage_path,
           'file_focal_x', ph.file_focal_x, 'file_focal_y', ph.file_focal_y)
    from public.cards_photos ph
   where ph.status not in ('auto', 'approved') and (ph.storage_path is not null or ph.file_focal_x is not null or ph.file_focal_y is not null)
  on conflict (kind, ref) do nothing;
  update public.cards_photos set storage_path = null, file_focal_x = null, file_focal_y = null
   where status not in ('auto', 'approved') and (storage_path is not null or file_focal_x is not null or file_focal_y is not null);
  get diagnostics v_cleared = row_count;

  -- the values after, for the rollback (only the rows of this run have no "new" yet)
  update public.cards_photodata1_log l set new = (select jsonb_build_object('status', ph.status, 'review_note', ph.review_note, 'storage_path', ph.storage_path,
           'file_focal_x', ph.file_focal_x, 'file_focal_y', ph.file_focal_y) from public.cards_photos ph where ph.id = l.ref::bigint)
   where l.kind = 'photo' and l.new is null;
  update public.cards_photodata1_log l set new = (select jsonb_build_object('photo_id', k.photo_id, 'in_packs', k.in_packs, 'small_2x', k.small_2x)
           from public.cards_catalog k where k.card_no = l.ref::integer)
   where l.kind = 'card' and l.new is null;
  update public.cards_photodata1_log l set new = (select jsonb_build_object('lock_reasons', e.lock_reasons) from public.cards_entities e where e.id = l.ref)
   where l.kind = 'subject' and l.new is null;

  -- the checks; a failure rolls the whole file back
  if exists (select 1 from public.cards_photos where storage_path is not null group by storage_path having count(*) > 1) then
    raise exception '142-photo-data-1: a stem is still held by two rows of cards_photos (nothing is changed)';
  end if;
  if exists (select 1 from public.cards_photos where status not in ('auto', 'approved') and (storage_path is not null or file_focal_x is not null or file_focal_y is not null)) then
    raise exception '142-photo-data-1: a photo that is not live still names a stem (nothing is changed)';
  end if;
  if exists (select 1 from public.cards_catalog c left join public.cards_photos ph on ph.id = c.photo_id
              where c.in_packs and (ph.id is null or ph.status not in ('auto', 'approved'))) then
    raise exception '142-photo-data-1: a card in the packs has no photo or a photo that is not live (nothing is changed)';
  end if;
  if exists (select 1 from public.cards_catalog c join public.cards_photos ph on ph.id = c.photo_id where ph.entity_id <> c.entity_id) then
    raise exception '142-photo-data-1: a card shows a photo of another subject (nothing is changed)';
  end if;
  if v_a in ('applied', 'already applied') and (
       exists (select 1 from public.cards_catalog where photo_id = v_pid)
       or exists (select 1 from public.cards_catalog where card_no = any (v_nos) and photo_id is not null group by photo_id having count(*) > 1)) then
    raise exception '142-photo-data-1: % shows photo % or one photo on two editions (nothing is changed)', v_entity, v_pid;
  end if;

  raise notice '142-photo-data-1: %: %; cards with a new photo %, out of the packs %, cards of another type moved %', v_entity, v_a, v_moved, v_out, v_other;
  raise notice '142-photo-data-1: photos refused %, photos that are not live and gave up their stem %, already applied %, left alone %', v_refused, v_cleared, v_already, v_left;
end $c142$;
