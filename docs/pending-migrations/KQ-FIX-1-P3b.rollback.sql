-- KQ-FIX-1-P3b.rollback.sql (KpopQuiz, lot KQ-FIX-1 item P3, 2026-12-14; undoes KQ-FIX-1-P3b.sql)
--
-- What:   in ONE DO block, puts back every row KQ-FIX-1-P3b.sql changed, from public.kq_fix_1_p3b_backup: idols 74 active again, the name
--         '(G)I-DLE' of g-i-dle (only when P3b renamed it), question 3 of enhypen-debut-and-beyond-quiz as it was (answer "7"), its quiz_explanations row as it was
--         (deleted when there was none), the quiz_bank copy, the content and matchup_count of the three name_all_members games; then drops
--         the backup table. A row changed since KQ-FIX-1-P3b (by the admin or another file) is left alone with a notice, and the table is kept.
-- Scope:  no XP, level, streak or badge. The Kpopdle bank and the cards tables were not touched by KQ-FIX-1-P3b.
-- Verify: select to_regclass('public.kq_fix_1_p3b_backup') is null;   expect t (f when a notice says a row was left alone)
-- Verify: select active from public.idols where id = 74;   expect t
-- Verify: select name from public.groups where slug = 'g-i-dle';   expect (G)I-DLE (i-dle when it was already i-dle before P3b)
-- Verify: select questions -> 2 ->> 'correct' from public.quizzes where id = '554ff188-f878-4abb-aea5-6bdbd414950d';   expect 2
-- Verify: select slug, matchup_count from public.games where slug in ('name-all-nct-127', 'name-all-enhypen', 'name-all-newjeans') order by slug;   expect 7, 9, 5
-- Refuses: between 23:50 and 00:30 UTC.
-- o1-transaction: single, ONE DO block. A row put back leaves the backup table; the table is dropped once empty. Idempotent: a second run
--         retries only the rows left alone, and says there is nothing to undo once the table is gone.

do $kqp3br$
declare
  v_utc time := (now() at time zone 'UTC')::time;
  c_quiz constant uuid := '554ff188-f878-4abb-aea5-6bdbd414950d';
  r record;
  v_left integer := 0;
  v_before integer := 0;
  v_q jsonb;
begin
  perform set_config('lock_timeout', '5s', true);
  if v_utc >= time '23:50' or v_utc < time '00:30' then
    raise exception 'KQ-FIX-1-P3b rollback: refused between 23:50 and 00:30 UTC (it is % UTC now), nothing changed', to_char(v_utc, 'HH24:MI');
  end if;
  if to_regclass('public.kq_fix_1_p3b_backup') is null then
    raise notice 'KQ-FIX-1-P3b rollback: nothing to undo (no public.kq_fix_1_p3b_backup)';
    return;
  end if;
  lock table public.idols, public.groups, public.quizzes, public.games in share row exclusive mode;

  for r in execute 'select what, old from public.kq_fix_1_p3b_backup order by what' loop
    if r.what = 'idols:74' then
      update public.idols set active = (r.old ->> 'active')::boolean, updated_at = now() where id = 74 and not active;
      if not found then v_left := v_left + 1; raise notice 'KQ-FIX-1-P3b rollback: idols 74 is active already, left alone'; end if;
    elsif r.what = 'groups:g-i-dle' then
      update public.groups set name = r.old ->> 'name' where slug = 'g-i-dle' and name = 'i-dle';
      if not found then v_left := v_left + 1; raise notice 'KQ-FIX-1-P3b rollback: g-i-dle is no longer named i-dle, left alone'; end if;
    elsif r.what = 'quizzes:' || c_quiz::text then
      select questions into v_q from public.quizzes where id = c_quiz;
      if v_q -> 2 ->> 'correct' = '1' and v_q -> 2 ->> 'fun_fact' = 'Heeseung left the group in March 2026.' then
        update public.quizzes set questions = jsonb_set(questions, '{2}', r.old -> 'question') where id = c_quiz;
      else
        v_left := v_left + 1; raise notice 'KQ-FIX-1-P3b rollback: the ENHYPEN question changed since, left alone';
      end if;
    elsif r.what = 'quiz_explanations:' || c_quiz::text || ':2' then
      if to_regclass('public.quiz_explanations') is not null then
        if r.old is null then
          execute 'delete from public.quiz_explanations where quiz_id = $1 and q_index = 2 and lot = ''KQ-FIX-1-P3b''' using c_quiz;
        else
          execute 'update public.quiz_explanations e set question = $2 ->> ''question'', answer = $2 ->> ''answer'', explanation = $2 ->> ''explanation'',
                     source_url = $2 ->> ''source_url'', status = $2 ->> ''status'', lot = $2 ->> ''lot'', updated_at = now()
                   where e.quiz_id = $1 and e.q_index = 2 and e.lot = ''KQ-FIX-1-P3b'''
            using c_quiz, r.old;
        end if;
      end if;
    elsif r.what like 'quiz_bank:%' then
      execute 'update public.quiz_bank set questions = $2 where id::text = $1' using substr(r.what, 11), r.old -> 'questions';
    elsif r.what like 'games:%' then
      update public.games g set content = r.old -> 'content', matchup_count = (r.old ->> 'matchup_count')::integer, updated_at = (r.old ->> 'updated_at')::timestamptz
        where g.id = substr(r.what, 7)::uuid and g.matchup_count = (r.old ->> 'matchup_count')::integer - 1
          and jsonb_array_length(g.content -> 'members') = (r.old ->> 'matchup_count')::integer - 1;
      if not found then v_left := v_left + 1; raise notice 'KQ-FIX-1-P3b rollback: game % changed since, left alone', substr(r.what, 7); end if;
    end if;
    -- a row put back leaves the backup, so a second run only retries the rows left alone
    if v_left = v_before then
      execute 'delete from public.kq_fix_1_p3b_backup where what = $1' using r.what;
    end if;
    v_before := v_left;
  end loop;

  if v_left = 0 then
    drop table public.kq_fix_1_p3b_backup;
    raise notice 'KQ-FIX-1-P3b rollback: every row is back, backup table dropped';
  else
    raise notice 'KQ-FIX-1-P3b rollback: % row(s) left alone, backup table kept', v_left;
  end if;
end
$kqp3br$;
