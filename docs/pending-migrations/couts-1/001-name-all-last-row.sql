-- COUTS-1, lane db. NOT APPLIED. To be read by kq-guardian. Optional: the code works without it.
--
-- What:   one index on public.name_all_member_results (group_id, id desc).
-- Why:    lib/name-all/server.ts asks, once an hour per group, for the newest row of the group (order by id desc limit 1). With idx_namr_group
--         alone the rows of the group are read and sorted; with this index one entry is read.
-- Rows:   none. No table, policy or function is changed.
-- Run:    alone, outside a transaction (concurrently), outside a build and not between 23:50 and 00:30 UTC.
-- Verify: select indisvalid from pg_index where indexrelid = 'public.name_all_member_results_group_id_id_idx'::regclass;   expect t
-- Undo:   001-name-all-last-row.rollback.sql

create index concurrently if not exists name_all_member_results_group_id_id_idx on public.name_all_member_results (group_id, id desc);
