-- READ FIRST. 001-name-all-last-row.rollback.sql: undo of 001-name-all-last-row.sql. Run once in the Supabase SQL Editor, the whole file.
--
-- Drops exactly: index public.name_all_member_results_group_id_id_idx. The code works the same without it.
-- Refused: between 23:50 and 00:30 UTC, and if the index is not there (nothing to undo).
--
-- Verify: select to_regclass('public.name_all_member_results_group_id_id_idx') is null;   expect true

do $c1nr$
declare
  v_utc time := (clock_timestamp() at time zone 'utc')::time;
begin
  if v_utc >= time '23:50' or v_utc < time '00:30' then
    raise exception 'COUTS-1 001 rollback: refused between 23:50 and 00:30 UTC, run it later';
  end if;
  perform set_config('lock_timeout', '5s', true);
  if to_regclass('public.name_all_member_results_group_id_id_idx') is null then
    raise exception 'COUTS-1 001 rollback: the index is not there, nothing was changed';
  end if;
  drop index public.name_all_member_results_group_id_id_idx;
  raise notice 'COUTS-1 001 rollback: done';
end
$c1nr$;
