-- KQ-FIX-1 P10b: the missing current members of ILLIT, KATSEYE, BABYMONSTER, CORTIS and Hearts2Hearts in public.idols, without any row the cards
-- guard refuses. Replaces KQ-FIX-1-P10.sql, which production refused on 2026-12-14 and which changed nothing there.
--
-- Why P10 was refused: it reactivated, among others, five rows of the cards lot 6 (CORTIS Keonho and Seonghyeon; Hearts2Hearts A-na, Ian and Ye-on).
--         The trigger cards_116_idols_guard (docs/pending-migrations/cards/116-photos-harvest.sql) refuses active = true on a lot 6 row while the person
--         is under 18 or has no birth date: "this public.idols row of the cards lot 6 stays inactive while the person is under 18 or has no birth date".
--         The guard protects the minors rule of the cards. This file never disables, drops, replaces or bypasses it: it does not even ask for those rows.
-- What:   the same sourced line-ups and the same rules as P10 (one jsonb literal below, unchanged except the "hold" marks), with three changes:
--         1. The five members marked "hold" are never written: no reactivation, no insert. A notice names each one. Their rows stay as they are.
--         2. Every other reactivation runs in its own sub-block. If the cards guard still refuses a row (a lot 6 row the integrator's read of 2026-12-14
--            did not list), that row stays inactive, a notice names it, and the file goes on. Any other error stops the whole file (nothing written).
--         3. Its own record table (public.kq_fix_1_p10b_reactivated) and its own review_reason prefix ("KQ-FIX-1-P10b:"), for its own rollback.
--         State in production read by the integrator on 2026-12-14 (active rows, rows of the cards lot 6):
--           ILLIT: Yunah, Minju, Wonhee, Iroha active; no row for Moka                      -> Moka inserted          -> 5 of 5
--           KATSEYE: Daniela, Lara, Manon, Megan, Sophia active; no row for Yoonchae          -> Yoonchae inserted      -> 6 of 6
--           BABYMONSTER: Pharita, Asa, Rami, Ahyeon active; Ruka, Rora, Chiquita inactive, not lot 6 -> 3 reactivated -> 7 of 7
--           CORTIS: James, Juhoon, Martin active; Keonho, Seonghyeon inactive, lot 6         -> held                   -> 3 of 5
--           Hearts2Hearts: Jiwoo, Yuha, Stella active; Carmen, Juun inactive, lot 6, allowed by the guard -> 2 reactivated;
--             A-na, Ian, Ye-on inactive, lot 6                                                -> held                   -> 5 of 8
--         The Name them all pages of CORTIS and Hearts2Hearts stay hidden (the code shows a page only when the active count equals the sourced line-up,
--         lib/name-all/spellings.ts SOURCED_LINEUP_GROUPS); their hubs count 3 and 5 until the held rows may become active.
-- Source: one per member, two that agree: Wikidata (P527 "has part" of the group, no end time) and the first section of the group's English Wikipedia
--         article, both read on 2026-12-13 (KQ-FIX-1 report, P10). Each inserted row says it in review_reason and gets two public.entity_sources rows.
-- How:    for each member not on hold, as P10: (a) an active, attached row: nothing is written; (b) no row: one row is inserted, active, after the
--         group's last ord, name_hangul = the stage name in Hangul, needs_review true (out of Kpopdle until its clues are filled), NO birth date (dates
--         live in the database only and are never written in a file), on conflict (group_id, name) do nothing; (c) exactly ONE row, inactive and not
--         detached: it is reactivated by its id and recorded in public.kq_fix_1_p10b_reactivated (RLS on, nothing granted to anon or authenticated);
--         (d) two or more rows, or a detached row, and none active: nothing is written and a notice says why. No birth date is read or written here.
-- Owner:  decision of 2026-12-13 (KQ-FIX-1 report, P10): the inserted rows are active although their birth date is not stored. The pages show stage
--         names and their Hangul only. Kpopdle stays clean (dle_src_kpop_idol needs not needs_review and an adult birth date).
-- Rows:   at most 7 public.idols rows touched (2 inserted, 5 reactivated by the read above) and 4 public.entity_sources rows. The real counts are the
--         notices (Messages tab).
-- Needs:  public.groups (the five slugs), public.idols with detached_at (124 and later), public.entity_sources (124). No id read on o1-dev: groups by
--         slug, members by Wikidata id or name inside their group.
--         Apply after a backup, never between 23:50 and 00:30 UTC. Then revalidate the cache tags 'groups' and 'quizzes' (hubs, Name them all).
-- Read first (read-only, no date column; if a count below differs after the file, send this result to ORCH):
--         select g.slug, i.id, i.name, i.name_hangul, i.wikidata_qid, i.active, i.detached_at from public.groups g join public.idols i on i.group_id = g.id where g.slug in ('illit', 'cortis', 'katseye', 'babymonster', 'hearts2hearts') order by g.slug, i.ord, i.id;
-- Verify: select g.slug, count(*) filter (where i.active and i.detached_at is null) from public.groups g left join public.idols i on i.group_id = g.id where g.slug in ('illit', 'cortis', 'katseye', 'babymonster', 'hearts2hearts') group by g.slug order by g.slug;   expect babymonster 7, cortis 3, hearts2hearts 5, illit 5, katseye 6 (another count: read the notices)
-- Verify: select count(*) from public.idols where review_reason like 'KQ-FIX-1-P10b:%';   expect the notice "rows added" (2 by the read of 2026-12-14)
-- Verify: select count(*), count(*) filter (where i.active) from public.kq_fix_1_p10b_reactivated r join public.idols i on i.id = r.idol_id;   expect the notice "rows reactivated" twice (5 and 5 by the read of 2026-12-14)
-- Verify: select count(*) from public.groups g join public.idols i on i.group_id = g.id where (g.slug, i.name) in (('cortis', 'Keonho'), ('cortis', 'Seonghyeon'), ('hearts2hearts', 'A-na'), ('hearts2hearts', 'Ian'), ('hearts2hearts', 'Ye-on')) and i.active;   expect 0 (the held rows stay inactive)
-- Verify: select relrowsecurity, has_table_privilege('anon', oid, 'select') or has_table_privilege('authenticated', oid, 'select') from pg_class where oid = 'public.kq_fix_1_p10b_reactivated'::regclass;   expect t, f
-- Verify: select count(*) from public.idols where review_reason like 'KQ-FIX-1-P10b:%' and (birth_date is not null or not active or not needs_review);   expect 0
-- Verify: select count(*) from public.entity_sources s join public.idols i on s.entity_type = 'idol' and s.entity_id = i.id::text where i.review_reason like 'KQ-FIX-1-P10b:%';   expect twice the notice "rows added"
-- Verify: select count(*) from (select group_id, wikidata_qid from public.idols where wikidata_qid is not null and active group by 1, 2 having count(*) > 1) d;   expect 0 (no person twice in a group)
-- Verify: select count(*) from pg_trigger where tgname = 'cards_116_idols_guard' and not tgisinternal;   expect 1 (the guard is still there, unchanged)
-- Verify: select count(*) from public.dle_src_kpop_idol s join public.idols i on i.id::text = s.entity_id where i.review_reason like 'KQ-FIX-1-P10b:%';   expect 0 (skip if the view does not exist)
-- Refuses: between 23:50 and 00:30 UTC; when public.idols, its detached_at column or public.entity_sources is missing; when one of the five groups is
--         missing; when public.kq_fix_1_p10_reactivated exists (P10 was applied after all: run KQ-FIX-1-P10.rollback.sql first, or do not run this file).
-- Undo:   KQ-FIX-1-P10b.rollback.sql (sets exactly the reactivated rows back to inactive, removes only the inserted rows that nothing references yet,
--         drops the record table).
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor; each reactivation is a sub-block of it). No temp
--         table. Idempotent: a second run adds and reactivates nothing.

do $kqp10b$
declare
  v_lineups constant jsonb := $lineups$[
  {"slug":"illit","group_qid":"Q122179261","wikipedia":"Illit rev 1391035274","members":[{"name":"Yunah","qid":"Q126923756","hangul":"윤아","match":["Yunah","Yuna"]},{"name":"Minju","qid":"Q126923757","hangul":"민주","match":["Minju"]},{"name":"Moka","qid":"Q126923758","hangul":"모카","match":["Moka"]},{"name":"Wonhee","qid":"Q126923760","hangul":"원희","match":["Wonhee"]},{"name":"Iroha","qid":"Q126923761","hangul":"이로하","match":["Iroha"]}]},
  {"slug":"cortis","group_qid":"Q135668928","wikipedia":"Cortis rev 1391321248","members":[{"name":"James","qid":"Q135963716","hangul":"제임스","match":["James","Chao James"]},{"name":"Juhoon","qid":"Q135963733","hangul":"주훈","match":["Juhoon"]},{"name":"Martin","qid":"Q135963739","hangul":"마틴","match":["Martin"]},{"name":"Seonghyeon","hold":true,"qid":"Q135963751","hangul":"성현","match":["Seonghyeon"]},{"name":"Keonho","hold":true,"qid":"Q135963581","hangul":"건호","match":["Keonho"]}]},
  {"slug":"katseye","group_qid":"Q123480242","wikipedia":"Katseye rev 1390664956","members":[{"name":"Daniela Avanzini","qid":"Q124692767","hangul":"다니엘라","match":["Daniela Avanzini","Daniela"]},{"name":"Lara Raj","qid":"Q124692773","hangul":"라라","match":["Lara Raj","Lara"]},{"name":"Manon Bannerman","qid":"Q124692741","hangul":"마농 배너맨","match":["Manon Bannerman","Manon"]},{"name":"Megan Skiendiel","qid":"Q124692787","hangul":"메간","match":["Megan Skiendiel","Megan"]},{"name":"Sophia Laforteza","qid":"Q124692753","hangul":"소피아","match":["Sophia Laforteza","Sophia"]},{"name":"Yoonchae Jeung","qid":"Q124692801","hangul":"윤채","match":["Yoonchae Jeung","Yoonchae"]}]},
  {"slug":"babymonster","group_qid":"Q115967938","wikipedia":"Babymonster rev 1390470108","members":[{"name":"Ruka","qid":"Q123554435","hangul":"루카","match":["Ruka"]},{"name":"Pharita","qid":"Q123554436","hangul":"파리타","match":["Pharita"]},{"name":"Asa","qid":"Q123554438","hangul":"아사","match":["Asa"]},{"name":"Ahyeon","qid":"Q123560890","hangul":"아현","match":["Ahyeon","Ahyun"]},{"name":"Rami","qid":"Q123554439","hangul":"라미","match":["Rami"]},{"name":"Rora","qid":"Q123554440","hangul":"로라","match":["Rora"]},{"name":"Chiquita","qid":"Q123554441","hangul":"치키타","match":["Chiquita"]}]},
  {"slug":"hearts2hearts","group_qid":"Q131746784","wikipedia":"Hearts2Hearts rev 1390610760","members":[{"name":"Carmen","qid":"Q131932321","hangul":"카르멘","match":["Carmen"]},{"name":"Jiwoo","qid":"Q131932320","hangul":"지우","match":["Jiwoo"]},{"name":"Yuha","qid":"Q131932322","hangul":"유하","match":["Yuha"]},{"name":"Stella","qid":"Q131932323","hangul":"스텔라","match":["Stella"]},{"name":"Juun","qid":"Q131932324","hangul":"주은","match":["Juun","Jueun"]},{"name":"A-na","hold":true,"qid":"Q131932325","hangul":"에이나","match":["A-na"]},{"name":"Ian","hold":true,"qid":"Q131932326","hangul":"이안","match":["Ian"]},{"name":"Ye-on","hold":true,"qid":"Q131932327","hangul":"예온","match":["Ye-on"]}]}
]$lineups$;
  v_utc time := (now() at time zone 'utc')::time;
  g jsonb;
  m jsonb;
  v_gid integer;
  v_ord integer;
  v_id integer;
  v_hits integer;
  v_active_hits integer;
  v_inactive_hits integer;
  v_ids text;
  v_n integer;
  v_active integer;
  v_added integer := 0;
  v_there integer := 0;
  v_reactivated integer := 0;
  v_left integer := 0;
  v_held integer := 0;
  v_refused integer := 0;
  v_norm text[];
begin
  perform set_config('lock_timeout', '5s', true);
  if v_utc >= time '23:50' or v_utc < time '00:30' then
    raise exception 'KQ-FIX-1-P10b: refused between 23:50 and 00:30 UTC (the daily rollover)';
  end if;
  if to_regclass('public.idols') is null or to_regclass('public.groups') is null or to_regclass('public.entity_sources') is null then
    raise exception 'KQ-FIX-1-P10b: public.groups, public.idols or public.entity_sources is missing';
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'idols' and column_name = 'detached_at') then
    raise exception 'KQ-FIX-1-P10b: public.idols has no detached_at column';
  end if;
  if to_regclass('public.kq_fix_1_p10_reactivated') is not null then
    raise exception 'KQ-FIX-1-P10b: public.kq_fix_1_p10_reactivated exists, so KQ-FIX-1-P10.sql was applied: run KQ-FIX-1-P10.rollback.sql first, or do not run this file; nothing changed';
  end if;
  lock table public.idols in share row exclusive mode;

  create table if not exists public.kq_fix_1_p10b_reactivated (
    idol_id integer primary key,
    slug text not null,
    name text not null,
    reactivated_at timestamptz not null default now()
  );
  comment on table public.kq_fix_1_p10b_reactivated is 'KQ-FIX-1 P10b (2026-12-14): the public.idols rows the file set active again, for KQ-FIX-1-P10b.rollback.sql, which drops this table.';
  alter table public.kq_fix_1_p10b_reactivated enable row level security;
  revoke all on public.kq_fix_1_p10b_reactivated from public, anon, authenticated;

  for g in select value from jsonb_array_elements(v_lineups) loop
    select id into v_gid from public.groups where slug = g->>'slug';
    if v_gid is null then
      raise exception 'KQ-FIX-1-P10b: no public.groups row for %', g->>'slug';
    end if;
    select coalesce(max(ord), 0) into v_ord from public.idols where group_id = v_gid;

    for m in select value from jsonb_array_elements(g->'members') loop
      select array_agg(lower(regexp_replace(x, '[^A-Za-z0-9]', '', 'g'))) into v_norm from jsonb_array_elements_text(m->'match') as x;
      select count(*), count(*) filter (where i.active and i.detached_at is null), count(*) filter (where not i.active and i.detached_at is null),
             min(i.id), string_agg(i.id::text, ', ' order by i.id)
      into v_hits, v_active_hits, v_inactive_hits, v_id, v_ids
      from public.idols i
      where i.group_id = v_gid
        and (i.wikidata_qid = m->>'qid'
             or lower(regexp_replace(i.name, '[^A-Za-z0-9]', '', 'g')) = any (v_norm)
             or lower(regexp_replace(coalesce(i.name_romanized, ''), '[^A-Za-z0-9]', '', 'g')) = any (v_norm)
             or (m->>'hangul' is not null and i.name_hangul = m->>'hangul'));
      if v_active_hits > 0 then
        v_there := v_there + 1;
        continue;
      end if;
      if coalesce((m->>'hold')::boolean, false) then
        -- a row of the cards lot 6 the guard refuses: never asked for, never inserted
        v_held := v_held + 1;
        raise notice 'KQ-FIX-1-P10b: % % held: kept as it is for the cards guard (% matching rows, ids %), nothing written', g->>'slug', m->>'name', v_hits, coalesce(v_ids, 'none');
        continue;
      end if;
      if v_hits > 0 then
        if v_hits = 1 and v_inactive_hits = 1 then
          -- the only row of this member is inactive and attached: it is the member, bring it back by its id, in a sub-block
          begin
            insert into public.kq_fix_1_p10b_reactivated (idol_id, slug, name) values (v_id, g->>'slug', m->>'name') on conflict (idol_id) do nothing;
            update public.idols set active = true where id = v_id and not active and detached_at is null;
            get diagnostics v_n = row_count;
            if v_n = 1 then
              v_reactivated := v_reactivated + 1;
              raise notice 'KQ-FIX-1-P10b: % % reactivated idols id %', g->>'slug', m->>'name', v_id;
            end if;
          exception when raise_exception then
            if sqlerrm like '116-photos-harvest:%' then
              v_refused := v_refused + 1;
              raise notice 'KQ-FIX-1-P10b: % % kept inactive: the cards guard refused idols id % (%)', g->>'slug', m->>'name', v_id, sqlerrm;
            else
              raise;
            end if;
          end;
        else
          v_left := v_left + 1;
          raise notice 'KQ-FIX-1-P10b: % % left alone: % matching rows (ids %), none active and attached, nothing written', g->>'slug', m->>'name', v_hits, v_ids;
        end if;
        continue;
      end if;

      v_ord := v_ord + 1;
      v_id := null;
      insert into public.idols (group_id, name, name_hangul, wikidata_qid, active, ord, needs_review, review_reason)
      values (v_gid, m->>'name', m->>'hangul', m->>'qid', true, v_ord, true,
              format('KQ-FIX-1-P10b: current member per Wikidata %s (P527 of %s, no end time) and en.wikipedia %s, read 2026-12-13; Kpopdle clues not filled',
                     m->>'qid', g->>'group_qid', g->>'wikipedia'))
      on conflict (group_id, name) do nothing
      returning id into v_id;
      if v_id is null then
        v_there := v_there + 1;
        continue;
      end if;
      insert into public.entity_sources (entity_type, entity_id, field, source, source_ref, fetched_at)
      values ('idol', v_id::text, 'wikidata_qid', 'wikidata', m->>'qid', timestamptz '2026-12-13 12:00:00+00'),
             ('idol', v_id::text, 'active', 'wikidata', (g->>'group_qid') || ' P527', timestamptz '2026-12-13 12:00:00+00')
      on conflict (entity_type, entity_id, field, source) do nothing;
      v_added := v_added + 1;
    end loop;

    select count(*) into v_active from public.idols where group_id = v_gid and active and detached_at is null;
    raise notice 'KQ-FIX-1-P10b: % holds % active rows, the sourced line-up has %', g->>'slug', v_active, jsonb_array_length(g->'members');
  end loop;

  if exists (select 1 from public.idols where review_reason like 'KQ-FIX-1-P10b:%' and birth_date is not null) then
    raise exception 'KQ-FIX-1-P10b: a row of this file holds a birth date';
  end if;
  raise notice 'KQ-FIX-1-P10b: rows added %, rows reactivated %, members already there %, members left alone (several or detached rows) %, held for the cards guard %, refused by the cards guard %',
    v_added, v_reactivated, v_there, v_left, v_held, v_refused;
end $kqp10b$;
