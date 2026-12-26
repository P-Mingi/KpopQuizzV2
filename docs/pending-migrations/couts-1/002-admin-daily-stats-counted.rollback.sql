-- READ FIRST. 002-admin-daily-stats-counted.rollback.sql: undo of 002-admin-daily-stats-counted.sql. Run once in the Supabase SQL
-- Editor, the whole file.
--
-- Drops exactly: function public.admin_refresh_daily_stats_counted(date, date, date, jsonb). No CASCADE.
-- Lost:   nothing. admin_daily_stats keeps its rows; the next nightly run sees PGRST202 and calls admin_refresh_daily_stats(from, to)
--         of AD1, which counts plays itself (lib/admin/cron-tasks.ts). No code change is needed before or after.
-- Refused: between 23:50 and 00:30 UTC, and if the function is not there (nothing to undo).
--
-- Verify: select to_regprocedure('public.admin_refresh_daily_stats_counted(date, date, date, jsonb)') is null;   expect true
-- Verify: select to_regprocedure('public.admin_refresh_daily_stats(date, date)') is not null;   expect true

do $c1r$
declare
  v_utc time := (clock_timestamp() at time zone 'utc')::time;
begin
  if v_utc >= time '23:50' or v_utc < time '00:30' then
    raise exception 'COUTS-1 002 rollback: refused between 23:50 and 00:30 UTC, run it later';
  end if;
  perform set_config('lock_timeout', '5s', true);
  if to_regprocedure('public.admin_refresh_daily_stats_counted(date, date, date, jsonb)') is null then
    raise exception 'COUTS-1 002 rollback: the function is not there, nothing was changed';
  end if;
  drop function public.admin_refresh_daily_stats_counted(date, date, date, jsonb);
  raise notice 'COUTS-1 002 rollback: done';
end
$c1r$;
