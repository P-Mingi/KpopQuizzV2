-- 130-ranking-optout.rollback.sql (KpopCards CARDS-WEEK1, 2026-12-09; the Everyone ranking lists every player again)
--
-- What:   in ONE DO block, cards_ranking gets the body of 124 back, cards_ranking_pref_get and cards_ranking_pref_set are dropped and the column
--         cards_prefs.show_in_ranking is dropped.
-- Why:    the undo of 130-ranking-optout.sql. The prefs rows stay; only the choices stored are lost.
-- Rows:   0 rows deleted.
-- Verify: select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'cards_prefs' and column_name = 'show_in_ranking';   expect 0
-- Verify: select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) = 'd1b841542217541797c7828c9d95ab24' from pg_proc where oid = to_regprocedure('public.cards_ranking(uuid, text, integer)');   expect t
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $c130r$
declare
  v_md5 text;
begin
  perform set_config('lock_timeout', '5s', true);
  perform set_config('client_min_messages', 'warning', true);

  if to_regprocedure('public.cards_ranking(uuid, text, integer)') is null then
    raise exception '130-ranking-optout.rollback: cards_ranking is missing, nothing changed';
  end if;
  select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) into v_md5 from pg_proc where oid = to_regprocedure('public.cards_ranking(uuid, text, integer)');
  if v_md5 = 'd1b841542217541797c7828c9d95ab24' and to_regprocedure('public.cards_ranking_pref_get(uuid)') is null then
    raise notice '130-ranking-optout.rollback: already rolled back, nothing changed';
    return;
  end if;
  if v_md5 not in ('d1b841542217541797c7828c9d95ab24', '13837add9f637748b2419057755c6dae') then
    raise exception '130-ranking-optout.rollback: cards_ranking() is neither the body of 124 nor the one of 130 (md5 %), nothing changed', v_md5;
  end if;

  if v_md5 = '13837add9f637748b2419057755c6dae' then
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
          if p_scope not in ('friends', 'all') then raise exception 'cards: scope'; end if;
          with counts as (
            select o.user_id, count(*)::integer as n from public.cards_owned o join public.cards_catalog c on c.card_no = o.card_no group by o.user_id),
          pool as (
            select p.id, p.username, coalesce(c.n, 0) as n
              from public.profiles p left join counts c on c.user_id = p.id
             where (p_scope = 'all' and coalesce(c.n, 0) > 0)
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
  end if;
  revoke all on function public.cards_ranking(uuid, text, integer) from public, anon, authenticated;
  grant execute on function public.cards_ranking(uuid, text, integer) to service_role;

  drop function if exists public.cards_ranking_pref_get(uuid);
  drop function if exists public.cards_ranking_pref_set(uuid, boolean, timestamptz);
  alter table public.cards_prefs drop column if exists show_in_ranking;
  raise notice '130-ranking-optout.rollback: the Everyone ranking lists every player again';
  notify pgrst, 'reload schema';
end $c130r$;
