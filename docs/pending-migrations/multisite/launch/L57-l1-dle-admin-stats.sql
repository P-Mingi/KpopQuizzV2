-- L57-l1-dle-admin-stats.sql (owner request of 2026-11-27, lane DLE4 of run O1: the daily games statistics in the admin)
--
-- What:   in ONE DO block, one new function, read only: public.dle_admin_stats(p_from date, p_to date, p_game text default null) returns jsonb.
--         It reads dle_plays, dle_daily_stats, dle_games and dle_entities and gives ONE answer, aggregates only:
--           "games"   one object per game (every active game, and every game with a play in the period): players (plays started), wins, give_ups, unfinished (neither won nor
--                     gave up), win_rate (wins over players, one decimal), avg_guesses and median_guesses of the wins, first_try (wins in 1 guess), dist (the wins by guesses:
--                     1 to 9, then 10 or more, ten numbers), signed_in and guests (a play linked to an account, or not), median_solve_seconds (finished_at minus started_at of the
--                     wins, started_at being the first guess), hints (per hint of the game: its key, its threshold, the wins that had it unlocked and their share), and for the game
--                     otakudle only "steps": players, anime_found (plays with a guess of the target's series) and its rate, avg_step1 (the position of the guess that found the anime),
--                     avg_step2 (the guesses of that series, the finding one included), give_ups_step1 and give_ups_step2.
--           "days"    one object per game and play date (newest first): the same figures as the period, for that one day: players, wins, give_ups, unfinished, win_rate, avg_guesses,
--                     median_guesses, first_try, signed_in, guests, median_solve_seconds, dist (the wins of the day by guesses, ten numbers, their sum is the day's wins), hints (the
--                     same keys and thresholds as the period ones, over the wins of the day) and, for otakudle only, steps (the same seven figures as the period ones, over the day).
--           "totals"  the same counts over every game in scope: players, wins, give_ups, unfinished, win_rate, signed_in, guests.
--         Days are the UTC dle days (dle_plays.play_date, the day of dle_day). p_from and p_to are inclusive and null means no bound; p_game null means every game.
--         No user id, handle, e-mail, token or address leaves the function. Not asked from the schema, so never estimated: the time between opening the page and the first guess,
--         visitors who never guessed, and the guesses of a play after it was won or given up.
--         Hints are not stored on a play: "hints" applies the rule of dle_play_state (a hint is unlocked when the errors, the guesses minus the winning one, reach its threshold and the
--         day's answer has that hint) to the won plays. Grants: service_role only (the admin page reads it with the service role after requireAdmin).
-- Why:    the owner's request of 2026-11-27: "statistics of all the dle games (how many people played, how many gave up, etc.)". Aggregates over every play cannot be read through
--         PostgREST (the 1000-row cap), so the admin tab "Jeux du jour" calls this one function.
-- Rows:   0 rows written. No table, column, index or policy is touched. One function, read only (stable; no UPDATE, no DELETE).
-- Needs:  L40 (dle_plays.solve_rank; the file stops without it) and 019 (the dle tables). The step figures of otakudle read the series of each character (dle_entities.balance_key).
-- Errors: an exception when p_from is after p_to, or when p_game is not a game of dle_games.
-- WHEN:   apply by the owner at any time: it only adds a function nothing else calls.
-- Verify: select count(*) from pg_proc where oid = 'public.dle_admin_stats(date, date, text)'::regprocedure;   expect 1
-- Verify: select has_function_privilege('anon', 'public.dle_admin_stats(date, date, text)', 'execute')::int + has_function_privilege('authenticated', 'public.dle_admin_stats(date, date, text)', 'execute')::int;   expect 0
-- Verify: select has_function_privilege('service_role', 'public.dle_admin_stats(date, date, text)', 'execute');   expect true
-- Verify: select (public.dle_admin_stats(null, null, null) -> 'totals' ->> 'players')::int = (select count(*) from public.dle_plays);   expect true
-- Verify: select (select coalesce(sum((g ->> 'players')::int), 0) from jsonb_array_elements(public.dle_admin_stats(null, null, null) -> 'games') g) = (select count(*) from public.dle_plays);   expect true
-- Verify: select (select coalesce(sum((g ->> 'wins')::int + (g ->> 'give_ups')::int + (g ->> 'unfinished')::int), 0) from jsonb_array_elements(public.dle_admin_stats(null, null, null) -> 'games') g) = (select count(*) from public.dle_plays);   expect true
-- Verify: select (select bool_and((select sum(v::int) from jsonb_array_elements_text(d -> 'dist') v) = (d ->> 'wins')::int) from jsonb_array_elements(public.dle_admin_stats(null, null, null) -> 'days') d);   expect true
-- Verify: select (select coalesce(sum((d ->> 'players')::int), 0) from jsonb_array_elements(public.dle_admin_stats(null, null, null) -> 'days') d) = (select count(*) from public.dle_plays);   expect true
-- Verify: select (select coalesce(sum(v::int), 0) from jsonb_array_elements(public.dle_admin_stats(null, null, null) -> 'days') d, jsonb_array_elements_text(d -> 'dist') v where d ->> 'game' = 'otakudle') = (select coalesce(sum(v::int), 0) from jsonb_array_elements(public.dle_admin_stats(null, null, null) -> 'games') g, jsonb_array_elements_text(g -> 'dist') v where g ->> 'game' = 'otakudle');   expect true
-- Verify: select (select coalesce(sum((h ->> 'unlocked')::int), 0) from jsonb_array_elements(public.dle_admin_stats(null, null, null) -> 'days') d, jsonb_array_elements(d -> 'hints') h) = (select coalesce(sum((h ->> 'unlocked')::int), 0) from jsonb_array_elements(public.dle_admin_stats(null, null, null) -> 'games') g, jsonb_array_elements(g -> 'hints') h);   expect true
-- Verify: select (select coalesce(sum((d -> 'steps' ->> 'anime_found')::int), 0) from jsonb_array_elements(public.dle_admin_stats(null, null, null) -> 'days') d where d ->> 'game' = 'otakudle') = (select coalesce(sum((g -> 'steps' ->> 'anime_found')::int), 0) from jsonb_array_elements(public.dle_admin_stats(null, null, null) -> 'games') g where g ->> 'game' = 'otakudle');   expect true
-- Verify: select bool_and((d ? 'steps') = (d ->> 'game' = 'otakudle')) from jsonb_array_elements(public.dle_admin_stats(null, null, null) -> 'days') d;   expect true
-- Verify: select public.dle_admin_stats(null, null, null)::text !~ '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}';   expect true
-- Undo:   L57-l1-dle-admin-stats.rollback.sql (drops the function; no data to undo)
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $o1l43$
begin
  perform set_config('lock_timeout', '5s', true);

  -- Prerequisites: the tables of 019 and the column of L40.
  if to_regclass('public.dle_plays') is null or to_regclass('public.dle_daily_stats') is null or to_regclass('public.dle_games') is null or to_regclass('public.dle_entities') is null then
    raise exception 'L57: the dle tables of 019 are missing';
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'dle_plays' and column_name = 'solve_rank') then
    raise exception 'L57: apply L40 first (dle_plays.solve_rank)';
  end if;

  execute $o1l43f1$
create or replace function public.dle_admin_stats(p_from date, p_to date, p_game text default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $$
declare
  v_out jsonb;
begin
  if p_from is not null and p_to is not null and p_from > p_to then
    raise exception 'dle_admin_stats: from is after to';
  end if;
  if p_game is not null and not exists (select 1 from public.dle_games where id = p_game) then
    raise exception 'dle_admin_stats: unknown game %', p_game;
  end if;

  with pl as (
    -- One row per play of the period: its outcome, its number of guesses, its time, the answer's hints and (otakudle) its series.
    select p.game_id, p.play_date, p.status, (p.user_id is not null) as signed, cardinality(p.guesses) as n,
      case when p.status = 'won' then extract(epoch from (p.finished_at - p.started_at)) end as secs,
      te.hints as thints, te.balance_key as series, st.first_n, st.n2
    from public.dle_plays p
    left join public.dle_daily_stats ds on ds.game_id = p.game_id and ds.play_date = p.play_date
    left join public.dle_entities te on te.game_id = p.game_id and te.entity_id = ds.entity_id
    left join lateral (
      select min(x.n) as first_n, count(*) as n2
      from unnest(p.guesses) with ordinality as x(id, n)
      join public.dle_entities e on e.game_id = p.game_id and e.entity_id = x.id
      where e.balance_key = te.balance_key
    ) st on p.game_id = 'otakudle' and te.balance_key is not null
    where (p_from is null or p.play_date >= p_from) and (p_to is null or p.play_date <= p_to) and (p_game is null or p.game_id = p_game)
  ),
  gs as (
    select g.id, g.hint_keys, g.hint_after
    from public.dle_games g
    where (p_game is null or g.id = p_game) and (g.active or exists (select 1 from pl where pl.game_id = g.id))
  ),
  pg as (
    select pl.game_id,
      count(*) as players,
      count(*) filter (where pl.status = 'won') as wins,
      count(*) filter (where pl.status = 'given_up') as give_ups,
      count(*) filter (where pl.status = 'playing') as unfinished,
      count(*) filter (where pl.signed) as signed_in,
      count(*) filter (where not pl.signed) as guests,
      count(*) filter (where pl.status = 'won' and pl.n = 1) as first_try,
      round(avg(pl.n) filter (where pl.status = 'won'), 1) as avg_guesses,
      round((percentile_cont(0.5) within group (order by pl.n) filter (where pl.status = 'won'))::numeric, 1) as median_guesses,
      round((percentile_cont(0.5) within group (order by pl.secs) filter (where pl.status = 'won'))::numeric, 0) as median_solve_seconds,
      count(*) filter (where pl.series is not null) as s_players,
      count(*) filter (where pl.first_n is not null) as s_found,
      round(avg(pl.first_n) filter (where pl.first_n is not null), 1) as s_avg1,
      round(avg(pl.n2) filter (where pl.first_n is not null), 1) as s_avg2,
      count(*) filter (where pl.status = 'given_up' and pl.series is not null and pl.first_n is null) as s_gu1,
      count(*) filter (where pl.status = 'given_up' and pl.first_n is not null) as s_gu2
    from pl group by pl.game_id
  ),
  dist as (
    select gs.id as game_id,
      (select jsonb_agg((select count(*) from pl where pl.game_id = gs.id and pl.status = 'won' and least(pl.n, 10) = b.b) order by b.b) from generate_series(1, 10) as b(b)) as d
    from gs
  ),
  hint as (
    select gs.id as game_id,
      coalesce(jsonb_agg(jsonb_build_object('key', k.hkey, 'after', k.thr, 'unlocked', h.unlocked, 'wins', h.wins,
        'share', case when h.wins > 0 then round(100.0 * h.unlocked / h.wins, 1) end) order by k.i), '[]'::jsonb) as hints
    from gs
    cross join lateral unnest(gs.hint_keys, gs.hint_after) with ordinality as k(hkey, thr, i)
    cross join lateral (
      select count(*) as wins, count(*) filter (where pl.n - 1 >= k.thr and pl.thints ? k.hkey) as unlocked
      from pl where pl.game_id = gs.id and pl.status = 'won'
    ) h
    group by gs.id
  ),
  per_day as (
    select pl.game_id, pl.play_date,
      count(*) as players,
      count(*) filter (where pl.status = 'won') as wins,
      count(*) filter (where pl.status = 'given_up') as give_ups,
      count(*) filter (where pl.status = 'playing') as unfinished,
      round(avg(pl.n) filter (where pl.status = 'won'), 1) as avg_guesses,
      round((percentile_cont(0.5) within group (order by pl.n) filter (where pl.status = 'won'))::numeric, 1) as median_guesses,
      count(*) filter (where pl.status = 'won' and pl.n = 1) as first_try,
      count(*) filter (where pl.signed) as signed_in,
      count(*) filter (where not pl.signed) as guests,
      round((percentile_cont(0.5) within group (order by pl.secs) filter (where pl.status = 'won'))::numeric, 0) as median_solve_seconds,
      count(*) filter (where pl.series is not null) as s_players,
      count(*) filter (where pl.first_n is not null) as s_found,
      round(avg(pl.first_n) filter (where pl.first_n is not null), 1) as s_avg1,
      round(avg(pl.n2) filter (where pl.first_n is not null), 1) as s_avg2,
      count(*) filter (where pl.status = 'given_up' and pl.series is not null and pl.first_n is null) as s_gu1,
      count(*) filter (where pl.status = 'given_up' and pl.first_n is not null) as s_gu2
    from pl where pl.game_id in (select id from gs) group by pl.game_id, pl.play_date
  ),
  day_dist as (
    select d.game_id, d.play_date,
      (select jsonb_agg((select count(*) from pl where pl.game_id = d.game_id and pl.play_date = d.play_date and pl.status = 'won' and least(pl.n, 10) = b.b) order by b.b) from generate_series(1, 10) as b(b)) as dist
    from per_day d
  ),
  day_hint as (
    select d.game_id, d.play_date,
      coalesce(jsonb_agg(jsonb_build_object('key', k.hkey, 'after', k.thr, 'unlocked', h.unlocked, 'wins', h.wins,
        'share', case when h.wins > 0 then round(100.0 * h.unlocked / h.wins, 1) end) order by k.i), '[]'::jsonb) as hints
    from per_day d
    join gs on gs.id = d.game_id
    cross join lateral unnest(gs.hint_keys, gs.hint_after) with ordinality as k(hkey, thr, i)
    cross join lateral (
      select count(*) as wins, count(*) filter (where pl.n - 1 >= k.thr and pl.thints ? k.hkey) as unlocked
      from pl where pl.game_id = d.game_id and pl.play_date = d.play_date and pl.status = 'won'
    ) h
    group by d.game_id, d.play_date
  )
  select jsonb_build_object(
    'from', p_from, 'to', p_to, 'game', p_game,
    'games', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'game', gs.id,
          'players', coalesce(pg.players, 0), 'wins', coalesce(pg.wins, 0), 'give_ups', coalesce(pg.give_ups, 0), 'unfinished', coalesce(pg.unfinished, 0),
          'win_rate', case when coalesce(pg.players, 0) > 0 then round(100.0 * pg.wins / pg.players, 1) end,
          'avg_guesses', pg.avg_guesses, 'median_guesses', pg.median_guesses, 'first_try', coalesce(pg.first_try, 0),
          'dist', dist.d,
          'signed_in', coalesce(pg.signed_in, 0), 'guests', coalesce(pg.guests, 0),
          'median_solve_seconds', pg.median_solve_seconds,
          'hints', coalesce(hint.hints, '[]'::jsonb))
        || case when gs.id = 'otakudle' then jsonb_build_object('steps', jsonb_build_object(
          'players', coalesce(pg.s_players, 0), 'anime_found', coalesce(pg.s_found, 0),
          'anime_found_rate', case when coalesce(pg.s_players, 0) > 0 then round(100.0 * pg.s_found / pg.s_players, 1) end,
          'avg_step1', pg.s_avg1, 'avg_step2', pg.s_avg2,
          'give_ups_step1', coalesce(pg.s_gu1, 0), 'give_ups_step2', coalesce(pg.s_gu2, 0))) else '{}'::jsonb end
        order by gs.id)
      from gs left join pg on pg.game_id = gs.id left join dist on dist.game_id = gs.id left join hint on hint.game_id = gs.id
    ), '[]'::jsonb),
    'days', coalesce((
      select jsonb_agg(jsonb_build_object('date', d.play_date, 'game', d.game_id, 'players', d.players, 'wins', d.wins, 'give_ups', d.give_ups, 'unfinished', d.unfinished,
        'win_rate', round(100.0 * d.wins / d.players, 1), 'avg_guesses', d.avg_guesses, 'median_guesses', d.median_guesses, 'first_try', d.first_try,
        'signed_in', d.signed_in, 'guests', d.guests, 'median_solve_seconds', d.median_solve_seconds,
        'dist', dd.dist, 'hints', coalesce(dh.hints, '[]'::jsonb))
        || case when d.game_id = 'otakudle' then jsonb_build_object('steps', jsonb_build_object(
          'players', d.s_players, 'anime_found', d.s_found,
          'anime_found_rate', case when d.s_players > 0 then round(100.0 * d.s_found / d.s_players, 1) end,
          'avg_step1', d.s_avg1, 'avg_step2', d.s_avg2,
          'give_ups_step1', d.s_gu1, 'give_ups_step2', d.s_gu2)) else '{}'::jsonb end
        order by d.play_date desc, d.game_id)
      from per_day d
      left join day_dist dd on dd.game_id = d.game_id and dd.play_date = d.play_date
      left join day_hint dh on dh.game_id = d.game_id and dh.play_date = d.play_date
    ), '[]'::jsonb),
    'totals', (
      select jsonb_build_object('players', coalesce(sum(pg.players), 0), 'wins', coalesce(sum(pg.wins), 0), 'give_ups', coalesce(sum(pg.give_ups), 0),
        'unfinished', coalesce(sum(pg.unfinished), 0),
        'win_rate', case when coalesce(sum(pg.players), 0) > 0 then round(100.0 * sum(pg.wins) / sum(pg.players), 1) end,
        'signed_in', coalesce(sum(pg.signed_in), 0), 'guests', coalesce(sum(pg.guests), 0))
      from pg
    )
  ) into v_out;
  return v_out;
end $$;
  $o1l43f1$;

  -- The browser never reads it: the admin page does, with the service role, after requireAdmin.
  revoke all on function public.dle_admin_stats(date, date, text) from public, anon, authenticated;
  grant execute on function public.dle_admin_stats(date, date, text) to service_role;

  -- Self-check.
  if to_regprocedure('public.dle_admin_stats(date, date, text)') is null then raise exception 'L57: dle_admin_stats is missing'; end if;
  if has_function_privilege('anon', 'public.dle_admin_stats(date, date, text)', 'execute') or has_function_privilege('authenticated', 'public.dle_admin_stats(date, date, text)', 'execute')
    or not has_function_privilege('service_role', 'public.dle_admin_stats(date, date, text)', 'execute') then raise exception 'L57: the grants are wrong'; end if;
  raise notice 'L57: dle_admin_stats is live';
end $o1l43$;
