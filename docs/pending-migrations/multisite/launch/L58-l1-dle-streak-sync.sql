-- L58-l1-dle-streak-sync.sql (owner decision of 2026-12-23, lot STREAK-SYNC: the streak of the daily games follows the account)
--
-- What:   in ONE DO block, two new functions for the signed-in browser, nothing else:
--           public.dle_my_days(p_universe text default null) returns jsonb
--             the finished plays (won or given up) of the caller's account, as [{ "game", "date", "won", "guesses" }] ordered by date then game, over the
--             last 400 UTC dle days. p_universe ('kpop' or 'anime') keeps the games of that universe; null keeps every game. A signed-out caller gets [].
--             Only the caller's own rows (auth.uid()): no other account, no token, no user id leaves the function.
--           public.dle_claim_device(p_token text) returns jsonb
--             gives to the caller's account the plays of this browser token that belong to no account yet, as dle_find_play already does for one game and
--             one day. It never replaces a play of the account: a (game, day) the account already has keeps the account's play and the device play stays a guest
--             play. A token with a play of ANOTHER account (a shared browser) raises dle_token_taken and gives nothing. Signed out: dle_not_signed_in.
--             Answer: { "claimed": <plays given to the account> }.
--         Both count one call of the caller's address in dle_rate (dle_rate_hit, 40 a minute) and check the token shape of dle_check (^[A-Za-z0-9_-]{16,64}$).
--         Grants: authenticated and service_role only (never anon, never public).
-- Why:    the streak of the daily games lived on the device only (apps/quiz/src/lib/dle/local.ts). The page unions the days of the account with the days of the
--         device and recomputes the streak; anything public (a leaderboard, the passport) reads the server days only.
-- Rows:   no table, column, index or policy is touched. dle_claim_device updates dle_plays.user_id of guest plays of the caller's own token, at call time only.
-- Needs:  019 (dle_plays, dle_games, dle_rate_hit, dle_utc_date). The file stops without them.
-- Note:   the self-check at the end of 019 counts the dle functions a browser role may run (4). After this file they are 6: 019 is never run again (it is applied),
--         and the check below asserts the new count.
-- WHEN:   apply by the owner, never between 23:50 and 00:30 UTC (the file refuses to run then). The site works before it: the page falls back to the device.
-- Verify: select count(*) from pg_proc where oid in ('public.dle_my_days(text)'::regprocedure, 'public.dle_claim_device(text)'::regprocedure);   expect 2
-- Verify: select has_function_privilege('anon', 'public.dle_my_days(text)', 'execute')::int + has_function_privilege('anon', 'public.dle_claim_device(text)', 'execute')::int;   expect 0
-- Verify: select has_function_privilege('authenticated', 'public.dle_my_days(text)', 'execute') and has_function_privilege('authenticated', 'public.dle_claim_device(text)', 'execute');   expect true
-- Verify: select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'dle\_%' and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'));   expect 6
-- Verify: select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'dle\_%' and has_function_privilege('anon', p.oid, 'execute');   expect 4
-- Verify: select count(*) from pg_policies where schemaname = 'public' and tablename like 'dle\_%';   expect 0
-- Verify: select public.dle_my_days(null)::text;   expect []
-- Undo:   L58-l1-dle-streak-sync.rollback.sql (drops the two functions; a play already given to an account stays the account's, as with dle_find_play)
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $o1l58$
declare
  n integer;
begin
  perform set_config('lock_timeout', '5s', true);

  -- The window of the day change (the dle day is UTC).
  if (now() at time zone 'utc')::time >= time '23:50' or (now() at time zone 'utc')::time < time '00:30' then
    raise exception 'L58: refused between 23:50 and 00:30 UTC, apply it later';
  end if;

  -- Prerequisites.
  if to_regclass('public.dle_plays') is null or to_regclass('public.dle_games') is null then raise exception 'L58: public.dle_plays or public.dle_games is missing (019)'; end if;
  if to_regprocedure('public.dle_rate_hit(timestamptz)') is null or to_regprocedure('public.dle_utc_date(timestamptz)') is null then raise exception 'L58: a dle function of 019 is missing'; end if;

  execute $o1l58f1$
create or replace function public.dle_my_days(p_universe text default null) returns jsonb
language plpgsql volatile security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_today date := public.dle_utc_date(now());
begin
  if v_user is null then
    return '[]'::jsonb;
  end if;
  perform public.dle_rate_hit(now());
  return coalesce((
    select jsonb_agg(jsonb_build_object('game', p.game_id, 'date', p.play_date, 'won', p.status = 'won', 'guesses', cardinality(p.guesses))
      order by p.play_date, p.game_id)
    from public.dle_plays p
    join public.dle_games g on g.id = p.game_id
    where p.user_id = v_user
      and p.status in ('won', 'given_up')
      and cardinality(p.guesses) > 0
      and p.play_date > v_today - 400
      and (p_universe is null or g.universe = p_universe)
  ), '[]'::jsonb);
end $$;
$o1l58f1$;

  execute $o1l58f2$
create or replace function public.dle_claim_device(p_token text) returns jsonb
language plpgsql volatile security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_hash text;
  v_claimed integer;
begin
  if v_user is null then
    raise exception 'dle_not_signed_in';
  end if;
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{16,64}$' then
    raise exception 'dle_bad_token';
  end if;
  perform public.dle_rate_hit(now());
  v_hash := encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
  -- A shared browser: a play of this token already belongs to another account. Nothing is given.
  if exists (select 1 from public.dle_plays where token_hash = v_hash and user_id is not null and user_id <> v_user) then
    raise exception 'dle_token_taken';
  end if;
  -- The guest plays of this token, except a (game, day) the account already has: the account's play is never replaced.
  update public.dle_plays p set user_id = v_user
  where p.token_hash = v_hash
    and p.user_id is null
    and not exists (select 1 from public.dle_plays q where q.game_id = p.game_id and q.play_date = p.play_date and q.user_id = v_user);
  get diagnostics v_claimed = row_count;
  return jsonb_build_object('claimed', v_claimed);
end $$;
$o1l58f2$;

  revoke all on function public.dle_my_days(text), public.dle_claim_device(text) from public, anon, authenticated;
  grant execute on function public.dle_my_days(text), public.dle_claim_device(text) to authenticated, service_role;

  -- Self-check: the two functions are the new ones, the browser grants are 019's four plus these two, still no policy.
  if (select count(*) from pg_proc where oid in ('public.dle_my_days(text)'::regprocedure, 'public.dle_claim_device(text)'::regprocedure) and prosecdef) <> 2 then
    raise exception 'L58: the two functions are not in place';
  end if;
  if has_function_privilege('anon', 'public.dle_my_days(text)', 'execute') or has_function_privilege('anon', 'public.dle_claim_device(text)', 'execute') then
    raise exception 'L58: anon may run a new function';
  end if;
  select count(*) into n from pg_proc p
  where p.pronamespace = 'public'::regnamespace and p.proname like 'dle\_%' and has_function_privilege('anon', p.oid, 'execute');
  if n <> 4 then raise exception 'L58: % dle functions for anon, 4 expected', n; end if;
  select count(*) into n from pg_proc p
  where p.pronamespace = 'public'::regnamespace and p.proname like 'dle\_%'
    and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'));
  if n <> 6 then raise exception 'L58: % dle functions for a browser role, 6 expected', n; end if;
  select count(*) into n from pg_policies where schemaname = 'public' and tablename like 'dle\_%';
  if n <> 0 then raise exception 'L58: % policies on dle tables', n; end if;
  perform pg_notify('pgrst', 'reload schema');
  raise notice 'L58: dle_my_days and dle_claim_device are live';
end $o1l58$;
