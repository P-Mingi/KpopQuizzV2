-- C07-deletion.sql (COMMUNITY-1, lane A; plan 9.9 last row, 11.9, 11.12)
--
-- What:   makes the account deletion (the passport deletion of 016 and 017, and admin_delete_account) take the community with it.
--         Creates the internal function cm_erase_user(uuid) and a BEFORE DELETE trigger cm_profiles_before_delete on public.profiles that
--         calls it. For the fan being deleted: every message and comment becomes a tombstone ("deleted fan": text, GIF, entities and
--         author wiped, the row stays so threads keep their shape); every post is wiped and marked deleted (title "[deleted]", comments stay
--         readable, no longer indexable or featured); memberships, sanctions, reactions, read marks, hearts, poll votes, event reminders,
--         space votes, moderator applications, appeals, blocks (both directions), filter hits, rate buckets, digest records, member notes
--         about them, community notifications, the private age row and the community profile are deleted; the name of the fan is removed
--         from the "sources" of other fans' notifications; a report they filed or that names them loses the link to them; the member
--         count of each space they were in goes down by one.
-- Choice: a BEFORE DELETE trigger on profiles, not an extension of passport_run_deletion. passport_run_deletion ends in admin_delete_account,
--         which deletes auth.users, and profiles and every "on delete cascade" table follow, so the trigger runs on every path (the passport
--         deletion, the admin delete, a manual delete) and none of the md5-guarded production functions is edited. The same row-level
--         cascade could not wipe the TEXT of a message or comment whose author column is "set null": the trigger can, before the row is
--         orphaned. The audit log (cm_mod_actions) keeps plain uuid columns with no foreign key (it is append-only, a "set null" would be an
--         UPDATE it refuses) and keeps its rows for 24 months, then cm_daily purges them. The owner account is refused (cm:forbidden).
-- Guards: the file refuses unless passport_run_deletion (md5 6f3228ecfef0fbd97a8c9444494d5d82), passport_world_purge
--         (476523d31dd35babb915b880dead29e9) and admin_delete_account (b166900ee8a1172bc9269135e9d83873) are exactly the live ones: the choice
--         above relies on how they end (a delete of auth.users). Every cm_* foreign key to profiles or auth.users must be cascade or set null:
--         admin_delete_account refuses a "no action" reference, so the self-check raises if one exists.
-- Rows:   none changed by the file itself.
-- Needs:  C01 to C05, 016, 017.
-- Verify: select count(*) from pg_trigger where tgname = 'cm_profiles_before_delete' and tgrelid = 'public.profiles'::regclass and not tgisinternal;   expect 1
-- Verify: select count(*) from pg_constraint c join pg_class t on t.oid = c.conrelid where c.contype = 'f' and t.relname like 'cm\_%' and t.relnamespace = 'public'::regnamespace and c.confrelid in ('public.profiles'::regclass, 'auth.users'::regclass) and c.confdeltype in ('a', 'r');   expect 0
-- Verify: select has_function_privilege('service_role', 'public.cm_erase_user(uuid)', 'execute'), has_function_privilege('authenticated', 'public.cm_erase_user(uuid)', 'execute');   expect f, f
-- Verify: in a rolled-back block, delete a fixture account that wrote messages, comments and a post: its rows are tombstones with a null author and no text, every other cm_* table has 0 rows of it (tests/c07-erase.sql).
-- Undo:   C07-deletion.rollback.sql (drops the trigger and both functions; what a deletion already wiped stays wiped)
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $cm07$
begin
  perform set_config('lock_timeout', '5s', true);

  -- Guards: the production functions this design leans on are exactly the live ones.
  if to_regprocedure('public.passport_run_deletion(uuid,boolean)') is null or to_regprocedure('public.passport_world_purge(uuid,text,boolean,boolean)') is null
     or to_regprocedure('public.admin_delete_account(uuid,boolean,boolean)') is null then
    raise exception 'C07: the passport deletion functions are missing (016, 017)';
  end if;
  if md5(pg_get_functiondef('public.passport_run_deletion(uuid,boolean)'::regprocedure)) <> '6f3228ecfef0fbd97a8c9444494d5d82' then
    raise exception 'C07: passport_run_deletion is not the live definition this file was written against (md5 differs)';
  end if;
  if md5(pg_get_functiondef('public.passport_world_purge(uuid,text,boolean,boolean)'::regprocedure)) <> '476523d31dd35babb915b880dead29e9' then
    raise exception 'C07: passport_world_purge is not the live definition this file was written against (md5 differs)';
  end if;
  if md5(pg_get_functiondef('public.admin_delete_account(uuid,boolean,boolean)'::regprocedure)) <> 'b166900ee8a1172bc9269135e9d83873' then
    raise exception 'C07: admin_delete_account is not the live definition this file was written against (md5 differs)';
  end if;
  if to_regclass('public.profiles') is null or to_regclass('public.creator_notifications') is null then raise exception 'C07: profiles or creator_notifications is missing'; end if;
  if to_regclass('public.cm_messages') is null or to_regclass('public.cm_comments') is null or to_regclass('public.cm_posts') is null or to_regclass('public.cm_space_requests') is null
     or to_regclass('public.cm_digest_sends') is null or to_regclass('public.cm_age') is null or to_regclass('public.cm_member_notes') is null or to_regclass('public.cm_rate_buckets') is null then
    raise exception 'C07: apply C01 to C05 first';
  end if;
  if not exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'cm_raise') then raise exception 'C07: the helpers of C01 are missing'; end if;

  execute $f$
create or replace function public.cm_erase_user(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.cm_global_role(p_user) = 'owner' then perform public.cm_raise('forbidden', jsonb_build_object('reason', 'owner_account')); end if;
  -- the member count of each space they were in
  update public.cm_spaces s set member_count = greatest(0, s.member_count - 1)
   where s.id in (select m.space_id from public.cm_members m where m.user_id = p_user and m.status = 'active');
  -- the edit histories keep the old words: they go with the person (security review F7)
  delete from public.cm_message_edits where message_id in (select id from public.cm_messages where author_id = p_user);
  delete from public.cm_post_edits where post_id in (select id from public.cm_posts where author_id = p_user);
  -- tombstones: the row stays, the person and the words go
  delete from public.cm_pins where message_id in (select id from public.cm_messages where author_id = p_user);
  update public.cm_messages set status = 'deleted', body = null, gif = null, entities = null, embed = null, author_id = null where author_id = p_user;
  update public.cm_comments set status = 'deleted', body = null, gif = null, entities = null, author_id = null where author_id = p_user;
  update public.cm_posts set status = 'deleted', title = '[deleted]', body = null, body_text = null, summary = null, cover = null, author_id = null, indexable = false,
         pinned_at = null, featured_at = null, featured_by = null
   where author_id = p_user;
  update public.cm_posts set featured_by = null where featured_by = p_user;
  -- everything else of theirs
  delete from public.cm_reactions where user_id = p_user;
  delete from public.cm_reads where user_id = p_user;
  delete from public.cm_hearts where user_id = p_user;
  delete from public.cm_poll_votes where user_id = p_user;
  delete from public.cm_event_reminders where user_id = p_user;
  delete from public.cm_space_requests where user_id = p_user;
  delete from public.cm_mod_applications where user_id = p_user;
  delete from public.cm_appeals where user_id = p_user;
  delete from public.cm_blocks where user_id = p_user or other_id = p_user;
  delete from public.cm_filter_hits where user_id = p_user;
  delete from public.cm_rate_buckets where user_id = p_user;
  delete from public.cm_digest_sends where user_id = p_user;
  delete from public.cm_member_notes where user_id = p_user;
  delete from public.cm_sanctions where user_id = p_user;
  delete from public.cm_members where user_id = p_user;
  delete from public.cm_staff where user_id = p_user;
  delete from public.cm_age where user_id = p_user;
  delete from public.cm_profiles where user_id = p_user;
  -- reports: the link to them goes, the report stays for the staff who handled it
  update public.cm_reports set reporter_id = null where reporter_id = p_user;
  update public.cm_reports set target_author = null where target_author = p_user;
  update public.cm_reports set assigned_to = null, resolved_by = null where assigned_to = p_user or resolved_by = p_user;
  -- notifications: theirs are deleted, their name leaves the sources of the others
  delete from public.creator_notifications where user_id = p_user and type like 'cm\_%';
  update public.creator_notifications n
     set sources = (select coalesce(jsonb_agg(e), '[]'::jsonb) from jsonb_array_elements(n.sources) e where e ->> 'actor' is distinct from p_user::text)
   where n.type like 'cm\_%' and n.sources is not null and exists (select 1 from jsonb_array_elements(n.sources) e where e ->> 'actor' = p_user::text);
  delete from public.creator_notifications where type like 'cm\_%' and sources is not null and jsonb_array_length(sources) = 0;
end $$;
  $f$;

  execute $f$
create or replace function public.cm_profiles_before_delete() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.cm_erase_user(old.id);
  return old;
end $$;
  $f$;

  drop trigger if exists cm_profiles_before_delete on public.profiles;
  create trigger cm_profiles_before_delete before delete on public.profiles for each row execute function public.cm_profiles_before_delete();
  execute (select string_agg(format('revoke all on function %s from public, anon, authenticated, service_role', p.oid::regprocedure), '; ')
             from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cm_erase_user', 'cm_profiles_before_delete'));

  -- Self-check.
  if exists (select 1 from pg_constraint c join pg_class t on t.oid = c.conrelid
              where c.contype = 'f' and t.relname like 'cm\_%' and t.relnamespace = 'public'::regnamespace
                and c.confrelid in ('public.profiles'::regclass, 'auth.users'::regclass) and c.confdeltype in ('a', 'r')) then
    raise exception 'C07: a cm_* foreign key to profiles or auth.users is "no action" or "restrict": admin_delete_account would refuse it';
  end if;
  if (select count(*) from pg_trigger where tgname = 'cm_profiles_before_delete' and tgrelid = 'public.profiles'::regclass and not tgisinternal) <> 1 then
    raise exception 'C07: the deletion trigger is not attached exactly once';
  end if;
  if has_function_privilege('service_role', 'public.cm_erase_user(uuid)', 'execute') or has_function_privilege('authenticated', 'public.cm_erase_user(uuid)', 'execute') then
    raise exception 'C07: cm_erase_user must be granted to nobody';
  end if;
end $cm07$;
