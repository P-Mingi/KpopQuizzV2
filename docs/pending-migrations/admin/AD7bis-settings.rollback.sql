-- AD7bis-settings.rollback.sql: undo of AD7bis-settings.sql. Run once in the Supabase SQL Editor, the whole file.
--
-- Drops exactly: the table public.admin_settings (and its index). No CASCADE.
-- Lost: who set a switch last, and when. Without the table every switch is "on".
-- Refused: if a switch is off (dropping the table would turn that room on again: switch it on first, or decide to
--   delete its row); between 23:50 and 00:30 UTC; if AD7bis is not applied.
--
-- Verify: select to_regclass('public.admin_settings') is null;   expect true

do $ad7br$
declare
  v_utc time := (clock_timestamp() at time zone 'utc')::time;
begin
  if v_utc >= time '23:50' or v_utc < time '00:30' then
    raise exception 'AD7bis rollback: refused between 23:50 and 00:30 UTC, run it later';
  end if;
  perform set_config('lock_timeout', '5s', true);
  if to_regclass('public.admin_settings') is null then
    raise exception 'AD7bis rollback: AD7bis is not applied, nothing was changed';
  end if;
  lock table public.admin_settings in access exclusive mode;
  if exists (select 1 from public.admin_settings where not enabled) then
    raise exception 'AD7bis rollback: refused, % switch(es) are off', (select count(*) from public.admin_settings where not enabled);
  end if;
  drop table public.admin_settings;
end
$ad7br$;
