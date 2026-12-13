-- C01-core.sql (COMMUNITY-1, lane A: the core of the Bunnyverse community)
--
-- What:   creates the nine core tables cm_staff, cm_spaces, cm_channels, cm_members, cm_profiles, cm_age, cm_mod_actions (append-only: a trigger refuses UPDATE and
--         DELETE unless cm.purge is on), cm_sanctions and cm_member_notes, the sequence cm_bundle_seq, their row level security (plan 11.3), the helper functions
--         every later file uses (cm_raise, cm_pre, cm_role_in, cm_tier, cm_active_sanction, cm_assert_not_restricted, cm_notify, cm_audit_write, the mirrors of the
--         6.2 matrix and the 6.3 limits: cm_min_rank, cm_limit_windows, cm_limit_num, cm_const ...), and the RPCs of identity, membership and space administration:
--         cm_onboard, cm_accept_rules, cm_set_prefs, cm_join, cm_leave, cm_viewer_state, cm_channel_create, cm_channel_update, cm_space_update, cm_grant_role,
--         cm_revoke_role, cm_space_create, cm_space_set_status, cm_staff_set, cm_rules_extra_approve, cm_list_spaces, cm_get_space.
-- Why:    docs/community/PLAN-community.md 11.2 to 11.4 and docs/community/CONTRACT.md sections 2 to 4: every write goes through a service-role RPC, the browser roles
--         read only what a policy says, the audit log is append-only, a Team account can never join or hold a role.
-- Rows:   none inserted. No existing table or column is changed. Every foreign key to profiles is cascade or set null (cm_mod_actions keeps plain uuid columns).
-- Needs:  public.sites, public.profiles (banned_at), public.groups (site_id), public.world_memberships, public.creator_notifications, public.plays,
--         public.is_editorial(uuid) (v12-g9-editorial.sql). creator_notifications must accept the cm_* types before a notification is written: apply C06 before use.
-- WHEN:   apply by the owner after a backup, never between 23:50 and 00:30 UTC; C01 to C07 in order, then the Verify lines.
-- Verify: select count(*) from pg_class where relnamespace = 'public'::regnamespace and relname in ('cm_staff','cm_spaces','cm_channels','cm_members','cm_profiles','cm_age','cm_mod_actions','cm_sanctions','cm_member_notes') and relrowsecurity;   expect 9
-- Verify: select count(*) from public.cm_spaces;   expect 0
-- Verify: select pg_get_functiondef('public.cm_viewer_state(text)'::regprocedure) like '%age_declared_at%' and pg_get_functiondef('public.cm_viewer_state(text)'::regprocedure) like '%rules_accepted_at%';   expect t
-- Verify: select public.cm_notif_title('cm_mod', '[]'::jsonb);   expect A moderator removed your message. See why.
-- Verify: select public.cm_notif_title('cm_appeal', '[]'::jsonb);   expect Your appeal was decided.
-- Verify: select count(*) from public.creator_notifications where type like 'cm\_%' and title = type;   expect 0
-- Verify: select count(*) from pg_class where relname = 'cm_rate_hits' and relrowsecurity;   expect 1
-- Verify: select count(*) from information_schema.column_privileges where grantee = 'anon' and table_name in ('cm_staff', 'cm_members') and column_name in ('note', 'granted_by', 'last_seen_at', 'probation_until', 'last_staff_action_at') and privilege_type in ('SELECT', 'INSERT', 'UPDATE', 'DELETE');   expect 0
-- Verify: select count(*) from pg_trigger where tgname = 'cm_members_founding_trg' and tgrelid = 'public.cm_members'::regclass;   expect 1
-- Verify: inside a rolled-back block (tests/t02-identity-and-membership.sql does it): with the badge defined, a fan joining a space 29 days after its opening holds the site's founding badge once, a fan joining on day 31 does not; with no badge defined nothing is inserted.
-- Verify: select count(*) from pg_trigger where tgname = 'cm_mod_actions_append_only' and tgrelid = 'public.cm_mod_actions'::regclass;   expect 1
-- Verify: select has_function_privilege('anon', 'public.cm_onboard(uuid,date,smallint,boolean,boolean)', 'execute'), has_function_privilege('authenticated', 'public.cm_onboard(uuid,date,smallint,boolean,boolean)', 'execute'), has_function_privilege('service_role', 'public.cm_onboard(uuid,date,smallint,boolean,boolean)', 'execute');   expect f, f, t
-- Verify: select count(*) from pg_policies where schemaname = 'public' and tablename in ('cm_spaces','cm_channels','cm_members','cm_staff','cm_profiles','cm_sanctions');   expect 6
-- Verify: select public.cm_min_rank('ban_permanent'), public.cm_const('chatBody'), public.cm_rank('moderator');   expect 3, 1000, 2
-- Verify: select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname like 'cm\_%';   expect 50 or more (later files add more)
-- Verify: in a rolled-back block, cm_space_set_status(open) on a planned fandom space with two volunteers (probation counts) and no verified row in auth.mfa_factors for them raises cm:unlock_incomplete with missing moderators:0/2; after a verified row for each it opens (CM-1b; c01.test.ts).
-- Undo:   C01-core.rollback.sql (refused while any of the nine tables holds a row, or while a later community file is applied)
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $cm01$
begin
  perform set_config('lock_timeout', '5s', true);

  -- Preconditions.
  if to_regclass('public.profiles') is null then raise exception 'C01: public.profiles is missing'; end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'banned_at') then
    raise exception 'C01: profiles.banned_at is missing (008_banned_at)';
  end if;
  if to_regclass('public.sites') is null then raise exception 'C01: public.sites is missing (001-sites)'; end if;
  if to_regclass('public.groups') is null
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'groups' and column_name = 'site_id') then
    raise exception 'C01: public.groups.site_id is missing (002a-site-columns)';
  end if;
  if to_regclass('public.world_memberships') is null then raise exception 'C01: public.world_memberships is missing (003-memberships)'; end if;
  if to_regclass('public.creator_notifications') is null then raise exception 'C01: public.creator_notifications is missing'; end if;
  if to_regclass('public.plays') is null then raise exception 'C01: public.plays is missing'; end if;
  if to_regprocedure('public.is_editorial(uuid)') is null then raise exception 'C01: public.is_editorial(uuid) is missing (v12-g9-editorial)'; end if;

  if to_regclass('public.cm_bundle_seq') is null then
    create sequence public.cm_bundle_seq;
  end if;

  if to_regclass('public.cm_staff') is null then
    create table public.cm_staff (
      id bigint generated always as identity primary key,
      user_id uuid not null constraint cm_staff_user_id_fkey references public.profiles(id) on delete cascade,
      role text not null constraint cm_staff_role_check check (role in ('owner', 'global_admin')),
      granted_by uuid constraint cm_staff_granted_by_fkey references public.profiles(id) on delete set null,
      granted_at timestamptz not null default now(),
      note text,
      constraint cm_staff_user_id_key unique (user_id)
    );
    create unique index cm_staff_one_owner on public.cm_staff (role) where role = 'owner';
  end if;

  if to_regclass('public.cm_spaces') is null then
    create table public.cm_spaces (
      id bigint generated always as identity primary key,
      site_id text not null constraint cm_spaces_site_id_fkey references public.sites(id),
      kind text not null constraint cm_spaces_kind_check check (kind in ('fandom', 'lounge')),
      group_id integer constraint cm_spaces_group_id_fkey references public.groups(id),
      slug text not null constraint cm_spaces_slug_check check (slug ~ '^[a-z0-9-]{2,60}$'),
      name text not null constraint cm_spaces_name_check check (char_length(name) between 1 and 60),
      fandom_name text constraint cm_spaces_fandom_name_check check (char_length(fandom_name) <= 40),
      tagline text constraint cm_spaces_tagline_check check (char_length(tagline) <= 120),
      welcome text constraint cm_spaces_welcome_check check (char_length(welcome) <= 280),
      color text,
      text_color text,
      status text not null default 'planned' constraint cm_spaces_status_check check (status in ('planned', 'open', 'resting', 'closed')),
      access text not null default 'invite' constraint cm_spaces_access_check check (access in ('invite', 'open')),
      rules_extra jsonb not null default '[]'::jsonb constraint cm_spaces_rules_extra_check check (jsonb_typeof(rules_extra) = 'array' and jsonb_array_length(rules_extra) <= 3),
      rules_extra_pending jsonb constraint cm_spaces_rules_pending_check check (rules_extra_pending is null or (jsonb_typeof(rules_extra_pending) = 'array' and jsonb_array_length(rules_extra_pending) <= 3)),
      settings jsonb not null default '{"join_notices": true, "default_tab": "posts"}'::jsonb,
      member_count integer not null default 0,
      last_activity_at timestamptz,
      opened_at timestamptz,
      rested_at timestamptz,
      created_by uuid constraint cm_spaces_created_by_fkey references public.profiles(id) on delete set null,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      constraint cm_spaces_site_slug_key unique (site_id, slug),
      constraint cm_spaces_group_check check (kind = 'lounge' or group_id is not null)
    );
    create unique index cm_spaces_one_per_group on public.cm_spaces (group_id) where kind = 'fandom';
    create index cm_spaces_site_status_idx on public.cm_spaces (site_id, status);
  end if;

  if to_regclass('public.cm_channels') is null then
    create table public.cm_channels (
      id bigint generated always as identity primary key,
      space_id bigint not null constraint cm_channels_space_id_fkey references public.cm_spaces(id) on delete cascade,
      kind text not null constraint cm_channels_kind_check check (kind in ('board', 'chat', 'event', 'mod')),
      slug text not null constraint cm_channels_slug_check check (slug ~ '^[a-z0-9-]{2,32}$'),
      name text not null constraint cm_channels_name_check check (char_length(name) between 1 and 32),
      topic text constraint cm_channels_topic_check check (char_length(topic) <= 160),
      sort smallint not null default 0,
      status text not null default 'open' constraint cm_channels_status_check check (status in ('open', 'locked', 'archived')),
      read_role text not null default 'member' constraint cm_channels_read_role_check check (read_role in ('public', 'member', 'staff')),
      min_write_role text not null default 'member' constraint cm_channels_min_write_role_check check (min_write_role in ('member', 'trusted', 'moderator')),
      slow_mode_s integer not null default 0 constraint cm_channels_slow_mode_check check (slow_mode_s in (0, 5, 10, 30, 60, 300, 900)),
      slow_temp_s integer,
      slow_temp_until timestamptz,
      slow_temp_new_only boolean not null default false,
      locked_until timestamptz,
      spoiler_room boolean not null default false,
      starts_at timestamptz,
      ends_at timestamptz,
      last_seq bigint not null default 0,
      last_message_at timestamptz,
      created_by uuid constraint cm_channels_created_by_fkey references public.profiles(id) on delete set null,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      constraint cm_channels_space_slug_key unique (space_id, slug),
      constraint cm_channels_event_dates_check check (kind <> 'event' or (starts_at is not null and ends_at is not null and ends_at > starts_at and ends_at <= starts_at + interval '7 days'))
    );
    create unique index cm_channels_one_board on public.cm_channels (space_id) where kind = 'board';
    create index cm_channels_space_sort_idx on public.cm_channels (space_id, sort);
  end if;

  if to_regclass('public.cm_members') is null then
    create table public.cm_members (
      id bigint generated always as identity primary key,
      space_id bigint not null constraint cm_members_space_id_fkey references public.cm_spaces(id) on delete cascade,
      user_id uuid not null constraint cm_members_user_id_fkey references public.profiles(id) on delete cascade,
      role text not null default 'member' constraint cm_members_role_check check (role in ('member', 'moderator', 'space_admin')),
      probation_until timestamptz,
      status text not null default 'active' constraint cm_members_status_check check (status in ('active', 'left')),
      trusted_at timestamptz,
      notif text not null default 'mentions' constraint cm_members_notif_check check (notif in ('mentions', 'none')),
      joined_via text not null default 'join' constraint cm_members_joined_via_check check (joined_via in ('join', 'invite', 'owner', 'import')),
      joined_at timestamptz not null default now(),
      left_at timestamptz,
      last_seen_at timestamptz,
      last_staff_action_at timestamptz,
      visible_messages integer not null default 0,
      visible_posts integer not null default 0,
      active_days smallint not null default 0,
      constraint cm_members_space_user_key unique (space_id, user_id)
    );
    create index cm_members_user_status_idx on public.cm_members (user_id, status);
    create index cm_members_staff_idx on public.cm_members (space_id, role) where role <> 'member';
    create index cm_members_space_joined_idx on public.cm_members (space_id, status, joined_at desc);
  end if;

  if to_regclass('public.cm_profiles') is null then
    create table public.cm_profiles (
      user_id uuid primary key constraint cm_profiles_user_id_fkey references public.profiles(id) on delete cascade,
      rules_version smallint,
      rules_accepted_at timestamptz,
      age_band text not null constraint cm_profiles_age_band_check check (age_band in ('u13', '13_14', '15_17', '18p')),
      onboarded_at timestamptz,
      digest_weekly boolean not null default false,
      bell_mentions boolean not null default true,
      gif_autoplay boolean not null default true,
      reports_paused_until timestamptz,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now()
    );
  end if;

  if to_regclass('public.cm_age') is null then
    create table public.cm_age (
      user_id uuid primary key constraint cm_age_user_id_fkey references public.profiles(id) on delete cascade,
      birth_ym date not null constraint cm_age_birth_ym_check check (birth_ym >= date '1900-01-01' and extract(day from birth_ym) = 1),
      declared_at timestamptz not null default now(),
      source text not null default 'self' constraint cm_age_source_check check (source in ('self', 'support')),
      corrected_by uuid constraint cm_age_corrected_by_fkey references public.profiles(id) on delete set null,
      corrected_at timestamptz
    );
  end if;

  if to_regclass('public.cm_mod_actions') is null then
    -- Append-only audit log: the user columns carry no foreign key (a set null would be an UPDATE the trigger refuses).
    create table public.cm_mod_actions (
      id bigint generated always as identity primary key,
      at timestamptz not null default now(),
      site_id text not null,
      space_id bigint,
      actor_id uuid,
      actor_role text not null constraint cm_mod_actions_actor_role_check check (actor_role in ('owner', 'global_admin', 'space_admin', 'moderator', 'probation', 'system')),
      action text not null constraint cm_mod_actions_action_check check (action in ('hide', 'restore', 'approve', 'delete', 'warn', 'mute', 'unmute', 'ban', 'unban', 'community_mute', 'community_ban', 'lift', 'lock', 'unlock', 'pin', 'unpin', 'feature', 'unfeature', 'move', 'mark_spoiler', 'flair', 'slow_mode', 'lockdown', 'age_hold', 'channel_create', 'channel_update', 'channel_archive', 'role_grant', 'role_revoke', 'space_create', 'space_open', 'space_rest', 'space_reopen', 'space_close', 'rules_update', 'filter_update', 'link_update', 'report_dismiss', 'appeal_decide', 'escalate', 'gif_block', 'gif_unblock', 'reveal')),
      target_type text not null constraint cm_mod_actions_target_type_check check (target_type in ('message', 'post', 'comment', 'member', 'channel', 'space', 'gif', 'report', 'appeal', 'filter', 'link')),
      target_id text,
      target_user uuid,
      rule text constraint cm_mod_actions_rule_check check (rule in ('R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8', 'R9', 'R10', 'S1', 'S2', 'S3', 'LAW')),
      reason text constraint cm_mod_actions_reason_check check (char_length(reason) <= 500),
      automated boolean not null default false,
      duration_s integer,
      report_id bigint,
      appeal_id bigint,
      bundle_id bigint not null,
      detail jsonb not null default '{}'::jsonb,
      notice_sent_at timestamptz
    );
    create index cm_mod_actions_space_idx on public.cm_mod_actions (space_id, at desc);
    create index cm_mod_actions_target_idx on public.cm_mod_actions (target_user, at desc);
    create index cm_mod_actions_actor_idx on public.cm_mod_actions (actor_id, at desc);
    create index cm_mod_actions_bundle_idx on public.cm_mod_actions (bundle_id);
  end if;
  -- A database that ran an earlier C01 of this lot (o1-scratch): the action list gained 'reveal' (the logged reveal of a blurred P0 text).
  if pg_get_constraintdef((select c.oid from pg_constraint c where c.conname = 'cm_mod_actions_action_check' and c.conrelid = 'public.cm_mod_actions'::regclass)) not like '%reveal%' then
    alter table public.cm_mod_actions drop constraint cm_mod_actions_action_check;
    alter table public.cm_mod_actions add constraint cm_mod_actions_action_check check (action in ('hide', 'restore', 'approve', 'delete', 'warn', 'mute', 'unmute', 'ban', 'unban', 'community_mute', 'community_ban', 'lift', 'lock', 'unlock', 'pin', 'unpin', 'feature', 'unfeature', 'move', 'mark_spoiler', 'flair', 'slow_mode', 'lockdown', 'age_hold', 'channel_create', 'channel_update', 'channel_archive', 'role_grant', 'role_revoke', 'space_create', 'space_open', 'space_rest', 'space_reopen', 'space_close', 'rules_update', 'filter_update', 'link_update', 'report_dismiss', 'appeal_decide', 'escalate', 'gif_block', 'gif_unblock', 'reveal'));
  end if;

  -- The stamps of edits, hearts, joins and leaves (security review F13): one row per action, purged by cm_daily after a day.
  if to_regclass('public.cm_rate_hits') is null then
    create table public.cm_rate_hits (
      id bigint generated always as identity primary key,
      user_id uuid not null constraint cm_rate_hits_user_id_fkey references public.profiles(id) on delete cascade,
      kind text not null constraint cm_rate_hits_kind_check check (kind in ('edit_message', 'edit_post', 'edit_comment', 'heart', 'join', 'leave')),
      at timestamptz not null default now()
    );
    create index cm_rate_hits_user_kind_idx on public.cm_rate_hits (user_id, kind, at desc);
  end if;
  alter table public.cm_rate_hits enable row level security;
  revoke all on table public.cm_rate_hits from public, anon, authenticated;

  if to_regclass('public.cm_sanctions') is null then
    create table public.cm_sanctions (
      id bigint generated always as identity primary key,
      site_id text not null,
      scope text not null constraint cm_sanctions_scope_check check (scope in ('space', 'community')),
      space_id bigint constraint cm_sanctions_space_id_fkey references public.cm_spaces(id) on delete cascade,
      user_id uuid not null constraint cm_sanctions_user_id_fkey references public.profiles(id) on delete cascade,
      kind text not null constraint cm_sanctions_kind_check check (kind in ('mute', 'ban', 'age_hold')),
      starts_at timestamptz not null default now(),
      ends_at timestamptz,
      action_id bigint not null,
      lifted_at timestamptz,
      lifted_by uuid,
      lift_action_id bigint,
      constraint cm_sanctions_scope_space_check check (scope <> 'space' or space_id is not null)
    );
    create index cm_sanctions_user_active_idx on public.cm_sanctions (user_id) where lifted_at is null;
    create index cm_sanctions_space_active_idx on public.cm_sanctions (space_id, kind) where lifted_at is null;
  end if;

  if to_regclass('public.cm_member_notes') is null then
    create table public.cm_member_notes (
      id bigint generated always as identity primary key,
      space_id bigint not null constraint cm_member_notes_space_id_fkey references public.cm_spaces(id) on delete cascade,
      user_id uuid not null constraint cm_member_notes_user_id_fkey references public.profiles(id) on delete cascade,
      author_id uuid constraint cm_member_notes_author_id_fkey references public.profiles(id) on delete set null,
      body text not null constraint cm_member_notes_body_check check (char_length(body) between 1 and 500),
      created_at timestamptz not null default now()
    );
    create index cm_member_notes_idx on public.cm_member_notes (space_id, user_id);
  end if;

  -- Append-only trigger on the audit log (the retention purge sets cm.purge).
  execute $f$
    create or replace function public.cm_mod_actions_append_only() returns trigger language plpgsql set search_path = public as $$
    begin
      if coalesce(current_setting('cm.purge', true), '') = 'on' then
        if tg_op = 'DELETE' then return old; end if;
        return new;
      end if;
      perform public.cm_raise('forbidden', jsonb_build_object('reason', 'append_only'));
      return null;
    end $$;
  $f$;
  if not exists (select 1 from pg_trigger where tgname = 'cm_mod_actions_append_only' and tgrelid = 'public.cm_mod_actions'::regclass) then
    create trigger cm_mod_actions_append_only before update or delete on public.cm_mod_actions for each row execute function public.cm_mod_actions_append_only();
  end if;


  execute $f$
create or replace function public.cm_raise(p_code text, p_detail jsonb default null)
returns void language plpgsql set search_path = public as $$
begin
  raise exception using message = 'cm:' || p_code, detail = coalesce(p_detail, '{}'::jsonb)::text, errcode = 'P0001';
end $$;
  $f$;

  execute $f$
create or replace function public.cm_iso(t timestamptz)
returns text language sql stable set search_path = public as $$
  select case when t is null then null else to_char(t at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') end
$$;
  $f$;

  execute $f$
create or replace function public.cm_rank(p_role text)
returns int language sql immutable set search_path = public as $$
  select case p_role when 'member' then 0 when 'probation' then 1 when 'moderator' then 2 when 'space_admin' then 3
                     when 'global_admin' then 4 when 'owner' then 5 else -1 end
$$;
  $f$;

  execute $f$
create or replace function public.cm_global_role(p_uid uuid)
returns text language sql stable security definer set search_path = public as $$
  select s.role from public.cm_staff s where s.user_id = p_uid
$$;
  $f$;

  execute $f$
create or replace function public.cm_pre(p_actor uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_actor is null or not exists (select 1 from public.profiles where id = p_actor) then
    perform public.cm_raise('unauthorized');
  end if;
  if public.is_editorial(p_actor) then perform public.cm_raise('team_account'); end if;
  if exists (select 1 from public.profiles where id = p_actor and banned_at is not null) then
    perform public.cm_raise('platform_banned');
  end if;
end $$;
  $f$;

  execute $f$
create or replace function public.cm_role_in(p_space bigint, p_uid uuid)
returns text language plpgsql stable security definer set search_path = public as $$
declare v_g text; v_m record;
begin
  v_g := public.cm_global_role(p_uid);
  if v_g is not null then return v_g; end if;
  if p_space is null then return null; end if;
  select m.role, m.probation_until into v_m from public.cm_members m where m.space_id = p_space and m.user_id = p_uid and m.status = 'active';
  if not found then return null; end if;
  if v_m.role = 'moderator' then
    if v_m.probation_until is not null and v_m.probation_until > now() then return 'probation'; end if;
    return 'moderator';
  end if;
  return v_m.role;
end $$;
  $f$;

  execute $f$
create or replace function public.cm_is_staff_of_site(p_site text, p_uid uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  if p_uid is null then return false; end if;
  if public.cm_global_role(p_uid) is not null then return true; end if;
  return exists (select 1 from public.cm_members m join public.cm_spaces s on s.id = m.space_id
                  where m.user_id = p_uid and m.status = 'active' and m.role <> 'member' and s.site_id = p_site);
end $$;
  $f$;

  execute $f$
create or replace function public.cm_active_sanction(p_uid uuid, p_space bigint)
returns bigint language sql stable security definer set search_path = public as $$
  select s.id from public.cm_sanctions s
   where s.user_id = p_uid and s.lifted_at is null and s.starts_at <= now() and (s.ends_at is null or s.ends_at > now())
     and (s.scope = 'community' or (p_space is not null and s.space_id = p_space))
   order by case when s.kind = 'age_hold' then 5 when s.kind = 'ban' and s.scope = 'community' then 4 when s.kind = 'ban' then 3
                 when s.scope = 'community' then 2 else 1 end desc, s.id asc
   limit 1
$$;
  $f$;

  -- Renamed in this lot: cm_notice_of is now the staff read of a notice (C04); a database that ran the earlier C01 still has the helper under the old name.
  drop function if exists public.cm_notice_of(bigint);

  execute $f$
create or replace function public.cm_sanction_notice(p_sanction bigint)
returns bigint language sql stable security definer set search_path = public as $$
  select a.bundle_id from public.cm_sanctions s join public.cm_mod_actions a on a.id = s.action_id where s.id = p_sanction
$$;
  $f$;

  execute $f$
create or replace function public.cm_assert_not_restricted(p_uid uuid, p_space bigint, p_allow_mute boolean default false)
returns void language plpgsql stable security definer set search_path = public as $$
declare v_id bigint; v_s record; v_rule text;
begin
  v_id := public.cm_active_sanction(p_uid, p_space);
  if v_id is null then return; end if;
  select * into v_s from public.cm_sanctions where id = v_id;
  if v_s.kind = 'age_hold' then
    perform public.cm_raise('community_banned', jsonb_build_object('until', public.cm_iso(v_s.ends_at), 'notice', public.cm_sanction_notice(v_id)));
  end if;
  if v_s.kind = 'ban' then
    perform public.cm_raise(case when v_s.scope = 'community' then 'community_banned' else 'space_banned' end,
      jsonb_build_object('until', public.cm_iso(v_s.ends_at), 'notice', public.cm_sanction_notice(v_id)));
  end if;
  if not p_allow_mute then
    select a.rule into v_rule from public.cm_mod_actions a where a.id = v_s.action_id;
    perform public.cm_raise('muted', jsonb_build_object('until', public.cm_iso(v_s.ends_at), 'rule', v_rule, 'notice', public.cm_sanction_notice(v_id)));
  end if;
end $$;
  $f$;

  execute $f$
create or replace function public.cm_tier(p_space bigint, p_uid uuid)
returns text language plpgsql stable security definer set search_path = public as $$
declare v_onb timestamptz; v_trusted timestamptz; v_visible int := 0; v_fresh boolean := false;
begin
  if public.cm_rank(public.cm_role_in(p_space, p_uid)) >= 1 then return 'staff'; end if;
  select onboarded_at into v_onb from public.cm_profiles where user_id = p_uid;
  select m.visible_messages, m.trusted_at into v_visible, v_trusted from public.cm_members m where m.space_id = p_space and m.user_id = p_uid and m.status = 'active';
  v_visible := coalesce(v_visible, 0);
  if v_onb is not null and now() - v_onb < make_interval(hours => 72) then v_fresh := true; end if;
  if v_fresh or v_visible < 5 then return 'new'; end if;
  if v_trusted is not null and public.cm_active_sanction(p_uid, p_space) is null then return 'trusted'; end if;
  return 'member';
end $$;
  $f$;

  execute $f$
create or replace function public.cm_can_read_channel(p_channel bigint, p_uid uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare v_c record; v_sp record; v_s bigint; v_kind text;
begin
  select * into v_c from public.cm_channels where id = p_channel;
  if not found then return false; end if;
  -- a platform-banned account reads nothing (security review F16)
  if p_uid is not null and exists (select 1 from public.profiles where id = p_uid and banned_at is not null) then return false; end if;
  select * into v_sp from public.cm_spaces where id = v_c.space_id;
  if v_c.read_role = 'public' then return v_sp.status <> 'closed'; end if;
  if p_uid is null then return false; end if;
  if v_c.read_role = 'staff' then return public.cm_is_staff_of_site(v_sp.site_id, p_uid); end if;
  if public.cm_global_role(p_uid) is not null then return true; end if;
  if not exists (select 1 from public.cm_members where space_id = v_sp.id and user_id = p_uid and status = 'active') then return false; end if;
  v_s := public.cm_active_sanction(p_uid, v_sp.id);
  if v_s is null then return true; end if;
  select kind into v_kind from public.cm_sanctions where id = v_s;
  return not (v_kind = 'ban' or v_kind = 'age_hold');
end $$;
  $f$;

  execute $f$
create or replace function public.cm_blocked(p_blocker uuid, p_other uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  if to_regclass('public.cm_blocks') is null then return false; end if;
  return exists (select 1 from public.cm_blocks b where b.user_id = p_blocker and b.other_id = p_other and b.kind = 'block');
end $$;
  $f$;

  execute $f$
create or replace function public.cm_muted_or_blocked(p_blocker uuid, p_other uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  if to_regclass('public.cm_blocks') is null then return false; end if;
  return exists (select 1 from public.cm_blocks b where b.user_id = p_blocker and b.other_id = p_other);
end $$;
  $f$;

  execute $f$
create or replace function public.cm_author(p_uid uuid, p_space bigint)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_p record; v_g text; v_flair text; v_role text;
begin
  if p_uid is null then return null; end if;
  select id, username, display_name into v_p from public.profiles where id = p_uid;
  if not found then return null; end if;
  v_g := public.cm_global_role(p_uid);
  if v_g = 'owner' then v_flair := 'Owner';
  elsif v_g = 'global_admin' then v_flair := 'Admin';
  elsif p_space is not null then
    select role into v_role from public.cm_members where space_id = p_space and user_id = p_uid and status = 'active';
    v_flair := case v_role when 'space_admin' then 'Admin' when 'moderator' then 'Mod' else null end;
  end if;
  return jsonb_build_object('id', v_p.id, 'handle', v_p.username, 'name', coalesce(v_p.display_name, v_p.username), 'avatar', null, 'flair', v_flair);
end $$;
  $f$;

  execute $f$
create or replace function public.cm_window_retry(p_times timestamptz[], p_windows jsonb)
returns int language plpgsql stable set search_path = public as $$
declare w jsonb; v_sec int; v_max int; v_cnt int; v_edge timestamptz; v_retry int := 0; v_r int;
begin
  for w in select * from jsonb_array_elements(coalesce(p_windows, '[]'::jsonb)) loop
    v_sec := (w->>'seconds')::int; v_max := (w->>'max')::int;
    if v_max < 1 then
      v_retry := greatest(v_retry, v_sec);
      continue;
    end if;
    select count(*), (array_agg(t order by t desc))[v_max] into v_cnt, v_edge
      from unnest(coalesce(p_times, '{}'::timestamptz[])) t where now() - t < make_interval(secs => v_sec);
    if v_cnt >= v_max then
      v_r := greatest(1, ceil(extract(epoch from (v_edge + make_interval(secs => v_sec) - now())))::int);
      v_retry := greatest(v_retry, v_r);
    end if;
  end loop;
  return v_retry;
end $$;
  $f$;

  -- The words of the bell (plan 8.9): the same texts as lib/community/notification-text.ts `notificationTitle`. The type code stays in `type`.
  execute $f$
create or replace function public.cm_notif_title(p_type text, p_sources jsonb)
returns text language plpgsql stable security definer set search_path = public as $$
declare
  v_p jsonb := coalesce(p_sources -> (jsonb_array_length(p_sources) - 1) -> 'payload', '{}'::jsonb);
  v_names text[]; v_who text; v_space text; v_chan text;
begin
  select array_agg(pr.username order by s.ord) into v_names
    from jsonb_array_elements(p_sources) with ordinality s(e, ord) join public.profiles pr on pr.id = nullif(s.e ->> 'actor', '')::uuid;
  v_who := case when coalesce(array_length(v_names, 1), 0) = 0 then 'A fan' when array_length(v_names, 1) = 1 then '@' || v_names[1]
                when array_length(v_names, 1) = 2 then '@' || v_names[1] || ' and @' || v_names[2] else '@' || v_names[1] || ' and ' || (array_length(v_names, 1) - 1) || ' others' end;
  select coalesce(fandom_name, name) into v_space from public.cm_spaces where id = nullif(v_p ->> 'space_id', '')::bigint;
  select slug into v_chan from public.cm_channels where id = nullif(v_p ->> 'channel_id', '')::bigint;
  return case p_type
    when 'cm_mention' then v_who || ' mentioned you' || case when v_chan is not null then ' in #' || v_chan else '' end
    when 'cm_reply' then v_who || ' replied to your ' || case when v_p ? 'comment_id' then 'comment' else 'message' end
    when 'cm_comment' then v_who || ' commented on your post'
    when 'cm_space' then coalesce(v_space, 'Your space') || case when v_p ->> 'space_status' = 'resting' then ' is resting. Everything stays readable.' else ' is open. You asked for it.' end
    when 'cm_role' then case when v_p ->> 'role' in ('moderator', 'space_admin')
                             then 'You are now ' || case v_p ->> 'role' when 'moderator' then 'a moderator' else 'an admin' end || ' of ' || coalesce(v_space, 'a space') || '.'
                             else 'Your role in ' || coalesce(v_space, 'a space') || ' changed.' end
    when 'cm_mod' then 'A moderator removed your message. See why.'
    when 'cm_appeal' then 'Your appeal was decided.'
    else p_type end;
end $$;
  $f$;

  execute $f$
create or replace function public.cm_notify(p_to uuid, p_type text, p_site text, p_group_key text, p_actor uuid, p_ref text, p_payload jsonb,
                                            p_community boolean default false, p_space bigint default null)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_bell boolean; v_notif text; v_open uuid; v_src jsonb;
begin
  if p_to is null or p_to = p_actor then return false; end if;
  if not exists (select 1 from public.profiles where id = p_to) or public.is_editorial(p_to) then return false; end if;
  if p_community then
    select bell_mentions into v_bell from public.cm_profiles where user_id = p_to;
    if found and not v_bell then return false; end if;
    if p_space is not null then
      select notif into v_notif from public.cm_members where space_id = p_space and user_id = p_to;
      if found and v_notif = 'none' then return false; end if;
    end if;
    if p_actor is not null and public.cm_muted_or_blocked(p_to, p_actor) then return false; end if;
  end if;
  v_src := jsonb_build_object('actor', p_actor, 'ref', p_ref, 'at', public.cm_iso(now()), 'payload', coalesce(p_payload, '{}'::jsonb));
  select id into v_open from public.creator_notifications where user_id = p_to and group_key = p_group_key and not is_read order by created_at desc limit 1;
  if v_open is not null and p_type in ('cm_reply', 'cm_comment') then
    update public.creator_notifications set sources = coalesce(sources, '[]'::jsonb) || jsonb_build_array(v_src),
           title = public.cm_notif_title(p_type, coalesce(sources, '[]'::jsonb) || jsonb_build_array(v_src)) where id = v_open;
  else
    insert into public.creator_notifications (user_id, type, title, site_id, group_key, sources)
    values (p_to, p_type, public.cm_notif_title(p_type, jsonb_build_array(v_src)), p_site, p_group_key, jsonb_build_array(v_src));
  end if;
  return true;
end $$;
  $f$;

  execute $f$
create or replace function public.cm_audit_write(p_actor uuid, p_role text, p_site text, p_space bigint, p_action text, p_target_type text, p_target_id text,
                                                 p_target_user uuid default null, p_rule text default null, p_reason text default null,
                                                 p_automated boolean default false, p_duration_s int default null, p_report bigint default null,
                                                 p_appeal bigint default null, p_bundle bigint default null, p_detail jsonb default null)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  insert into public.cm_mod_actions (site_id, space_id, actor_id, actor_role, action, target_type, target_id, target_user, rule, reason, automated,
                                     duration_s, report_id, appeal_id, bundle_id, detail)
  values (p_site, p_space, p_actor, p_role, p_action, p_target_type, p_target_id, p_target_user, p_rule, p_reason, coalesce(p_automated, false),
          p_duration_s, p_report, p_appeal, coalesce(p_bundle, nextval('public.cm_bundle_seq')), coalesce(p_detail, '{}'::jsonb))
  returning id into v_id;
  return v_id;
end $$;
  $f$;

  execute $f$
create or replace function public.cm_fx_add(p_fx jsonb, p_key text, p_item jsonb)
returns jsonb language sql immutable set search_path = public as $$
  select jsonb_set(coalesce(p_fx, '{}'::jsonb), array[p_key], coalesce(p_fx -> p_key, '[]'::jsonb) || jsonb_build_array(p_item))
$$;
  $f$;

  execute $f$
create or replace function public.cm_grant_fn(p_name text, p_who text)
returns void language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in select p.oid::regprocedure::text as sig from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = p_name loop
    execute format('revoke all on function %s from public, anon, authenticated', r.sig);
    if p_who = 'service' then execute format('grant execute on function %s to service_role', r.sig);
    elsif p_who = 'authenticated' then execute format('grant execute on function %s to service_role, authenticated', r.sig);
    elsif p_who = 'public' then execute format('grant execute on function %s to service_role, anon, authenticated', r.sig);
    elsif p_who = 'none' then execute format('revoke all on function %s from service_role', r.sig);
    else raise exception 'cm_grant_fn: unknown grant %', p_who;
    end if;
  end loop;
end $$;
  $f$;

  execute $f$
create or replace function public.cm_has_played(p_uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.plays where player_id = p_uid)
$$;
  $f$;

  execute $f$
create or replace function public.cm_eligible_voter(p_uid uuid)
returns text language plpgsql stable security definer set search_path = public as $$
declare v_p record; v_prof record;
begin
  select * into v_p from public.profiles where id = p_uid;
  if not found or public.is_editorial(p_uid) then return 'team'; end if;
  select * into v_prof from public.cm_profiles where user_id = p_uid;
  if not found or v_prof.onboarded_at is null then return 'not_onboarded'; end if;
  if v_prof.age_band not in ('15_17', '18p') then return 'age'; end if;
  if now() - v_p.created_at < make_interval(days => 7) then return 'account_age'; end if;
  if public.cm_active_sanction(p_uid, null) is not null then return 'sanction'; end if;
  return null;
end $$;
  $f$;

  execute $f$
create or replace function public.cm_band_of(p_birth date)
returns text language plpgsql stable set search_path = public as $$
declare v_months int; v_years int;
begin
  v_months := (extract(year from now() at time zone 'UTC')::int * 12 + extract(month from now() at time zone 'UTC')::int - 1)
            - (extract(year from p_birth)::int * 12 + extract(month from p_birth)::int - 1);
  v_years := floor(v_months / 12.0)::int;
  return case when v_years < 13 then 'u13' when v_years < 15 then '13_14' when v_years < 18 then '15_17' else '18p' end;
end $$;
  $f$;

  execute $f$
create or replace function public.cm_need_rank(p_actor uuid, p_space bigint, p_role text)
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if public.cm_rank(public.cm_role_in(p_space, p_actor)) < public.cm_rank(p_role) then
    perform public.cm_raise('forbidden', jsonb_build_object('reason', 'role'));
  end if;
end $$;
  $f$;

  execute $f$
create or replace function public.cm_actor_role(p_space bigint, p_uid uuid)
returns text language plpgsql stable security definer set search_path = public as $$
declare r text;
begin
  r := public.cm_role_in(p_space, p_uid);
  if r is null or r = 'member' then return 'moderator'; end if;
  return r;
end $$;
  $f$;

  execute $f$
create or replace function public.cm_raid_slow(p_channel bigint)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_c record;
begin
  select * into v_c from public.cm_channels where id = p_channel;
  if v_c.slow_temp_until is not null and v_c.slow_temp_until > now() then return false; end if;
  update public.cm_channels set slow_temp_s = 30, slow_temp_until = now() + make_interval(secs => 1800), slow_temp_new_only = true where id = p_channel;
  return true;
end $$;
  $f$;

  execute $f$
create or replace function public.cm_const(p_name text)
returns int language sql immutable set search_path = public as $$
  select case p_name
    when 'chatBody' then 1000
    when 'chatLines' then 12
    when 'commentBody' then 2000
    when 'postBodyChars' then 20000
    when 'titleMin' then 8
    when 'titleMax' then 120
    when 'summary' then 600
    when 'blogMinWords' then 150
    when 'details' then 500
    when 'reason' then 500
    when 'appeal' then 1000
    when 'note' then 500
    when 'alt' then 100
    when 'pollOptionMin' then 2
    when 'pollOptionMax' then 6
    when 'pollLabel' then 80
    when 'pollDaysMin' then 1
    when 'pollDaysMax' then 7
    when 'nameMax' then 60
    when 'fandomName' then 40
    when 'tagline' then 120
    when 'welcome' then 280
    when 'channelName' then 32
    when 'channelTopic' then 160
    when 'eventTitle' then 80
    when 'eventBody' then 500
    when 'eventCancelNote' then 140
    when 'applicationWhy' then 300
    when 'pins' then 5
    when 'boardPins' then 3
    when 'gifPerPost' then 3
    when 'historyMax' then 100
    when 'aroundRadiusMax' then 50
    when 'memberSearchRows' then 8
    when 'reactorRows' then 20
    when 'commentChildrenInline' then 3
    when 'commentTopLevelPage' then 50
    when 'boardPage' then 20
    when 'historyPage' then 50
    when 'eventRoomMaxDays' then 7
    when 'extraRoomMessagesPerDay' then 200
    when 'extraRoomPostersPerDay' then 25
    when 'extraRoomWindowDays' then 14
    when 'rulesExtraMax' then 3
    when 'editWindowChat' then 900
    when 'editWindowComment' then 3600
    when 'duplicateWindow' then 60
    when 'accountAgeChat' then 600
    when 'newMemberHours' then 72
    when 'newMemberVisible' then 5
    when 'holdAccountHours' then 24
    when 'trusted_memberDays' then 30
    when 'trusted_activeDays' then 14
    when 'trusted_visibleItems' then 100
    when 'trusted_visiblePosts' then 5
    when 'trusted_noSanctionDays' then 60
    when 'voterAccountDays' then 7
    when 'applicantAccountDays' then 30
    when 'applicantNoSanctionDays' then 90
    when 'applicantPlays' then 20
    when 'maxActiveVotes' then 3
    when 'maxModeratorSpaces' then 2
    when 'probationDays' then 30
    when 'raid_joins' then 10
    when 'raid_joinWindow' then 600
    when 'raid_messages' then 30
    when 'raid_messageWindow' then 30
    when 'raid_slowSeconds' then 30
    when 'raid_slowFor' then 1800
    when 'reportPauseAfter' then 10
    when 'reportPauseDays' then 7
    when 'autoHide_weight' then 3
    when 'autoHide_windowHours' then 24
    when 'autoHide_reporterAccountDays' then 7
    when 'autoHide_fastWeightTrusted' then 2
    when 'autoHide_fastWeightMembers' then 2
    else null end
$$;
  $f$;

  execute $f$
create or replace function public.cm_min_rank(p_key text)
returns int language sql immutable set search_path = public as $$
  select case p_key
    when 'hide' then 1
    when 'restore' then 1
    when 'approve' then 1
    when 'warn' then 1
    when 'unmute' then 1
    when 'mute_short' then 1
    when 'mute_long' then 2
    when 'ban_timed' then 2
    when 'ban_permanent' then 3
    when 'unban' then 2
    when 'community_mute' then 4
    when 'community_ban' then 4
    when 'lift' then 4
    when 'lock' then 1
    when 'unlock' then 1
    when 'mark_spoiler' then 1
    when 'flair' then 1
    when 'move' then 2
    when 'pin' then 2
    when 'unpin' then 2
    when 'slow_mode' then 1
    when 'lockdown' then 2
    when 'feature' then 3
    when 'unfeature' then 3
    when 'delete' then 2
    when 'age_hold' then 2
    when 'report_dismiss' then 1
    when 'escalate' then 1
    when 'gif_block' then 2
    when 'gif_unblock' then 4
    when 'gif_term' then 4
    when 'channel_write' then 3
    when 'space_write' then 3
    when 'role_moderator' then 3
    when 'role_space_admin' then 5
    when 'role_global_admin' then 5
    when 'appeal_decide' then 2
    when 'space_lifecycle' then 5
    when 'filter_edit' then 4
    when 'link_edit' then 4
    else null end
$$;
  $f$;

  -- Takes one stamp for a kind of action, or raises rate_limited with the seconds to wait.
  execute $f$
create or replace function public.cm_rate_hit(p_user uuid, p_kind text, p_tier text)
returns void language plpgsql security definer set search_path = public as $$
declare v_retry int;
begin
  v_retry := public.cm_window_retry(coalesce((select array_agg(h.at) from public.cm_rate_hits h where h.user_id = p_user and h.kind = p_kind and h.at > now() - interval '1 day'), '{}'::timestamptz[]),
                                    public.cm_limit_windows(p_kind, p_tier));
  if v_retry > 0 then perform public.cm_raise('rate_limited', jsonb_build_object('retry_after', v_retry)); end if;
  insert into public.cm_rate_hits (user_id, kind) values (p_user, p_kind);
end $$;
  $f$;

  execute $f$
create or replace function public.cm_limit_windows(p_kind text, p_tier text)
returns jsonb language sql immutable set search_path = public as $$
  select case p_kind || ':' || p_tier
    when 'chat:new' then '[{"seconds": 15, "max": 1}, {"seconds": 3600, "max": 20}]'::jsonb
    when 'chat:member' then '[{"seconds": 10, "max": 5}, {"seconds": 600, "max": 60}]'::jsonb
    when 'chat:trusted' then '[{"seconds": 10, "max": 8}]'::jsonb
    when 'chat:staff' then '[{"seconds": 10, "max": 10}]'::jsonb
    when 'comment:new' then '[{"seconds": 30, "max": 1}, {"seconds": 86400, "max": 20}]'::jsonb
    when 'comment:member' then '[{"seconds": 10, "max": 1}, {"seconds": 86400, "max": 200}]'::jsonb
    when 'comment:trusted' then '[{"seconds": 5, "max": 1}]'::jsonb
    when 'comment:staff' then '[]'::jsonb
    when 'edit_message:new' then '[{"seconds": 10, "max": 2}, {"seconds": 600, "max": 10}]'::jsonb
    when 'edit_message:member' then '[{"seconds": 10, "max": 5}, {"seconds": 600, "max": 30}]'::jsonb
    when 'edit_message:trusted' then '[{"seconds": 10, "max": 8}, {"seconds": 600, "max": 60}]'::jsonb
    when 'edit_message:staff' then '[{"seconds": 10, "max": 10}]'::jsonb
    when 'edit_post:new' then '[{"seconds": 60, "max": 2}, {"seconds": 86400, "max": 10}]'::jsonb
    when 'edit_post:member' then '[{"seconds": 60, "max": 5}, {"seconds": 86400, "max": 40}]'::jsonb
    when 'edit_post:trusted' then '[{"seconds": 60, "max": 10}, {"seconds": 86400, "max": 100}]'::jsonb
    when 'edit_post:staff' then '[]'::jsonb
    when 'edit_comment:new' then '[{"seconds": 30, "max": 2}, {"seconds": 3600, "max": 20}]'::jsonb
    when 'edit_comment:member' then '[{"seconds": 10, "max": 3}, {"seconds": 3600, "max": 60}]'::jsonb
    when 'edit_comment:trusted' then '[{"seconds": 10, "max": 6}, {"seconds": 3600, "max": 120}]'::jsonb
    when 'edit_comment:staff' then '[]'::jsonb
    when 'heart:new' then '[{"seconds": 10, "max": 10}, {"seconds": 3600, "max": 100}]'::jsonb
    when 'heart:member' then '[{"seconds": 10, "max": 20}, {"seconds": 3600, "max": 300}]'::jsonb
    when 'heart:trusted' then '[{"seconds": 10, "max": 30}, {"seconds": 3600, "max": 600}]'::jsonb
    when 'heart:staff' then '[{"seconds": 10, "max": 60}]'::jsonb
    when 'join:any' then '[{"seconds": 60, "max": 5}, {"seconds": 3600, "max": 30}]'::jsonb
    when 'leave:any' then '[{"seconds": 60, "max": 5}, {"seconds": 3600, "max": 30}]'::jsonb
    when 'gif:new' then '[]'::jsonb
    when 'gif:member' then '[{"seconds": 30, "max": 1}, {"seconds": 3600, "max": 20}]'::jsonb
    when 'gif:trusted' then '[{"seconds": 15, "max": 1}, {"seconds": 3600, "max": 40}]'::jsonb
    when 'gif:staff' then '[{"seconds": 10, "max": 1}]'::jsonb
    else '[]'::jsonb end
$$;
  $f$;

  execute $f$
create or replace function public.cm_limit_num(p_kind text, p_tier text)
returns int language sql immutable set search_path = public as $$
  select case p_kind || ':' || p_tier
    when 'postsPerDay:new' then 1
    when 'postsPerDay:member' then 3
    when 'postsPerDay:trusted' then 6
    when 'postsPerDay:staff' then null::int
    when 'reactionsPerMinute:new' then 30
    when 'reactionsPerMinute:member' then 60
    when 'reactionsPerMinute:trusted' then 60
    when 'reactionsPerMinute:staff' then null::int
    when 'reportsPerDay:new' then 10
    when 'reportsPerDay:member' then 20
    when 'reportsPerDay:trusted' then 30
    when 'reportsPerDay:staff' then null::int
    when 'mentions:new' then 1
    when 'mentions:member' then 3
    when 'mentions:trusted' then 5
    when 'mentions:staff' then 10
    else null end
$$;
  $f$;

  -- Row level security (plan 11.3): the browser roles read only what the policies say, and never write.
  alter table public.cm_staff enable row level security;
  alter table public.cm_spaces enable row level security;
  alter table public.cm_channels enable row level security;
  alter table public.cm_members enable row level security;
  alter table public.cm_profiles enable row level security;
  alter table public.cm_age enable row level security;
  alter table public.cm_mod_actions enable row level security;
  alter table public.cm_sanctions enable row level security;
  alter table public.cm_member_notes enable row level security;
  revoke insert, update, delete, truncate on public.cm_staff, public.cm_spaces, public.cm_channels, public.cm_members, public.cm_profiles, public.cm_age,
    public.cm_mod_actions, public.cm_sanctions, public.cm_member_notes from anon, authenticated;
  revoke all on public.cm_age, public.cm_mod_actions, public.cm_member_notes from anon, authenticated;
  revoke usage, select, update on sequence public.cm_bundle_seq from anon, authenticated;
  -- Public reads of staff and member rows: no note, granter, last visit, probation date or last staff action (security review F2).
  revoke select on public.cm_staff, public.cm_members from anon, authenticated;
  grant select (id, user_id, role, granted_at) on public.cm_staff to anon, authenticated;
  grant select (id, space_id, user_id, role, status, trusted_at, notif, joined_via, joined_at, left_at, visible_messages, visible_posts, active_days) on public.cm_members to anon, authenticated;

  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'cm_spaces' and policyname = 'cm_spaces_select') then
    create policy cm_spaces_select on public.cm_spaces for select to anon, authenticated using (status <> 'closed');
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'cm_channels' and policyname = 'cm_channels_select') then
    create policy cm_channels_select on public.cm_channels for select to anon, authenticated using (
      exists (select 1 from public.cm_spaces s where s.id = space_id and s.status <> 'closed')
      and (read_role <> 'staff' or public.cm_is_staff_of_site((select s.site_id from public.cm_spaces s where s.id = space_id), auth.uid())));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'cm_members' and policyname = 'cm_members_select') then
    create policy cm_members_select on public.cm_members for select to anon, authenticated using (role <> 'member' or user_id = auth.uid());
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'cm_staff' and policyname = 'cm_staff_select') then
    create policy cm_staff_select on public.cm_staff for select to anon, authenticated using (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'cm_profiles' and policyname = 'cm_profiles_select_own') then
    create policy cm_profiles_select_own on public.cm_profiles for select to authenticated using (user_id = auth.uid());
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'cm_sanctions' and policyname = 'cm_sanctions_select_own') then
    create policy cm_sanctions_select_own on public.cm_sanctions for select to authenticated using (user_id = auth.uid());
  end if;

  execute $f$
create or replace function public.cm_onboard(p_actor uuid, p_birth_ym date, p_rules_version smallint, p_bell_mentions boolean default null, p_digest_weekly boolean default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_band text;
begin
  perform public.cm_pre(p_actor);
  if exists (select 1 from public.cm_age where user_id = p_actor) then perform public.cm_raise('age_locked'); end if;
  if p_birth_ym is null or extract(day from p_birth_ym) <> 1 or p_birth_ym < date '1900-01-01'
     or p_birth_ym > (date_trunc('month', now() at time zone 'UTC'))::date then
    perform public.cm_raise('age_invalid');
  end if;
  if p_rules_version is distinct from 1 then perform public.cm_raise('rules_stale', jsonb_build_object('current', 1)); end if;
  v_band := public.cm_band_of(p_birth_ym);
  insert into public.cm_age (user_id, birth_ym, source) values (p_actor, p_birth_ym, 'self');
  insert into public.cm_profiles (user_id, rules_version, rules_accepted_at, age_band, onboarded_at, digest_weekly, bell_mentions, gif_autoplay)
  values (p_actor, 1, now(), v_band, now(), coalesce(p_digest_weekly, false), coalesce(p_bell_mentions, true), true);
  return jsonb_build_object('band', v_band, 'locked', v_band in ('u13', '13_14'), 'start_deletion', v_band = 'u13');
end $$;
  $f$;

  execute $f$
create or replace function public.cm_accept_rules(p_actor uuid, p_version smallint)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform public.cm_pre(p_actor);
  if not exists (select 1 from public.cm_profiles where user_id = p_actor) then perform public.cm_raise('not_onboarded'); end if;
  if p_version is distinct from 1 then perform public.cm_raise('rules_stale', jsonb_build_object('current', 1)); end if;
  update public.cm_profiles set rules_version = 1, rules_accepted_at = now(), updated_at = now() where user_id = p_actor;
  return jsonb_build_object('rules_version', 1);
end $$;
  $f$;

  execute $f$
create or replace function public.cm_set_prefs(p_actor uuid, p_bell_mentions boolean default null, p_digest_weekly boolean default null,
                                               p_gif_autoplay boolean default null, p_space bigint default null, p_space_notif text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_p record;
begin
  perform public.cm_pre(p_actor);
  if not exists (select 1 from public.cm_profiles where user_id = p_actor) then perform public.cm_raise('not_onboarded'); end if;
  if p_space is not null then
    if not exists (select 1 from public.cm_members where space_id = p_space and user_id = p_actor and status = 'active') then
      perform public.cm_raise('not_member');
    end if;
    if p_space_notif is not null then
      update public.cm_members set notif = p_space_notif where space_id = p_space and user_id = p_actor;
    end if;
  end if;
  update public.cm_profiles set bell_mentions = coalesce(p_bell_mentions, bell_mentions), digest_weekly = coalesce(p_digest_weekly, digest_weekly),
         gif_autoplay = coalesce(p_gif_autoplay, gif_autoplay), updated_at = now()
   where user_id = p_actor returning * into v_p;
  return jsonb_build_object('bell_mentions', v_p.bell_mentions, 'digest_weekly', v_p.digest_weekly, 'gif_autoplay', v_p.gif_autoplay);
end $$;
  $f$;

  execute $f$
create or replace function public.cm_join_core(p_actor uuid, p_space bigint, p_via text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_sp record; v_prof record; v_sid bigint; v_s record; v_global boolean; v_ex record; v_has boolean; v_fx jsonb := '{}'::jsonb; v_recent int; v_c record;
begin
  select * into v_sp from public.cm_spaces where id = p_space;
  if not found then perform public.cm_raise('space_not_found'); end if;
  select * into v_prof from public.cm_profiles where user_id = p_actor;
  if not found then perform public.cm_raise('not_onboarded'); end if;
  if v_prof.age_band not in ('15_17', '18p') then perform public.cm_raise('under_age'); end if;
  if v_prof.rules_version is distinct from 1 then perform public.cm_raise('rules_stale', jsonb_build_object('current', 1)); end if;
  v_sid := public.cm_active_sanction(p_actor, p_space);
  if v_sid is not null then
    select * into v_s from public.cm_sanctions where id = v_sid;
    if v_s.kind = 'age_hold' or (v_s.kind = 'ban' and v_s.scope = 'community') then
      perform public.cm_raise('community_banned', jsonb_build_object('until', public.cm_iso(v_s.ends_at), 'notice', public.cm_sanction_notice(v_sid)));
    elsif v_s.kind = 'ban' then
      perform public.cm_raise('space_banned', jsonb_build_object('until', public.cm_iso(v_s.ends_at), 'notice', public.cm_sanction_notice(v_sid)));
    end if;
  end if;
  v_global := public.cm_global_role(p_actor) is not null;
  if not v_global then
    if v_sp.status = 'resting' then perform public.cm_raise('space_resting'); end if;
    if v_sp.status <> 'open' then perform public.cm_raise('space_not_open'); end if;
  end if;
  if not exists (select 1 from public.world_memberships where user_id = p_actor and site_id = v_sp.site_id) then perform public.cm_raise('no_stamp'); end if;
  select * into v_ex from public.cm_members where space_id = p_space and user_id = p_actor;
  v_has := found;
  if v_has and v_ex.status = 'active' then
    return jsonb_build_object('role', v_ex.role, 'joined', false, 'effects', '{}'::jsonb);
  end if;
  if p_via = 'join' and v_sp.access = 'invite' and not v_global and (not v_has or v_ex.joined_via not in ('invite', 'owner')) then
    perform public.cm_raise('invite_required');
  end if;
  perform public.cm_rate_hit(p_actor, 'join', 'any');
  if v_has then
    update public.cm_members set status = 'active', left_at = null, joined_at = now(), role = 'member', probation_until = null,
           joined_via = case when p_via = 'invite' then 'invite' else joined_via end
     where space_id = p_space and user_id = p_actor;
  else
    insert into public.cm_members (space_id, user_id, joined_via) values (p_space, p_actor, p_via);
  end if;
  update public.cm_spaces set member_count = member_count + 1 where id = p_space;
  select count(*) into v_recent from public.cm_members where space_id = p_space and status = 'active' and joined_at > now() - make_interval(secs => 600);
  if v_recent >= 10 then
    for v_c in select id from public.cm_channels where space_id = p_space and kind in ('chat', 'event') order by id loop
      if public.cm_raid_slow(v_c.id) then v_fx := public.cm_fx_add(v_fx, 'room_state', jsonb_build_object('channel_id', v_c.id)); end if;
    end loop;
    v_fx := public.cm_fx_add(v_fx, 'alerts', jsonb_build_object('kind', 'raid', 'space_id', p_space, 'ref', 'joins:' || p_space));
  end if;
  return jsonb_build_object('role', 'member', 'joined', true, 'effects', v_fx);
end $$;
  $f$;

  execute $f$
create or replace function public.cm_join(p_actor uuid, p_space bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_r jsonb;
begin
  perform public.cm_pre(p_actor);
  if not exists (select 1 from public.cm_spaces where id = p_space) then perform public.cm_raise('space_not_found'); end if;
  v_r := public.cm_join_core(p_actor, p_space, 'join');
  return jsonb_build_object('space_id', p_space, 'joined', v_r->'joined', 'role', v_r->'role', 'raid_guard', (v_r->'effects') ? 'alerts', 'effects', v_r->'effects');
end $$;
  $f$;

  execute $f$
create or replace function public.cm_leave(p_actor uuid, p_space bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_m record; v_others int;
begin
  perform public.cm_pre(p_actor);
  if not exists (select 1 from public.cm_spaces where id = p_space) then perform public.cm_raise('space_not_found'); end if;
  select * into v_m from public.cm_members where space_id = p_space and user_id = p_actor and status = 'active';
  if not found then perform public.cm_raise('not_member'); end if;
  if v_m.role = 'space_admin' then
    select count(*) into v_others from public.cm_members where space_id = p_space and status = 'active' and role = 'space_admin' and user_id <> p_actor;
    if v_others = 0 then perform public.cm_raise('last_admin'); end if;
  end if;
  perform public.cm_rate_hit(p_actor, 'leave', 'any');
  update public.cm_members set status = 'left', left_at = now(), role = 'member', probation_until = null where space_id = p_space and user_id = p_actor;
  update public.cm_spaces set member_count = greatest(0, member_count - 1) where id = p_space;
  return jsonb_build_object('left', true);
end $$;
  $f$;

  execute $f$
create or replace function public.cm_space_view(p_space bigint)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_sp public.cm_spaces%rowtype; v_chat_id bigint; v_chat_last timestamptz; v_board bigint; v_event bigint; v_q text := 'select null::uuid as a where false'; v_today int := 0;
  v_staff jsonb := '[]'::jsonb; v_a jsonb; r record; v_day timestamptz; v_recent int := 0;
begin
  select * into v_sp from public.cm_spaces where id = p_space;
  v_day := date_trunc('day', now() at time zone 'UTC') at time zone 'UTC';
  if to_regclass('public.cm_messages') is not null then v_q := v_q || ' union all select author_id from public.cm_messages where space_id = $1 and status = ''visible'' and created_at >= $2'; end if;
  if to_regclass('public.cm_posts') is not null then v_q := v_q || ' union all select author_id from public.cm_posts where space_id = $1 and status = ''visible'' and created_at >= $2'; end if;
  if to_regclass('public.cm_comments') is not null then v_q := v_q || ' union all select author_id from public.cm_comments where space_id = $1 and status = ''visible'' and created_at >= $2'; end if;
  execute 'select count(distinct a) from (' || v_q || ') q where a is not null' into v_today using p_space, v_day;
  if to_regclass('public.cm_messages') is not null then
    execute 'select count(distinct author_id) from public.cm_messages where space_id = $1 and status = ''visible'' and created_at >= now() - interval ''10 minutes''' into v_recent using p_space;
  end if;
  select id, last_message_at into v_chat_id, v_chat_last from public.cm_channels where space_id = p_space and kind = 'chat' order by sort, id limit 1;
  select id into v_board from public.cm_channels where space_id = p_space and kind = 'board' limit 1;
  select id into v_event from public.cm_channels where space_id = p_space and kind = 'event' and status <> 'archived' and (ends_at is null or ends_at > now()) order by id limit 1;
  for r in select s.user_id as uid from public.cm_staff s order by s.id loop
    v_a := public.cm_author(r.uid, p_space);
    if v_a->>'flair' is not null then v_staff := v_staff || jsonb_build_array(jsonb_build_object('author', v_a, 'role', v_a->>'flair')); end if;
  end loop;
  for r in select m.user_id as uid from public.cm_members m where m.space_id = p_space and m.status = 'active' and m.role <> 'member'
            and not exists (select 1 from public.cm_staff s where s.user_id = m.user_id) order by m.id loop
    v_a := public.cm_author(r.uid, p_space);
    if v_a->>'flair' is not null then v_staff := v_staff || jsonb_build_array(jsonb_build_object('author', v_a, 'role', v_a->>'flair')); end if;
  end loop;
  return to_jsonb(v_sp) || jsonb_build_object('recent_writers_10m', v_recent, 'posted_today', v_today, 'last_message_at', v_chat_last, 'board_channel_id', v_board,
    'chat_channel_id', v_chat_id, 'open_event_room', v_event, 'staff', v_staff);
end $$;
  $f$;

  execute $f$
create or replace function public.cm_list_spaces(p_site text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_out jsonb := '[]'::jsonb; r record;
begin
  for r in select id from public.cm_spaces where status <> 'closed' and (p_site is null or site_id = p_site) order by id loop
    v_out := v_out || jsonb_build_array(public.cm_space_view(r.id));
  end loop;
  return jsonb_build_object('spaces', v_out);
end $$;
  $f$;

  execute $f$
create or replace function public.cm_get_space(p_site text, p_slug text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_sp record; v_see boolean; v_ch jsonb;
begin
  select * into v_sp from public.cm_spaces where site_id = p_site and slug = p_slug and status <> 'closed';
  if not found then return null; end if;
  v_see := public.cm_is_staff_of_site(v_sp.site_id, auth.uid());
  select coalesce(jsonb_agg(to_jsonb(c) order by c.sort, c.id), '[]'::jsonb) into v_ch
    from public.cm_channels c where c.space_id = v_sp.id and (c.read_role <> 'staff' or v_see) and c.status <> 'archived';
  return jsonb_build_object('space', public.cm_space_view(v_sp.id), 'channels', v_ch);
end $$;
  $f$;

  execute $f$
create or replace function public.cm_viewer_state(p_site text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v uuid := auth.uid(); v_onb timestamptz; v_band text; v_rv smallint; v_bell boolean; v_digest boolean; v_auto boolean; v_has boolean; v_sanc jsonb := '[]'::jsonb;
  v_spaces jsonb := '[]'::jsonb; r record; v_chat_id bigint; v_chat_seq bigint; v_read bigint; v_tier text; v_unread int; v_g text; v_staff boolean;
  v_rules_at timestamptz; v_age_at timestamptz;
begin
  if v is null then perform public.cm_raise('unauthorized'); end if;
  select onboarded_at, age_band, rules_version, bell_mentions, digest_weekly, gif_autoplay, rules_accepted_at into v_onb, v_band, v_rv, v_bell, v_digest, v_auto, v_rules_at from public.cm_profiles where user_id = v;
  v_has := found;
  select declared_at into v_age_at from public.cm_age where user_id = v;
  for r in select s.* from public.cm_sanctions s where s.user_id = v and s.lifted_at is null and (s.ends_at is null or s.ends_at > now()) order by s.id loop
    v_sanc := v_sanc || jsonb_build_array(jsonb_build_object('scope', r.scope, 'space_id', r.space_id, 'kind', r.kind, 'ends_at', public.cm_iso(r.ends_at),
      'notice_id', public.cm_sanction_notice(r.id), 'rule', (select a.rule from public.cm_mod_actions a where a.id = r.action_id)));
  end loop;
  for r in select m.*, sp.slug, sp.name, sp.site_id from public.cm_members m join public.cm_spaces sp on sp.id = m.space_id
            where m.user_id = v and m.status = 'active' and sp.site_id = p_site order by m.id loop
    select id, last_seq into v_chat_id, v_chat_seq from public.cm_channels where space_id = r.space_id and kind = 'chat' order by sort, id limit 1;
    v_read := 0;
    if v_chat_id is not null and to_regclass('public.cm_reads') is not null then
      execute 'select last_read_seq from public.cm_reads where user_id = $1 and channel_id = $2' into v_read using v, v_chat_id;
      v_read := coalesce(v_read, 0);
    end if;
    v_tier := public.cm_tier(r.space_id, v);
    v_spaces := v_spaces || jsonb_build_array(jsonb_build_object('space_id', r.space_id, 'slug', r.slug, 'name', r.name, 'site_id', r.site_id, 'role', r.role,
      'probation', public.cm_role_in(r.space_id, v) = 'probation', 'tier', v_tier, 'unread_dot', v_chat_id is not null and v_chat_seq > v_read,
      'notif', r.notif, 'gif_can', v_tier <> 'new' and public.cm_active_sanction(v, r.space_id) is null, 'chat_channel_id', v_chat_id));
  end loop;
  select count(*) into v_unread from public.creator_notifications where user_id = v and not is_read and site_id = p_site;
  v_g := public.cm_global_role(v);
  v_staff := v_g is not null or exists (select 1 from public.cm_members where user_id = v and status = 'active' and role <> 'member');
  return jsonb_build_object(
    'onboarded', v_onb is not null,
    'age_lock', case v_band when 'u13' then 'under_13' when '13_14' then 'under_15' else 'none' end,
    'rules', jsonb_build_object('version', 1, 'accepted_version', v_rv, 'current', v_rv is not distinct from 1),
    'rules_accepted_at', public.cm_iso(v_rules_at), 'age_declared_at', public.cm_iso(v_age_at),
    'sanctions', v_sanc,
    'prefs', jsonb_build_object('bell_mentions', coalesce(v_bell, true), 'digest_weekly', coalesce(v_digest, false), 'gif_autoplay', coalesce(v_auto, true)),
    'spaces', v_spaces, 'unread_notifications', v_unread, 'staff_role', v_g, 'is_staff', v_staff);
end $$;
  $f$;

  execute $f$
create or replace function public.cm_channel_create(p_actor uuid, p_space bigint, p_kind text, p_slug text, p_name text, p_topic text default null,
                                                    p_min_write_role text default 'member', p_spoiler_room boolean default false,
                                                    p_starts_at timestamptz default null, p_ends_at timestamptz default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_sp record; v_chats int; v_c public.cm_channels%rowtype; v_n int; v_msgs int := 0; v_posters int := 0; v_allowed boolean := false;
begin
  perform public.cm_pre(p_actor);
  select * into v_sp from public.cm_spaces where id = p_space;
  if not found then perform public.cm_raise('space_not_found'); end if;
  perform public.cm_need_rank(p_actor, p_space, 'space_admin');
  if v_sp.status = 'closed' then perform public.cm_raise('space_not_open'); end if;
  if p_slug !~ '^[a-z0-9-]{2,32}$' then perform public.cm_raise('slug_invalid'); end if;
  if exists (select 1 from public.cm_channels where space_id = p_space and slug = p_slug) then perform public.cm_raise('slug_taken'); end if;
  if btrim(p_name) = '' or char_length(p_name) > 32 or char_length(coalesce(p_topic, '')) > 160 then perform public.cm_raise('body_invalid'); end if;
  if p_kind not in ('chat', 'event') then perform public.cm_raise('action_invalid'); end if;
  if p_kind = 'event' then
    if p_starts_at is null or p_ends_at is null then perform public.cm_raise('body_invalid'); end if;
    if p_ends_at <= p_starts_at or p_ends_at - p_starts_at > interval '7 days' then perform public.cm_raise('duration_invalid'); end if;
    if exists (select 1 from public.cm_channels where space_id = p_space and kind = 'event' and status <> 'archived' and (ends_at is null or ends_at > now())) then
      perform public.cm_raise('limit_reached', jsonb_build_object('limit', 1));
    end if;
  else
    select count(*) into v_chats from public.cm_channels where space_id = p_space and kind = 'chat';
    if v_chats >= 1 then
      if to_regclass('public.cm_messages') is not null then
        execute 'select count(*), count(distinct author_id) from public.cm_messages where space_id = $1 and status = ''visible'' and created_at >= now() - interval ''14 days''' into v_msgs, v_posters using p_space;
      end if;
      v_allowed := v_msgs / 14.0 >= 200 and v_posters / 14.0 >= 25;
      if not v_allowed then perform public.cm_raise('limit_reached', jsonb_build_object('limit', 200)); end if;
    end if;
  end if;
  select count(*) into v_n from public.cm_channels where space_id = p_space;
  insert into public.cm_channels (space_id, kind, slug, name, topic, sort, read_role, min_write_role, spoiler_room, starts_at, ends_at, created_by)
  values (p_space, p_kind, p_slug, p_name, p_topic, 10 + v_n, 'member', coalesce(p_min_write_role, 'member'), coalesce(p_spoiler_room, false), p_starts_at, p_ends_at, p_actor)
  returning * into v_c;
  perform public.cm_audit_write(p_actor => p_actor, p_role => public.cm_actor_role(p_space, p_actor), p_site => v_sp.site_id, p_space => p_space,
    p_action => 'channel_create', p_target_type => 'channel', p_target_id => v_c.id::text);
  return jsonb_build_object('channel', to_jsonb(v_c));
end $$;
  $f$;

  execute $f$
create or replace function public.cm_channel_update(p_actor uuid, p_channel bigint, p_patch jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_c public.cm_channels%rowtype; v_sp record; v_s timestamptz; v_e timestamptz; v_fx jsonb := '{}'::jsonb; v_new_status text;
begin
  perform public.cm_pre(p_actor);
  select * into v_c from public.cm_channels where id = p_channel;
  if not found then perform public.cm_raise('channel_not_found'); end if;
  select * into v_sp from public.cm_spaces where id = v_c.space_id;
  perform public.cm_need_rank(p_actor, v_sp.id, 'space_admin');
  if p_patch ? 'slow_mode_s' and (p_patch->>'slow_mode_s')::int not in (0, 5, 10, 30, 60, 300, 900) then perform public.cm_raise('body_invalid'); end if;
  if p_patch ? 'name' and (btrim(coalesce(p_patch->>'name', '')) = '' or char_length(p_patch->>'name') > 32) then perform public.cm_raise('body_invalid'); end if;
  if p_patch ? 'topic' and char_length(coalesce(p_patch->>'topic', '')) > 160 then perform public.cm_raise('body_invalid'); end if;
  if p_patch ? 'starts_at' or p_patch ? 'ends_at' then
    v_s := case when p_patch ? 'starts_at' then (p_patch->>'starts_at')::timestamptz else v_c.starts_at end;
    v_e := case when p_patch ? 'ends_at' then (p_patch->>'ends_at')::timestamptz else v_c.ends_at end;
    if v_c.kind <> 'event' or v_s is null or v_e is null or v_e - v_s <= interval '0' or v_e - v_s > interval '7 days' then perform public.cm_raise('duration_invalid'); end if;
  end if;
  if v_c.kind = 'board' and ((p_patch->>'status') = 'archived' or p_patch ? 'slow_mode_s' or p_patch ? 'min_write_role') then perform public.cm_raise('action_invalid'); end if;
  if v_c.kind = 'mod' and (p_patch->>'status') = 'archived' then perform public.cm_raise('action_invalid'); end if;
  v_new_status := case when p_patch ? 'status' then p_patch->>'status' else v_c.status end;
  update public.cm_channels set
    name = case when p_patch ? 'name' then p_patch->>'name' else name end,
    topic = case when p_patch ? 'topic' then p_patch->>'topic' else topic end,
    sort = case when p_patch ? 'sort' then (p_patch->>'sort')::smallint else sort end,
    status = v_new_status,
    min_write_role = case when p_patch ? 'min_write_role' then p_patch->>'min_write_role' else min_write_role end,
    slow_mode_s = case when p_patch ? 'slow_mode_s' then (p_patch->>'slow_mode_s')::int else slow_mode_s end,
    spoiler_room = case when p_patch ? 'spoiler_room' then (p_patch->>'spoiler_room')::boolean else spoiler_room end,
    starts_at = case when p_patch ? 'starts_at' then (p_patch->>'starts_at')::timestamptz else starts_at end,
    ends_at = case when p_patch ? 'ends_at' then (p_patch->>'ends_at')::timestamptz else ends_at end,
    locked_until = case when p_patch ? 'status' and v_new_status <> 'locked' then null else locked_until end,
    updated_at = now()
   where id = p_channel returning * into v_c;
  perform public.cm_audit_write(p_actor => p_actor, p_role => public.cm_actor_role(v_sp.id, p_actor), p_site => v_sp.site_id, p_space => v_sp.id,
    p_action => case when p_patch->>'status' = 'archived' then 'channel_archive' else 'channel_update' end, p_target_type => 'channel', p_target_id => p_channel::text,
    p_detail => jsonb_build_object('keys', (select coalesce(jsonb_agg(k), '[]'::jsonb) from jsonb_object_keys(p_patch) k)));
  v_fx := jsonb_build_object('room_state', jsonb_build_array(jsonb_build_object('channel_id', p_channel)));
  return jsonb_build_object('channel', to_jsonb(v_c), 'effects', v_fx);
end $$;
  $f$;

  execute $f$
create or replace function public.cm_space_update(p_actor uuid, p_space bigint, p_patch jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_sp public.cm_spaces%rowtype; v_rules jsonb; e jsonb;
begin
  perform public.cm_pre(p_actor);
  select * into v_sp from public.cm_spaces where id = p_space;
  if not found then perform public.cm_raise('space_not_found'); end if;
  perform public.cm_need_rank(p_actor, p_space, 'space_admin');
  if char_length(coalesce(p_patch->>'tagline', '')) > 120 or char_length(coalesce(p_patch->>'welcome', '')) > 280 then perform public.cm_raise('body_invalid'); end if;
  if p_patch ? 'rules_extra' and p_patch->'rules_extra' is not null and jsonb_typeof(p_patch->'rules_extra') = 'array' then
    v_rules := p_patch->'rules_extra';
    if jsonb_array_length(v_rules) > 3 then perform public.cm_raise('rules_extra_invalid'); end if;
    for e in select * from jsonb_array_elements(v_rules) loop
      if jsonb_typeof(e) <> 'string' or btrim(e #>> '{}') = '' or char_length(e #>> '{}') > 200 then perform public.cm_raise('rules_extra_invalid'); end if;
    end loop;
  elsif p_patch ? 'rules_extra' and jsonb_typeof(p_patch->'rules_extra') <> 'array' then
    perform public.cm_raise('rules_extra_invalid');
  end if;
  update public.cm_spaces set
    tagline = case when p_patch ? 'tagline' then p_patch->>'tagline' else tagline end,
    welcome = case when p_patch ? 'welcome' then p_patch->>'welcome' else welcome end,
    settings = settings
      || case when p_patch ? 'join_notices' then jsonb_build_object('join_notices', (p_patch->>'join_notices')::boolean) else '{}'::jsonb end
      || case when p_patch ? 'default_tab' then jsonb_build_object('default_tab', p_patch->>'default_tab') else '{}'::jsonb end,
    rules_extra_pending = case when v_rules is not null then v_rules else rules_extra_pending end,
    updated_at = now()
   where id = p_space returning * into v_sp;
  perform public.cm_audit_write(p_actor => p_actor, p_role => public.cm_actor_role(p_space, p_actor), p_site => v_sp.site_id, p_space => p_space,
    p_action => 'rules_update', p_target_type => 'space', p_target_id => p_space::text,
    p_detail => jsonb_build_object('keys', (select coalesce(jsonb_agg(k), '[]'::jsonb) from jsonb_object_keys(p_patch) k)));
  return jsonb_build_object('space', to_jsonb(v_sp));
end $$;
  $f$;

  execute $f$
create or replace function public.cm_grant_role(p_actor uuid, p_space bigint, p_target uuid, p_role text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_sp record; v_m public.cm_members%rowtype; v_has boolean; v_prof record; v_holds int; v_holds_admin int; v_fx jsonb := '{}'::jsonb;
begin
  perform public.cm_pre(p_actor);
  select * into v_sp from public.cm_spaces where id = p_space;
  if not found then perform public.cm_raise('space_not_found'); end if;
  if p_role not in ('moderator', 'space_admin') then perform public.cm_raise('action_invalid'); end if;
  perform public.cm_need_rank(p_actor, p_space, case when p_role = 'space_admin' then 'owner' else 'space_admin' end);
  if not exists (select 1 from public.profiles where id = p_target) then perform public.cm_raise('not_found'); end if;
  if public.is_editorial(p_target) then perform public.cm_raise('team_account'); end if;
  select * into v_m from public.cm_members where space_id = p_space and user_id = p_target and status = 'active';
  v_has := found;
  if not v_has and public.cm_global_role(p_actor) = 'owner' then
    -- Before a space opens its first volunteers are appointed by the owner without a join (the unlock rule needs them first).
    select * into v_prof from public.cm_profiles where user_id = p_target;
    if not found or v_prof.onboarded_at is null then perform public.cm_raise('not_onboarded'); end if;
    if v_prof.age_band <> '18p' then perform public.cm_raise('not_eligible', jsonb_build_object('reason', 'age')); end if;
    if not exists (select 1 from public.world_memberships where user_id = p_target and site_id = v_sp.site_id) then perform public.cm_raise('no_stamp'); end if;
    if exists (select 1 from public.cm_members where space_id = p_space and user_id = p_target) then
      update public.cm_members set status = 'active', left_at = null, joined_at = now() where space_id = p_space and user_id = p_target;
    else
      insert into public.cm_members (space_id, user_id, joined_via) values (p_space, p_target, 'owner');
    end if;
    update public.cm_spaces set member_count = member_count + 1 where id = p_space;
    v_has := true;
  end if;
  if not v_has then perform public.cm_raise('not_member'); end if;
  if (select age_band from public.cm_profiles where user_id = p_target) is distinct from '18p' then
    perform public.cm_raise('not_eligible', jsonb_build_object('reason', 'age'));
  end if;
  select count(*), count(*) filter (where role = 'space_admin') into v_holds, v_holds_admin
    from public.cm_members where user_id = p_target and status = 'active' and space_id <> p_space and role <> 'member';
  if p_role = 'moderator' and v_holds >= 2 then perform public.cm_raise('not_eligible', jsonb_build_object('reason', 'max_spaces')); end if;
  if p_role = 'space_admin' and v_holds_admin > 0 then perform public.cm_raise('not_eligible', jsonb_build_object('reason', 'max_spaces')); end if;
  update public.cm_members set role = p_role,
         probation_until = case when p_role = 'moderator' then now() + make_interval(days => 30) else null end, last_staff_action_at = now()
   where space_id = p_space and user_id = p_target returning * into v_m;
  perform public.cm_audit_write(p_actor => p_actor, p_role => public.cm_actor_role(p_space, p_actor), p_site => v_sp.site_id, p_space => p_space,
    p_action => 'role_grant', p_target_type => 'member', p_target_id => p_target::text, p_target_user => p_target, p_detail => jsonb_build_object('role', p_role));
  if public.cm_notify(p_target, 'cm_role', v_sp.site_id, 'role:' || p_space, p_actor, 'role:' || p_space, jsonb_build_object('space_id', p_space, 'role', p_role)) then
    v_fx := public.cm_fx_add(v_fx, 'pings', jsonb_build_object('user_id', p_target, 'type', 'cm_role'));
  end if;
  return jsonb_build_object('member', to_jsonb(v_m), 'effects', v_fx);
end $$;
  $f$;

  execute $f$
create or replace function public.cm_revoke_role(p_actor uuid, p_space bigint, p_target uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_sp record; v_m public.cm_members%rowtype; v_fx jsonb := '{}'::jsonb;
begin
  perform public.cm_pre(p_actor);
  select * into v_sp from public.cm_spaces where id = p_space;
  if not found then perform public.cm_raise('space_not_found'); end if;
  select * into v_m from public.cm_members where space_id = p_space and user_id = p_target and status = 'active';
  if not found then perform public.cm_raise('not_member'); end if;
  if v_m.role = 'member' then perform public.cm_raise('action_invalid'); end if;
  perform public.cm_need_rank(p_actor, p_space, case when v_m.role = 'space_admin' then 'owner' else 'space_admin' end);
  update public.cm_members set role = 'member', probation_until = null where space_id = p_space and user_id = p_target returning * into v_m;
  perform public.cm_audit_write(p_actor => p_actor, p_role => public.cm_actor_role(p_space, p_actor), p_site => v_sp.site_id, p_space => p_space,
    p_action => 'role_revoke', p_target_type => 'member', p_target_id => p_target::text, p_target_user => p_target);
  if public.cm_notify(p_target, 'cm_role', v_sp.site_id, 'role:' || p_space, p_actor, 'role:' || p_space, jsonb_build_object('space_id', p_space, 'role', 'member')) then
    v_fx := public.cm_fx_add(v_fx, 'pings', jsonb_build_object('user_id', p_target, 'type', 'cm_role'));
  end if;
  return jsonb_build_object('member', to_jsonb(v_m), 'effects', v_fx);
end $$;
  $f$;

  execute $f$
create or replace function public.cm_probation_review(p_actor uuid, p_space bigint, p_user uuid, p_action text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_sp record; v_m public.cm_members%rowtype; v_fx jsonb := '{}'::jsonb;
begin
  perform public.cm_pre(p_actor);
  select * into v_sp from public.cm_spaces where id = p_space;
  if not found then perform public.cm_raise('space_not_found'); end if;
  perform public.cm_need_rank(p_actor, p_space, 'space_admin');
  select * into v_m from public.cm_members where space_id = p_space and user_id = p_user and status = 'active';
  if not found then perform public.cm_raise('not_member'); end if;
  if v_m.role = 'member' or p_action is null or p_action not in ('confirm', 'extend', 'remind') then perform public.cm_raise('action_invalid'); end if;
  if p_action = 'remind' then
    if now() - greatest(coalesce(v_m.last_staff_action_at, 'epoch'::timestamptz), coalesce(v_m.last_seen_at, 'epoch'::timestamptz)) <= interval '30 days' then
      perform public.cm_raise('action_invalid', jsonb_build_object('reason', 'not_away'));
    end if;
    if public.cm_notify(p_user, 'cm_role', v_sp.site_id, 'role:' || p_space || ':away', p_actor, 'role:' || p_space || ':away', jsonb_build_object('space_id', p_space, 'role', v_m.role, 'reminder', 'away')) then
      v_fx := public.cm_fx_add(v_fx, 'pings', jsonb_build_object('user_id', p_user, 'type', 'cm_role'));
    end if;
    return jsonb_build_object('member', to_jsonb(v_m), 'effects', v_fx);
  end if;
  if v_m.probation_until is null then perform public.cm_raise('action_invalid', jsonb_build_object('reason', 'not_on_probation')); end if;
  if p_action = 'extend' then
    if exists (select 1 from public.cm_mod_actions a where a.action = 'role_grant' and a.space_id = p_space and a.target_user = p_user and a.detail ? 'probation_extended') then
      perform public.cm_raise('action_invalid', jsonb_build_object('reason', 'already_extended'));
    end if;
    update public.cm_members set probation_until = greatest(probation_until, now()) + make_interval(days => public.cm_const('probationDays')::int) where id = v_m.id returning * into v_m;
  else
    update public.cm_members set probation_until = null where id = v_m.id returning * into v_m;
  end if;
  perform public.cm_audit_write(p_actor => p_actor, p_role => public.cm_actor_role(p_space, p_actor), p_site => v_sp.site_id, p_space => p_space,
    p_action => 'role_grant', p_target_type => 'member', p_target_id => p_user::text, p_target_user => p_user,
    p_detail => jsonb_build_object('role', v_m.role) || case when p_action = 'extend' then jsonb_build_object('probation_extended', true) else jsonb_build_object('probation_confirmed', true) end);
  return jsonb_build_object('member', to_jsonb(v_m), 'effects', v_fx);
end $$;
  $f$;

  execute $f$
create or replace function public.cm_user_by_handle(p_actor uuid, p_handle text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  perform public.cm_pre(p_actor);
  perform public.cm_need_rank(p_actor, null, 'global_admin');
  select id into v_id from public.profiles where lower(username) = lower(regexp_replace(btrim(coalesce(p_handle, '')), '^@', ''));
  if v_id is null then perform public.cm_raise('not_found'); end if;
  return jsonb_build_object('user', public.cm_author(v_id, null));
end $$;
  $f$;

  -- R-C-3: the public card of a member. Redacting: the bio is for an 18+ account only; a banned or Team account is no card.
  execute $f$
create or replace function public.cm_profile_card(p_user uuid, p_space bigint default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_p record; v_xp integer := null; v_bias text := null; v_badges jsonb := '[]'::jsonb; v_since timestamptz := null; v_adult boolean; v_has_xp boolean; v_has_bias boolean; v_site text; v_pin text := null; v_level jsonb := null;
begin
  select id, bio, banned_at into v_p from public.profiles where id = p_user;
  if not found or v_p.banned_at is not null or public.is_editorial(p_user) then return null; end if;
  if p_space is not null then
    select site_id into v_site from public.cm_spaces where id = p_space;
    -- the XP of the site of the space: kpop is on profiles, the other sites on world_memberships (multisite 003)
    if v_site = 'kpop' then execute 'select xp from public.profiles where id = $1' into v_xp using p_user;
    elsif v_site is not null then execute 'select xp from public.world_memberships where user_id = $1 and site_id = $2' into v_xp using p_user, v_site;
    end if;
    if v_xp is not null then v_level := jsonb_build_object('xp', v_xp, 'site_id', v_site); end if;
  end if;
  execute 'select bias, pinned_badge_id from public.profiles where id = $1' into v_bias, v_pin using p_user;
  if to_regclass('public.user_badges') is not null and to_regclass('public.badge_definitions') is not null then
    execute 'select coalesce(jsonb_agg(jsonb_build_object(''id'', z.badge_id, ''name'', z.name) order by z.pinned desc, z.earned_at desc, z.badge_id), ''[]''::jsonb) from (
               select ub.badge_id, bd.name, ub.earned_at, (ub.badge_id = $2) as pinned from public.user_badges ub join public.badge_definitions bd on bd.id = ub.badge_id where ub.user_id = $1
               order by (ub.badge_id = $2) desc, ub.earned_at desc, ub.badge_id limit 3) z' into v_badges using p_user, v_pin;
  end if;
  if p_space is not null then select joined_at into v_since from public.cm_members where space_id = p_space and user_id = p_user and status = 'active'; end if;
  select coalesce(cp.age_band = '18p', false) into v_adult from public.cm_profiles cp where cp.user_id = p_user;
  return jsonb_build_object('author', public.cm_author(p_user, p_space), 'level', v_level,
    'since', public.cm_iso(v_since), 'bias', v_bias, 'badges', v_badges, 'bio', case when coalesce(v_adult, false) and btrim(coalesce(v_p.bio, '')) <> '' then v_p.bio else null end);
end $$;
  $f$;

  -- R-C-5: the spaces of a member on one site: public staff rows (active, not on probation, not away), and every row for the member themself.
  execute $f$
create or replace function public.cm_user_spaces(p_user uuid, p_site text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  return jsonb_build_object('spaces', coalesce((
    select jsonb_agg(jsonb_build_object('slug', s.slug, 'name', s.name, 'role', case m.role when 'space_admin' then 'Admin' when 'moderator' then 'Mod' else null end) order by s.id)
      from public.cm_members m join public.cm_spaces s on s.id = m.space_id
     where m.user_id = p_user and m.status = 'active' and s.site_id = p_site and s.status <> 'closed'
       and (auth.uid() is not distinct from p_user
            or (m.role <> 'member' and not (m.probation_until is not null and m.probation_until > now())
                and now() - greatest(coalesce(m.last_staff_action_at, 'epoch'::timestamptz), coalesce(m.last_seen_at, 'epoch'::timestamptz)) <= interval '30 days'))), '[]'::jsonb));
end $$;
  $f$;

  execute $f$
create or replace function public.cm_space_create(p_actor uuid, p_site text, p_kind text, p_slug text, p_name text, p_group_id integer default null,
                                                  p_fandom_name text default null, p_tagline text default null, p_welcome text default null,
                                                  p_color text default null, p_text_color text default null, p_access text default 'invite')
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_sp public.cm_spaces%rowtype; v_group integer; v_chans jsonb := '[]'::jsonb; v_c public.cm_channels%rowtype;
begin
  perform public.cm_pre(p_actor);
  if public.cm_global_role(p_actor) is distinct from 'owner' then perform public.cm_raise('forbidden', jsonb_build_object('reason', 'owner_only')); end if;
  if p_slug !~ '^[a-z0-9-]{2,60}$' then perform public.cm_raise('slug_invalid'); end if;
  if p_kind = 'lounge' then
    if p_slug <> 'lounge' then perform public.cm_raise('slug_invalid'); end if;
  elsif p_slug = any (array['lounge','requests','rules','welcome','notices','apply','report','thread','blog','debate','challenge','write','mod','settings','search','new','p','chat','posts','about','admin','api']) then
    perform public.cm_raise('slug_reserved');
  end if;
  if exists (select 1 from public.cm_spaces where site_id = p_site and slug = p_slug) then perform public.cm_raise('slug_taken'); end if;
  if btrim(coalesce(p_name, '')) = '' or char_length(p_name) > 60 or char_length(coalesce(p_fandom_name, '')) > 40
     or char_length(coalesce(p_tagline, '')) > 120 or char_length(coalesce(p_welcome, '')) > 280 then
    perform public.cm_raise('body_invalid');
  end if;
  if p_kind = 'fandom' then
    select id into v_group from public.groups where id = p_group_id and site_id = p_site;
    if v_group is null then perform public.cm_raise('target_unknown'); end if;
    if exists (select 1 from public.cm_spaces where kind = 'fandom' and group_id = v_group) then perform public.cm_raise('group_taken'); end if;
  elsif p_site <> 'hub' and p_group_id is null then
    perform public.cm_raise('target_unknown');
  else
    v_group := p_group_id;
  end if;
  insert into public.cm_spaces (site_id, kind, group_id, slug, name, fandom_name, tagline, welcome, color, text_color, access, created_by)
  values (p_site, p_kind, v_group, p_slug, p_name, p_fandom_name, p_tagline, p_welcome, p_color, p_text_color, coalesce(p_access, 'invite'), p_actor)
  returning * into v_sp;
  insert into public.cm_channels (space_id, kind, slug, name, sort, read_role, min_write_role, created_by) values (v_sp.id, 'board', 'posts', 'Posts', 0, 'public', 'member', p_actor) returning * into v_c;
  v_chans := v_chans || jsonb_build_array(to_jsonb(v_c));
  insert into public.cm_channels (space_id, kind, slug, name, sort, read_role, min_write_role, created_by) values (v_sp.id, 'chat', 'general', 'general', 1, 'member', 'member', p_actor) returning * into v_c;
  v_chans := v_chans || jsonb_build_array(to_jsonb(v_c));
  if p_kind = 'lounge' and not exists (select 1 from public.cm_channels c join public.cm_spaces s on s.id = c.space_id where c.kind = 'mod' and s.site_id = p_site) then
    insert into public.cm_channels (space_id, kind, slug, name, sort, read_role, min_write_role, created_by) values (v_sp.id, 'mod', 'mods', 'mods', 9, 'staff', 'moderator', p_actor) returning * into v_c;
    v_chans := v_chans || jsonb_build_array(to_jsonb(v_c));
  end if;
  perform public.cm_audit_write(p_actor => p_actor, p_role => 'owner', p_site => p_site, p_space => v_sp.id, p_action => 'space_create', p_target_type => 'space', p_target_id => v_sp.id::text);
  return jsonb_build_object('space', to_jsonb(v_sp), 'channels', v_chans);
end $$;
  $f$;

  execute $f$
create or replace function public.cm_space_set_status(p_actor uuid, p_space bigint, p_status text, p_access text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_sp public.cm_spaces%rowtype; v_from text; v_legal boolean; v_mods int; v_need int; v_fx jsonb := '{}'::jsonb; v_action text; r record;
begin
  perform public.cm_pre(p_actor);
  if public.cm_global_role(p_actor) is distinct from 'owner' then perform public.cm_raise('forbidden', jsonb_build_object('reason', 'owner_only')); end if;
  select * into v_sp from public.cm_spaces where id = p_space;
  if not found then perform public.cm_raise('space_not_found'); end if;
  v_from := v_sp.status;
  v_legal := (v_from = 'planned' and p_status in ('open', 'closed')) or (v_from = 'open' and p_status in ('resting', 'closed')) or (v_from = 'resting' and p_status in ('open', 'closed'));
  if p_status <> v_from and not v_legal then perform public.cm_raise('action_invalid'); end if;
  if p_status = 'open' and v_from <> 'open' then
    -- CM-1b: a volunteer counts only with a verified two-step factor (auth.mfa_factors, the fact the staff console shows as two_step). A volunteer still in
    -- probation counts as before. A database without the factor table has no such fact: nothing is required then.
    if to_regclass('auth.mfa_factors') is not null then
      execute 'select count(*) from public.cm_members m where m.space_id = $1 and m.status = ''active'' and m.role <> ''member'' and not exists (select 1 from public.cm_staff s where s.user_id = m.user_id) and exists (select 1 from auth.mfa_factors f where f.user_id = m.user_id and f.status = ''verified'')' into v_mods using p_space;
    else
      select count(*) into v_mods from public.cm_members m where m.space_id = p_space and m.status = 'active' and m.role <> 'member'
         and not exists (select 1 from public.cm_staff s where s.user_id = m.user_id);
    end if;
    v_need := case when v_sp.kind = 'fandom' or v_sp.site_id = 'hub' then 2 else 1 end;
    if v_mods < v_need then perform public.cm_raise('unlock_incomplete', jsonb_build_object('missing', jsonb_build_array('moderators:' || v_mods || '/' || v_need))); end if;
  end if;
  update public.cm_spaces set status = p_status, access = coalesce(p_access, access), updated_at = now(),
         opened_at = case when p_status = 'open' and v_from = 'planned' then now() else opened_at end,
         rested_at = case when p_status = 'resting' then now() else rested_at end
   where id = p_space returning * into v_sp;
  if p_status = 'open' and v_from = 'planned' then
    -- the volunteers appointed before the space opened are founders too
    for r in select user_id from public.cm_members where space_id = p_space and status = 'active' order by id loop perform public.cm_award_founding(r.user_id, p_space); end loop;
  end if;
  if p_status <> v_from then
    v_action := case when p_status = 'open' then case when v_from = 'resting' then 'space_reopen' else 'space_open' end when p_status = 'resting' then 'space_rest' else 'space_close' end;
    perform public.cm_audit_write(p_actor => p_actor, p_role => 'owner', p_site => v_sp.site_id, p_space => p_space, p_action => v_action, p_target_type => 'space', p_target_id => p_space::text);
    if p_status = 'open' and v_from = 'planned' and to_regclass('public.cm_space_requests') is not null then
      for r in execute 'select distinct user_id from public.cm_space_requests where site_id = $1 and withdrawn_at is null and ((group_id = $2 and $2 is not null) or target = $3)' using v_sp.site_id, v_sp.group_id, v_sp.slug loop
        if public.cm_notify(r.user_id, 'cm_space', v_sp.site_id, 'space:' || p_space || ':' || p_status, null, 'space:' || p_space, jsonb_build_object('space_id', p_space, 'space_status', p_status)) then
          v_fx := public.cm_fx_add(v_fx, 'pings', jsonb_build_object('user_id', r.user_id, 'type', 'cm_space'));
        end if;
      end loop;
    elsif p_status = 'resting' then
      for r in select user_id from public.cm_members where space_id = p_space and status = 'active' order by id loop
        if public.cm_notify(r.user_id, 'cm_space', v_sp.site_id, 'space:' || p_space || ':' || p_status, null, 'space:' || p_space, jsonb_build_object('space_id', p_space, 'space_status', p_status)) then
          v_fx := public.cm_fx_add(v_fx, 'pings', jsonb_build_object('user_id', r.user_id, 'type', 'cm_space'));
        end if;
      end loop;
    end if;
  end if;
  return jsonb_build_object('space', to_jsonb(v_sp), 'effects', v_fx);
end $$;
  $f$;

  -- D-21 and O-6: a fan who joins a space of a site within 30 days of its opening earns that site's Founding member badge. Nothing happens before
  -- LC02 defines the badge, never for a Team account, and never any XP (a plain insert into user_badges, no award function).
  execute $f$
create or replace function public.cm_award_founding(p_user uuid, p_space bigint)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_sp record; v_m record; v_badge text;
begin
  if to_regclass('public.user_badges') is null or to_regclass('public.badge_definitions') is null then return false; end if;
  select site_id, opened_at into v_sp from public.cm_spaces where id = p_space;
  select joined_at, status into v_m from public.cm_members where space_id = p_space and user_id = p_user;
  if v_sp.opened_at is null or v_m.status is distinct from 'active' or v_m.joined_at > v_sp.opened_at + interval '30 days' then return false; end if;
  if public.is_editorial(p_user) then return false; end if;
  v_badge := case v_sp.site_id when 'kpop' then 'founding_member' when 'anime' then 'anime_founding_member' when 'hub' then 'hub_founding_member' end;
  if v_badge is null then return false; end if;
  execute 'insert into public.user_badges (user_id, badge_id) select $1, $2 where exists (select 1 from public.badge_definitions where id = $2) on conflict do nothing' using p_user, v_badge;
  return true;
end $$;
  $f$;

  execute $f$
create or replace function public.cm_members_founding()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'active' and (tg_op = 'INSERT' or old.status is distinct from 'active') then perform public.cm_award_founding(new.user_id, new.space_id); end if;
  return null;
end $$;
  $f$;
  if not exists (select 1 from pg_trigger where tgname = 'cm_members_founding_trg' and tgrelid = 'public.cm_members'::regclass) then
    create trigger cm_members_founding_trg after insert or update of status on public.cm_members for each row execute function public.cm_members_founding();
  end if;

  execute $f$
create or replace function public.cm_staff_set(p_actor uuid, p_user uuid, p_role text default null, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_cur text;
begin
  perform public.cm_pre(p_actor);
  if public.cm_global_role(p_actor) is distinct from 'owner' then perform public.cm_raise('forbidden', jsonb_build_object('reason', 'owner_only')); end if;
  if not exists (select 1 from public.profiles where id = p_user) then perform public.cm_raise('not_found'); end if;
  if public.is_editorial(p_user) then perform public.cm_raise('team_account'); end if;
  select role into v_cur from public.cm_staff where user_id = p_user;
  if p_role is null then
    if v_cur is null then return jsonb_build_object('ok', true); end if;
    if v_cur = 'owner' then perform public.cm_raise('forbidden', jsonb_build_object('reason', 'owner_only')); end if;
    delete from public.cm_staff where user_id = p_user;
  elsif v_cur is not null then
    if v_cur = 'owner' or p_role = 'owner' then perform public.cm_raise('forbidden', jsonb_build_object('reason', 'owner_only')); end if;
    update public.cm_staff set role = p_role where user_id = p_user;
  else
    if p_role = 'owner' and exists (select 1 from public.cm_staff where role = 'owner') then perform public.cm_raise('forbidden', jsonb_build_object('reason', 'owner_only')); end if;
    insert into public.cm_staff (user_id, role, granted_by, note) values (p_user, p_role, p_actor, p_note);
  end if;
  perform public.cm_audit_write(p_actor => p_actor, p_role => 'owner', p_site => 'kpop', p_space => null, p_action => case when p_role is null then 'role_revoke' else 'role_grant' end,
    p_target_type => 'member', p_target_id => p_user::text, p_target_user => p_user, p_detail => jsonb_build_object('role', p_role));
  return jsonb_build_object('ok', true);
end $$;
  $f$;

  execute $f$
create or replace function public.cm_rules_extra_approve(p_actor uuid, p_space bigint, p_approve boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_sp public.cm_spaces%rowtype;
begin
  perform public.cm_pre(p_actor);
  if public.cm_global_role(p_actor) is distinct from 'owner' then perform public.cm_raise('forbidden', jsonb_build_object('reason', 'owner_only')); end if;
  select * into v_sp from public.cm_spaces where id = p_space;
  if not found then perform public.cm_raise('space_not_found'); end if;
  if v_sp.rules_extra_pending is null then perform public.cm_raise('action_invalid'); end if;
  update public.cm_spaces set rules_extra = case when p_approve then rules_extra_pending else rules_extra end, rules_extra_pending = null, updated_at = now()
   where id = p_space returning * into v_sp;
  perform public.cm_audit_write(p_actor => p_actor, p_role => 'owner', p_site => v_sp.site_id, p_space => p_space, p_action => 'rules_update', p_target_type => 'space',
    p_target_id => p_space::text, p_detail => jsonb_build_object('approved', p_approve));
  return jsonb_build_object('space', to_jsonb(v_sp));
end $$;
  $f$;

  perform public.cm_grant_fn('cm_onboard', 'service');
  perform public.cm_grant_fn('cm_accept_rules', 'service');
  perform public.cm_grant_fn('cm_set_prefs', 'service');
  perform public.cm_grant_fn('cm_join', 'service');
  perform public.cm_grant_fn('cm_leave', 'service');
  perform public.cm_grant_fn('cm_channel_create', 'service');
  perform public.cm_grant_fn('cm_channel_update', 'service');
  perform public.cm_grant_fn('cm_space_update', 'service');
  perform public.cm_grant_fn('cm_grant_role', 'service');
  perform public.cm_grant_fn('cm_revoke_role', 'service');
  perform public.cm_grant_fn('cm_probation_review', 'service');
  perform public.cm_grant_fn('cm_award_founding', 'none');
  perform public.cm_grant_fn('cm_members_founding', 'none');
  perform public.cm_grant_fn('cm_user_by_handle', 'service');
  perform public.cm_grant_fn('cm_profile_card', 'public');
  perform public.cm_grant_fn('cm_user_spaces', 'public');
  perform public.cm_grant_fn('cm_space_create', 'service');
  perform public.cm_grant_fn('cm_space_set_status', 'service');
  perform public.cm_grant_fn('cm_staff_set', 'service');
  perform public.cm_grant_fn('cm_rules_extra_approve', 'service');
  perform public.cm_grant_fn('cm_list_spaces', 'public');
  perform public.cm_grant_fn('cm_get_space', 'public');
  perform public.cm_grant_fn('cm_is_staff_of_site', 'public');
  perform public.cm_grant_fn('cm_viewer_state', 'authenticated');
  perform public.cm_grant_fn('cm_raise', 'none');
  perform public.cm_grant_fn('cm_iso', 'none');
  perform public.cm_grant_fn('cm_rank', 'none');
  perform public.cm_grant_fn('cm_global_role', 'none');
  perform public.cm_grant_fn('cm_pre', 'none');
  perform public.cm_grant_fn('cm_role_in', 'none');
  perform public.cm_grant_fn('cm_active_sanction', 'none');
  perform public.cm_grant_fn('cm_sanction_notice', 'none');
  perform public.cm_grant_fn('cm_assert_not_restricted', 'none');
  perform public.cm_grant_fn('cm_tier', 'none');
  perform public.cm_grant_fn('cm_can_read_channel', 'none');
  perform public.cm_grant_fn('cm_blocked', 'none');
  perform public.cm_grant_fn('cm_muted_or_blocked', 'none');
  perform public.cm_grant_fn('cm_author', 'none');
  perform public.cm_grant_fn('cm_window_retry', 'none');
  perform public.cm_grant_fn('cm_notify', 'none');
  perform public.cm_grant_fn('cm_audit_write', 'none');
  perform public.cm_grant_fn('cm_fx_add', 'none');
  perform public.cm_grant_fn('cm_has_played', 'none');
  perform public.cm_grant_fn('cm_eligible_voter', 'none');
  perform public.cm_grant_fn('cm_band_of', 'none');
  perform public.cm_grant_fn('cm_need_rank', 'none');
  perform public.cm_grant_fn('cm_actor_role', 'none');
  perform public.cm_grant_fn('cm_raid_slow', 'none');
  perform public.cm_grant_fn('cm_const', 'none');
  perform public.cm_grant_fn('cm_min_rank', 'none');
  perform public.cm_grant_fn('cm_limit_windows', 'none');
  perform public.cm_grant_fn('cm_rate_hit', 'none');
  perform public.cm_grant_fn('cm_notif_title', 'none');
  -- rows written by an earlier C01 carried the type as the title
  if to_regclass('public.creator_notifications') is not null then
    update public.creator_notifications set title = public.cm_notif_title(type, coalesce(sources, '[]'::jsonb)) where type like 'cm\_%' and title = type;
  end if;
  perform public.cm_grant_fn('cm_limit_num', 'none');
  perform public.cm_grant_fn('cm_join_core', 'none');
  perform public.cm_grant_fn('cm_space_view', 'none');
  perform public.cm_grant_fn('cm_mod_actions_append_only', 'none');
  perform public.cm_grant_fn('cm_grant_fn', 'none');

  -- Self-check: what this file promises exists.
  if (select count(*) from pg_class where relnamespace = 'public'::regnamespace and relname in ('cm_staff', 'cm_spaces', 'cm_channels', 'cm_members', 'cm_profiles',
        'cm_age', 'cm_mod_actions', 'cm_sanctions', 'cm_member_notes') and relrowsecurity) <> 9 then
    raise exception 'C01: the nine tables must exist with row level security';
  end if;
  if (select count(distinct proname) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cm_onboard', 'cm_accept_rules', 'cm_set_prefs', 'cm_join', 'cm_leave', 'cm_channel_create', 'cm_channel_update', 'cm_space_update', 'cm_grant_role', 'cm_revoke_role', 'cm_probation_review', 'cm_rate_hit', 'cm_notif_title', 'cm_award_founding', 'cm_members_founding', 'cm_user_by_handle', 'cm_profile_card', 'cm_user_spaces', 'cm_space_create', 'cm_space_set_status', 'cm_staff_set', 'cm_rules_extra_approve', 'cm_list_spaces', 'cm_get_space', 'cm_is_staff_of_site', 'cm_viewer_state', 'cm_raise', 'cm_iso', 'cm_rank', 'cm_global_role', 'cm_pre', 'cm_role_in', 'cm_active_sanction', 'cm_sanction_notice', 'cm_assert_not_restricted', 'cm_tier', 'cm_can_read_channel', 'cm_blocked', 'cm_muted_or_blocked', 'cm_author', 'cm_window_retry', 'cm_notify', 'cm_audit_write', 'cm_fx_add', 'cm_grant_fn', 'cm_has_played', 'cm_eligible_voter', 'cm_band_of', 'cm_need_rank', 'cm_actor_role', 'cm_raid_slow', 'cm_const', 'cm_min_rank', 'cm_limit_windows', 'cm_limit_num', 'cm_join_core', 'cm_space_view', 'cm_mod_actions_append_only')) <> 58 then
    raise exception 'C01: a function is missing';
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'cm_mod_actions_append_only' and tgrelid = 'public.cm_mod_actions'::regclass) then
    raise exception 'C01: the audit log trigger is missing';
  end if;
  if has_function_privilege('anon', 'public.cm_onboard(uuid,date,smallint,boolean,boolean)', 'execute')
     or has_function_privilege('authenticated', 'public.cm_onboard(uuid,date,smallint,boolean,boolean)', 'execute') then
    raise exception 'C01: a browser role can execute a write RPC';
  end if;
end $cm01$;
