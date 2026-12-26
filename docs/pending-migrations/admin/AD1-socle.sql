-- AD1-socle.sql (lane ADMIN AD-1). Run once in the Supabase SQL Editor, the whole file.
--
-- What:   four new tables and one function for the single admin panel. Additive: no existing table, row, policy,
--         function or grant is changed (the two new foreign keys take a short lock on public.sites and public.profiles).
--         admin_actions       journal of admin writes: who (admin uuid), what, target, site, when. The checks refuse
--                             spaces and "@", so no email and no player text can be stored. Append only for the API.
--         admin_daily_stats   one number per UTC day, site and metric. site_id 'all' = the whole network (signups).
--         account_suspensions end time and reason of a suspension. profiles.banned_at (008) stays the switch that
--                             blocks the account; the reason is kept here because profiles is publicly readable.
--         admin_cron_runs     last run of each automatic task, per cron path and per site build.
--         admin_refresh_daily_stats(from, to) recomputes admin_daily_stats from the existing tables (service key only).
--                             An existing cron will call it. It upserts and deletes nothing.
-- Reused: profiles.banned_at, dle_daily_stats (already per day), public.sites. Not reused: cm_sanctions (community
--         spaces only), cm_stats_daily (community only). No audit journal and no cron state table existed.
-- Rows:   4 new tables; admin_daily_stats is filled for today and the 56 days before it. Nothing else is written.
-- Access: RLS on, no policy, nothing for anon or authenticated. Read by the server with the service key after
--         requireAdmin. Account deletion is not blocked: account_suspensions cascades with the profile.
-- Refused: between 23:50 and 00:30 UTC, and if any of these objects already exists (a second run changes nothing).
-- Undo:   AD1-socle.rollback.sql.
--
-- Verify: select count(*) from pg_class where oid in ('public.admin_actions'::regclass, 'public.admin_daily_stats'::regclass, 'public.account_suspensions'::regclass, 'public.admin_cron_runs'::regclass) and relrowsecurity;   expect 4
-- Verify: select count(*) from pg_policy where polrelid in ('public.admin_actions'::regclass, 'public.admin_daily_stats'::regclass, 'public.account_suspensions'::regclass, 'public.admin_cron_runs'::regclass);   expect 0
-- Verify: select count(*) from unnest(array['anon', 'authenticated']) r, unnest(array['public.admin_actions', 'public.admin_daily_stats', 'public.account_suspensions', 'public.admin_cron_runs']) t where has_table_privilege(r, t, 'select, insert, update, delete, truncate, references, trigger');   expect 0
-- Verify: select has_function_privilege('anon', 'public.admin_refresh_daily_stats(date, date)', 'execute') or has_function_privilege('authenticated', 'public.admin_refresh_daily_stats(date, date)', 'execute');   expect false
-- Verify: select has_table_privilege('service_role', 'public.admin_actions', 'update, delete, truncate');   expect false
-- Verify: select count(distinct day) from public.admin_daily_stats;   expect 57
-- Verify: select (select sum(value) from public.admin_daily_stats where metric = 'quiz_plays' and day = (now() at time zone 'utc')::date - 1) = (select count(*) from public.plays where created_at >= (((now() at time zone 'utc')::date - 1)::timestamp at time zone 'utc') and created_at < (((now() at time zone 'utc')::date)::timestamp at time zone 'utc'));   expect true
-- Verify: select count(*) from public.admin_actions;   expect 0

do $ad1$
declare
  v_utc time := (clock_timestamp() at time zone 'utc')::time;
  v_today date := (clock_timestamp() at time zone 'utc')::date;
  v_name text;
begin
  if v_utc >= time '23:50' or v_utc < time '00:30' then
    raise exception 'AD1: refused between 23:50 and 00:30 UTC (nightly tasks), run it later';
  end if;
  perform set_config('lock_timeout', '5s', true);

  foreach v_name in array array['public.admin_actions', 'public.admin_daily_stats', 'public.account_suspensions', 'public.admin_cron_runs'] loop
    if to_regclass(v_name) is not null then
      raise exception 'AD1: % already exists, nothing was changed (already applied?)', v_name;
    end if;
  end loop;
  if to_regprocedure('public.admin_refresh_daily_stats(date, date)') is not null then
    raise exception 'AD1: admin_refresh_daily_stats already exists, nothing was changed';
  end if;

  create table public.admin_actions (
    id bigint generated always as identity constraint admin_actions_pkey primary key,
    at timestamptz not null default now(),
    admin_id uuid not null,
    site_id text constraint admin_actions_site_id_fkey references public.sites(id),
    action text not null constraint admin_actions_action_check check (action ~ '^[a-z0-9_.]{1,64}$'),
    target_type text constraint admin_actions_target_type_check check (target_type ~ '^[a-z_]{1,32}$'),
    target_id text constraint admin_actions_target_id_check check (target_id ~ '^[A-Za-z0-9_.:-]{1,128}$')
  );
  comment on column public.admin_actions.site_id is 'null: the action is not about one site';
  create index admin_actions_at_idx on public.admin_actions (at desc);

  create table public.admin_daily_stats (
    day date not null,
    site_id text not null constraint admin_daily_stats_site_id_check check (site_id ~ '^[a-z]{2,12}$'),
    metric text not null constraint admin_daily_stats_metric_check check (metric ~ '^[a-z_]{1,40}$'),
    value bigint not null constraint admin_daily_stats_value_check check (value >= 0),
    computed_at timestamptz not null default now(),
    constraint admin_daily_stats_pkey primary key (day, site_id, metric)
  );

  create table public.account_suspensions (
    id bigint generated always as identity constraint account_suspensions_pkey primary key,
    user_id uuid not null constraint account_suspensions_user_id_fkey references public.profiles(id) on delete cascade,
    reason text not null constraint account_suspensions_reason_check check (char_length(btrim(reason)) between 1 and 300),
    starts_at timestamptz not null default now(),
    ends_at timestamptz,
    created_by uuid not null,
    removed_quiz_ids uuid[] not null default '{}',
    lifted_at timestamptz,
    lifted_by uuid,
    lift_kind text constraint account_suspensions_lift_kind_check check (lift_kind in ('manual', 'expired')),
    constraint account_suspensions_ends_check check (ends_at is null or ends_at > starts_at),
    constraint account_suspensions_lift_check check ((lifted_at is null) = (lift_kind is null))
  );
  comment on column public.account_suspensions.reason is 'written by the admin and shown to the player';
  comment on column public.account_suspensions.ends_at is 'null: no end';
  comment on column public.account_suspensions.removed_quiz_ids is 'the quizzes this suspension removed: lifting republishes these only';
  create unique index account_suspensions_open_idx on public.account_suspensions (user_id) where lifted_at is null;
  create index account_suspensions_due_idx on public.account_suspensions (ends_at) where lifted_at is null;

  create table public.admin_cron_runs (
    cron text not null constraint admin_cron_runs_cron_check check (cron ~ '^/api/[a-z0-9/_-]{1,120}$'),
    site_id text not null constraint admin_cron_runs_site_id_check check (site_id ~ '^[a-z]{2,12}$'),
    last_run_at timestamptz not null default now(),
    last_ok boolean not null,
    last_ok_at timestamptz,
    duration_ms integer constraint admin_cron_runs_duration_check check (duration_ms >= 0),
    error_code text constraint admin_cron_runs_error_code_check check (error_code ~ '^[a-z0-9_]{1,64}$'),
    constraint admin_cron_runs_pkey primary key (cron, site_id)
  );

  alter table public.admin_actions enable row level security;
  alter table public.admin_daily_stats enable row level security;
  alter table public.account_suspensions enable row level security;
  alter table public.admin_cron_runs enable row level security;

  revoke all on table public.admin_actions, public.admin_daily_stats, public.account_suspensions, public.admin_cron_runs
    from public, anon, authenticated, service_role;
  revoke all on sequence public.admin_actions_id_seq, public.account_suspensions_id_seq from public, anon, authenticated;
  grant select, insert on table public.admin_actions to service_role;
  grant select on table public.admin_daily_stats to service_role;
  grant select, insert, update on table public.account_suspensions, public.admin_cron_runs to service_role;

  execute $fn$
    create function public.admin_refresh_daily_stats(p_from date, p_to date) returns integer
      language plpgsql security definer set search_path = ''
    as $body$
    declare
      v_start timestamptz;
      v_end timestamptz;
      v_rows integer;
    begin
      if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 92 then
        raise exception 'admin_refresh_daily_stats: need from <= to, 93 days at most';
      end if;
      v_start := p_from::timestamp at time zone 'UTC';
      v_end := (p_to + 1)::timestamp at time zone 'UTC';

      with counted (day, site_id, metric, value) as (
        select (p.created_at at time zone 'UTC')::date, q.site_id, 'quiz_plays', count(*)
          from public.plays p join public.quizzes q on q.id = p.quiz_id
         where p.created_at >= v_start and p.created_at < v_end group by 1, 2
        union all
        select (q.created_at at time zone 'UTC')::date, q.site_id, 'quizzes_published', count(*)
          from public.quizzes q
         where q.status = 'published' and q.created_at >= v_start and q.created_at < v_end group by 1, 2
        union all
        select (b.created_at at time zone 'UTC')::date, b.site_id, m.metric,
               count(*) filter (where m.metric = 'blindtest_runs' or b.completed)
          from public.bt_runs b cross join (values ('blindtest_runs'), ('blindtest_completed')) m(metric)
         where b.created_at >= v_start and b.created_at < v_end and not b.is_test and b.user_agent_class <> 'bot'
         group by 1, 2, 3
        union all
        select s.play_date, g.universe, 'dle_plays', sum(s.plays)::bigint
          from public.dle_daily_stats s join public.dle_games g on g.id = s.game_id
         where s.play_date between p_from and p_to group by 1, 2
        union all
        select (v.created_at at time zone 'UTC')::date, 'kpop', 'duel_votes', count(*)
          from public.duel_votes v where v.created_at >= v_start and v.created_at < v_end group by 1
        union all
        select (v.created_at at time zone 'UTC')::date, 'kpop', 'duel_voters', count(distinct v.voter_hash)
          from public.duel_votes v where v.created_at >= v_start and v.created_at < v_end group by 1
        union all
        select (c.opened_at at time zone 'UTC')::date, 'kpop', 'card_packs', count(*)
          from public.cards_packs c where c.opened_at >= v_start and c.opened_at < v_end group by 1
        union all
        select (u.created_at at time zone 'UTC')::date, 'all', 'signups', count(*)
          from public.profiles u where u.created_at >= v_start and u.created_at < v_end group by 1
      ),
      wanted (site_id, metric) as (
        select s.id, m.metric from public.sites s
          cross join (values ('quiz_plays'), ('quizzes_published'), ('blindtest_runs'), ('blindtest_completed'), ('dle_plays')) m(metric)
        union all
        values ('kpop', 'duel_votes'), ('kpop', 'duel_voters'), ('kpop', 'card_packs'), ('all', 'signups')
      )
      insert into public.admin_daily_stats as t (day, site_id, metric, value, computed_at)
      select d.day::date, w.site_id, w.metric, coalesce(c.value, 0), now()
        from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') d(day)
        cross join wanted w
        left join counted c on c.day = d.day::date and c.site_id = w.site_id and c.metric = w.metric
      on conflict (day, site_id, metric) do update set value = excluded.value, computed_at = excluded.computed_at;
      get diagnostics v_rows = row_count;
      return v_rows;
    end
    $body$
  $fn$;
  revoke all on function public.admin_refresh_daily_stats(date, date) from public, anon, authenticated;
  grant execute on function public.admin_refresh_daily_stats(date, date) to service_role;

  -- First fill. It also proves every source table and column: if one is missing, the whole file is cancelled.
  perform public.admin_refresh_daily_stats(v_today - 56, v_today);
  raise notice 'AD1: done, % daily rows', (select count(*) from public.admin_daily_stats);
end
$ad1$;
