-- READ FIRST
-- Undo of 04-anime-daily-explanations.sql. Run it in the Supabase SQL Editor (one DO block).
-- What it does: drops the triggers trg_anime_bank_explanations and trg_anime_daily_ready, puts back on anime_quiz_release the
-- ready value recorded in public.anime_bank_explanations_ready for every row this file set (nothing else in that table moves; a quiz the release
-- cron already released stays released), deletes the quiz_explanations rows of lot adsense-2-daily-1 that the copy logged as copied (the
-- count must equal the log), drops the three functions and public.anime_bank_explanations_ready, public.anime_bank_explanations_log, public.anime_bank_explanations.
-- Nothing else changes: quizzes, quiz_bank, qotd_log and every other explanation row stay as they are; a daily quiz already
-- published stays published, only without these explanations.
-- Refuses: between 23:50 and 00:30 UTC; without public.anime_bank_explanations (nothing to undo); when the lot's rows differ from the log.
-- Note: a daily quiz set ready and not yet released goes back to pending with ready = false (its value before this file).
-- Undo of this undo: run 04-anime-daily-explanations.sql again (its catch-up copies the published rows again).
do $migration$
declare
  v_t time := (now() at time zone 'UTC')::time;
  c_lot constant text := 'adsense-2-daily-1';
  v_logged int;
  v_del int;
  v_set int;
  v_rec int;
begin
  perform set_config('lock_timeout', '5s', true);
  if v_t >= time '23:50' or v_t < time '00:30' then
    raise exception 'adsense-2 daily rollback: refused between 23:50 and 00:30 UTC (it is % UTC), nothing is changed', to_char(v_t, 'HH24:MI');
  end if;
  if to_regclass('public.anime_bank_explanations') is null or to_regclass('public.anime_bank_explanations_log') is null or to_regclass('public.anime_bank_explanations_ready') is null then
    raise exception 'adsense-2 daily rollback: public.anime_bank_explanations is missing, nothing to undo';
  end if;
  drop trigger if exists trg_anime_bank_explanations on public.quiz_bank;
  drop trigger if exists trg_anime_daily_ready on public.anime_quiz_release;
  select count(*) into v_rec from public.anime_bank_explanations_ready;
  update public.anime_quiz_release r set ready = y.ready_before
    from public.anime_bank_explanations_ready y where y.quiz_id = r.quiz_id and r.ready is distinct from y.ready_before;
  if exists (select 1 from public.anime_bank_explanations_ready y join public.anime_quiz_release r on r.quiz_id = y.quiz_id where r.ready is distinct from y.ready_before) then
    raise exception 'adsense-2 daily rollback: a ready value was not put back, nothing is changed';
  end if;
  raise notice 'adsense-2 daily rollback: % release rows had their ready value put back', v_rec;
  select coalesce(sum(l.rows), 0) into v_logged from public.anime_bank_explanations_log l where l.outcome = 'copied';
  delete from public.quiz_explanations x
   where x.lot = c_lot and exists (select 1 from public.anime_bank_explanations_log l where l.outcome = 'copied' and l.quiz_id = x.quiz_id);
  get diagnostics v_del = row_count;
  if v_del <> v_logged or exists (select 1 from public.quiz_explanations x where x.lot = c_lot) then
    raise exception 'adsense-2 daily rollback: % rows of lot % found, % logged as copied, nothing is changed', v_del, c_lot, v_logged;
  end if;
  drop function public.anime_bank_explanations_on_publish();
  drop function public.anime_daily_ready_on_hold();
  drop function public.anime_bank_explanations_copy(uuid);
  drop table public.anime_bank_explanations_ready;
  drop table public.anime_bank_explanations_log;
  drop table public.anime_bank_explanations;
end
$migration$;
-- Verify: select to_regclass('public.anime_bank_explanations') is null and to_regclass('public.anime_bank_explanations_log') is null and to_regclass('public.anime_bank_explanations_ready') is null;   expect true
-- Verify: select count(*) from pg_trigger where tgname in ('trg_anime_bank_explanations', 'trg_anime_daily_ready');   expect 0
-- Verify: select count(*) from pg_proc where proname in ('anime_bank_explanations_copy', 'anime_bank_explanations_on_publish', 'anime_daily_ready_on_hold');   expect 0
-- Verify: select count(*) from public.quiz_explanations where lot = 'adsense-2-daily-1';   expect 0
