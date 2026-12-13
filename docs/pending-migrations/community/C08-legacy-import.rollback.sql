-- C08-legacy-import.rollback.sql: deletes exactly the posts imported by C08 (legacy_ref 'thread:<id>' or 'blog:<id>') and, by cascade, their comments,
-- hearts, polls and edit history (also what fans added under them since: run it before the community opens, or accept that loss). The posts
-- of the daily thread (legacy_ref 'daily:...') and every other post are untouched; the legacy rows were never changed.
-- AUTOMOD-1: the filter queue rows C08 filed for held imports (source filter, no reporter) go with them; the rollback is refused when one is under legal hold.
-- o1-transaction: single, ONE DO block.

do $cm08r$
begin
  perform set_config('lock_timeout', '5s', true);
  if to_regclass('public.cm_posts') is null then raise exception 'C08 rollback: cm_posts is missing'; end if;
  if to_regclass('public.cm_reports') is not null then
    if exists (select 1 from public.cm_reports r where r.legal_hold and r.source = 'filter' and (
         (r.target_type = 'post' and r.target_id in (select p.id::text from public.cm_posts p where p.legacy_ref like 'thread:%' or p.legacy_ref like 'blog:%'))
      or (r.target_type = 'comment' and r.target_id in (select c.id::text from public.cm_comments c join public.cm_posts p on p.id = c.post_id where p.legacy_ref like 'thread:%' or p.legacy_ref like 'blog:%')))) then
      raise exception 'C08 rollback refused: a queue row of an imported text is under legal hold';
    end if;
    delete from public.cm_reports r where r.source = 'filter' and (
         (r.target_type = 'post' and r.target_id in (select p.id::text from public.cm_posts p where p.legacy_ref like 'thread:%' or p.legacy_ref like 'blog:%'))
      or (r.target_type = 'comment' and r.target_id in (select c.id::text from public.cm_comments c join public.cm_posts p on p.id = c.post_id where p.legacy_ref like 'thread:%' or p.legacy_ref like 'blog:%')));
  end if;
  delete from public.cm_posts where legacy_ref like 'thread:%' or legacy_ref like 'blog:%';
  if exists (select 1 from public.cm_posts where legacy_ref like 'thread:%' or legacy_ref like 'blog:%') then raise exception 'C08 rollback: imported posts are still there'; end if;
end $cm08r$;
