-- C03-posts.rollback.sql: undoes C03-posts.sql (COMMUNITY-1, lane A).
-- Refused while C07 is still applied (roll back C07 first): C07 depends on the objects of this file.
-- Refused while a post or a comment exists: dropping the tables would delete fans' writing. Delete or export them first.
-- Drops the 15 RPCs, the cm_c03_* helpers, the hearts trigger, the policies and the six tables (cm_post_edits, cm_hearts, cm_polls and
-- cm_poll_votes follow their posts). Touches nothing else. Idempotent: a second run changes nothing.
-- o1-transaction: single, ONE DO block.

do $cm03r$
declare
  v_n bigint;
  v_f text;
begin
  perform set_config('lock_timeout', '5s', true);
  -- CM-1b SEC1: C07 (the deletion trigger and cm_erase_user) calls the objects of this file; it must be rolled back first.
  if exists (select 1 from pg_trigger where tgname = 'cm_profiles_before_delete' and not tgisinternal) or to_regprocedure('public.cm_erase_user(uuid)') is not null then
    raise exception 'C03 rollback refused: C07 is still applied, roll back C07 first';
  end if;

  if to_regclass('public.cm_posts') is not null then
    execute 'select count(*) from public.cm_posts' into v_n;
    if v_n > 0 then raise exception 'C03 rollback refused: % post rows exist', v_n; end if;
  end if;
  if to_regclass('public.cm_comments') is not null then
    execute 'select count(*) from public.cm_comments' into v_n;
    if v_n > 0 then raise exception 'C03 rollback refused: % comment rows exist', v_n; end if;
  end if;
  if to_regclass('public.cm_hearts') is not null then
    execute 'select count(*) from public.cm_hearts' into v_n;
    if v_n > 0 then raise exception 'C03 rollback refused: % heart rows exist', v_n; end if;
  end if;

  if to_regclass('public.cm_hearts') is not null then execute 'drop trigger if exists cm_hearts_count on public.cm_hearts'; end if;
  for v_f in
    select p.oid::regprocedure::text from pg_proc p
     where p.pronamespace = 'public'::regnamespace
       and (p.proname like 'cm\_c03\_%'
            or p.proname in ('cm_post_create', 'cm_post_edit', 'cm_post_delete', 'cm_post_pin', 'cm_comment', 'cm_comment_edit', 'cm_comment_delete', 'cm_heart', 'cm_poll_vote',
                             'cm_board', 'cm_get_post', 'cm_post_comments', 'cm_comment_children', 'cm_my_export', 'cm_legacy_post'))
  loop
    execute format('drop function if exists %s', v_f);
  end loop;

  drop table if exists public.cm_poll_votes;
  drop table if exists public.cm_polls;
  drop table if exists public.cm_hearts;
  drop table if exists public.cm_comments;
  drop table if exists public.cm_post_edits;
  drop table if exists public.cm_posts;

  select count(*) into v_n from pg_class where relnamespace = 'public'::regnamespace and relname in ('cm_posts', 'cm_post_edits', 'cm_comments', 'cm_hearts', 'cm_polls', 'cm_poll_votes');
  if v_n <> 0 then raise exception 'C03 rollback self-check: % tables remain', v_n; end if;
end $cm03r$;
