-- READ FIRST. 002-admin-daily-stats-counted.sql (lane COUTS-1). NOT APPLIED. Run once in the Supabase SQL Editor, the whole file.
-- To be read by kq-guardian before it runs. Optional: the code works the same without it.
--
-- What:   one new function, public.admin_refresh_daily_stats_counted(from, to, counted_to, quiz_plays). The same work as
--         admin_refresh_daily_stats(from, to) of AD1-socle.sql, with one difference: the quiz_plays figure of the days from `from`
--         to `counted_to` is given by the caller instead of being counted from public.plays. Every other figure is counted exactly
--         as AD1 does. Upserts admin_daily_stats, deletes nothing. Service key only.
-- Why:    the nightly cron (/api/cron/plays-counter-reconcile, lib/admin/cron-tasks.ts) recounted yesterday's plays from the plays
--         table. The popular windows of COUTS-1 already keep the count of each closed UTC day (lib/plays/window-counts.ts,
--         closedDayCounts): the cron now gives that count, and this function reads plays for today only.
-- Needs:  AD1-socle.sql applied (admin_daily_stats and admin_refresh_daily_stats exist). Refused otherwise.
-- Until applied: the cron calls admin_refresh_daily_stats(from, to) as before (it sees PGRST202 and falls back). Nothing fails.
-- Rows:   0 tables, columns, policies or grants of existing objects changed. The proof at the end writes the figures of yesterday
--         and today into admin_daily_stats: the same values the nightly cron writes.
-- Refused: between 23:50 and 00:30 UTC (nightly tasks), if AD1 is missing, if the function already exists, and if the proof below
--         does not give the AD1 numbers (then the whole file is cancelled, nothing stays).
-- Undo:   002-admin-daily-stats-counted.rollback.sql
--
-- Verify: select to_regprocedure('public.admin_refresh_daily_stats_counted(date, date, date, jsonb)') is not null;   expect true
-- Verify: select has_function_privilege('anon', 'public.admin_refresh_daily_stats_counted(date, date, date, jsonb)', 'execute') or has_function_privilege('authenticated', 'public.admin_refresh_daily_stats_counted(date, date, date, jsonb)', 'execute');   expect false
-- Verify: select has_function_privilege('service_role', 'public.admin_refresh_daily_stats_counted(date, date, date, jsonb)', 'execute');   expect true
-- Verify: select (select sum(value) from public.admin_daily_stats where metric = 'quiz_plays' and day = (now() at time zone 'utc')::date - 1) = (select count(*) from public.plays p join public.quizzes q on q.id = p.quiz_id where p.created_at >= (((now() at time zone 'utc')::date - 1)::timestamp at time zone 'utc') and p.created_at < (((now() at time zone 'utc')::date)::timestamp at time zone 'utc'));   expect true

do $c1c$
declare
  v_utc time := (clock_timestamp() at time zone 'utc')::time;
  v_today date := (clock_timestamp() at time zone 'utc')::date;
  v_given jsonb;
  v_rows integer;
  v_expected integer;
  v_stored bigint;
  v_counted bigint;
begin
  if v_utc >= time '23:50' or v_utc < time '00:30' then
    raise exception 'COUTS-1 002: refused between 23:50 and 00:30 UTC (nightly tasks), run it later';
  end if;
  perform set_config('lock_timeout', '5s', true);
  perform set_config('statement_timeout', '60s', true);

  if to_regclass('public.admin_daily_stats') is null or to_regprocedure('public.admin_refresh_daily_stats(date, date)') is null then
    raise exception 'COUTS-1 002: AD1-socle.sql is not applied, nothing was changed';
  end if;
  if to_regprocedure('public.admin_refresh_daily_stats_counted(date, date, date, jsonb)') is not null then
    raise exception 'COUTS-1 002: admin_refresh_daily_stats_counted already exists, nothing was changed (already applied?)';
  end if;

  execute $fn$
    create function public.admin_refresh_daily_stats_counted(p_from date, p_to date, p_counted_to date, p_quiz_plays jsonb) returns integer
      language plpgsql security definer set search_path = ''
    as $body$
    declare
      v_start timestamptz;
      v_end timestamptz;
      v_plays_start timestamptz;
      v_rows integer;
    begin
      if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 92 then
        raise exception 'admin_refresh_daily_stats_counted: need from <= to, 93 days at most';
      end if;
      if p_counted_to is null or p_counted_to < p_from or p_counted_to > p_to then
        raise exception 'admin_refresh_daily_stats_counted: need from <= counted_to <= to';
      end if;
      if p_quiz_plays is null or jsonb_typeof(p_quiz_plays) <> 'object' then
        raise exception 'admin_refresh_daily_stats_counted: quiz_plays must be an object of days';
      end if;
      -- Each given day is an object of site id to a whole number, and only the counted days are given.
      -- CASE: Postgres does not promise the order of an OR, so a cast only runs once its check passed.
      if exists (select 1 from jsonb_each(p_quiz_plays) e
                  where case when jsonb_typeof(e.value) = 'object' and e.key ~ '^\d{4}-\d{2}-\d{2}$'
                             then e.key::date not between p_from and p_counted_to else true end) then
        raise exception 'admin_refresh_daily_stats_counted: quiz_plays holds a day outside from..counted_to or a bad value';
      end if;
      if exists (select 1 from jsonb_each(p_quiz_plays) e cross join lateral jsonb_each(e.value) s
                  where case when jsonb_typeof(s.value) = 'number'
                             then (s.value)::numeric < 0 or (s.value)::numeric <> trunc((s.value)::numeric) else true end) then
        raise exception 'admin_refresh_daily_stats_counted: a play count is not a whole number >= 0';
      end if;
      if (select count(*) from jsonb_object_keys(p_quiz_plays)) <> p_counted_to - p_from + 1 then
        raise exception 'admin_refresh_daily_stats_counted: every day from..counted_to needs its count';
      end if;
      v_start := p_from::timestamp at time zone 'UTC';
      v_end := (p_to + 1)::timestamp at time zone 'UTC';
      v_plays_start := (p_counted_to + 1)::timestamp at time zone 'UTC';

      with counted (day, site_id, metric, value) as (
        select e.key::date, s.key, 'quiz_plays', (s.value)::numeric::bigint
          from jsonb_each(p_quiz_plays) e cross join lateral jsonb_each(e.value) s
        union all
        select (p.created_at at time zone 'UTC')::date, q.site_id, 'quiz_plays', count(*)
          from public.plays p join public.quizzes q on q.id = p.quiz_id
         where p.created_at >= v_plays_start and p.created_at < v_end group by 1, 2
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
  revoke all on function public.admin_refresh_daily_stats_counted(date, date, date, jsonb) from public, anon, authenticated;
  grant execute on function public.admin_refresh_daily_stats_counted(date, date, date, jsonb) to service_role;

  -- Proof, the way the cron calls it: yesterday given (here counted from plays, as the AD1 function would), today counted inside.
  select coalesce(jsonb_object_agg(x.site_id, x.n), '{}'::jsonb) into v_given
    from (select q.site_id, count(*) as n from public.plays p join public.quizzes q on q.id = p.quiz_id
           where p.created_at >= ((v_today - 1)::timestamp at time zone 'UTC') and p.created_at < (v_today::timestamp at time zone 'UTC')
           group by 1) x;
  v_rows := public.admin_refresh_daily_stats_counted(v_today - 1, v_today, v_today - 1, jsonb_build_object(to_char(v_today - 1, 'YYYY-MM-DD'), v_given));
  v_expected := 2 * ((select count(*) from public.sites)::integer * 5 + 4);
  if v_rows <> v_expected then
    raise exception 'COUTS-1 002: the proof wrote % row(s), expected %, everything is cancelled', v_rows, v_expected;
  end if;
  select coalesce(sum(value), 0) into v_stored from public.admin_daily_stats where metric = 'quiz_plays' and day = v_today - 1;
  select count(*) into v_counted from public.plays p join public.quizzes q on q.id = p.quiz_id
   where p.created_at >= ((v_today - 1)::timestamp at time zone 'UTC') and p.created_at < (v_today::timestamp at time zone 'UTC');
  if v_stored <> v_counted then
    raise exception 'COUTS-1 002: yesterday holds % plays, the plays table % , everything is cancelled', v_stored, v_counted;
  end if;
  raise notice 'COUTS-1 002: done, % rows written by the proof, % plays yesterday', v_rows, v_counted;
end
$c1c$;
