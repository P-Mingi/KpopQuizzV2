-- C08-legacy-import.rollback.sql: deletes exactly the posts imported by C08 (legacy_ref 'thread:<id>' or 'essay:<id>') and, by cascade, their comments,
-- hearts, polls and edit history (also what fans added under them since: run it before the community opens, or accept that loss). The posts
-- of the daily thread (legacy_ref 'daily:...') and every other post are untouched; the legacy rows were never changed.
-- o1-transaction: single, ONE DO block.

do $cm08r$
begin
  perform set_config('lock_timeout', '5s', true);
  if to_regclass('public.cm_posts') is null then raise exception 'C08 rollback: cm_posts is missing'; end if;
  delete from public.cm_posts where legacy_ref like 'thread:%' or legacy_ref like 'essay:%';
  if exists (select 1 from public.cm_posts where legacy_ref like 'thread:%' or legacy_ref like 'essay:%') then raise exception 'C08 rollback: imported posts are still there'; end if;
end $cm08r$;
