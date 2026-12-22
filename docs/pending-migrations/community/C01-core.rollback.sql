-- C01-core.rollback.sql (COMMUNITY-1, lane A): undoes C01-core.sql.
--
-- Refused while any of the nine core tables holds a row (spaces, members, audit rows and the rest are data), and while a later community file is applied
-- (C02 to C05 tables exist): roll those back first. Then it drops the policies' tables, the functions and the bundle sequence. Idempotent.
-- Verify: select count(*) from pg_class where relnamespace = 'public'::regnamespace and relname like 'cm\_%' and relkind = 'r';   expect 0
-- Verify: select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname like 'cm\_%';   expect 0
-- Verify: select to_regclass('public.cm_bundle_seq');   expect null
-- o1-transaction: single, ONE DO block.

do $cm01r$
declare
  t text; n bigint; r record;
begin
  perform set_config('lock_timeout', '5s', true);
  foreach t in array array['cm_messages', 'cm_posts', 'cm_comments', 'cm_reports', 'cm_appeals', 'cm_blocks', 'cm_gif_media', 'cm_space_requests', 'cm_invites', 'cm_stats_daily'] loop
    if to_regclass('public.' || t) is not null then raise exception 'C01 rollback refused: % exists, roll back the later community files first', t; end if;
  end loop;
  foreach t in array array['cm_member_notes', 'cm_sanctions', 'cm_mod_actions', 'cm_members', 'cm_channels', 'cm_spaces', 'cm_age', 'cm_profiles', 'cm_staff'] loop
    if to_regclass('public.' || t) is not null then
      execute format('select count(*) from public.%I', t) into n;
      if n > 0 then raise exception 'C01 rollback refused: % holds % row(s)', t, n; end if;
    end if;
  end loop;
  drop table if exists public.cm_rate_hits;
  drop table if exists public.cm_member_notes, public.cm_sanctions, public.cm_mod_actions, public.cm_members, public.cm_channels, public.cm_spaces,
    public.cm_age, public.cm_profiles, public.cm_staff;
  drop sequence if exists public.cm_bundle_seq;
  for r in select p.oid::regprocedure::text as sig from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cm_onboard', 'cm_accept_rules', 'cm_set_prefs', 'cm_join', 'cm_leave', 'cm_channel_create', 'cm_channel_update', 'cm_space_update', 'cm_grant_role', 'cm_revoke_role', 'cm_probation_review', 'cm_rate_hit', 'cm_notif_title', 'cm_award_founding', 'cm_members_founding', 'cm_user_by_handle', 'cm_profile_card', 'cm_user_spaces', 'cm_space_create', 'cm_space_set_status', 'cm_staff_set', 'cm_rules_extra_approve', 'cm_list_spaces', 'cm_get_space', 'cm_is_staff_of_site', 'cm_viewer_state', 'cm_raise', 'cm_iso', 'cm_rank', 'cm_global_role', 'cm_pre', 'cm_role_in', 'cm_active_sanction', 'cm_sanction_notice', 'cm_assert_not_restricted', 'cm_tier', 'cm_can_read_channel', 'cm_blocked', 'cm_muted_or_blocked', 'cm_author', 'cm_window_retry', 'cm_notify', 'cm_audit_write', 'cm_fx_add', 'cm_grant_fn', 'cm_has_played', 'cm_eligible_voter', 'cm_band_of', 'cm_need_rank', 'cm_actor_role', 'cm_raid_slow', 'cm_const', 'cm_min_rank', 'cm_limit_windows', 'cm_limit_num', 'cm_join_core', 'cm_space_view', 'cm_mod_actions_append_only') loop
    execute format('drop function if exists %s', r.sig);
  end loop;
  if exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname like 'cm\_%') then
    raise exception 'C01 rollback: a cm_ function is left (a later file defines it)';
  end if;
end $cm01r$;
