-- KQ-FIX-1 P10: the missing current members of ILLIT, CORTIS, KATSEYE, BABYMONSTER and Hearts2Hearts in public.idols.
--
-- What:   adds the current members that public.idols does not hold yet for these five groups, active, so the hub, the line-up
--         count and the new Name them all pages show the real line-up: ILLIT 5, CORTIS 5, KATSEYE 6, BABYMONSTER 7, Hearts2Hearts 8.
--         Production holds 4, 3, 5, 4 and 3 active rows (integrator read of 2026-12-13).
-- Source: one per member, two that agree: Wikidata (P527 "has part" of the group, no end time) and the first section of the group's
--         English Wikipedia article ("The group consists of N members:"), both read on 2026-12-13. Each row says it in
--         review_reason (member item, group item, article revision) and gets two public.entity_sources rows (wikidata_qid, active).
--         The Wikidata ids were fetched, never typed (KQ-FIX-1 report, P10).
-- How:    one jsonb literal below. For each member: a row of the same group with the same Wikidata id, or the same name once case,
--         spaces and hyphens are dropped (stage name, Wikidata label, first name, a common romanization), or the same Hangul, means
--         the member is there: nothing is written, and an inactive row stays inactive (notice). Otherwise one row is inserted:
--         active, after the group's last ord, name_hangul = the stage name in Hangul (the Wikidata Korean label; for three CORTIS
--         members, whose labels are full birth names, the Korean Wikipedia article, rev 42948286), needs_review true (out of
--         Kpopdle until its clues are filled, as 099 did), NO birth date (dates live in the database only and are never written
--         in a file; policy idols_public_read shows active rows). on conflict (group_id, name) do nothing.
-- Why:    /illit-name-all-members and the four others answer 404 or would say "Name all 4 ILLIT members"; the hubs count 4 for 5.
--         The code shows a new Name them all page only when the group's active count equals the sourced line-up.
-- Owner:  decision of 2026-12-13 (KQ-FIX-1 report, P10): these rows are active although their birth date is not stored and some
--         members are under 18. This departs from the rule of 021d and of check V-K2 row 5 ("no active idol is a minor or has no
--         birth date"): after this file, V-K2 row 5 reads KO with the number of these rows. Kpopdle stays clean (its view
--         dle_src_kpop_idol needs not needs_review and an adult birth date). The pages show stage names and their Hangul only, and no
--         per-member stat while a member is under 18 or has no stored date (rulebook 6.2).
-- Rows:   at most 31 public.idols rows and 62 public.entity_sources rows. The real counts are the notices (Messages tab).
-- Needs:  public.groups (the five slugs), public.idols with detached_at (124 and later), public.entity_sources (124).
--         Apply after a backup, never between 23:50 and 00:30 UTC. Then revalidate the cache tag 'groups' (hubs, Name them all).
-- Verify: select g.slug, count(*) filter (where i.active and i.detached_at is null) from public.groups g left join public.idols i on i.group_id = g.id where g.slug in ('illit', 'cortis', 'katseye', 'babymonster', 'hearts2hearts') group by g.slug order by g.slug;   expect babymonster 7, cortis 5, hearts2hearts 8, illit 5, katseye 6 (another count: read the notices; that group's Name them all page stays a 404 until it matches)
-- Verify: select count(*) from public.idols where review_reason like 'KQ-FIX-1-P10:%';   expect the notice "rows added" (at most 31)
-- Verify: select count(*) from public.idols where review_reason like 'KQ-FIX-1-P10:%' and (birth_date is not null or not active or not needs_review);   expect 0
-- Verify: select count(*) from public.entity_sources s join public.idols i on s.entity_type = 'idol' and s.entity_id = i.id::text where i.review_reason like 'KQ-FIX-1-P10:%';   expect twice the notice "rows added"
-- Verify: select count(*) from (select group_id, wikidata_qid from public.idols where wikidata_qid is not null and active group by 1, 2 having count(*) > 1) d;   expect 0 (no person twice in a group)
-- Verify: select count(*) from public.dle_src_kpop_idol s join public.idols i on i.id::text = s.entity_id where i.review_reason like 'KQ-FIX-1-P10:%';   expect 0 (none of these rows in Kpopdle; skip if the view does not exist)
-- Refuses: between 23:50 and 00:30 UTC; when public.idols, its detached_at column or public.entity_sources is missing; when one of the five groups is missing.
-- Undo:   KQ-FIX-1-P10.rollback.sql (removes only the rows of this file that nothing references yet).
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run adds nothing.

do $kqp10$
declare
  v_lineups constant jsonb := $lineups$[
  {"slug":"illit","group_qid":"Q122179261","wikipedia":"Illit rev 1391035274","members":[{"name":"Yunah","qid":"Q126923756","hangul":"윤아","match":["Yunah","Yuna"]},{"name":"Minju","qid":"Q126923757","hangul":"민주","match":["Minju"]},{"name":"Moka","qid":"Q126923758","hangul":"모카","match":["Moka"]},{"name":"Wonhee","qid":"Q126923760","hangul":"원희","match":["Wonhee"]},{"name":"Iroha","qid":"Q126923761","hangul":"이로하","match":["Iroha"]}]},
  {"slug":"cortis","group_qid":"Q135668928","wikipedia":"Cortis rev 1391321248","members":[{"name":"James","qid":"Q135963716","hangul":"제임스","match":["James","Chao James"]},{"name":"Juhoon","qid":"Q135963733","hangul":"주훈","match":["Juhoon"]},{"name":"Martin","qid":"Q135963739","hangul":"마틴","match":["Martin"]},{"name":"Seonghyeon","qid":"Q135963751","hangul":"성현","match":["Seonghyeon"]},{"name":"Keonho","qid":"Q135963581","hangul":"건호","match":["Keonho"]}]},
  {"slug":"katseye","group_qid":"Q123480242","wikipedia":"Katseye rev 1390664956","members":[{"name":"Daniela Avanzini","qid":"Q124692767","hangul":"다니엘라","match":["Daniela Avanzini","Daniela"]},{"name":"Lara Raj","qid":"Q124692773","hangul":"라라","match":["Lara Raj","Lara"]},{"name":"Manon Bannerman","qid":"Q124692741","hangul":"마농 배너맨","match":["Manon Bannerman","Manon"]},{"name":"Megan Skiendiel","qid":"Q124692787","hangul":"메간","match":["Megan Skiendiel","Megan"]},{"name":"Sophia Laforteza","qid":"Q124692753","hangul":"소피아","match":["Sophia Laforteza","Sophia"]},{"name":"Yoonchae Jeung","qid":"Q124692801","hangul":"윤채","match":["Yoonchae Jeung","Yoonchae"]}]},
  {"slug":"babymonster","group_qid":"Q115967938","wikipedia":"Babymonster rev 1390470108","members":[{"name":"Ruka","qid":"Q123554435","hangul":"루카","match":["Ruka"]},{"name":"Pharita","qid":"Q123554436","hangul":"파리타","match":["Pharita"]},{"name":"Asa","qid":"Q123554438","hangul":"아사","match":["Asa"]},{"name":"Ahyeon","qid":"Q123560890","hangul":"아현","match":["Ahyeon","Ahyun"]},{"name":"Rami","qid":"Q123554439","hangul":"라미","match":["Rami"]},{"name":"Rora","qid":"Q123554440","hangul":"로라","match":["Rora"]},{"name":"Chiquita","qid":"Q123554441","hangul":"치키타","match":["Chiquita"]}]},
  {"slug":"hearts2hearts","group_qid":"Q131746784","wikipedia":"Hearts2Hearts rev 1390610760","members":[{"name":"Carmen","qid":"Q131932321","hangul":"카르멘","match":["Carmen"]},{"name":"Jiwoo","qid":"Q131932320","hangul":"지우","match":["Jiwoo"]},{"name":"Yuha","qid":"Q131932322","hangul":"유하","match":["Yuha"]},{"name":"Stella","qid":"Q131932323","hangul":"스텔라","match":["Stella"]},{"name":"Juun","qid":"Q131932324","hangul":"주은","match":["Juun","Jueun"]},{"name":"A-na","qid":"Q131932325","hangul":"에이나","match":["A-na"]},{"name":"Ian","qid":"Q131932326","hangul":"이안","match":["Ian"]},{"name":"Ye-on","qid":"Q131932327","hangul":"예온","match":["Ye-on"]}]}
]$lineups$;
  v_utc time := (now() at time zone 'utc')::time;
  g jsonb;
  m jsonb;
  v_gid integer;
  v_ord integer;
  v_id integer;
  v_hits integer;
  v_active_hit boolean;
  v_active integer;
  v_added integer := 0;
  v_there integer := 0;
  v_inactive integer := 0;
  v_norm text[];
begin
  if v_utc >= time '23:50' or v_utc < time '00:30' then
    raise exception 'KQ-FIX-1-P10: refused between 23:50 and 00:30 UTC (the daily rollover)';
  end if;
  if to_regclass('public.idols') is null or to_regclass('public.groups') is null or to_regclass('public.entity_sources') is null then
    raise exception 'KQ-FIX-1-P10: public.groups, public.idols or public.entity_sources is missing';
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'idols' and column_name = 'detached_at') then
    raise exception 'KQ-FIX-1-P10: public.idols has no detached_at column';
  end if;
  lock table public.idols in share row exclusive mode;

  for g in select value from jsonb_array_elements(v_lineups) loop
    select id into v_gid from public.groups where slug = g->>'slug';
    if v_gid is null then
      raise exception 'KQ-FIX-1-P10: no public.groups row for %', g->>'slug';
    end if;
    select coalesce(max(ord), 0) into v_ord from public.idols where group_id = v_gid;

    for m in select value from jsonb_array_elements(g->'members') loop
      select array_agg(lower(regexp_replace(x, '[^A-Za-z0-9]', '', 'g'))) into v_norm from jsonb_array_elements_text(m->'match') as x;
      select count(*), coalesce(bool_or(i.active and i.detached_at is null), false) into v_hits, v_active_hit
      from public.idols i
      where i.group_id = v_gid
        and (i.wikidata_qid = m->>'qid'
             or lower(regexp_replace(i.name, '[^A-Za-z0-9]', '', 'g')) = any (v_norm)
             or lower(regexp_replace(coalesce(i.name_romanized, ''), '[^A-Za-z0-9]', '', 'g')) = any (v_norm)
             or (m->>'hangul' is not null and i.name_hangul = m->>'hangul'));
      if v_hits > 0 then
        if v_active_hit then
          v_there := v_there + 1;
        else
          v_inactive := v_inactive + 1;
          raise notice 'KQ-FIX-1-P10: % % has an inactive row only, left as it is (not reactivated)', g->>'slug', m->>'name';
        end if;
        continue;
      end if;

      v_ord := v_ord + 1;
      v_id := null;
      insert into public.idols (group_id, name, name_hangul, wikidata_qid, active, ord, needs_review, review_reason)
      values (v_gid, m->>'name', m->>'hangul', m->>'qid', true, v_ord, true,
              format('KQ-FIX-1-P10: current member per Wikidata %s (P527 of %s, no end time) and en.wikipedia %s, read 2026-12-13; Kpopdle clues not filled',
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
    raise notice 'KQ-FIX-1-P10: % holds % active rows, the sourced line-up has %', g->>'slug', v_active, jsonb_array_length(g->'members');
  end loop;

  if exists (select 1 from public.idols where review_reason like 'KQ-FIX-1-P10:%' and birth_date is not null) then
    raise exception 'KQ-FIX-1-P10: a row of this file holds a birth date';
  end if;
  raise notice 'KQ-FIX-1-P10: rows added %, members already there %, inactive rows left inactive %', v_added, v_there, v_inactive;
end $kqp10$;
