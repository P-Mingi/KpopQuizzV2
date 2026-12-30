-- READ FIRST
-- Undo of 02-anime-explanations-batch-1.sql (ADSENSE-2 lot B, batch 1). Run it in the Supabase SQL Editor (one DO block).
-- What it does: for each of the 22 quizzes in public.anime_explanations_backup_batch1, puts back the exact questions jsonb, question_count
-- and ready flag it had before the forward file, deletes the quiz_explanations rows of lot adsense-2-b1 of these quizzes (218 rows), then
-- drops the backup table. Nothing else changes (no created_at, plays, players, status, other quiz).
-- Refuses: between 23:50 and 00:30 UTC; without the backup table (nothing to undo); when a quiz's questions are no longer the
-- ones the forward file wrote (edited since: restoring would erase that edit; settle it by hand first); when the counts differ.
-- Expected: 22 quizzes restored, 218 rows deleted, the backup table gone.
-- Undo of this undo: run 02-anime-explanations-batch-1.sql again.
do $migration$
declare
  v_t time := (now() at time zone 'UTC')::time;
  c_lot constant text := 'adsense-2-b1';
  v_n int;
  v_del int;
  v_upd int;
begin
  perform set_config('lock_timeout', '5s', true);
  if v_t >= time '23:50' or v_t < time '00:30' then
    raise exception 'adsense-2 batch 1 rollback: refused between 23:50 and 00:30 UTC (it is % UTC), nothing is changed', to_char(v_t, 'HH24:MI');
  end if;
  if to_regclass('public.anime_explanations_backup_batch1') is null then
    raise exception 'adsense-2 batch 1 rollback: public.anime_explanations_backup_batch1 is missing, nothing to undo';
  end if;
  if to_regclass('public.anime_quiz_release') is null or to_regclass('public.quiz_explanations') is null then
    raise exception 'adsense-2 batch 1 rollback: public.anime_quiz_release or public.quiz_explanations is missing, nothing is changed';
  end if;
  select count(*) into v_n from public.anime_explanations_backup_batch1;
  if v_n <> 22 then
    raise exception 'adsense-2 batch 1 rollback: % backup rows, not 22, nothing is changed', v_n;
  end if;
  perform 1 from public.quizzes q join public.anime_explanations_backup_batch1 b on b.quiz_id = q.id for update of q;
  select count(*) into v_n
    from public.anime_explanations_backup_batch1 b join public.quizzes q on q.id = b.quiz_id
   where q.questions is distinct from b.questions_after;
  if v_n <> 0 then
    raise exception 'adsense-2 batch 1 rollback: % quizzes were edited after the forward file, nothing is changed', v_n;
  end if;

  update public.quizzes q set questions = b.questions, question_count = b.question_count
    from public.anime_explanations_backup_batch1 b
   where b.quiz_id = q.id and (q.questions is distinct from b.questions or q.question_count is distinct from b.question_count);
  update public.anime_quiz_release r set ready = b.ready
    from public.anime_explanations_backup_batch1 b
   where b.quiz_id = r.quiz_id and r.ready is distinct from b.ready;
  delete from public.quiz_explanations x
   using public.anime_explanations_backup_batch1 b
   where x.quiz_id = b.quiz_id and x.lot = c_lot;
  get diagnostics v_del = row_count;
  if v_del <> 218 then
    raise exception 'adsense-2 batch 1 rollback: % explanation rows found, not 218, nothing is changed', v_del;
  end if;

  select count(*) into v_n
    from public.anime_explanations_backup_batch1 b
    left join public.quizzes q on q.id = b.quiz_id
    left join public.anime_quiz_release r on r.quiz_id = b.quiz_id
   where q.questions is distinct from b.questions or q.question_count is distinct from b.question_count or r.ready is distinct from b.ready;
  if v_n <> 0 then
    raise exception 'adsense-2 batch 1 rollback: % quizzes not restored, nothing is changed', v_n;
  end if;
  drop table public.anime_explanations_backup_batch1;
end
$migration$;
-- Verify: select to_regclass('public.anime_explanations_backup_batch1') is null;   expect true
-- Verify: select count(*) from public.quiz_explanations where lot = 'adsense-2-b1';   expect 0
-- Verify: select sum(jsonb_array_length(q.questions)) from public.quizzes q where q.slug in ('demon-slayer-starter-kit-corps-basics', 'faces-of-konoha-who-is-this-ninja', 'naruto-from-zero-the-friendly-start', 'plus-ultra-starter-my-hero-academia-basics', 'u-a-class-1-a-roll-call-who-is-this-hero', 'meet-the-corps-name-the-demon-slayer', 'tokyo-jujutsu-high-roll-call', 'first-steps-into-jujutsu-kaisen', 'tokyo-revengers-delinquents-in-three-clues-who-is-this', 'bonten-bloody-halloween-and-the-final-rewrite-tokyo-revengers-hard-quiz', 'consorts-officials-and-servants-apothecary-diaries-who-is-who', 'inside-the-rear-palace-apothecary-diaries-basics', 'crows-on-court-who-plays-where', 'ready-set-spike-haikyu-basics', 'egos-on-the-pitch-who-is-who', 'strikers-handbook-blue-lock-basics', 'behind-the-madhouse-curtain-screens-songs-and-films', 'exam-day-hunter-x-hunter-for-beginners', 'first-steps-behind-the-walls-attack-on-titan-basics', 'survey-corps-and-cadets-name-the-character', 'asterisk-to-mask-bleach-staff-songs-and-films', 'substitute-start-bleach-for-newcomers') and q.site_id = 'anime';   expect 219
-- Verify: select jsonb_array_length(questions) from public.quizzes where slug = 'faces-of-konoha-who-is-this-ninja' and site_id = 'anime';   expect 10
-- Verify: select question_count from public.quizzes where slug = 'faces-of-konoha-who-is-this-ninja' and site_id = 'anime';   expect 10
