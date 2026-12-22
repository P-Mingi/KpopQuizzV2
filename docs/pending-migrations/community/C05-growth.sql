-- C05-growth.sql (COMMUNITY-1, lane A; plan 11.12, contract section 4: growth and operations)
--
-- What:   creates cm_space_requests, cm_mod_applications, cm_invites, cm_stats_daily (unique on site, space, day with nulls not distinct)
--         and cm_digest_sends; and the functions: cm_invite_create, cm_redeem_invite, cm_vote_request, cm_request_board, cm_apply,
--         cm_apply_withdraw, cm_application_decide, cm_application_list, cm_admin_spaces, cm_site_facts, cm_stats, cm_daily (stats,
--         trusted, age bands, quiet windows, role decay, event rooms, indexable, the retention purge), cm_daily_thread, cm_digest_batch,
--         cm_digest_mark; and the internal helpers they use (cm_voter_block, cm_posters, cm_activity, cm_quiet_windows,
--         cm_band_for_month, cm_request_row, cm_redeem_join, cm_application_json).
-- Why:    the request board, the moderator applications, the invite codes of the private beta, the daily numbers and the weekly digest
--         (plan 5, 6.4, 8.9, 9.8, 9.9, 13.3). Every function is the SQL port of the fake store (apps/quiz/src/lib/community/fake-store.ts).
-- Rows:   none. 5 new tables, empty. cm_daily writes cm_stats_daily and, as the only code allowed to, deletes audit rows older than 24 months.
-- Needs:  C01 to C04 (the tables of spaces, members, messages, posts, comments, reports, appeals, GIFs), public.profiles, groups, sites, plays,
--         creator_notifications, is_editorial.
-- Verify: select count(*) from pg_class where relname in ('cm_space_requests','cm_mod_applications','cm_invites','cm_stats_daily','cm_digest_sends','cm_rest_dismissals') and relrowsecurity;   expect 6
-- Verify: select count(*) from public.cm_space_requests;   expect 0
-- Verify: select count(*) from pg_indexes where indexname = 'cm_stats_daily_day_key' and indexdef like '%NULLS NOT DISTINCT%';   expect 1
-- Verify: select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cm_invite_create','cm_redeem_invite','cm_vote_request','cm_request_board','cm_apply','cm_apply_withdraw','cm_apply_status','cm_rest_dismiss','cm_application_decide','cm_application_list','cm_admin_spaces','cm_site_facts','cm_stats','cm_daily','cm_daily_thread','cm_digest_batch','cm_digest_mark');   expect 17
-- Verify: select has_function_privilege('authenticated', 'public.cm_daily(date)', 'execute'), has_function_privilege('service_role', 'public.cm_daily(date)', 'execute');   expect f, t
-- Verify: select has_function_privilege('anon', 'public.cm_request_board(text)', 'execute');   expect t
-- Verify: select pg_get_functiondef('public.cm_daily(date)'::regprocedure) like '%is_editorial(p.author_id)%' and pg_get_functiondef('public.cm_daily(date)'::regprocedure) like '%spoiler_arc_ord is not null%';   expect t (CM-1b REG1: indexable mirrors indexability.ts, no Team author, no spoiler, no lyrics flag)
-- Verify: select pg_get_functiondef('public.cm_daily(date)'::regprocedure) like '%notifier - ''name'' - ''email'', ip_hash = null%' and pg_get_functiondef('public.cm_daily(date)'::regprocedure) like '%update public.cm_posts p set body = null%';   expect t (CM-1b RET: hidden posts and comments are wiped like messages; the notifier data goes with the snapshot)
-- Undo:   C05-growth.rollback.sql (refused while any of the 5 tables holds a row)
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $cm05$
begin
  perform set_config('lock_timeout', '5s', true);

  -- Preconditions.
  if to_regclass('public.profiles') is null or to_regclass('public.groups') is null or to_regclass('public.sites') is null or to_regclass('public.plays') is null
     or to_regclass('public.creator_notifications') is null then
    raise exception 'C05: a production table is missing (profiles, groups, sites, plays or creator_notifications)';
  end if;
  if to_regclass('public.cm_spaces') is null or to_regclass('public.cm_members') is null or to_regclass('public.cm_profiles') is null or to_regclass('public.cm_sanctions') is null
     or to_regclass('public.cm_mod_actions') is null or to_regclass('public.cm_age') is null then
    raise exception 'C05: apply C01 first';
  end if;
  if to_regclass('public.cm_messages') is null or to_regclass('public.cm_pins') is null or to_regclass('public.cm_message_edits') is null or to_regclass('public.cm_events') is null then
    raise exception 'C05: apply C02 first';
  end if;
  if to_regclass('public.cm_posts') is null or to_regclass('public.cm_comments') is null then raise exception 'C05: apply C03 first'; end if;
  if to_regclass('public.cm_reports') is null or to_regclass('public.cm_appeals') is null or to_regclass('public.cm_gif_blocks') is null
     or to_regclass('public.cm_rate_buckets') is null or to_regclass('public.cm_gif_media') is null then
    raise exception 'C05: apply C04 first';
  end if;
  if not exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cm_raise', 'cm_pre', 'cm_notify', 'cm_fx_add', 'cm_grant_fn', 'cm_author', 'cm_iso')
                 group by pronamespace having count(distinct proname) = 7) then
    raise exception 'C05: the helper functions of C01 are missing';
  end if;

  -- Tables.
  if to_regclass('public.cm_space_requests') is null then
    create table public.cm_space_requests (
      id bigint generated always as identity primary key,
      site_id text not null references public.sites(id),
      target text not null,
      group_id integer references public.groups(id) on delete set null,
      user_id uuid not null references public.profiles(id) on delete cascade,
      would_moderate boolean not null default false,
      created_at timestamptz not null default now(),
      withdrawn_at timestamptz,
      constraint cm_space_requests_site_target_user_key unique (site_id, target, user_id)
    );
  end if;
  create index if not exists cm_space_requests_open_idx on public.cm_space_requests (site_id, target) where withdrawn_at is null;
  create index if not exists cm_space_requests_user_idx on public.cm_space_requests (user_id, site_id) where withdrawn_at is null;

  if to_regclass('public.cm_mod_applications') is null then
    create table public.cm_mod_applications (
      id bigint generated always as identity primary key,
      user_id uuid not null references public.profiles(id) on delete cascade,
      site_id text not null references public.sites(id),
      target text not null,
      answers jsonb not null default '{}'::jsonb,
      adult_confirmed boolean not null default false,
      code_accepted_at timestamptz,
      status text not null default 'submitted' constraint cm_mod_applications_status_check check (status in ('submitted', 'interview', 'accepted', 'declined', 'withdrawn')),
      reviewed_by uuid references public.profiles(id) on delete set null,
      reviewed_at timestamptz,
      note text constraint cm_mod_applications_note_check check (char_length(note) <= 500),
      created_at timestamptz not null default now()
    );
  end if;
  create index if not exists cm_mod_applications_status_idx on public.cm_mod_applications (status, created_at);
  create index if not exists cm_mod_applications_user_idx on public.cm_mod_applications (user_id);

  if to_regclass('public.cm_invites') is null then
    create table public.cm_invites (
      id bigint generated always as identity primary key,
      space_id bigint not null references public.cm_spaces(id) on delete cascade,
      code_hash text not null constraint cm_invites_hash_check check (code_hash ~ '^[0-9a-f]{64}$'),
      max_uses integer not null constraint cm_invites_max_uses_check check (max_uses >= 1),
      uses integer not null default 0,
      expires_at timestamptz,
      created_by uuid references public.profiles(id) on delete set null,
      created_at timestamptz not null default now(),
      constraint cm_invites_code_hash_key unique (code_hash)
    );
  end if;

  if to_regclass('public.cm_stats_daily') is null then
    create table public.cm_stats_daily (
      id bigint generated always as identity primary key,
      site_id text not null references public.sites(id),
      space_id bigint references public.cm_spaces(id) on delete cascade,
      day date not null,
      messages integer not null default 0,
      posts integer not null default 0,
      comments integer not null default 0,
      posters integer not null default 0,
      new_members integer not null default 0,
      reports integer not null default 0,
      actions jsonb not null default '{}'::jsonb,
      median_review_s integer,
      kpi jsonb,
      constraint cm_stats_daily_day_key unique nulls not distinct (site_id, space_id, day)
    );
  end if;

  -- A database that ran an earlier C05 of this lot: the whole-site KPIs of plan 13.3.
  alter table public.cm_stats_daily add column if not exists kpi jsonb;

  if to_regclass('public.cm_rest_dismissals') is null then
    create table public.cm_rest_dismissals (
      space_id bigint primary key references public.cm_spaces(id) on delete cascade,
      until timestamptz not null,
      by_user uuid references public.profiles(id) on delete set null,
      created_at timestamptz not null default now()
    );
  end if;

  if to_regclass('public.cm_digest_sends') is null then
    create table public.cm_digest_sends (
      id bigint generated always as identity primary key,
      user_id uuid not null references public.profiles(id) on delete cascade,
      week date not null,
      sent_at timestamptz not null default now(),
      constraint cm_digest_sends_user_week_key unique (user_id, week)
    );
  end if;

  alter table public.cm_space_requests enable row level security;
  alter table public.cm_mod_applications enable row level security;
  alter table public.cm_invites enable row level security;
  alter table public.cm_stats_daily enable row level security;
  alter table public.cm_digest_sends enable row level security;
  alter table public.cm_rest_dismissals enable row level security;
  revoke all on table public.cm_rest_dismissals from public, anon, authenticated;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'cm_space_requests' and policyname = 'cm_space_requests_own') then
    create policy cm_space_requests_own on public.cm_space_requests for select to authenticated using (user_id = (select auth.uid()));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'cm_mod_applications' and policyname = 'cm_mod_applications_own') then
    create policy cm_mod_applications_own on public.cm_mod_applications for select to authenticated using (user_id = (select auth.uid()));
  end if;

  execute $f$
create or replace function public.cm_voter_block(p_uid uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare v_p record; v_prof record;
begin
  select * into v_p from public.profiles where id = p_uid;
  if not found or public.is_editorial(p_uid) then return 'team'; end if;
  select * into v_prof from public.cm_profiles where user_id = p_uid;
  if not found or v_prof.onboarded_at is null then return 'not_onboarded'; end if;
  if v_prof.age_band not in ('15_17', '18p') then return 'age'; end if;
  if now() - v_p.created_at < interval '7 days' then return 'account_age'; end if;
  if public.cm_active_sanction(p_uid, null) is not null then return 'sanction'; end if;
  return null;
end $$;
  $f$;

  execute $f$
create or replace function public.cm_posters(p_space bigint, p_site text, p_from timestamptz, p_to timestamptz) returns integer
language plpgsql stable security definer set search_path = public as $$
declare v_n integer;
begin
  select count(distinct a) into v_n from (
    select m.author_id as a from public.cm_messages m join public.cm_spaces s on s.id = m.space_id
     where m.status = 'visible' and m.created_at >= p_from and m.created_at < p_to
       and (case when p_space is not null then m.space_id = p_space else (p_site is null or s.site_id = p_site) end)
    union all
    select m.author_id from public.cm_posts m join public.cm_spaces s on s.id = m.space_id
     where m.status = 'visible' and m.created_at >= p_from and m.created_at < p_to
       and (case when p_space is not null then m.space_id = p_space else (p_site is null or s.site_id = p_site) end)
    union all
    select m.author_id from public.cm_comments m join public.cm_spaces s on s.id = m.space_id
     where m.status = 'visible' and m.created_at >= p_from and m.created_at < p_to
       and (case when p_space is not null then m.space_id = p_space else (p_site is null or s.site_id = p_site) end)
  ) q where a is not null;
  return v_n;
end $$;
  $f$;

  execute $f$
create or replace function public.cm_activity(p_space bigint, p_from timestamptz, p_to timestamptz) returns integer
language plpgsql stable security definer set search_path = public as $$
begin
  return (select count(*) from public.cm_messages where space_id = p_space and status = 'visible' and created_at >= p_from and created_at < p_to)
       + (select count(*) from public.cm_posts where space_id = p_space and status = 'visible' and created_at >= p_from and created_at < p_to)
       + (select count(*) from public.cm_comments where space_id = p_space and status = 'visible' and created_at >= p_from and created_at < p_to);
end $$;
  $f$;

  execute $f$
create or replace function public.cm_quiet_windows(p_space bigint) returns integer
language plpgsql stable security definer set search_path = public as $$
declare v_w interval := interval '28 days'; v_now timestamptz := now(); v_q1 boolean; v_q2 boolean;
begin
  v_q1 := public.cm_activity(p_space, v_now - v_w, v_now) < 40 or public.cm_posters(p_space, null, v_now - v_w, v_now) < 6;
  if not v_q1 then return 0; end if;
  v_q2 := public.cm_activity(p_space, v_now - 2 * v_w, v_now - v_w) < 40 or public.cm_posters(p_space, null, v_now - 2 * v_w, v_now - v_w) < 6;
  return case when v_q2 then 2 else 1 end;
end $$;
  $f$;

  execute $f$
create or replace function public.cm_band_for_month(p_birth date) returns text
language plpgsql stable set search_path = public as $$
declare v_months integer; v_years integer;
begin
  v_months := (extract(year from now() at time zone 'UTC')::int * 12 + extract(month from now() at time zone 'UTC')::int - 1)
            - (extract(year from p_birth)::int * 12 + extract(month from p_birth)::int - 1);
  v_years := floor(v_months / 12.0)::int;
  return case when v_years < 13 then 'u13' when v_years < 15 then '13_14' when v_years < 18 then '15_17' else '18p' end;
end $$;
  $f$;

  execute $f$
create or replace function public.cm_request_row(p_site text, p_target text, p_group_id integer, p_name text, p_viewer uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_sp record; v_votes integer; v_active integer; v_elig integer; v_mods integer; v_wm integer; v_mine integer; v_voted boolean; v_goal integer; v_demand integer;
begin
  select * into v_sp from public.cm_spaces s
   where s.site_id = p_site and ((p_group_id is not null and s.group_id = p_group_id) or (p_group_id is null and s.slug = p_target and s.kind = 'lounge'))
   order by s.id limit 1;
  select count(*), count(*) filter (where exists (select 1 from public.plays pl where pl.player_id = r.user_id)
                                      or exists (select 1 from public.cm_messages m where m.author_id = r.user_id and m.created_at >= now() - interval '14 days')
                                      or exists (select 1 from public.cm_posts m where m.author_id = r.user_id and m.created_at >= now() - interval '14 days')
                                      or exists (select 1 from public.cm_comments m where m.author_id = r.user_id and m.created_at >= now() - interval '14 days')),
         count(*) filter (where public.cm_voter_block(r.user_id) is null),
         count(*) filter (where r.would_moderate), coalesce(bool_or(r.user_id = p_viewer), false)
    into v_votes, v_active, v_elig, v_wm, v_voted
    from public.cm_space_requests r
   where r.site_id = p_site and r.target = p_target and r.withdrawn_at is null and now() - r.created_at < interval '60 days';
  if v_sp.id is not null then
    select count(*) into v_mods from public.cm_members m
     where m.space_id = v_sp.id and m.status = 'active' and m.role <> 'member' and public.cm_global_role(m.user_id) is null
       and coalesce(public.cm_c04_two_step(m.user_id), true); -- CM-1b: the same count as cm_space_set_status (probation counts, a verified two-step factor is needed when the database has the fact)
  else
    select count(*) into v_mods from public.cm_mod_applications x where x.site_id = p_site and x.target = p_target and x.status = 'accepted';
  end if;
  if p_viewer is not null then
    select count(*) into v_mine from public.cm_space_requests r where r.site_id = p_site and r.user_id = p_viewer and r.withdrawn_at is null;
  end if;
  v_demand := case when p_site = 'anime' then 20 else 30 end;
  v_goal := case when v_sp.status = 'resting' then ceil(v_demand * 0.6)::int else null end;
  return jsonb_build_object(
    'target', p_target, 'group_id', p_group_id, 'name', p_name, 'status', coalesce(v_sp.status, 'none'), 'votes', v_votes, 'active_voters', v_active,
    'eligible_voters', v_elig, 'moderators_ready', v_mods, 'would_moderate', v_wm, 'viewer_voted', p_viewer is not null and v_voted,
    'viewer_votes_left', case when p_viewer is not null then greatest(0, 3 - coalesce(v_mine, 0)) else null end, 'reopen_goal', v_goal,
    'plays90', case when p_group_id is null then null else (select count(*) from public.plays pl join public.quizzes q on q.id = pl.quiz_id where q.group_id = p_group_id and pl.created_at >= now() - interval '90 days') end);
end $$;
  $f$;

  execute $f$
create or replace function public.cm_invite_create(p_actor uuid, p_space bigint, p_code_hash text, p_max_uses integer, p_expires_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  perform public.cm_pre(p_actor);
  if not exists (select 1 from public.cm_spaces where id = p_space) then perform public.cm_raise('space_not_found'); end if;
  if public.cm_rank(public.cm_role_in(p_space, p_actor)) < 3 then perform public.cm_raise('forbidden'); end if;
  if p_max_uses < 1 or p_code_hash !~ '^[0-9a-f]{64}$' then perform public.cm_raise('body_invalid'); end if;
  if exists (select 1 from public.cm_invites where code_hash = p_code_hash) then perform public.cm_raise('duplicate'); end if;
  insert into public.cm_invites (space_id, code_hash, max_uses, uses, expires_at, created_by) values (p_space, p_code_hash, p_max_uses, 0, p_expires_at, p_actor) returning id into v_id;
  return jsonb_build_object('invite_id', v_id);
end $$;
  $f$;

  execute $f$
create or replace function public.cm_redeem_join(p_actor uuid, p_space bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_sp public.cm_spaces%rowtype; v_prof public.cm_profiles%rowtype; v_sid bigint; v_s public.cm_sanctions%rowtype; v_m public.cm_members%rowtype;
  v_global boolean; v_fx jsonb := '{}'::jsonb; v_joined boolean := false; v_recent integer; v_c record;
begin
  select * into v_sp from public.cm_spaces where id = p_space;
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
  select * into v_m from public.cm_members where space_id = p_space and user_id = p_actor;
  if found and v_m.status = 'active' then
    return jsonb_build_object('space_id', p_space, 'joined', false, 'role', v_m.role, 'raid_guard', false, 'effects', '{}'::jsonb);
  end if;
  if found then
    update public.cm_members set status = 'active', left_at = null, joined_at = now(), role = 'member', probation_until = null, joined_via = 'invite' where id = v_m.id;
  else
    insert into public.cm_members (space_id, user_id, role, status, notif, joined_via, joined_at) values (p_space, p_actor, 'member', 'active', 'mentions', 'invite', now());
  end if;
  v_joined := true;
  update public.cm_spaces set member_count = member_count + 1 where id = p_space;
  select count(*) into v_recent from public.cm_members where space_id = p_space and status = 'active' and now() - joined_at < interval '600 seconds';
  if v_recent >= 10 then
    for v_c in select id from public.cm_channels where space_id = p_space and kind in ('chat', 'event') loop
      update public.cm_channels set slow_temp_s = 30, slow_temp_until = now() + interval '30 minutes', slow_temp_new_only = true
       where id = v_c.id and not (slow_temp_until is not null and slow_temp_until > now());
      if found then v_fx := public.cm_fx_add(v_fx, 'room_state', jsonb_build_object('channel_id', v_c.id)); end if;
    end loop;
    v_fx := public.cm_fx_add(v_fx, 'alerts', jsonb_build_object('kind', 'raid', 'space_id', p_space, 'ref', 'joins:' || p_space));
  end if;
  return jsonb_build_object('space_id', p_space, 'joined', v_joined, 'role', 'member', 'raid_guard', v_fx ? 'alerts', 'effects', v_fx);
end $$;
  $f$;

  execute $f$
create or replace function public.cm_redeem_invite(p_actor uuid, p_code_hash text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_inv public.cm_invites%rowtype; v_res jsonb;
begin
  perform public.cm_pre(p_actor);
  select * into v_inv from public.cm_invites where code_hash = p_code_hash;
  if not found then perform public.cm_raise('invite_invalid'); end if;
  if (v_inv.expires_at is not null and v_inv.expires_at <= now()) or v_inv.uses >= v_inv.max_uses then perform public.cm_raise('invite_invalid'); end if;
  v_res := public.cm_redeem_join(p_actor, v_inv.space_id);
  if (v_res ->> 'joined')::boolean then update public.cm_invites set uses = uses + 1 where id = v_inv.id; end if;
  return v_res;
end $$;
  $f$;

  execute $f$
create or replace function public.cm_vote_request(p_actor uuid, p_site text, p_target text, p_on boolean, p_would_mod boolean default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_why text; v_gid integer; v_name text; v_have public.cm_space_requests%rowtype; v_active integer; v_row jsonb; v_found boolean := false;
begin
  perform public.cm_pre(p_actor);
  v_why := public.cm_voter_block(p_actor);
  if v_why is not null then perform public.cm_raise('not_eligible', jsonb_build_object('reason', v_why)); end if;
  if p_site = 'hub' and p_target = 'lounge' then
    v_found := true; v_gid := null; v_name := 'Bunnyverse Lounge';
  else
    select g.id, g.name into v_gid, v_name from public.groups g where g.site_id = p_site and g.slug = p_target;
    v_found := found;
  end if;
  if not v_found then perform public.cm_raise('target_unknown'); end if;
  if p_on and exists (select 1 from public.cm_spaces s where s.site_id = p_site and s.status = 'open'
                        and (case when v_gid is not null then s.group_id = v_gid else s.slug = p_target end)) then
    perform public.cm_raise('has_open_space');
  end if;
  select * into v_have from public.cm_space_requests where site_id = p_site and target = p_target and user_id = p_actor;
  if p_on then
    select count(*) into v_active from public.cm_space_requests where site_id = p_site and user_id = p_actor and withdrawn_at is null;
    if not (v_have.id is not null and v_have.withdrawn_at is null) and v_active >= 3 then perform public.cm_raise('vote_limit', jsonb_build_object('limit', 3)); end if;
    if v_have.id is not null then
      update public.cm_space_requests set withdrawn_at = null, would_moderate = coalesce(p_would_mod, v_have.would_moderate), created_at = now() where id = v_have.id;
    else
      insert into public.cm_space_requests (site_id, target, group_id, user_id, would_moderate) values (p_site, p_target, v_gid, p_actor, coalesce(p_would_mod, false));
    end if;
  elsif v_have.id is not null and v_have.withdrawn_at is null then
    update public.cm_space_requests set withdrawn_at = now() where id = v_have.id;
  end if;
  v_row := public.cm_request_row(p_site, p_target, v_gid, v_name, p_actor);
  return jsonb_build_object('votes_left', coalesce((v_row ->> 'viewer_votes_left')::int, 0), 'row', v_row);
end $$;
  $f$;

  execute $f$
create or replace function public.cm_request_board(p_site text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_viewer uuid := auth.uid(); v_rows jsonb := '[]'::jsonb; v_g record; v_first jsonb;
begin
  for v_g in select g.slug, g.id, g.name from public.groups g where g.site_id = p_site order by g.id loop
    v_rows := v_rows || jsonb_build_array(public.cm_request_row(p_site, v_g.slug, v_g.id, v_g.name, v_viewer));
  end loop;
  if p_site = 'hub' then v_rows := v_rows || jsonb_build_array(public.cm_request_row(p_site, 'lounge', null, 'Bunnyverse Lounge', v_viewer)); end if;
  v_first := v_rows -> 0;
  return jsonb_build_object('rows', v_rows,
    'votes_left', case when v_first is not null and v_first -> 'viewer_votes_left' <> 'null'::jsonb then v_first -> 'viewer_votes_left'
                       when v_viewer is not null then to_jsonb(3) else 'null'::jsonb end);
end $$;
  $f$;

  execute $f$
create or replace function public.cm_apply(p_actor uuid, p_space_target text, p_site text, p_answers jsonb, p_adult boolean, p_code_accepted boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_prof public.cm_profiles%rowtype; v_id bigint; v_gate jsonb;
begin
  perform public.cm_pre(p_actor);
  select * into v_prof from public.cm_profiles where user_id = p_actor;
  if not found or v_prof.onboarded_at is null then perform public.cm_raise('not_onboarded'); end if;
  v_gate := public.cm_c05_apply_gate(p_actor, p_adult, p_site);
  if v_gate is not null then
    perform public.cm_raise('not_eligible', jsonb_build_object('reason', v_gate ->> 'reason') || case when v_gate ? 'from' then jsonb_build_object('until', v_gate -> 'from') else '{}'::jsonb end
                                           || case when v_gate ? 'notice' then jsonb_build_object('notice', v_gate -> 'notice') else '{}'::jsonb end
                                           || case when v_gate ? 'played' then jsonb_build_object('played', v_gate -> 'played') else '{}'::jsonb end);
  end if;
  if not coalesce(p_code_accepted, false) then perform public.cm_raise('body_invalid'); end if;
  if exists (select 1 from public.cm_mod_applications where user_id = p_actor and status in ('submitted', 'interview')) then perform public.cm_raise('application_open'); end if;
  if not ((p_site = 'hub' and p_space_target = 'lounge') or exists (select 1 from public.groups g where g.site_id = p_site and g.slug = p_space_target)) then
    perform public.cm_raise('target_unknown');
  end if;
  insert into public.cm_mod_applications (user_id, site_id, target, answers, adult_confirmed, code_accepted_at, status)
    values (p_actor, p_site, p_space_target, coalesce(p_answers, '{}'::jsonb), true, now(), 'submitted') returning id into v_id;
  return jsonb_build_object('application_id', v_id);
end $$;
  $f$;

  drop function if exists public.cm_c05_apply_gate(uuid, boolean);
  execute $f$
create or replace function public.cm_c05_apply_gate(p_actor uuid, p_adult boolean, p_site text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_prof public.cm_profiles%rowtype; v_created timestamptz; v_s public.cm_sanctions%rowtype; v_plays bigint; v_declined timestamptz;
begin
  select * into v_prof from public.cm_profiles where user_id = p_actor;
  if v_prof.age_band is distinct from '18p' or not coalesce(p_adult, false) then return jsonb_build_object('reason', 'age'); end if;
  select created_at into v_created from public.profiles where id = p_actor;
  if now() - v_created < interval '30 days' then return jsonb_build_object('reason', 'account_age', 'from', public.cm_iso(v_created + interval '30 days')); end if;
  select * into v_s from public.cm_sanctions where user_id = p_actor and now() - starts_at < interval '90 days' order by starts_at desc, id desc limit 1;
  if found then return jsonb_build_object('reason', 'sanction', 'from', public.cm_iso(v_s.starts_at + interval '90 days'), 'notice', public.cm_sanction_notice(v_s.id)); end if;
  select max(coalesce(reviewed_at, created_at)) into v_declined from public.cm_mod_applications where user_id = p_actor and status = 'declined';
  if v_declined is not null and now() - v_declined < interval '90 days' then return jsonb_build_object('reason', 'reapply', 'from', public.cm_iso(v_declined + interval '90 days')); end if;
  select count(*) into v_plays from public.plays where player_id = p_actor;
  -- 6.4: 20 quiz plays, or one published quiz of this site written by the fan
  if v_plays < public.cm_const('applicantPlays')
     and not exists (select 1 from public.quizzes q join public.groups g on g.id = q.group_id where q.creator_id = p_actor and q.status = 'published' and g.site_id = p_site) then return jsonb_build_object('reason', 'plays', 'played', v_plays); end if;
  if (select count(*) from public.cm_members where user_id = p_actor and status = 'active' and role <> 'member') >= public.cm_const('maxModeratorSpaces') then return jsonb_build_object('reason', 'max_spaces'); end if;
  return null;
end $$;
  $f$;

  execute $f$
create or replace function public.cm_apply_status(p_actor uuid, p_site text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_app public.cm_mod_applications%rowtype; v_has boolean; v_prof public.cm_profiles%rowtype; v_gate jsonb; v_label text;
begin
  perform public.cm_pre(p_actor);
  select * into v_app from public.cm_mod_applications where user_id = p_actor and site_id = p_site order by id desc limit 1;
  v_has := found;
  select * into v_prof from public.cm_profiles where user_id = p_actor;
  v_gate := case when v_prof.onboarded_at is null then jsonb_build_object('reason', 'not_onboarded') else public.cm_c05_apply_gate(p_actor, true, p_site) end;
  if v_has then
    v_label := coalesce((select g.name from public.groups g where g.site_id = p_site and g.slug = v_app.target), case when p_site = 'hub' and v_app.target = 'lounge' then 'Bunnyverse Lounge' end, v_app.target);
  end if;
  return jsonb_build_object(
    'application', case when not v_has then null else jsonb_build_object('id', v_app.id, 'target', v_app.target, 'space_label', v_label, 'status', v_app.status, 'created_at', public.cm_iso(v_app.created_at),
        'answer_by', case when v_app.status in ('submitted', 'interview') then public.cm_iso(v_app.created_at + interval '7 days') else null end,
        'reapply_from', case when v_app.status = 'declined' then public.cm_iso(coalesce(v_app.reviewed_at, v_app.created_at) + interval '90 days') else null end) end,
    'eligibility', case when v_gate is null then jsonb_build_object('ok', true) else jsonb_build_object('ok', false) || v_gate end);
end $$;
  $f$;

  execute $f$
create or replace function public.cm_apply_withdraw(p_actor uuid, p_application bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_a public.cm_mod_applications%rowtype;
begin
  perform public.cm_pre(p_actor);
  select * into v_a from public.cm_mod_applications where id = p_application and user_id = p_actor;
  if not found then perform public.cm_raise('not_found'); end if;
  if v_a.status not in ('submitted', 'interview') then perform public.cm_raise('action_invalid'); end if;
  update public.cm_mod_applications set status = 'withdrawn' where id = v_a.id;
  return jsonb_build_object('ok', true);
end $$;
  $f$;

  execute $f$
create or replace function public.cm_application_json(p_a public.cm_mod_applications) returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object('id', p_a.id, 'user_id', p_a.user_id, 'site_id', p_a.site_id, 'target', p_a.target, 'answers', p_a.answers,
    'adult_confirmed', p_a.adult_confirmed, 'code_accepted_at', public.cm_iso(p_a.code_accepted_at), 'status', p_a.status, 'reviewed_by', p_a.reviewed_by,
    'reviewed_at', public.cm_iso(p_a.reviewed_at), 'note', p_a.note, 'created_at', public.cm_iso(p_a.created_at))
$$;
  $f$;

  execute $f$
create or replace function public.cm_application_decide(p_actor uuid, p_application bigint, p_status text, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_a public.cm_mod_applications%rowtype;
begin
  perform public.cm_pre(p_actor);
  if public.cm_global_role(p_actor) is distinct from 'owner' then perform public.cm_raise('forbidden', jsonb_build_object('reason', 'owner_only')); end if;
  select * into v_a from public.cm_mod_applications where id = p_application;
  if not found then perform public.cm_raise('not_found'); end if;
  if v_a.status = 'withdrawn' or p_status not in ('interview', 'accepted', 'declined') then perform public.cm_raise('action_invalid'); end if;
  update public.cm_mod_applications set status = p_status, reviewed_by = p_actor, reviewed_at = now(), note = p_note where id = p_application returning * into v_a;
  return jsonb_build_object('application', public.cm_application_json(v_a));
end $$;
  $f$;

  execute $f$
create or replace function public.cm_application_list(p_actor uuid, p_status text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_out jsonb := '[]'::jsonb; v_a public.cm_mod_applications%rowtype;
begin
  perform public.cm_pre(p_actor);
  if public.cm_rank(public.cm_global_role(p_actor)) < 4 then perform public.cm_raise('forbidden', jsonb_build_object('reason', 'role')); end if;
  for v_a in select * from public.cm_mod_applications where p_status is null or status = p_status order by id loop
    v_out := v_out || jsonb_build_array(public.cm_application_json(v_a) || jsonb_build_object(
      'applicant', public.cm_author(v_a.user_id, null),
      'account_age_days', coalesce(floor(extract(epoch from (now() - (select created_at from public.profiles where id = v_a.user_id))) / 86400)::int, 0),
      'plays', (select count(*) from public.plays pl where pl.player_id = v_a.user_id),
      'clean_90d', not exists (select 1 from public.cm_sanctions z where z.user_id = v_a.user_id and now() - z.starts_at < interval '90 days')));
  end loop;
  return jsonb_build_object('applications', v_out);
end $$;
  $f$;

  -- The visible items (messages, posts, comments) of a site with their author and time.
  execute $f$
create or replace function public.cm_c05_items(p_site text) returns table (a uuid, t timestamptz)
language sql stable security definer set search_path = public as $$
  select m.author_id, m.created_at from public.cm_messages m join public.cm_spaces sp on sp.id = m.space_id where sp.site_id = p_site and m.status = 'visible' and m.author_id is not null
  union all select m.author_id, m.created_at from public.cm_posts m join public.cm_spaces sp on sp.id = m.space_id where sp.site_id = p_site and m.status = 'visible' and m.author_id is not null
  union all select m.author_id, m.created_at from public.cm_comments m join public.cm_spaces sp on sp.id = m.space_id where sp.site_id = p_site and m.status = 'visible' and m.author_id is not null
$$;
  $f$;

  -- The KPIs of plan 13.3 that the rows already give, for one site and one day (whole-site rows of cm_stats_daily).
  execute $f$
create or replace function public.cm_c05_day_kpi(p_site text, p_from timestamptz, p_to timestamptz) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_fr_s integer; v_fr_n integer; v_j integer; v_a integer; v_wap integer; v_pl integer; v_closed integer; v_p0 integer; v_p0f integer;
begin
  select floor(percentile_cont(0.5) within group (order by extract(epoch from (z.fr - z.created_at))))::int, count(*)::int into v_fr_s, v_fr_n from (
    select p.created_at, (select min(c.created_at) from public.cm_comments c where c.post_id = p.id and c.status = 'visible' and c.author_id is not null and c.author_id is distinct from p.author_id) as fr
      from public.cm_posts p join public.cm_spaces sp on sp.id = p.space_id
     where sp.site_id = p_site and p.status = 'visible' and p.created_at >= p_from and p.created_at < p_to) z where z.fr is not null;
  with fst as (select i.a, min(i.t) as f from public.cm_c05_items(p_site) i group by i.a),
       cohort as (select a, f from fst where f >= p_from - interval '7 days' and f < p_to - interval '7 days')
  select count(*)::int, (count(*) filter (where exists (select 1 from public.cm_c05_items(p_site) i where i.a = cohort.a and i.t >= cohort.f + interval '2 days' and i.t <= cohort.f + interval '7 days')))::int
    into v_j, v_a from cohort;
  with w as (select distinct i.a from public.cm_c05_items(p_site) i where i.t >= p_to - interval '7 days' and i.t < p_to)
  select count(*)::int, (count(*) filter (where exists (select 1 from public.plays pl join public.quizzes q on q.id = pl.quiz_id join public.groups g on g.id = q.group_id
                                                         where pl.player_id = w.a and g.site_id = p_site and pl.created_at >= p_to - interval '7 days' and pl.created_at < p_to)))::int into v_wap, v_pl from w;
  select count(*)::int, (count(*) filter (where priority = 0))::int, (count(*) filter (where priority = 0 and extract(epoch from (resolved_at - created_at)) <= 3600))::int into v_closed, v_p0, v_p0f
    from public.cm_reports where site_id = p_site and status in ('actioned', 'dismissed') and resolved_at >= p_from and resolved_at < p_to;
  return jsonb_build_object('first_reply_s', v_fr_s, 'first_reply_n', v_fr_n, 'd7_joiners', v_j, 'd7_again', v_a, 'wap_7d', v_wap, 'wap_players_7d', v_pl, 'reports_closed', v_closed, 'p0_closed', v_p0, 'p0_fast', v_p0f);
end $$;
  $f$;

  -- The owner hides the "rest this space" proposal until the next quiet window (28 days), or brings it back.
  execute $f$
create or replace function public.cm_rest_dismiss(p_actor uuid, p_space bigint, p_on boolean default true) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_until timestamptz;
begin
  perform public.cm_pre(p_actor);
  if public.cm_global_role(p_actor) is distinct from 'owner' then perform public.cm_raise('forbidden', jsonb_build_object('reason', 'owner_only')); end if;
  if not exists (select 1 from public.cm_spaces where id = p_space) then perform public.cm_raise('space_not_found'); end if;
  delete from public.cm_rest_dismissals where space_id = p_space;
  if p_on is false then return jsonb_build_object('until', null); end if;
  v_until := now() + interval '28 days';
  insert into public.cm_rest_dismissals (space_id, until, by_user) values (p_space, v_until, p_actor);
  return jsonb_build_object('until', public.cm_iso(v_until));
end $$;
  $f$;

  execute $f$
create or replace function public.cm_admin_spaces(p_actor uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_out jsonb := '[]'::jsonb; v_s public.cm_spaces%rowtype;
begin
  perform public.cm_pre(p_actor);
  if public.cm_rank(public.cm_global_role(p_actor)) < 4 then perform public.cm_raise('forbidden', jsonb_build_object('reason', 'role')); end if;
  for v_s in select * from public.cm_spaces order by id loop
    v_out := v_out || jsonb_build_array(jsonb_build_object(
      'fandom_name', v_s.fandom_name,
      'rest_dismissed_until', (select public.cm_iso(d.until) from public.cm_rest_dismissals d where d.space_id = v_s.id and d.until > now()),
      'id', v_s.id, 'site_id', v_s.site_id, 'slug', v_s.slug, 'name', v_s.name, 'kind', v_s.kind, 'status', v_s.status, 'access', v_s.access, 'members', v_s.member_count,
      'wap', public.cm_posters(v_s.id, null, now() - interval '7 days', now() + interval '1 millisecond'),
      'quiet_windows', case when v_s.kind = 'fandom' and v_s.status = 'open' then public.cm_quiet_windows(v_s.id) else 0 end,
      'staff', (select count(*) from public.cm_members m where m.space_id = v_s.id and m.status = 'active' and m.role <> 'member')));
  end loop;
  return jsonb_build_object('spaces', v_out);
end $$;
  $f$;

  execute $f$
create or replace function public.cm_site_facts(p_actor uuid, p_site text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_w1 integer; v_w2 integer; v_lounges jsonb := '[]'::jsonb; v_s record;
begin
  perform public.cm_pre(p_actor);
  if public.cm_rank(public.cm_global_role(p_actor)) < 4 then perform public.cm_raise('forbidden', jsonb_build_object('reason', 'role')); end if;
  v_w1 := public.cm_posters(null, p_site, now() - interval '7 days', now() + interval '1 millisecond');
  v_w2 := public.cm_posters(null, p_site, now() - interval '14 days', now() - interval '7 days');
  for v_s in select id from public.cm_spaces where site_id = p_site and kind = 'lounge' order by id loop
    v_lounges := v_lounges || jsonb_build_array(jsonb_build_object('space_id', v_s.id,
      'wap_w1', public.cm_posters(v_s.id, null, now() - interval '7 days', now() + interval '1 millisecond'),
      'wap_w2', public.cm_posters(v_s.id, null, now() - interval '14 days', now() - interval '7 days')));
  end loop;
  return jsonb_build_object('site_id', p_site,
    'open_fandom_spaces', (select count(*) from public.cm_spaces where site_id = p_site and kind = 'fandom' and status = 'open'),
    'wap_mean_2w', (v_w1 + v_w2) / 2.0, 'wap_last_week', v_w1, 'lounge_wap', v_lounges);
end $$;
  $f$;

  execute $f$
create or replace function public.cm_stats(p_actor uuid, p_site text, p_from date, p_to date, p_space bigint default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_rows jsonb;
begin
  perform public.cm_pre(p_actor);
  if p_space is null then
    if public.cm_rank(public.cm_global_role(p_actor)) < 4 then perform public.cm_raise('forbidden', jsonb_build_object('reason', 'role')); end if;
  elsif public.cm_rank(public.cm_role_in(p_space, p_actor)) < 3 then
    perform public.cm_raise('forbidden', jsonb_build_object('reason', 'role'));
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('site_id', s.site_id, 'space_id', s.space_id, 'day', s.day::text, 'messages', s.messages, 'posts', s.posts, 'comments', s.comments,
           'posters', s.posters, 'new_members', s.new_members, 'reports', s.reports, 'actions', s.actions, 'kpi', s.kpi, 'median_review_s', s.median_review_s) order by s.id), '[]'::jsonb)
    into v_rows
    from public.cm_stats_daily s
   where s.site_id = p_site and (p_space is null or s.space_id = p_space) and s.day >= p_from and s.day <= p_to;
  return jsonb_build_object('rows', v_rows);
end $$;
  $f$;

  execute $f$
create or replace function public.cm_daily(p_day date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_from timestamptz := (p_day::timestamp at time zone 'UTC'); v_to timestamptz := (p_day::timestamp at time zone 'UTC') + interval '1 day';
  v_stats integer := 0; v_tset integer := 0; v_tclr integer := 0; v_bands integer := 0; v_away integer := 0; v_seats integer := 0; v_arch integer := 0;
  v_quiet jsonb := '[]'::jsonb; v_idx bigint[] := '{}'; v_s record; v_m record; v_ok boolean; v_w integer; v_band text; v_sw integer; v_open boolean;
  v_last timestamptz; v_p record; v_pm integer; v_ph integer; v_pw integer; v_pe integer; v_pr integer; v_pa integer; v_psn integer; v_pap integer; v_pf integer; v_pg integer; v_pb integer;
  v_prq integer; v_papl integer; v_site text; v_mutes integer; v_sbans integer; v_cbans integer; v_removed jsonb;
begin
  delete from public.cm_stats_daily where day = p_day;
  for v_s in select * from public.cm_spaces order by id loop
    insert into public.cm_stats_daily (site_id, space_id, day, messages, posts, comments, posters, new_members, reports, actions, median_review_s)
    values (v_s.site_id, v_s.id, p_day,
      (select count(*) from public.cm_messages where space_id = v_s.id and status = 'visible' and created_at >= v_from and created_at < v_to),
      (select count(*) from public.cm_posts where space_id = v_s.id and status = 'visible' and created_at >= v_from and created_at < v_to),
      (select count(*) from public.cm_comments where space_id = v_s.id and status = 'visible' and created_at >= v_from and created_at < v_to),
      public.cm_posters(v_s.id, null, v_from, v_to),
      (select count(*) from public.cm_members where space_id = v_s.id and joined_at >= v_from and joined_at < v_to),
      (select count(*) from public.cm_reports where space_id = v_s.id and created_at >= v_from and created_at < v_to),
      coalesce((select jsonb_object_agg(q.action, q.n) from (select a.action, count(*) as n from public.cm_mod_actions a where a.space_id = v_s.id and a.at >= v_from and a.at < v_to group by a.action) q), '{}'::jsonb),
      null);
    v_stats := v_stats + 1;
  end loop;
  -- One whole-site row per site per day (space_id null), empty days included, from the day the site opens: the transparency block of /community/rules reads these.
  for v_site in select distinct sp.site_id from public.cm_spaces sp where sp.opened_at is not null and sp.opened_at < v_to order by 1 loop
    select count(*) filter (where a.action in ('mute', 'community_mute')), count(*) filter (where a.action = 'ban'), count(*) filter (where a.action = 'community_ban')
      into v_mutes, v_sbans, v_cbans
      from public.cm_mod_actions a where a.site_id = v_site and a.at >= v_from and a.at < v_to and not (a.detail ? 'undo_of')
       and not exists (select 1 from public.cm_mod_actions u where u.detail ->> 'undo_of' = a.bundle_id::text);
    select coalesce(jsonb_object_agg(z.rule, z.n), '{}'::jsonb) into v_removed from (
      select u.rule, sum(u.n)::int as n from (
        select a.rule, count(*) as n from public.cm_mod_actions a
         where a.site_id = v_site and a.at >= v_from and a.at < v_to and a.action in ('hide', 'delete') and a.rule is not null and not (a.detail ? 'undo_of')
           and not exists (select 1 from public.cm_mod_actions x where x.detail ->> 'undo_of' = a.bundle_id::text) group by a.rule
        union all
        select b.rule, sum(b.pl) from (
          select distinct on (a.detail ->> 'block_id') a.rule, coalesce((a.detail ->> 'places')::int, 0) as pl from public.cm_mod_actions a
           where a.site_id = v_site and a.at >= v_from and a.at < v_to and a.action = 'gif_block' and a.rule is not null and not (a.detail ? 'undo_of')
             and not exists (select 1 from public.cm_mod_actions x where x.detail ->> 'undo_of' = a.bundle_id::text)
           order by a.detail ->> 'block_id', a.id) b group by b.rule) u group by u.rule) z;
    insert into public.cm_stats_daily (site_id, space_id, day, messages, posts, comments, posters, new_members, reports, actions, median_review_s, kpi)
    values (v_site, null, p_day,
      (select count(*) from public.cm_messages m join public.cm_spaces sp on sp.id = m.space_id where sp.site_id = v_site and m.status = 'visible' and m.created_at >= v_from and m.created_at < v_to),
      (select count(*) from public.cm_posts m join public.cm_spaces sp on sp.id = m.space_id where sp.site_id = v_site and m.status = 'visible' and m.created_at >= v_from and m.created_at < v_to),
      (select count(*) from public.cm_comments m join public.cm_spaces sp on sp.id = m.space_id where sp.site_id = v_site and m.status = 'visible' and m.created_at >= v_from and m.created_at < v_to),
      public.cm_posters(null, v_site, v_from, v_to),
      (select count(*) from public.cm_members m join public.cm_spaces sp on sp.id = m.space_id where sp.site_id = v_site and m.joined_at >= v_from and m.joined_at < v_to),
      (select count(*) from public.cm_reports where site_id = v_site and created_at >= v_from and created_at < v_to),
      jsonb_build_object('removed', v_removed, 'mutes', v_mutes, 'space_bans', v_sbans, 'community_bans', v_cbans,
        'appeals', (select count(*) from public.cm_appeals ap where ap.created_at >= v_from and ap.created_at < v_to
                      and (select a.site_id from public.cm_mod_actions a where a.bundle_id = ap.bundle_id and not (a.detail ? 'undo_of') order by a.id limit 1) = v_site),
        'reversed', (select count(*) from public.cm_appeals ap where ap.status = 'reversed' and ap.decided_at >= v_from and ap.decided_at < v_to
                      and (select a.site_id from public.cm_mod_actions a where a.bundle_id = ap.bundle_id and not (a.detail ? 'undo_of') order by a.id limit 1) = v_site)),
      (select floor(percentile_cont(0.5) within group (order by extract(epoch from (r.resolved_at - r.created_at))))::int from public.cm_reports r
        where r.site_id = v_site and r.status in ('actioned', 'dismissed') and r.resolved_at >= v_from and r.resolved_at < v_to),
      public.cm_c05_day_kpi(v_site, v_from, v_to));
    v_stats := v_stats + 1;
  end loop;
  -- trusted (6.1)
  for v_m in select m.* from public.cm_members m where m.status = 'active' loop
    v_ok := exists (select 1 from public.cm_profiles p where p.user_id = v_m.user_id and p.onboarded_at is not null)
      and now() - v_m.joined_at >= interval '30 days' and v_m.active_days >= 14 and (v_m.visible_messages >= 100 or v_m.visible_posts >= 5)
      and not exists (select 1 from public.cm_sanctions s where s.user_id = v_m.user_id and now() - s.starts_at < interval '60 days');
    if v_ok and v_m.trusted_at is null then update public.cm_members set trusted_at = now() where id = v_m.id; v_tset := v_tset + 1; end if;
    if not v_ok and v_m.trusted_at is not null then update public.cm_members set trusted_at = null where id = v_m.id; v_tclr := v_tclr + 1; end if;
  end loop;
  -- bands follow the birthday month
  for v_m in select a.user_id, a.birth_ym, p.age_band from public.cm_age a join public.cm_profiles p on p.user_id = a.user_id loop
    v_band := public.cm_band_for_month(v_m.birth_ym);
    if v_m.age_band is distinct from v_band then update public.cm_profiles set age_band = v_band, updated_at = now() where user_id = v_m.user_id; v_bands := v_bands + 1; end if;
  end loop;
  -- quiet windows (5.3)
  for v_s in select id from public.cm_spaces where kind = 'fandom' and status = 'open' order by id loop
    v_w := public.cm_quiet_windows(v_s.id);
    if v_w > 0 then v_quiet := v_quiet || jsonb_build_array(jsonb_build_object('space_id', v_s.id, 'windows', v_w)); end if;
  end loop;
  -- role decay (6.4): away after 30 days, seat reopened after 60
  for v_m in select m.id, m.user_id, m.space_id, m.last_staff_action_at, m.last_seen_at, m.joined_at, s.site_id
               from public.cm_members m join public.cm_spaces s on s.id = m.space_id where m.status = 'active' and m.role <> 'member' order by m.id loop
    v_last := greatest(v_m.last_staff_action_at, v_m.last_seen_at, v_m.joined_at);
    if now() - v_last > interval '60 days' then
      update public.cm_members set role = 'member', probation_until = null where id = v_m.id;
      v_seats := v_seats + 1;
      perform public.cm_notify(v_m.user_id, 'cm_role', v_m.site_id, 'role:' || v_m.space_id, null, 'role:' || v_m.space_id, jsonb_build_object('space_id', v_m.space_id, 'role', 'member'));
    elsif now() - v_last > interval '30 days' then
      v_away := v_away + 1;
    end if;
  end loop;
  -- event rooms archive 7 days after the end; events past their end are done
  update public.cm_channels set status = 'archived', updated_at = now() where kind = 'event' and status <> 'archived' and ends_at is not null and now() - ends_at > interval '7 days';
  get diagnostics v_arch = row_count;
  update public.cm_events set status = 'done' where status = 'scheduled' and ends_at <= now();
  -- indexability (plan 10, conditions 1 to 4 and 6, as indexability.ts: a Team author and a spoiler or lyrics post never qualify; the flag and the title-cluster check belong to the route)
  for v_p in select p.id, p.indexable, p.summary,
       (p.featured_at is not null and p.status = 'visible' and p.locked_at is null and p.author_kind = 'fan' and p.search_opt_in and p.word_count >= 300
        and exists (select 1 from public.cm_profiles pr where pr.user_id = p.author_id and pr.age_band = '18p')
        and not public.is_editorial(p.author_id)
        and now() - p.created_at >= interval '7 days'
        and not exists (select 1 from public.cm_reports r where r.target_type = 'post' and r.target_id = p.id::text and r.status = 'open')
        -- CM-1b REG1, condition 6 of indexability.ts: no spoiler line in an anime space, no lyrics flag open or upheld
        and not (p.site_id = 'anime' and p.spoiler_arc_ord is not null)
        and not exists (select 1 from public.cm_reports r where r.target_type = 'post' and r.target_id = p.id::text and r.reason = 'lyrics' and r.status in ('open', 'actioned'))) as base
     from public.cm_posts p order by p.id loop
    v_sw := case when btrim(coalesce(v_p.summary, '')) = '' then 0 else cardinality(regexp_split_to_array(btrim(v_p.summary), '\s+')) end;
    v_open := v_p.base and v_sw >= 40 and v_sw <= 60;
    if v_open is distinct from v_p.indexable then update public.cm_posts set indexable = v_open where id = v_p.id; v_idx := v_idx || v_p.id; end if;
  end loop;
  -- retention (9.9 and 17.12)
  with d as (delete from public.cm_messages m where m.created_at < now() - interval '365 days' and not m.legal_hold
               and not exists (select 1 from public.cm_pins pn where pn.message_id = m.id) returning 1) select count(*) into v_pm from d;
  -- CM-1b RET: hidden text is wiped 183 days after the hide (wipe_at), for messages, posts and comments alike, except a row under legal hold and a row whose
  -- moderation bundle still has an open appeal (the appeal can still restore it; the next run wipes it once the appeal is decided).
  update public.cm_messages m set body = null, gif = null, entities = null where m.status = 'hidden' and m.wipe_at is not null and m.wipe_at <= now() and m.body is not null and not m.legal_hold
     and not exists (select 1 from public.cm_appeals ap where ap.status = 'open' and ap.bundle_id = nullif(m.moderation ->> 'bundle_id', '')::bigint);
  get diagnostics v_ph = row_count;
  update public.cm_comments c set body = null, gif = null, entities = null where c.status = 'hidden' and c.wipe_at is not null and c.wipe_at <= now() and (c.body is not null or c.gif is not null) and not c.legal_hold
     and not exists (select 1 from public.cm_appeals ap where ap.status = 'open' and ap.bundle_id = nullif(c.moderation ->> 'bundle_id', '')::bigint);
  get diagnostics v_pw = row_count;
  v_ph := v_ph + v_pw;
  -- a post keeps nothing of its text; the title (not null) becomes '[removed]'
  update public.cm_posts p set body = null, body_text = null, summary = null, cover = null, title = '[removed]' where p.status = 'hidden' and p.wipe_at is not null and p.wipe_at <= now()
     and (p.body is not null or p.body_text is not null or p.summary is not null or p.cover is not null or p.title <> '[removed]') and not p.legal_hold
     and not exists (select 1 from public.cm_appeals ap where ap.status = 'open' and ap.bundle_id = nullif(p.moderation ->> 'bundle_id', '')::bigint);
  get diagnostics v_pw = row_count;
  v_ph := v_ph + v_pw;
  -- the edit histories of messages and of posts: 30 days (security review F7); the stamps of the light actions: 1 day; the counts of the notice form: 2 days
  with d as (delete from public.cm_message_edits where edited_at < now() - interval '30 days' returning 1),
       d2 as (delete from public.cm_post_edits where edited_at < now() - interval '30 days' returning 1)
  select (select count(*) from d) + (select count(*) from d2) into v_pe;
  delete from public.cm_rate_hits where at < now() - interval '1 day';
  delete from public.cm_notice_hits where window_start < now() - interval '2 days';
  -- the snapshot and, for a public notice, the notifier's name and email (inside notifier) and the ip_hash go together, 365 days after the report is closed
  update public.cm_reports set snapshot = '{}'::jsonb, notifier = notifier - 'name' - 'email', ip_hash = null where status <> 'open' and not legal_hold and resolved_at is not null and now() - resolved_at > interval '365 days'
     and (snapshot <> '{}'::jsonb or notifier ?| array['name', 'email'] or ip_hash is not null);
  get diagnostics v_pr = row_count;
  with d as (delete from public.cm_sanctions where ends_at is not null and now() - ends_at > interval '730 days' returning 1) select count(*) into v_psn from d;
  with d as (delete from public.cm_appeals where now() - created_at > interval '730 days' returning 1) select count(*) into v_pap from d;
  perform set_config('cm.purge', 'on', true);
  with d as (delete from public.cm_mod_actions a where now() - a.at > interval '730 days'
               and not exists (select 1 from public.cm_sanctions s where s.action_id = a.id or s.lift_action_id = a.id)
               and not exists (select 1 from public.cm_appeals ap where ap.action_id = a.id)
               and not exists (select 1 from public.cm_gif_blocks b where b.action_id = a.id) returning 1) select count(*) into v_pa from d;
  perform set_config('cm.purge', 'off', true);
  with d as (delete from public.cm_filter_hits where now() - at > interval '30 days' returning 1) select count(*) into v_pf from d;
  with d as (delete from public.cm_gif_media where sent_count = 0 and now() - resolved_at > interval '7 days' returning 1) select count(*) into v_pg from d;
  with d as (delete from public.cm_rate_buckets where now() - window_start > interval '1 day' returning 1) select count(*) into v_pb from d;
  with d as (delete from public.cm_space_requests where now() - created_at > interval '365 days' returning 1) select count(*) into v_prq from d;
  with d as (delete from public.cm_mod_applications where status = 'declined' and reviewed_at is not null and now() - reviewed_at > interval '183 days' returning 1) select count(*) into v_papl from d;
  delete from public.cm_gif_blocks where lifted_at is not null and now() - lifted_at > interval '730 days';
  return jsonb_build_object('day', p_day::text, 'stats_rows', v_stats, 'trusted_set', v_tset, 'trusted_cleared', v_tclr, 'bands_changed', v_bands, 'quiet_spaces', v_quiet,
    'away_staff', v_away, 'seats_reopened', v_seats, 'events_archived', v_arch, 'indexable_changed', to_jsonb(v_idx),
    'purged', jsonb_build_object('messages', v_pm, 'hidden_text', v_ph, 'edits', v_pe, 'reports', v_pr, 'actions', v_pa, 'sanctions', v_psn, 'appeals', v_pap,
      'filter_hits', v_pf, 'gif_media', v_pg, 'rate_buckets', v_pb, 'requests', v_prq, 'applications', v_papl));
end $$;
  $f$;

  execute $f$
create or replace function public.cm_daily_thread(p_site text, p_quiz text, p_day date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_l public.cm_spaces%rowtype; v_ref text := 'daily:' || p_site || ':' || p_day::text; v_ex bigint; v_board bigint; v_id bigint; v_text text := 'Talk about the quiz of the day here. Tag answers as spoilers.';
begin
  if p_site = 'hub' then return jsonb_build_object('post_id', null, 'created', false); end if;
  select * into v_l from public.cm_spaces where site_id = p_site and kind = 'lounge' and status = 'open' order by id limit 1;
  if not found then return jsonb_build_object('post_id', null, 'created', false); end if;
  select id into v_ex from public.cm_posts where legacy_ref = v_ref;
  if v_ex is not null then return jsonb_build_object('post_id', v_ex, 'created', false); end if;
  select id into v_board from public.cm_channels where space_id = v_l.id and kind = 'board';
  if v_board is null then perform public.cm_raise('channel_not_found'); end if;
  insert into public.cm_posts (space_id, channel_id, site_id, author_id, author_kind, title, slug, body, body_text, word_count, flair, status, legacy_ref)
  values (v_l.id, v_board, v_l.site_id, null, 'system', 'Quiz of the day, ' || p_day::text || ': talk about it here', 'quiz-of-the-day-' || p_day::text,
    jsonb_build_object('type', 'doc', 'content', jsonb_build_array(
      jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(jsonb_build_object('type', 'text', 'text', v_text))),
      jsonb_build_object('type', 'quiz', 'attrs', jsonb_build_object('site', p_site, 'quiz_id', p_quiz)))),
    v_text, 11, 'Daily thread', 'visible', v_ref)
  returning id into v_id;
  update public.cm_spaces set last_activity_at = now() where id = v_l.id;
  return jsonb_build_object('post_id', v_id, 'created', true);
end $$;
  $f$;

  execute $f$
create or replace function public.cm_digest_batch(p_week date, p_limit integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_from timestamptz := (p_week::timestamp at time zone 'UTC') - interval '7 days'; v_users jsonb := '[]'::jsonb; v_pr record; v_top jsonb; v_missed integer; v_evs jsonb; v_sites jsonb;
begin
  for v_pr in select p.user_id from public.cm_profiles p
               where p.digest_weekly and not public.is_editorial(p.user_id)
                 and not exists (select 1 from public.cm_digest_sends d where d.user_id = p.user_id and d.week = p_week)
               order by p.onboarded_at, p.user_id loop
    exit when jsonb_array_length(v_users) >= p_limit;
    select coalesce(jsonb_agg(jsonb_build_object('space_id', q.space_id, 'post_id', q.id, 'title', q.title)), '[]'::jsonb) into v_top from (
      select * from (
        select m.id as mid, p.space_id, p.id, p.title, row_number() over (partition by p.space_id order by p.heart_count + p.comment_count desc, p.id desc) as rn
          from public.cm_members m join public.cm_posts p on p.space_id = m.space_id and p.status = 'visible' and p.created_at >= v_from
         where m.user_id = v_pr.user_id and m.status = 'active') x
       where rn <= 3 order by mid, rn limit 3) q;
    select count(*) into v_missed from public.creator_notifications n where n.user_id = v_pr.user_id and not n.is_read and n.type in ('cm_reply', 'cm_comment');
    select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'title', e.title, 'starts_at', public.cm_iso(e.starts_at)) order by e.starts_at), '[]'::jsonb) into v_evs
      from public.cm_events e where e.status = 'scheduled' and e.starts_at > now() and e.starts_at < now() + interval '7 days'
       and e.space_id in (select m.space_id from public.cm_members m where m.user_id = v_pr.user_id and m.status = 'active');
    if jsonb_array_length(v_top) = 0 and v_missed = 0 and jsonb_array_length(v_evs) = 0 then continue; end if;
    select coalesce(jsonb_agg(distinct s.site_id), '[]'::jsonb) into v_sites from public.cm_members m join public.cm_spaces s on s.id = m.space_id where m.user_id = v_pr.user_id and m.status = 'active';
    v_users := v_users || jsonb_build_array(jsonb_build_object('user_id', v_pr.user_id, 'site_ids', v_sites, 'top_posts', v_top, 'missed_replies', v_missed, 'events', v_evs));
  end loop;
  return jsonb_build_object('users', v_users);
end $$;
  $f$;

  execute $f$
create or replace function public.cm_digest_mark(p_user uuid, p_week date) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  insert into public.cm_digest_sends (user_id, week) values (p_user, p_week) on conflict (user_id, week) do nothing;
  return jsonb_build_object('ok', true);
end $$;
  $f$;

  -- Grants: service role for every write, cron and console read; the request board is public.
  perform public.cm_grant_fn('cm_invite_create', 'service');
  perform public.cm_grant_fn('cm_redeem_invite', 'service');
  perform public.cm_grant_fn('cm_vote_request', 'service');
  perform public.cm_grant_fn('cm_request_board', 'public');
  perform public.cm_grant_fn('cm_apply', 'service');
  perform public.cm_grant_fn('cm_apply_withdraw', 'service');
  perform public.cm_grant_fn('cm_apply_status', 'service');
  perform public.cm_grant_fn('cm_rest_dismiss', 'service');
  perform public.cm_grant_fn('cm_application_decide', 'service');
  perform public.cm_grant_fn('cm_application_list', 'service');
  perform public.cm_grant_fn('cm_admin_spaces', 'service');
  perform public.cm_grant_fn('cm_site_facts', 'service');
  perform public.cm_grant_fn('cm_stats', 'service');
  perform public.cm_grant_fn('cm_daily', 'service');
  perform public.cm_grant_fn('cm_daily_thread', 'service');
  perform public.cm_grant_fn('cm_digest_batch', 'service');
  perform public.cm_grant_fn('cm_digest_mark', 'service');
  -- Internal helpers: nobody.
  execute (select string_agg(format('revoke all on function %s from public, anon, authenticated, service_role', p.oid::regprocedure), '; ')
             from pg_proc p where p.pronamespace = 'public'::regnamespace
              and p.proname in ('cm_voter_block', 'cm_posters', 'cm_activity', 'cm_quiet_windows', 'cm_band_for_month', 'cm_request_row', 'cm_redeem_join', 'cm_application_json', 'cm_c05_apply_gate', 'cm_c05_items', 'cm_c05_day_kpi'));
  revoke all on table public.cm_space_requests, public.cm_mod_applications, public.cm_invites, public.cm_stats_daily, public.cm_digest_sends from anon;
  revoke insert, update, delete, truncate on table public.cm_space_requests, public.cm_mod_applications, public.cm_invites, public.cm_stats_daily, public.cm_digest_sends from authenticated;

  -- Self-check.
  if (select count(*) from pg_class where relname in ('cm_space_requests', 'cm_mod_applications', 'cm_invites', 'cm_stats_daily', 'cm_digest_sends', 'cm_rest_dismissals') and relnamespace = 'public'::regnamespace and relrowsecurity) <> 6 then
    raise exception 'C05: the six tables are not all there with row level security';
  end if;
  if (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cm_invite_create', 'cm_redeem_invite', 'cm_vote_request', 'cm_request_board', 'cm_apply',
       'cm_apply_withdraw', 'cm_apply_status', 'cm_rest_dismiss', 'cm_application_decide', 'cm_application_list', 'cm_admin_spaces', 'cm_site_facts', 'cm_stats', 'cm_daily', 'cm_daily_thread', 'cm_digest_batch', 'cm_digest_mark')) <> 17 then
    raise exception 'C05: the seventeen functions are not all defined';
  end if;
  if has_function_privilege('authenticated', 'public.cm_daily(date)', 'execute') or has_function_privilege('anon', 'public.cm_apply(uuid,text,text,jsonb,boolean,boolean)', 'execute') then
    raise exception 'C05: a write function is executable by a browser role';
  end if;
end $cm05$;
