-- Undo of 001-name-all-last-row.sql. Run alone, outside a transaction. The code works the same without the index.
drop index concurrently if exists public.name_all_member_results_group_id_id_idx;
