-- READ FIRST
-- Undo of 04-anime-explanations-batch-3.sql (ADSENSE-2 lot 04). Run it in the Supabase SQL Editor (one DO block).
-- What it does: for each of the 18 quizzes in public.anime_explanations_backup_batch3, puts back the exact questions jsonb, question_count
-- and ready flag it had before the forward file, deletes the quiz_explanations rows of lot adsense-2-b3 of these quizzes (170 rows), then
-- drops the backup table. Nothing else changes (no created_at, plays, players, status, other quiz).
-- Refuses: between 23:50 and 00:30 UTC; without the backup table (nothing to undo); when a quiz's questions are no longer the
-- ones the forward file wrote (edited since: restoring would erase that edit; settle it by hand first); when the counts differ.
-- Expected: 18 quizzes restored, 170 rows deleted, the backup table gone.
-- Undo of this undo: run 04-anime-explanations-batch-3.sql again.
do $migration$
declare
  v_t time := (now() at time zone 'UTC')::time;
  c_lot constant text := 'adsense-2-b3';
  v_n int;
  v_del int;
  v_upd int;
begin
  perform set_config('lock_timeout', '5s', true);
  if v_t >= time '23:50' or v_t < time '00:30' then
    raise exception 'adsense-2 batch 3 rollback: refused between 23:50 and 00:30 UTC (it is % UTC), nothing is changed', to_char(v_t, 'HH24:MI');
  end if;
  if to_regclass('public.anime_explanations_backup_batch3') is null then
    raise exception 'adsense-2 batch 3 rollback: public.anime_explanations_backup_batch3 is missing, nothing to undo';
  end if;
  if to_regclass('public.anime_quiz_release') is null or to_regclass('public.quiz_explanations') is null then
    raise exception 'adsense-2 batch 3 rollback: public.anime_quiz_release or public.quiz_explanations is missing, nothing is changed';
  end if;
  select count(*) into v_n from public.anime_explanations_backup_batch3;
  if v_n <> 18 then
    raise exception 'adsense-2 batch 3 rollback: % backup rows, not 18, nothing is changed', v_n;
  end if;
  perform 1 from public.quizzes q join public.anime_explanations_backup_batch3 b on b.quiz_id = q.id for update of q;
  select count(*) into v_n
    from public.anime_explanations_backup_batch3 b join public.quizzes q on q.id = b.quiz_id
   where q.questions is distinct from b.questions_after;
  if v_n <> 0 then
    raise exception 'adsense-2 batch 3 rollback: % quizzes were edited after the forward file, nothing is changed', v_n;
  end if;

  update public.quizzes q set questions = b.questions, question_count = b.question_count
    from public.anime_explanations_backup_batch3 b
   where b.quiz_id = q.id and (q.questions is distinct from b.questions or q.question_count is distinct from b.question_count);
  update public.anime_quiz_release r set ready = b.ready
    from public.anime_explanations_backup_batch3 b
   where b.quiz_id = r.quiz_id and r.ready is distinct from b.ready;
  delete from public.quiz_explanations x
   using public.anime_explanations_backup_batch3 b
   where x.quiz_id = b.quiz_id and x.lot = c_lot;
  get diagnostics v_del = row_count;
  if v_del <> 170 then
    raise exception 'adsense-2 batch 3 rollback: % explanation rows found, not 170, nothing is changed', v_del;
  end if;

  select count(*) into v_n
    from public.anime_explanations_backup_batch3 b
    left join public.quizzes q on q.id = b.quiz_id
    left join public.anime_quiz_release r on r.quiz_id = b.quiz_id
   where q.questions is distinct from b.questions or q.question_count is distinct from b.question_count or r.ready is distinct from b.ready;
  if v_n <> 0 then
    raise exception 'adsense-2 batch 3 rollback: % quizzes not restored, nothing is changed', v_n;
  end if;
  drop table public.anime_explanations_backup_batch3;
end
$migration$;
-- Verify: select to_regclass('public.anime_explanations_backup_batch3') is null;   expect true
-- Verify: select count(*) from public.quiz_explanations where lot = 'adsense-2-b3';   expect 0
-- Verify: select sum(jsonb_array_length(q.questions)) from public.quizzes q where q.slug in ('taste-test-apothecary-diaries-true-or-false', 'attack-on-titan-true-or-false-wall-edition', 'karakura-roll-call-who-is-this', 'offside-check-blue-lock-true-or-false', 'kick-back-chainsaw-man-staff-songs-and-studio', 'task-force-roll-call-death-note-who-is-who', 'the-old-hero-party-and-after-who-is-this', 'brothers-mentors-and-soldiers-who-is-this', 'net-check-haikyu-true-or-false', 'the-hunter-exam-roll-call-who-is-this', 'roundabout-and-beyond-jojo-songs-and-studios', 'jujutsu-kaisen-true-or-false-cursed-facts', 'my-hero-academia-true-or-false-plus-ultra-edition', 'naruto-true-or-false-ninja-edition', 'straw-hats-and-early-rivals-one-piece-who-is-who', 'solo-leveling-in-three-clues-works-seasons-songs-and-places', 'cover-story-or-truth-spy-x-family-true-or-false', 'real-or-made-up-tokyo-revengers-captains-gangs-and-songs') and q.site_id = 'anime';   expect 173
