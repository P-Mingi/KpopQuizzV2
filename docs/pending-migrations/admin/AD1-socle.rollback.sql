-- AD1-socle.rollback.sql: undo of AD1-socle.sql. Run once in the Supabase SQL Editor, the whole file.
--
-- Drops exactly: function public.admin_refresh_daily_stats(date, date) and the tables public.admin_actions,
--   public.account_suspensions, public.admin_daily_stats, public.admin_cron_runs, with their indexes and sequences.
--   No CASCADE: an object someone added on top of them stops the file.
-- Lost: admin_daily_stats (recomputed from the source tables, which are not touched, by applying AD1 again) and
--   admin_cron_runs (each task writes its line again at its next run).
-- Refused: if admin_actions or account_suspensions holds a row (written by the panel, not by AD1: the journal and
--   the reason and end of each suspension would be lost, and suspended accounts would stay blocked with no record);
--   between 23:50 and 00:30 UTC; if AD1 is not applied.
-- Before running it: take the app code that reads these objects out of production first.
--
-- Verify: select count(*) from unnest(array['public.admin_actions', 'public.admin_daily_stats', 'public.account_suspensions', 'public.admin_cron_runs']) t where to_regclass(t) is not null;   expect 0
-- Verify: select to_regprocedure('public.admin_refresh_daily_stats(date, date)') is null;   expect true

do $ad1r$
declare
  v_utc time := (clock_timestamp() at time zone 'utc')::time;
begin
  if v_utc >= time '23:50' or v_utc < time '00:30' then
    raise exception 'AD1 rollback: refused between 23:50 and 00:30 UTC, run it later';
  end if;
  perform set_config('lock_timeout', '5s', true);
  if to_regclass('public.admin_actions') is null or to_regclass('public.account_suspensions') is null
     or to_regclass('public.admin_daily_stats') is null or to_regclass('public.admin_cron_runs') is null then
    raise exception 'AD1 rollback: AD1 is not (fully) applied, nothing was changed';
  end if;

  -- Locked first, so no row can arrive between the count and the drop.
  lock table public.admin_actions, public.account_suspensions in access exclusive mode;
  if exists (select 1 from public.admin_actions) then
    raise exception 'AD1 rollback: refused, admin_actions holds % journal line(s)', (select count(*) from public.admin_actions);
  end if;
  if exists (select 1 from public.account_suspensions) then
    raise exception 'AD1 rollback: refused, account_suspensions holds % row(s)', (select count(*) from public.account_suspensions);
  end if;

  drop function public.admin_refresh_daily_stats(date, date);
  drop table public.admin_actions;
  drop table public.account_suspensions;
  drop table public.admin_daily_stats;
  drop table public.admin_cron_runs;
end
$ad1r$;
