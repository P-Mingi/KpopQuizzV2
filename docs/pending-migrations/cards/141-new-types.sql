-- 141-new-types.sql (KpopCards CARDS-UPGRADE-1, lane E, 2026-12-09; the four new card types, behind NET_CARDS_NEW_TYPES, off by default)
--
-- What:   in ONE DO block:
--           cards_catalog.variant            NEW column (text null, 'birthday', 'debut', 'quiz' or 'fact'); null on every card of today
--           cards_catalog unique key         (entity_id, rarity, part) becomes (entity_id, rarity, part, coalesce(variant, '')), so a variant row can sit next to the
--                                            card of the same subject and rarity (index cards_catalog_entity_rarity_part_variant_key)
--           cards_variant_guard()            NEW trigger function + trigger on cards_catalog: a variant row is NEVER in_packs (forced false on insert and update).
--                                            Why: the sets (105), the totals and the percentages count the rows in packs; and cards_photo_ready (103) would set the
--                                            in_packs of every row that shares a photo. A variant card is drawn through cards_variant_open, never through in_packs.
--           cards_quiz_answers               NEW table: the accepted answers of a quiz card (normalised, never read by a browser role)
--           cards_quiz_tries                 NEW table: one row per player and quiz card (tries of the Paris day, solved_at); user_id references auth.users on delete cascade
--           cards_quiz_norm(text)            NEW, the one normalisation of an answer (lower case, no leading the/a/an, letters and digits only)
--           cards_variant_today(day, flag)   NEW, the variant cards that may be drawn on a Paris day: nothing while the flag argument is false; a fact card always;
--                                            a debut card on the day of groups.inception_date (month and day, at least one year later); a birthday card on the day
--                                            INSTA-1 gives (public.idol_birthdays_upcoming(date, integer) read through dynamic SQL, only when public.idol_birth_facts
--                                            exists: until then the birthday type stays off). A subject whose pocket is age-locked (cards_age_locks, 116), unknown
--                                            or inactive is never a variant: no minor on a card. A quiz card is never drawn.
--           cards_variant_open(card, day, flag)  NEW, true when cards_variant_today lists the card: the one gate cards_open uses (see "Needs")
--           cards_quiz_unlock(user, key, card, answer, now)  NEW, one try at a quiz card: right, the card is added to the player's cards (copies 1, no pack, no
--                                            shards); wrong, a try is counted (3 a Paris day, then no more that day). Idempotent through cards_idem.
--         Rows seeded (never in packs): a fact card (rarity C) and a fact card (rarity U) and a quiz card (rarity U) for each group of the seed below that
--         exists as a group entity (answers and facts come from the verified trivia files of the repository, apps/quiz/src/lib/trivia/sourced, each with its
--         source; the text of a fact lives in lib/kpopcards/new-types-data.ts and is checked against those files by a test); a debut card (rarity R) for each
--         active group with a whole standard card, a photo and a groups row with an inception date; a birthday card (rarity R) for each idol entity with a
--         whole standard card, a photo and a Wikidata id. A new row reuses the photo of the standard card (a licensed photo, no new photo) or has none.
--         No birth date and no birth month or day is stored or read here: the birthday day comes from INSTA-1 at draw time (idol_id only).
-- Why:    spec section E. The type is behind the flag and stays off cleanly until INSTA-1 exists; nothing here changes a card, a pack or a total of today.
-- Rows:   0 existing rows changed. New catalog rows: see the notices (this file prints each count).
-- Needs:  116 applied (cards_age_locks, cards_entities.age_lock), 102 (the key cards_catalog_entity_rarity_part_key), 105 (cards_idem), public.groups (124). Works
--         before and after 132. Until the draw of lane A's cards_open accepts a variant card (the two lines of docs/o1/requests/CARDS.md, lane E), nothing is drawn:
--         the quiz card works alone.
-- Errors: the exceptions starting "141-new-types:" name what is missing. A second run changes nothing (notice "already applied").
-- Verify: select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'cards_catalog' and column_name = 'variant';   expect 1
-- Verify: select count(*) from pg_constraint where conrelid = 'public.cards_catalog'::regclass and conname = 'cards_catalog_entity_rarity_part_key';   expect 0
-- Verify: select count(*) from pg_indexes where schemaname = 'public' and indexname = 'cards_catalog_entity_rarity_part_variant_key';   expect 1
-- Verify: select count(*) from pg_trigger where tgname = 'cards_variant_guard' and not tgisinternal;   expect 1
-- Verify: select count(*) from public.cards_catalog where variant is not null and in_packs;   expect 0
-- Verify: select count(*) from public.cards_catalog where variant = 'quiz' and not exists (select 1 from public.cards_quiz_answers a where a.card_no = cards_catalog.card_no);   expect 0
-- Verify: select count(*) from pg_tables where schemaname = 'public' and tablename in ('cards_quiz_answers', 'cards_quiz_tries') and rowsecurity;   expect 2
-- Verify: select count(*) from information_schema.role_table_grants where table_schema = 'public' and table_name in ('cards_quiz_answers', 'cards_quiz_tries') and grantee in ('anon', 'authenticated');   expect 0
-- Verify: select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) = 'd2492f767d02ec6d6604d47ab11100df' from pg_proc where oid = to_regprocedure('public.cards_quiz_norm(text)');   expect t
-- Verify: select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) = '4ffe8d27261256f2b761323b3f641ce6' from pg_proc where oid = to_regprocedure('public.cards_variant_guard()');   expect t
-- Verify: select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) = 'f8f42c8c4e76305b31185221eb3b4ab0' from pg_proc where oid = to_regprocedure('public.cards_variant_today(date, boolean)');   expect t
-- Verify: select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) = '7593d0116850b72d4f2685df4ad5e974' from pg_proc where oid = to_regprocedure('public.cards_variant_open(integer, date, boolean)');   expect t
-- Verify: select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) = '9d920016845441b35a46696421b91f08' from pg_proc where oid = to_regprocedure('public.cards_quiz_unlock(uuid, text, integer, text, timestamptz)');   expect t
-- Verify: select bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_quiz_norm', 'cards_variant_guard', 'cards_variant_today', 'cards_variant_open', 'cards_quiz_unlock');   expect f
-- Verify: select bool_and(has_function_privilege('service_role', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_quiz_norm', 'cards_variant_guard', 'cards_variant_today', 'cards_variant_open', 'cards_quiz_unlock');   expect t
-- Verify: select count(*) from public.cards_variant_today(current_date, false);   expect 0 (the flag argument false draws nothing, whatever the day)
-- Verify: select count(*) from public.cards_variant_today(current_date, true) t where t.variant = 'birthday' and to_regclass('public.idol_birth_facts') is null;   expect 0 (no INSTA-1 table, no birthday card)
-- Verify: select count(*) from public.cards_wallets where shards_kept > shards;   expect 0
-- Verify: select count(*) from public.cards_owned where bound > copies;   expect 0
-- Verify: select variant, rarity, count(*) from public.cards_catalog where variant is not null group by 1, 2 order by 1, 2;   expect the counts of the notices (information)
-- Undo:   141-new-types.rollback.sql (drops the trigger, the functions, the two tables, the variant rows and the column, puts the old key back; refuses while a
--         player owns a variant card or a quiz try is stored)
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $c141$
declare
  v_seed jsonb := '[
    {"entity": "group:aespa", "rarity": "C", "variant": "fact"},
    {"entity": "group:aespa", "rarity": "U", "variant": "fact"},
    {"entity": "group:aespa", "rarity": "U", "variant": "quiz", "answers": ["supernova"]},
    {"entity": "group:bts", "rarity": "C", "variant": "fact"},
    {"entity": "group:bts", "rarity": "U", "variant": "fact"},
    {"entity": "group:bts", "rarity": "U", "variant": "quiz", "answers": ["nomoredream"]},
    {"entity": "group:ive", "rarity": "C", "variant": "fact"},
    {"entity": "group:ive", "rarity": "U", "variant": "fact"},
    {"entity": "group:ive", "rarity": "U", "variant": "quiz", "answers": ["afterlike"]},
    {"entity": "group:babymonster", "rarity": "C", "variant": "fact"},
    {"entity": "group:babymonster", "rarity": "U", "variant": "fact"},
    {"entity": "group:babymonster", "rarity": "U", "variant": "quiz", "answers": ["drip"]}
  ]'::jsonb;
  v_max integer;
  v_fact integer := 0;
  v_quiz integer := 0;
  v_debut integer := 0;
  v_birth integer := 0;
begin
  perform set_config('lock_timeout', '5s', true);

  if to_regclass('public.cards_catalog') is null or to_regclass('public.cards_entities') is null or to_regclass('public.cards_owned') is null then
    raise exception '141-new-types: run 101 and 102 first (cards_catalog, cards_entities, cards_owned)';
  end if;
  if to_regclass('public.cards_idem') is null then
    raise exception '141-new-types: run 105-goals.sql first (cards_idem)';
  end if;
  if to_regprocedure('public.cards_age_locks(date)') is null then
    raise exception '141-new-types: run 116-photos-harvest.sql first (cards_age_locks)';
  end if;
  if to_regclass('public.groups') is null or to_regclass('public.idols') is null then
    raise exception '141-new-types: public.groups and public.idols are missing (supabase/migrations/124 first)';
  end if;
  if to_regclass('public.cards_quiz_answers') is not null then
    raise notice '141-new-types: already applied, nothing changed';
    return;
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'cards_catalog' and column_name = 'variant') then
    raise exception '141-new-types: cards_catalog.variant exists but the tables of this file do not, nothing changed';
  end if;
  if not exists (select 1 from pg_constraint where conname = 'cards_catalog_entity_rarity_part_key' and conrelid = 'public.cards_catalog'::regclass) then
    raise exception '141-new-types: the key cards_catalog_entity_rarity_part_key of 102 is missing, nothing changed';
  end if;

  -- 1. The column and the key.
  alter table public.cards_catalog add column variant text;
  alter table public.cards_catalog add constraint cards_catalog_variant_check check (variant is null or variant in ('birthday', 'debut', 'quiz', 'fact'));
  alter table public.cards_catalog drop constraint cards_catalog_entity_rarity_part_key;
  create unique index cards_catalog_entity_rarity_part_variant_key on public.cards_catalog (entity_id, rarity, part, (coalesce(variant, '')));

  -- 2. A variant row is never in packs.
  create or replace function public.cards_variant_guard()
    returns trigger
    language plpgsql set search_path = public
    as $f$
  begin
    if new.variant is not null and new.in_packs then
      new.in_packs := false;
    end if;
    return new;
  end
  $f$;
  create trigger cards_variant_guard before insert or update of in_packs, variant on public.cards_catalog
    for each row execute function public.cards_variant_guard();

  -- 3. The quiz tables.
  create table public.cards_quiz_answers (
    card_no integer primary key references public.cards_catalog(card_no) on delete cascade,
    answers text[] not null check (cardinality(answers) between 1 and 8)
  );
  alter table public.cards_quiz_answers enable row level security;
  revoke all on table public.cards_quiz_answers from public, anon, authenticated;

  create table public.cards_quiz_tries (
    user_id uuid not null references auth.users(id) on delete cascade,
    card_no integer not null references public.cards_catalog(card_no) on delete cascade,
    day date not null,
    tries integer not null default 0 check (tries between 0 and 3),
    solved_at timestamptz,
    primary key (user_id, card_no)
  );
  alter table public.cards_quiz_tries enable row level security;
  revoke all on table public.cards_quiz_tries from public, anon, authenticated;

  -- 4. The functions.
  create or replace function public.cards_quiz_norm(p_text text)
    returns text
    language sql immutable
    as $f$
    select regexp_replace(regexp_replace(lower(btrim(coalesce(p_text, ''))), '^(the|a|an)[[:space:]]+', ''), '[^a-z0-9]+', '', 'g')
  $f$;

  -- The variant cards that may be drawn on a Paris day. Nothing when the flag argument is false. The birthday list is INSTA-1's (adults, verified, a day each
  -- year), read through dynamic SQL and only when its table and function exist; this file reads the idol id from it, never a date.
  create or replace function public.cards_variant_today(p_day date, p_new_types boolean default false)
    returns table (card_no integer, variant text)
    language plpgsql stable security definer set search_path = public
    as $f$
  declare
    v_ids integer[] := '{}';
  begin
    if not coalesce(p_new_types, false) or p_day is null then
      return;
    end if;
    if to_regclass('public.idol_birth_facts') is not null and to_regprocedure('public.idol_birthdays_upcoming(date, integer)') is not null then
      execute 'select coalesce(array_agg(b.idol_id), ''{}''::integer[]) from public.idol_birthdays_upcoming($1, 1) b' into v_ids using p_day;
    end if;
    return query
      with lk as (select l.entity_id, l.locked from public.cards_age_locks(p_day) l),
      base as (
        select c.card_no as n, c.variant as v, c.entity_id as ent, e.qid as qid
          from public.cards_catalog c join public.cards_entities e on e.id = c.entity_id
         where c.variant in ('birthday', 'debut', 'fact') and e.active
           and (not e.age_lock or exists (select 1 from lk where lk.entity_id = e.id and lk.locked = false))
           and not exists (select 1 from lk where lk.entity_id = e.id and lk.locked is distinct from false)
      )
      select b.n, b.v from base b where b.v = 'fact'
      union all
      select b.n, b.v from base b join public.groups g on 'group:' || g.slug = b.ent
       where b.v = 'debut' and g.inception_date is not null
         and extract(year from g.inception_date) < extract(year from p_day)
         and ((extract(month from g.inception_date) = extract(month from p_day) and extract(day from g.inception_date) = extract(day from p_day))
           or (extract(month from g.inception_date) = 2 and extract(day from g.inception_date) = 29
               and extract(month from p_day) = 2 and extract(day from p_day) = 28 and (make_date(extract(year from p_day)::integer, 3, 1) - 1) = p_day))
      union all
      select b.n, b.v from base b
       where b.v = 'birthday' and b.qid is not null
         and exists (select 1 from public.idols i where i.wikidata_qid = b.qid and i.id = any (v_ids));
  end
  $f$;

  create or replace function public.cards_variant_open(p_card integer, p_day date, p_new_types boolean default false)
    returns boolean
    language plpgsql stable security definer set search_path = public
    as $f$
  begin
    if p_card is null then return false; end if;
    return exists (select 1 from public.cards_variant_today(p_day, p_new_types) t where t.card_no = p_card);
  end
  $f$;

  -- One try at a quiz card. The answer is checked here, the card is added here: the browser never sees an accepted answer. 3 wrong tries a Paris day and card.
  create or replace function public.cards_quiz_unlock(p_user uuid, p_key text, p_card integer, p_answer text, p_now timestamptz default now())
    returns jsonb
    language plpgsql security definer set search_path = public
    as $f$
  declare
    v_day date := (p_now at time zone 'Europe/Paris')::date;
    v_ent text;
    v_op text := 'quiz:' || coalesce(p_card::text, '');
    v_hit public.cards_idem%rowtype;
    v_tries integer;
    v_ok boolean;
    v_out jsonb;
  begin
    if p_user is null then raise exception 'cards: user'; end if;
    if p_key is null or length(p_key) not between 8 and 64 then raise exception 'cards: key'; end if;
    select c.entity_id into v_ent from public.cards_catalog c join public.cards_entities e on e.id = c.entity_id where c.card_no = p_card and c.variant = 'quiz' and e.active;
    if v_ent is null then raise exception 'cards: card'; end if;
    if exists (select 1 from public.cards_age_locks(v_day) l where l.entity_id = v_ent and l.locked is distinct from false) then raise exception 'cards: card'; end if;
    perform pg_advisory_xact_lock(hashtextextended('cards_quiz:' || p_user::text, 0));
    select * into v_hit from public.cards_idem where user_id = p_user and idem_key = p_key;
    if found then
      if v_hit.op <> v_op then raise exception 'cards: idem_conflict'; end if;
      return v_hit.response || jsonb_build_object('replayed', true);
    end if;
    if exists (select 1 from public.cards_owned o where o.user_id = p_user and o.card_no = p_card) then
      return jsonb_build_object('replayed', false, 'card_no', p_card, 'ok', true, 'owned', true, 'tries_left', 3);
    end if;
    select case when t.day = v_day then t.tries else 0 end into v_tries from public.cards_quiz_tries t where t.user_id = p_user and t.card_no = p_card;
    v_tries := coalesce(v_tries, 0);
    if v_tries >= 3 then
      return jsonb_build_object('replayed', false, 'card_no', p_card, 'ok', false, 'owned', false, 'tries_left', 0);
    end if;
    v_ok := public.cards_quiz_norm(p_answer) <> '' and exists (select 1 from public.cards_quiz_answers a where a.card_no = p_card and public.cards_quiz_norm(p_answer) = any (a.answers));
    if v_ok then
      insert into public.cards_owned (user_id, card_no, copies, first_at, last_at, seen) values (p_user, p_card, 1, p_now, p_now, false);
      insert into public.cards_quiz_tries (user_id, card_no, day, tries, solved_at) values (p_user, p_card, v_day, v_tries, p_now)
        on conflict (user_id, card_no) do update set day = excluded.day, tries = excluded.tries, solved_at = excluded.solved_at;
      delete from public.cards_wishlist where user_id = p_user and card_no = p_card;
      v_out := jsonb_build_object('replayed', false, 'card_no', p_card, 'ok', true, 'owned', true, 'tries_left', 3 - v_tries);
    else
      insert into public.cards_quiz_tries (user_id, card_no, day, tries) values (p_user, p_card, v_day, v_tries + 1)
        on conflict (user_id, card_no) do update set day = excluded.day, tries = excluded.tries;
      v_out := jsonb_build_object('replayed', false, 'card_no', p_card, 'ok', false, 'owned', false, 'tries_left', 3 - (v_tries + 1));
    end if;
    insert into public.cards_idem (user_id, idem_key, op, response, created_at) values (p_user, p_key, v_op, v_out, p_now);
    return v_out;
  end
  $f$;

  -- 5. The rows. A new card number follows the highest one (like 114).
  select coalesce(max(card_no), 0) into v_max from public.cards_catalog;
  with s as (
    select x.entity, x.rarity, x.variant, x.answers from jsonb_to_recordset(v_seed) as x(entity text, rarity text, variant text, answers text[])
  ), ok as (
    select s.*, row_number() over (order by s.entity, s.variant, s.rarity) as rn
      from s join public.cards_entities e on e.id = s.entity and e.kind = 'group' and e.active
  ), ins as (
    insert into public.cards_catalog (card_no, num, entity_id, rarity, edition, photo_id, in_packs, part, variant)
    select v_max + ok.rn, 'BV1-' || lpad((v_max + ok.rn)::text, 4, '0'), ok.entity, ok.rarity,
           case ok.rarity when 'C' then 'std' when 'U' then 'stage' else 'holo' end, null, false, 0, ok.variant
      from ok
    returning card_no, entity_id, rarity, variant
  )
  insert into public.cards_quiz_answers (card_no, answers)
  select i.card_no, ok.answers from ins i join ok on ok.entity = i.entity_id and ok.rarity = i.rarity and ok.variant = i.variant
   where i.variant = 'quiz' and ok.answers is not null;
  select count(*) filter (where variant = 'fact'), count(*) filter (where variant = 'quiz') into v_fact, v_quiz from public.cards_catalog where variant is not null;

  select coalesce(max(card_no), 0) into v_max from public.cards_catalog;
  insert into public.cards_catalog (card_no, num, entity_id, rarity, edition, photo_id, in_packs, part, variant)
  select v_max + row_number() over (order by c.card_no), 'BV1-' || lpad((v_max + row_number() over (order by c.card_no))::text, 4, '0'), c.entity_id, 'R', 'holo', c.photo_id, false, 0, 'debut'
    from public.cards_catalog c join public.cards_entities e on e.id = c.entity_id
   where c.variant is null and c.part = 0 and c.rarity = 'C' and c.in_packs and c.photo_id is not null and e.kind = 'group' and e.active
     and exists (select 1 from public.groups g where 'group:' || g.slug = e.id and g.inception_date is not null);
  get diagnostics v_debut = row_count;

  select coalesce(max(card_no), 0) into v_max from public.cards_catalog;
  insert into public.cards_catalog (card_no, num, entity_id, rarity, edition, photo_id, in_packs, part, variant)
  select v_max + row_number() over (order by c.card_no), 'BV1-' || lpad((v_max + row_number() over (order by c.card_no))::text, 4, '0'), c.entity_id, 'R', 'holo', c.photo_id, false, 0, 'birthday'
    from public.cards_catalog c join public.cards_entities e on e.id = c.entity_id
   where c.variant is null and c.part = 0 and c.rarity = 'C' and c.in_packs and c.photo_id is not null and e.kind = 'idol' and e.active and e.qid is not null;
  get diagnostics v_birth = row_count;

  -- 6. Grants.
  revoke all on function public.cards_quiz_norm(text) from public, anon, authenticated;
  revoke all on function public.cards_variant_guard() from public, anon, authenticated;
  revoke all on function public.cards_variant_today(date, boolean) from public, anon, authenticated;
  revoke all on function public.cards_variant_open(integer, date, boolean) from public, anon, authenticated;
  revoke all on function public.cards_quiz_unlock(uuid, text, integer, text, timestamptz) from public, anon, authenticated;
  grant execute on function public.cards_quiz_norm(text) to service_role;
  grant execute on function public.cards_variant_guard() to service_role;
  grant execute on function public.cards_variant_today(date, boolean) to service_role;
  grant execute on function public.cards_variant_open(integer, date, boolean) to service_role;
  grant execute on function public.cards_quiz_unlock(uuid, text, integer, text, timestamptz) to service_role;
  if has_function_privilege('anon', 'public.cards_quiz_unlock(uuid, text, integer, text, timestamptz)', 'execute') or has_function_privilege('authenticated', 'public.cards_quiz_unlock(uuid, text, integer, text, timestamptz)', 'execute')
     or has_function_privilege('anon', 'public.cards_variant_today(date, boolean)', 'execute') or has_function_privilege('authenticated', 'public.cards_variant_today(date, boolean)', 'execute') then
    raise exception '141-new-types: a browser role can execute a function of this file, nothing changed';
  end if;
  if exists (select 1 from public.cards_catalog where variant is not null and in_packs) then
    raise exception '141-new-types: a variant row is in packs, nothing changed';
  end if;
  notify pgrst, 'reload schema';
  raise notice '141-new-types: % fact cards, % quiz cards, % debut cards, % birthday cards (none in packs; the type is off until NET_CARDS_NEW_TYPES and the draw gate)', v_fact - 0, v_quiz, v_debut, v_birth;
end $c141$;
