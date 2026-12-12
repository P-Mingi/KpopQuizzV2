-- 130-ranking-optout.sql (KpopCards CARDS-WEEK1, 2026-12-09; "Show me in the Everyone ranking")
--
-- What:   in ONE DO block:
--           cards_prefs.show_in_ranking   NEW column (boolean, not null, default true: every player, with or without a prefs row, stays in the ranking)
--           cards_ranking_pref_get(user)  NEW, the player's choice (true when there is no row)
--           cards_ranking_pref_set(user, show, now)   NEW, stores the choice (creates the prefs row with the defaults when there is none)
--           cards_ranking(user, scope, limit)   replaced (md5 checked): the 124 body, except that the 'all' scope leaves out the players whose choice is false.
--                                     The 'friends' scope is unchanged (a friend still sees the player, as the help text says).
--         cards_prefs_get and cards_prefs_set (107) are NOT touched: the choice has its own two functions. No XP, level, streak or badge is recomputed.
-- Why:    the owner's decision of 2026-12-08: the global board is a choice. The preference is on by default and a player can turn it off from the Ranking page.
-- Rows:   0 rows changed. Every existing row reads true.
-- Needs:  107 (cards_prefs) and 112 and 124 applied. The body of cards_ranking must be the one of 124 (md5 d1b841542217541797c7828c9d95ab24) or the one of this file
--         (md5 13837add9f637748b2419057755c6dae); any other body stops the file with an exception and nothing changes.
-- Errors: the exceptions starting "130-ranking-optout:" name what is missing or different. A second run changes nothing.
-- Verify: select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'cards_prefs' and column_name = 'show_in_ranking';   expect 1
-- Verify: select count(*) from public.cards_prefs where show_in_ranking is false;   expect 0 (on the first run)
-- Verify: select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) = '13837add9f637748b2419057755c6dae' from pg_proc where oid = to_regprocedure('public.cards_ranking(uuid, text, integer)');   expect t
-- Verify: select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_ranking_pref_get', 'cards_ranking_pref_set');   expect 2
-- Verify: select public.cards_ranking_pref_get('00000000-0000-0000-0000-000000000000');   expect t
-- Verify: select bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_ranking_pref_get', 'cards_ranking_pref_set', 'cards_ranking');   expect f
-- Undo:   130-ranking-optout.rollback.sql (puts the body of 124 back, drops the two functions and the column; the choices stored are lost)
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $c130$
declare
  v_md5 text;
begin
  perform set_config('lock_timeout', '5s', true);
  perform set_config('client_min_messages', 'warning', true);

  if to_regclass('public.cards_prefs') is null or to_regprocedure('public.cards_ranking(uuid, text, integer)') is null then
    raise exception '130-ranking-optout: run 107-prefs.sql, 112-social.sql and 124-photoless-owned.sql first';
  end if;
  select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) into v_md5 from pg_proc where oid = to_regprocedure('public.cards_ranking(uuid, text, integer)');
  if v_md5 not in ('d1b841542217541797c7828c9d95ab24', '13837add9f637748b2419057755c6dae') then
    raise exception '130-ranking-optout: cards_ranking() is not the body of 124 (md5 %), nothing changed', v_md5;
  end if;

  alter table public.cards_prefs add column if not exists show_in_ranking boolean not null default true;

  create or replace function public.cards_ranking_pref_get(p_user uuid)
    returns boolean
    language sql stable security definer set search_path = public
    as $f$
      select coalesce((select x.show_in_ranking from public.cards_prefs x where x.user_id = p_user), true)
    $f$;

  create or replace function public.cards_ranking_pref_set(p_user uuid, p_show boolean, p_now timestamptz default now())
    returns boolean
    language plpgsql security definer set search_path = public
    as $f$
  begin
    if p_user is null or p_show is null then raise exception 'cards: pref'; end if;
    insert into public.cards_prefs (user_id, show_in_ranking, updated_at) values (p_user, p_show, p_now)
    on conflict (user_id) do update set show_in_ranking = excluded.show_in_ranking, updated_at = excluded.updated_at;
    return p_show;
  end
  $f$;

  if v_md5 = 'd1b841542217541797c7828c9d95ab24' then
    create or replace function public.cards_ranking(p_user uuid, p_scope text, p_limit integer default 50)
          returns jsonb
          language plpgsql stable security definer set search_path = public
          as $f$
        declare
          r record;
          v_out jsonb := '[]'::jsonb;
          v_ids uuid[];
          v_me jsonb;
          v_lim integer := greatest(1, least(coalesce(p_limit, 50), 100));
        begin
          -- 124 (owner decision 2026-11-18): every card owned counts, the ones out of packs too.
          -- 130 (CARDS-WEEK1): a player who turned "Show me in the Everyone ranking" off (cards_prefs.show_in_ranking) is not in the 'all' scope; friends still see them.
          if p_scope not in ('friends', 'all') then raise exception 'cards: scope'; end if;
          with counts as (
            select o.user_id, count(*)::integer as n from public.cards_owned o join public.cards_catalog c on c.card_no = o.card_no group by o.user_id),
          pool as (
            select p.id, p.username, coalesce(c.n, 0) as n
              from public.profiles p left join counts c on c.user_id = p.id
             where (p_scope = 'all' and coalesce(c.n, 0) > 0
                     and not exists (select 1 from public.cards_prefs q where q.user_id = p.id and q.show_in_ranking is false))
                or (p_scope = 'friends' and (p.id = p_user or p.id in (select f.friend_id from public.cards_friends f where f.user_id = p_user)))),
          ranked as (select pool.*, row_number() over (order by pool.n desc, pool.username) as pos from pool)
          select array_agg(ranked.id order by ranked.pos) into v_ids from ranked where ranked.pos <= v_lim or ranked.id = p_user;
          for r in select x.id, row_number() over () as pos from unnest(coalesce(v_ids, '{}')) with ordinality as x(id, ord) order by x.ord loop
            v_me := public.cards_profile_of(r.id, p_user);
            if v_me is not null then v_out := v_out || jsonb_build_array(v_me); end if;
          end loop;
          return v_out;
        end
        $f$;
  else
    raise notice '130-ranking-optout: cards_ranking already leaves out the players who opted out';
  end if;

  revoke all on function public.cards_ranking_pref_get(uuid) from public, anon, authenticated;
  revoke all on function public.cards_ranking_pref_set(uuid, boolean, timestamptz) from public, anon, authenticated;
  revoke all on function public.cards_ranking(uuid, text, integer) from public, anon, authenticated;
  grant execute on function public.cards_ranking_pref_get(uuid) to service_role;
  grant execute on function public.cards_ranking_pref_set(uuid, boolean, timestamptz) to service_role;
  grant execute on function public.cards_ranking(uuid, text, integer) to service_role;

  if has_function_privilege('anon', 'public.cards_ranking_pref_set(uuid, boolean, timestamptz)', 'execute') or has_function_privilege('authenticated', 'public.cards_ranking_pref_set(uuid, boolean, timestamptz)', 'execute') then
    raise exception '130-ranking-optout: a browser role can execute cards_ranking_pref_set, nothing changed';
  end if;
  raise notice '130-ranking-optout: the Everyone ranking respects the choice of each player';
  notify pgrst, 'reload schema';
end $c130$;
