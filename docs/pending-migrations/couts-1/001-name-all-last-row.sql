-- READ FIRST. 001-name-all-last-row.sql (lane COUTS-1, db). NOT APPLIED. Run once in the Supabase SQL Editor, the whole file.
-- To be read by kq-guardian before it runs. Optional: the code works the same without it.
--
-- What:   one index on public.name_all_member_results (group_id, id desc). No table, row, policy, function or grant is changed.
-- Why:    lib/name-all/server.ts asks, once an hour per group, for the newest row of the group (order by id desc limit 1). With
--         idx_namr_group alone the rows of the group are read and sorted; with this index one entry is read.
-- Lock:   a plain create index (the SQL Editor runs a file as one transaction, where "concurrently" is refused). It blocks the
--         writes of finished Name them all rounds while it builds: about 7 500 rows on 2026-10-02, well under a second. The file
--         refuses a table estimated over 200 000 rows (then build it with "concurrently", alone, outside the editor).
-- Rows:   0 inserted, updated or deleted.
-- Refused: between 23:50 and 00:30 UTC (nightly tasks), if the table is missing, if the index already exists, if the table is
--         larger than the guard below.
-- Undo:   001-name-all-last-row.rollback.sql
--
-- Verify: select indisvalid from pg_index where indexrelid = to_regclass('public.name_all_member_results_group_id_id_idx');   expect t
-- Verify: select count(*) from pg_index where indrelid = 'public.name_all_member_results'::regclass and indexrelid = to_regclass('public.name_all_member_results_group_id_id_idx');   expect 1

do $c1n$
declare
  v_utc time := (clock_timestamp() at time zone 'utc')::time;
  v_rows bigint;
begin
  if v_utc >= time '23:50' or v_utc < time '00:30' then
    raise exception 'COUTS-1 001: refused between 23:50 and 00:30 UTC (nightly tasks), run it later';
  end if;
  perform set_config('lock_timeout', '5s', true);
  perform set_config('statement_timeout', '60s', true);
  if to_regclass('public.name_all_member_results') is null then
    raise exception 'COUTS-1 001: public.name_all_member_results is missing, nothing was changed';
  end if;
  if to_regclass('public.name_all_member_results_group_id_id_idx') is not null then
    raise exception 'COUTS-1 001: the index already exists, nothing was changed (already applied?)';
  end if;
  select greatest(reltuples, 0)::bigint into v_rows from pg_class where oid = 'public.name_all_member_results'::regclass;
  if v_rows > 200000 then
    raise exception 'COUTS-1 001: about % rows, over the 200 000 guard: build the index concurrently outside the editor', v_rows;
  end if;
  create index name_all_member_results_group_id_id_idx on public.name_all_member_results (group_id, id desc);
  raise notice 'COUTS-1 001: done, index built over about % rows', v_rows;
end
$c1n$;
