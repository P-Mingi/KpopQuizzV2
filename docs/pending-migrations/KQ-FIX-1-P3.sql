-- KQ-FIX-1-P3.sql (KpopQuiz, lot KQ-FIX-1 item P3, 2026-12-13; undone by KQ-FIX-1-P3.rollback.sql)
--
-- What:   in ONE DO block, five fixes of the line-ups and names fans saw wrong:
--         1. public.idols id 74 (Taeil, NCT 127): active = false (owner brief of 2026-12-13).
--         2. public.groups slug g-i-dle: name '(G)I-DLE' becomes 'i-dle' (the group's name since 2025; the slug and the URL stay).
--         3. /q/enhypen-debut-and-beyond-quiz, question 3 "How many members does ENHYPEN have?": the right answer becomes "6" (index 1, it was
--            "7"), fun_fact "Heeseung left the group in March 2026." Source: Sports Kyunghyang, Mar 10, 2026, "Heeseung of ENHYPEN to leave the
--            group", https://sports.khan.co.kr/en/article/202603101617007 (the agency's notice; ENHYPEN goes on as a six-member act). Second
--            source: Wikidata and Wikipedia list Heeseung as a former member (apps/quiz/src/lib/personality/rosters.json, read 2026-10-15).
--            When public.quiz_explanations exists, the question gets that explanation and source (status verified, lot KQ-FIX-1-P3); when
--            public.quiz_bank holds the quiz, its copy of the question gets the same answer, fun_fact and source.
--         4. The member tiles of three group hubs read public.games.content (name_all_members games written by hand in April 2026):
--            Taeil leaves name-all-nct-127, Heeseung name-all-enhypen, Danielle name-all-newjeans, and matchup_count follows (9 to 8, 7 to 6,
--            5 to 4). Heeseung and Danielle: Wikidata and Wikipedia both list them as former members (rosters.json, the "former" list).
--         5. A backup table, public.kq_fix_1_p3_backup, holds every row as it was before, for the rollback (RLS on, no policy, nothing
--            granted to anon or authenticated). The rollback puts the rows back and drops it.
-- Scope:  no XP, level, streak or badge is recomputed; past plays keep their scores. The Kpopdle bank (public.dle_entities) is a copy refreshed
--         by hand (dle_refresh_entities): this file does not refresh it and no scheduled day changes. The cards tables keep their own names.
-- Before: a backup of the database (Supabase dashboard). Then this file, then the deploy of o1/kq-fix-1 (its cache keys are new, so the first
--         read after the deploy is fresh). Applied after the deploy instead: the pages catch up within 6 hours (catalog cache) and the code
--         already writes i-dle and leaves the former members out of the tiles (lib/groups/renamed.ts, lib/personality/rosters.ts).
-- Guards: every row must still be the one read on o1-dev on 2026-12-13, else nothing is written. A second run fails on the backup table and
--         changes nothing.
-- Refuses: between 23:50 and 00:30 UTC. A check after the writes that fails rolls the whole file back.
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). No temp table.
--
-- Verify: select active from public.idols where id = 74;   expect f
-- Verify: select name from public.groups where slug = 'g-i-dle';   expect i-dle
-- Verify: select questions -> 2 ->> 'correct', questions -> 2 -> 'options' ->> 1, questions -> 2 ->> 'fun_fact' from public.quizzes where id = '554ff188-f878-4abb-aea5-6bdbd414950d';   expect 1 | 6 | Heeseung left the group in March 2026.
-- Verify: select slug, matchup_count, jsonb_array_length(content -> 'members') from public.games where slug in ('name-all-nct-127', 'name-all-enhypen', 'name-all-newjeans') order by slug;   expect name-all-enhypen 6 6, name-all-nct-127 8 8, name-all-newjeans 4 4
-- Verify: select count(*) from public.games g, jsonb_array_elements(g.content -> 'members') m where g.slug in ('name-all-nct-127', 'name-all-enhypen', 'name-all-newjeans') and m ->> 'name' in ('Taeil', 'Heeseung', 'Danielle');   expect 0
-- Verify: select count(*) from public.kq_fix_1_p3_backup;   expect 6, plus 1 when public.quiz_explanations exists, plus 1 per quiz_bank row of the quiz
-- Verify: select relrowsecurity from pg_class where oid = 'public.kq_fix_1_p3_backup'::regclass;   expect t
-- Verify: select has_table_privilege('anon', 'public.kq_fix_1_p3_backup', 'select') or has_table_privilege('authenticated', 'public.kq_fix_1_p3_backup', 'select');   expect f
-- Verify: after applying, revalidate the cache tags 'groups' and 'quizzes' (hubs, line-ups, the ENHYPEN quiz); until then the old answers can stay served up to their TTL

do $kqp3$
declare
  v_utc time := (now() at time zone 'UTC')::time;
  c_quiz constant uuid := '554ff188-f878-4abb-aea5-6bdbd414950d';
  c_question constant text := 'How many members does ENHYPEN have?';
  c_fact constant text := 'Heeseung left the group in March 2026.';
  c_expl constant text := 'Heeseung left the group in March 2026, and ENHYPEN goes on as a six-member act.';
  c_source constant text := 'https://sports.khan.co.kr/en/article/202603101617007';
  v_games constant jsonb := '[
    {"id": "41dbb6f1-9965-4723-a2cb-7766df05ac86", "slug": "name-all-nct-127", "group_id": 1012, "drop": "Taeil", "before": 9},
    {"id": "ac86e1ca-6380-4492-ba0d-256f1d67134f", "slug": "name-all-enhypen", "group_id": 1015, "drop": "Heeseung", "before": 7},
    {"id": "e5f40c01-2f25-4a4c-8e0a-952631b070a8", "slug": "name-all-newjeans", "group_id": 1006, "drop": "Danielle", "before": 5}
  ]'::jsonb;
  x jsonb;
  b record;
  v_q jsonb;
  v_i integer;
  v_n integer;
begin
  perform set_config('lock_timeout', '5s', true);
  if v_utc >= time '23:50' or v_utc < time '00:30' then
    raise exception 'KQ-FIX-1-P3: refused between 23:50 and 00:30 UTC (it is % UTC now), nothing changed', to_char(v_utc, 'HH24:MI');
  end if;
  if to_regclass('public.kq_fix_1_p3_backup') is not null then
    raise exception 'KQ-FIX-1-P3: already applied (public.kq_fix_1_p3_backup exists), nothing changed';
  end if;
  lock table public.idols, public.groups, public.quizzes, public.games in share row exclusive mode;

  -- 1. Every row must still be the one read on 2026-12-13.
  if not exists (select 1 from public.idols where id = 74 and name = 'Taeil' and group_id = 1012 and active) then
    raise exception 'KQ-FIX-1-P3: idols 74 is no longer the active Taeil of group 1012, nothing changed';
  end if;
  if not exists (select 1 from public.groups where slug = 'g-i-dle' and name = '(G)I-DLE') then
    raise exception 'KQ-FIX-1-P3: groups g-i-dle is no longer named (G)I-DLE, nothing changed';
  end if;
  select questions into v_q from public.quizzes where id = c_quiz and slug = 'enhypen-debut-and-beyond-quiz';
  if v_q is null or v_q -> 2 ->> 'question' is distinct from c_question or v_q -> 2 -> 'options' is distinct from '["5", "6", "7", "8"]'::jsonb
     or v_q -> 2 ->> 'correct' is distinct from '2' then
    raise exception 'KQ-FIX-1-P3: question 3 of enhypen-debut-and-beyond-quiz is no longer the one read on 2026-12-13, nothing changed';
  end if;
  for x in select t.value from jsonb_array_elements(v_games) as t(value) loop
    if not exists (
      select 1 from public.games g
      where g.id = (x ->> 'id')::uuid and g.slug = x ->> 'slug' and g.group_id = (x ->> 'group_id')::integer and g.game_type = 'name_all_members'
        and g.matchup_count = (x ->> 'before')::integer and jsonb_array_length(g.content -> 'members') = (x ->> 'before')::integer
        and exists (select 1 from jsonb_array_elements(g.content -> 'members') m where m ->> 'name' = x ->> 'drop')
    ) then
      raise exception 'KQ-FIX-1-P3: game % is no longer the one read on 2026-12-13 (% members with %), nothing changed', x ->> 'slug', x ->> 'before', x ->> 'drop';
    end if;
  end loop;

  -- 2. The backup.
  create table public.kq_fix_1_p3_backup (
    what text primary key,
    old jsonb,
    saved_at timestamptz not null default now()
  );
  comment on table public.kq_fix_1_p3_backup is 'KQ-FIX-1 P3 (2026-12-13): the rows as they were, for KQ-FIX-1-P3.rollback.sql, which drops this table.';
  alter table public.kq_fix_1_p3_backup enable row level security;
  revoke all on public.kq_fix_1_p3_backup from public, anon, authenticated;
  insert into public.kq_fix_1_p3_backup (what, old) select 'idols:74', jsonb_build_object('active', active) from public.idols where id = 74;
  insert into public.kq_fix_1_p3_backup (what, old) select 'groups:g-i-dle', jsonb_build_object('name', name) from public.groups where slug = 'g-i-dle';
  insert into public.kq_fix_1_p3_backup (what, old) values ('quizzes:' || c_quiz::text, jsonb_build_object('question', v_q -> 2));
  insert into public.kq_fix_1_p3_backup (what, old)
    select 'games:' || g.id::text, jsonb_build_object('content', g.content, 'matchup_count', g.matchup_count, 'updated_at', g.updated_at)
    from public.games g where g.id in (select (t.value ->> 'id')::uuid from jsonb_array_elements(v_games) as t(value));

  -- 3. Taeil and i-dle.
  update public.idols set active = false, updated_at = now() where id = 74 and active;
  update public.groups set name = 'i-dle' where slug = 'g-i-dle' and name = '(G)I-DLE';

  -- 4. The ENHYPEN question (only its answer and fun_fact; the other questions are left as they are).
  update public.quizzes
    set questions = jsonb_set(jsonb_set(questions, '{2,correct}', '1'::jsonb), '{2,fun_fact}', to_jsonb(c_fact))
    where id = c_quiz;
  if to_regclass('public.quiz_explanations') is not null then
    execute 'insert into public.kq_fix_1_p3_backup (what, old)
               select ''quiz_explanations:'' || $1::text || '':2'', (select to_jsonb(e) from public.quiz_explanations e where e.quiz_id = $1 and e.q_index = 2)'
      using c_quiz;
    execute 'insert into public.quiz_explanations as e (quiz_id, q_index, question, answer, explanation, source_url, status, lot)
               values ($1, 2, $2, ''6'', $3, $4, ''verified'', ''KQ-FIX-1-P3'')
             on conflict (quiz_id, q_index) do update set question = excluded.question, answer = excluded.answer, explanation = excluded.explanation,
               source_url = excluded.source_url, status = ''verified'', lot = excluded.lot, updated_at = now()'
      using c_quiz, c_question, c_expl, c_source;
  end if;
  if to_regclass('public.quiz_bank') is not null then
    for b in execute 'select id, questions from public.quiz_bank where published_quiz_id = $1' using c_quiz loop
      select t.ord - 1 into v_i from jsonb_array_elements(b.questions) with ordinality as t(value, ord)
        where t.value ->> 'question' = c_question and t.value -> 'options' = '["5", "6", "7", "8"]'::jsonb limit 1;
      if v_i is not null then
        execute 'insert into public.kq_fix_1_p3_backup (what, old) values ($1, $2)' using 'quiz_bank:' || b.id::text, jsonb_build_object('questions', b.questions);
        execute 'update public.quiz_bank set questions = $2 where id = $1'
          using b.id, jsonb_set(jsonb_set(jsonb_set(b.questions, array[v_i::text, 'correct'], '1'::jsonb), array[v_i::text, 'fun_fact'], to_jsonb(c_fact)),
                                array[v_i::text, 'source'], to_jsonb(c_source));
      end if;
    end loop;
  end if;

  -- 5. The three line-ups.
  for x in select t.value from jsonb_array_elements(v_games) as t(value) loop
    update public.games g
      set content = jsonb_set(g.content, '{members}',
            (select coalesce(jsonb_agg(m.value order by m.ord), '[]'::jsonb) from jsonb_array_elements(g.content -> 'members') with ordinality as m(value, ord)
             where m.value ->> 'name' is distinct from x ->> 'drop')),
          matchup_count = (x ->> 'before')::integer - 1,
          updated_at = now()
      where g.id = (x ->> 'id')::uuid;
  end loop;

  -- 6. Checks after the writes (a failure rolls everything back).
  if (select active from public.idols where id = 74) then raise exception 'KQ-FIX-1-P3 check: idols 74 is still active'; end if;
  if (select name from public.groups where slug = 'g-i-dle') is distinct from 'i-dle' then raise exception 'KQ-FIX-1-P3 check: g-i-dle is not named i-dle'; end if;
  select questions into v_q from public.quizzes where id = c_quiz;
  if v_q -> 2 ->> 'correct' is distinct from '1' or v_q -> 2 -> 'options' ->> 1 is distinct from '6' or v_q -> 2 ->> 'fun_fact' is distinct from c_fact then
    raise exception 'KQ-FIX-1-P3 check: the ENHYPEN question is not right';
  end if;
  select count(*) into v_n from public.games g, jsonb_array_elements(g.content -> 'members') m
    where g.id in (select (t.value ->> 'id')::uuid from jsonb_array_elements(v_games) as t(value)) and m ->> 'name' in ('Taeil', 'Heeseung', 'Danielle');
  if v_n <> 0 then raise exception 'KQ-FIX-1-P3 check: % former member(s) still in the line-ups', v_n; end if;
  if exists (select 1 from public.games g where g.id in (select (t.value ->> 'id')::uuid from jsonb_array_elements(v_games) as t(value))
             and g.matchup_count <> jsonb_array_length(g.content -> 'members')) then
    raise exception 'KQ-FIX-1-P3 check: a matchup_count differs from its line-up';
  end if;
  if has_table_privilege('anon', 'public.kq_fix_1_p3_backup', 'select') or has_table_privilege('authenticated', 'public.kq_fix_1_p3_backup', 'select') then
    raise exception 'KQ-FIX-1-P3 check: a browser role can read the backup table';
  end if;
  raise notice 'KQ-FIX-1-P3: applied (Taeil inactive, i-dle, ENHYPEN answer 6, three line-ups); backup rows: %', (select count(*) from public.kq_fix_1_p3_backup);
end
$kqp3$;
