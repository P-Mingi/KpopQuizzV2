-- READ FIRST
-- Undo of 03-anime-explanations-batch-2.sql (ADSENSE-2 lot B, batch 2). Run it in the Supabase SQL Editor (one DO block).
-- What it does: for each of the 18 quizzes in public.anime_explanations_backup_batch2, puts back the exact questions jsonb, question_count
-- and ready flag it had before the forward file, deletes the quiz_explanations rows of lot adsense-2-b2 of these quizzes (178 rows), then
-- drops the backup table. Nothing else changes (no created_at, plays, players, status, other quiz).
-- Refuses: between 23:50 and 00:30 UTC; without the backup table (nothing to undo); when a quiz's questions are no longer the
-- ones the forward file wrote (edited since: restoring would erase that edit; settle it by hand first); when the counts differ.
-- Expected: 18 quizzes restored, 178 rows deleted, the backup table gone.
-- Undo of this undo: run 03-anime-explanations-batch-2.sql again.
do $migration$
declare
  v_t time := (now() at time zone 'UTC')::time;
  c_lot constant text := 'adsense-2-b2';
  v_n int;
  v_del int;
  v_upd int;
begin
  perform set_config('lock_timeout', '5s', true);
  if v_t >= time '23:50' or v_t < time '00:30' then
    raise exception 'adsense-2 batch 2 rollback: refused between 23:50 and 00:30 UTC (it is % UTC), nothing is changed', to_char(v_t, 'HH24:MI');
  end if;
  if to_regclass('public.anime_explanations_backup_batch2') is null then
    raise exception 'adsense-2 batch 2 rollback: public.anime_explanations_backup_batch2 is missing, nothing to undo';
  end if;
  if to_regclass('public.anime_quiz_release') is null or to_regclass('public.quiz_explanations') is null then
    raise exception 'adsense-2 batch 2 rollback: public.anime_quiz_release or public.quiz_explanations is missing, nothing is changed';
  end if;
  select count(*) into v_n from public.anime_explanations_backup_batch2;
  if v_n <> 18 then
    raise exception 'adsense-2 batch 2 rollback: % backup rows, not 18, nothing is changed', v_n;
  end if;
  perform 1 from public.quizzes q join public.anime_explanations_backup_batch2 b on b.quiz_id = q.id for update of q;
  select count(*) into v_n
    from public.anime_explanations_backup_batch2 b join public.quizzes q on q.id = b.quiz_id
   where q.questions is distinct from b.questions_after;
  if v_n <> 0 then
    raise exception 'adsense-2 batch 2 rollback: % quizzes were edited after the forward file, nothing is changed', v_n;
  end if;

  update public.quizzes q set questions = b.questions, question_count = b.question_count
    from public.anime_explanations_backup_batch2 b
   where b.quiz_id = q.id and (q.questions is distinct from b.questions or q.question_count is distinct from b.question_count);
  update public.anime_quiz_release r set ready = b.ready
    from public.anime_explanations_backup_batch2 b
   where b.quiz_id = r.quiz_id and r.ready is distinct from b.ready;
  delete from public.quiz_explanations x
   using public.anime_explanations_backup_batch2 b
   where x.quiz_id = b.quiz_id and x.lot = c_lot;
  get diagnostics v_del = row_count;
  if v_del <> 178 then
    raise exception 'adsense-2 batch 2 rollback: % explanation rows found, not 178, nothing is changed', v_del;
  end if;

  select count(*) into v_n
    from public.anime_explanations_backup_batch2 b
    left join public.quizzes q on q.id = b.quiz_id
    left join public.anime_quiz_release r on r.quiz_id = b.quiz_id
   where q.questions is distinct from b.questions or q.question_count is distinct from b.question_count or r.ready is distinct from b.ready;
  if v_n <> 0 then
    raise exception 'adsense-2 batch 2 rollback: % quizzes not restored, nothing is changed', v_n;
  end if;
  drop table public.anime_explanations_backup_batch2;
end
$migration$;
-- Verify: select to_regclass('public.anime_explanations_backup_batch2') is null;   expect true
-- Verify: select count(*) from public.quiz_explanations where lot = 'adsense-2-b2';   expect 0
-- Verify: select sum(jsonb_array_length(q.questions)) from public.quizzes q where q.slug in ('which-one-is-not-a-shinigami-death-note-odd-one-out', 'peanuts-meremere-and-sweet-tooths-spy-x-family-food-quiz', 'raising-the-flag-one-piece-basics', 'dragon-ball-basics-toriyama-toei-and-the-monkey-king', 'first-gate-solo-leveling-for-newcomers', 'gate-check-solo-leveling-true-or-false', 'journeys-beginning-frieren-basics', 'which-name-does-not-belong-frieren-mages-demons-and-songs', 'the-alchemists-first-lesson-fma-basics', 'which-one-is-not-a-homunculus-fullmetal-alchemist-odd-one-out', 'the-notebook-hits-the-ground-death-note-basics', 'joestars-and-their-rivals-who-is-this', 'ora-or-muda-jojo-true-or-false', 'a-fake-family-on-day-one-spy-x-family-basics', 'pirate-feast-meals-drinks-and-sanjis-kitchen-in-one-piece', 'dragon-ball-cast-call-who-is-this-fighter', 'pull-the-cord-chainsaw-man-basics', 'which-one-doesnt-belong-chainsaw-man-devils-hunters-and-songs') and q.site_id = 'anime';   expect 178
