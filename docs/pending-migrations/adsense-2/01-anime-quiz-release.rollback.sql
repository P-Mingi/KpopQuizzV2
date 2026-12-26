-- READ FIRST
-- Undo of 01-anime-quiz-release.sql: drops the three functions and the two tables it created. The site keeps its list of pending
-- quizzes for 5 minutes: run it when a short gap in the quiz lists is acceptable. The site then lists and indexes every
-- Team quiz again, as before. It loses which quizzes the cron had released. No quiz, play or account is touched.
-- Verify: select to_regprocedure('public.anime_quiz_pending(public.quizzes)') is null;   expect true
-- Verify: select to_regprocedure('public.anime_release_hold()') is null;   expect true
-- Verify: select to_regclass('public.anime_quiz_release') is null;   expect true
-- Verify: select to_regclass('public.anime_release_settings') is null;   expect true
do $rollback$
declare
  v_t time := (now() at time zone 'UTC')::time;
begin
  perform set_config('lock_timeout', '5s', true);
  if v_t >= time '23:50' or v_t < time '00:30' then
    raise exception 'adsense-2 release rollback: refused between 23:50 and 00:30 UTC, run it later';
  end if;
  drop function if exists public.anime_release_next(timestamptz, timestamptz);
  drop function if exists public.anime_quiz_pending(public.quizzes);
  drop function if exists public.anime_release_hold();
  drop table if exists public.anime_release_settings;
  drop table if exists public.anime_quiz_release;
end
$rollback$;
