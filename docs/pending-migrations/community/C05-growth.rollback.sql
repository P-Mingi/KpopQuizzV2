-- C05-growth.rollback.sql: undoes C05-growth.sql.
-- Refused while C07 is still applied (roll back C07 first): C07 depends on the objects of this file.
-- Refused while AM01 is still applied (roll back AM01 first).
-- Refused while any of the six tables holds a row (votes, applications, invites, daily numbers and digest records are data).
-- Drops the seventeen functions and the helpers of C05, then the six tables. Nothing else is touched.
-- o1-transaction: single, ONE DO block.

do $cm05r$
begin
  perform set_config('lock_timeout', '5s', true);
  -- CM-1b SEC1: C07 (the deletion trigger and cm_erase_user) calls the objects of this file; it must be rolled back first.
  if exists (select 1 from pg_trigger where tgname = 'cm_profiles_before_delete' and not tgisinternal) or to_regprocedure('public.cm_erase_user(uuid)') is not null then
    raise exception 'C05 rollback refused: C07 is still applied, roll back C07 first';
  end if;

  -- AUTOMOD-1: AM01 is applied after C07 and its purge runs after cm_daily; it must be rolled back first.
  if to_regclass('public.cm_automod_settings') is not null then
    raise exception 'C05 rollback refused: AM01 is still applied, roll back AM01 first';
  end if;

  if to_regclass('public.cm_space_requests') is not null then
    if exists (select 1 from public.cm_space_requests) then raise exception 'C05 rollback: cm_space_requests holds rows'; end if;
  end if;
  if to_regclass('public.cm_mod_applications') is not null then
    if exists (select 1 from public.cm_mod_applications) then raise exception 'C05 rollback: cm_mod_applications holds rows'; end if;
  end if;
  if to_regclass('public.cm_invites') is not null then
    if exists (select 1 from public.cm_invites) then raise exception 'C05 rollback: cm_invites holds rows'; end if;
  end if;
  if to_regclass('public.cm_stats_daily') is not null then
    if exists (select 1 from public.cm_stats_daily) then raise exception 'C05 rollback: cm_stats_daily holds rows'; end if;
  end if;
  if to_regclass('public.cm_digest_sends') is not null then
    if exists (select 1 from public.cm_digest_sends) then raise exception 'C05 rollback: cm_digest_sends holds rows'; end if;
  end if;

  execute (select coalesce(string_agg(format('drop function if exists %s', p.oid::regprocedure), '; '), 'select 1') from pg_proc p
            where p.pronamespace = 'public'::regnamespace
              and p.proname in ('cm_invite_create', 'cm_redeem_invite', 'cm_vote_request', 'cm_request_board', 'cm_apply', 'cm_apply_withdraw', 'cm_apply_status', 'cm_rest_dismiss', 'cm_application_decide', 'cm_application_list',
                                'cm_admin_spaces', 'cm_site_facts', 'cm_stats', 'cm_daily', 'cm_daily_thread', 'cm_digest_batch', 'cm_digest_mark', 'cm_voter_block', 'cm_posters',
                                'cm_activity', 'cm_quiet_windows', 'cm_band_for_month', 'cm_request_row', 'cm_redeem_join', 'cm_application_json', 'cm_c05_apply_gate', 'cm_c05_items', 'cm_c05_day_kpi'));

  drop table if exists public.cm_digest_sends;
  drop table if exists public.cm_rest_dismissals;
  drop table if exists public.cm_stats_daily;
  drop table if exists public.cm_invites;
  drop table if exists public.cm_mod_applications;
  drop table if exists public.cm_space_requests;

  if to_regclass('public.cm_space_requests') is not null or exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cm_daily', 'cm_vote_request')) then
    raise exception 'C05 rollback: something is still there';
  end if;
end $cm05r$;
