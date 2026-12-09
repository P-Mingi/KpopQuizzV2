-- 136-wait-game.sql (KpopCards CARDS-UPGRADE-1, 2026-12-09; "Play while you wait": guess the idol of one of your own cards)
--
-- What:   in ONE DO block:
--           cards_wait_rounds                      NEW table: one row per round started (the card, the answer, the 4 options, the 10 second window, the result)
--           cards_wait_start(user, key, now)       NEW, starts a round: a uniformly random idol card the player owns that has a photo, the 3 other options are idols
--                                                  of the Kpopdle game (kpopdle-idol, same gender or same group as the answer when the data says so), then idols of the
--                                                  catalog when fewer than 3 exist; never the answer twice. Three rounds a local day: a round counts when it is started.
--           cards_wait_answer(user, id, pick, now) NEW, a right answer in time (the window plus 2 seconds) gives 5 free shards; the answer is sent only here.
--                                                  The result is stored on the round: the same answer sent again (a network retry) gets the same result back
--                                                  (replayed true, nothing credited twice); another answer on a finished round is refused (wait_done).
-- Why:    CARDS-UPGRADE-1, contract section 3.3 (decision D-14): something to play while the next pack comes.
-- Rows:   0 rows changed when it runs. The Kpopdle table (dle_entities) is only READ, and only when it exists (to_regclass).
-- Needs:  131 applied (cards_local_day, cards_credit).
-- Errors: exceptions starting "136-wait-game:". The functions raise 'cards: user', key, wait_limit, wait_none, wait_unknown, wait_done, idem_conflict. A second run changes nothing.
-- Verify: select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'cards_wait_rounds';   expect 1
-- Verify: select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_wait_start', 'cards_wait_answer');   expect 2
-- Verify: select md5(string_agg(md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')), ',' order by proname)) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_wait_start', 'cards_wait_answer');   expect d52c3a111db7408b4977ae18de013420
-- Verify: select bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_wait_start', 'cards_wait_answer');   expect f
-- Verify: select bool_and(has_function_privilege('service_role', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_wait_start', 'cards_wait_answer');   expect t
-- Verify: select count(*) from pg_tables where schemaname = 'public' and tablename = 'cards_wait_rounds' and rowsecurity;   expect 1
-- Verify: select count(*) from public.cards_wallets where shards_kept > shards;   expect 0
-- Undo:   136-wait-game.rollback.sql (drops both functions and the table; refused once a round was played)
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $c136$
declare
  v_tab integer;
  v_funcs integer;
begin
  perform set_config('lock_timeout', '5s', true);

  if to_regprocedure('public.cards_credit(uuid, integer, integer, timestamptz, integer)') is null or to_regprocedure('public.cards_local_day(uuid, timestamptz)') is null then
    raise exception '136-wait-game: run 131-zone-and-group.sql first (cards_credit or cards_local_day is missing)';
  end if;
  select count(*) into v_tab from information_schema.tables where table_schema = 'public' and table_name = 'cards_wait_rounds';
  select count(*) into v_funcs from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_wait_start', 'cards_wait_answer');
  if v_tab = 1 and v_funcs = 2 then
    raise notice '136-wait-game: already applied, nothing changed';
    return;
  end if;
  if v_tab > 0 or v_funcs > 0 then
    raise exception '136-wait-game: the state is mixed (% of 1 table, % of 2 functions), nothing changed', v_tab, v_funcs;
  end if;

  create table public.cards_wait_rounds (
    id uuid constraint cards_wait_rounds_pkey primary key default gen_random_uuid(),
    user_id uuid not null constraint cards_wait_rounds_user_id_fkey references auth.users(id) on delete cascade,
    local_day date not null,
    card_no integer not null constraint cards_wait_rounds_card_no_fkey references public.cards_catalog(card_no),
    answer text not null constraint cards_wait_rounds_answer_fkey references public.cards_entities(id),
    options text[] not null constraint cards_wait_rounds_options_check check (cardinality(options) = 4),
    started_at timestamptz not null,
    ends_at timestamptz not null,
    answered_at timestamptz,
    won boolean,
    shards integer not null default 0 constraint cards_wait_rounds_shards_check check (shards >= 0),
    picked text,
    result jsonb
  );
  create index cards_wait_rounds_user_day_idx on public.cards_wait_rounds (user_id, local_day);
  alter table public.cards_wait_rounds enable row level security;
  revoke all on table public.cards_wait_rounds from public, anon, authenticated;
  grant all on table public.cards_wait_rounds to service_role;

  create or replace function public.cards_wait_start(p_user uuid, p_key text, p_now timestamptz default now())
    returns jsonb
    language plpgsql security definer set search_path = public
    as $f$
  declare
    w public.cards_wallets%rowtype;
    v_today date := (p_now at time zone 'Europe/Paris')::date;
    v_local date;
    v_hit public.cards_idem%rowtype;
    v_started integer;
    v_card integer;
    v_ans text;
    v_ans_name text;
    v_gender text;
    v_group text;
    v_opts text[] := '{}';
    v_all text[];
    v_id uuid;
    v_ends timestamptz;
    v_out jsonb;
  begin
    if p_user is null then raise exception 'cards: user'; end if;
    if p_key is null or length(p_key) not between 8 and 64 then raise exception 'cards: key'; end if;
    insert into public.cards_wallets (user_id, stock, anchor, paris_day, ads_today, bonus_today, shards, version, updated_at)
    values (p_user, 5, p_now, v_today, 0, 0, 0, 0, p_now)
    on conflict (user_id) do nothing;
    select * into w from public.cards_wallets where user_id = p_user for update;
    select * into v_hit from public.cards_idem where user_id = p_user and idem_key = p_key;
    if found then
      if v_hit.op <> 'wait_start' then raise exception 'cards: idem_conflict'; end if;
      return v_hit.response || jsonb_build_object('replayed', true);
    end if;
    v_local := public.cards_local_day(p_user, p_now);
    select count(*) into v_started from public.cards_wait_rounds r where r.user_id = p_user and r.local_day = v_local;
    if v_started >= 3 then raise exception 'cards: wait_limit'; end if;
    select o.card_no, c.entity_id, e.name into v_card, v_ans, v_ans_name
      from public.cards_owned o join public.cards_catalog c on c.card_no = o.card_no join public.cards_entities e on e.id = c.entity_id
     where o.user_id = p_user and e.kind = 'idol' and e.active and c.photo_id is not null
     order by random() limit 1;
    if v_card is null then raise exception 'cards: wait_none'; end if;

    -- The distractors: idols of the Kpopdle game (kpopdle-idol) that are also idols of the catalog (matched by name), of the same gender or the same group as
    -- the answer when the game's data says so; then idols of the catalog. The game's table is only read when it exists.
    if to_regclass('public.dle_entities') is not null then
      execute 'select d.attrs #>> ''{gender,v}'', d.attrs #>> ''{group,v,0}'' from public.dle_entities d where d.game_id = ''kpopdle-idol'' and lower(d.name) = lower($1) limit 1'
        into v_gender, v_group using v_ans_name;
      execute 'select coalesce(array_agg(x.id), ''{}'') from (select e.id from public.cards_entities e where e.kind = ''idol'' and e.active and not e.age_lock and e.id <> $1 '
              || 'and exists (select 1 from public.dle_entities d where d.game_id = ''kpopdle-idol'' and lower(d.name) = lower(e.name) '
              || 'and (($2::text is not null and d.attrs #>> ''{gender,v}'' = $2) or ($3::text is not null and jsonb_exists(coalesce(d.attrs #> ''{group,v}'', ''[]''::jsonb), $3)))) '
              || 'order by random() limit 3) x'
        into v_opts using v_ans, v_gender, v_group;
    end if;
    if cardinality(v_opts) < 3 then
      select v_opts || coalesce(array_agg(x.id), '{}') into v_opts
        from (select e.id from public.cards_entities e
               where e.kind = 'idol' and e.active and not e.age_lock and e.id <> v_ans and not (e.id = any (v_opts))
                 and exists (select 1 from public.cards_catalog c where c.entity_id = e.id and c.in_packs)
               order by random() limit (3 - cardinality(v_opts))) x;
    end if;
    if cardinality(v_opts) < 3 then raise exception 'cards: wait_none'; end if;
    select array_agg(x.id order by random()) into v_all from unnest(v_opts || v_ans) as x(id);
    v_ends := p_now + interval '10 seconds';
    insert into public.cards_wait_rounds (user_id, local_day, card_no, answer, options, started_at, ends_at)
    values (p_user, v_local, v_card, v_ans, v_all, p_now, v_ends)
    returning id into v_id;
    v_out := jsonb_build_object('id', v_id, 'card_no', v_card,
                                'options', (select jsonb_agg(jsonb_build_object('id', e.id, 'name', e.name) order by array_position(v_all, e.id)) from public.cards_entities e where e.id = any (v_all)),
                                'ends_at', v_ends, 'left', 3 - v_started - 1, 'replayed', false);
    insert into public.cards_idem (user_id, idem_key, op, response, created_at) values (p_user, p_key, 'wait_start', v_out, p_now);
    return v_out;
  end
  $f$;

  create or replace function public.cards_wait_answer(p_user uuid, p_id uuid, p_pick text, p_now timestamptz default now())
    returns jsonb
    language plpgsql security definer set search_path = public
    as $f$
  declare
    rd public.cards_wait_rounds%rowtype;
    v_late boolean;
    v_won boolean;
    v_reward integer := 0;
    v_left integer;
    v_after integer;
    v_name text;
    v_key text;
    v_res jsonb;
  begin
    if p_user is null then raise exception 'cards: user'; end if;
    select * into rd from public.cards_wait_rounds r where r.id = p_id and r.user_id = p_user for update;
    if not found then raise exception 'cards: wait_unknown'; end if;
    if rd.answered_at is not null then
      if rd.result is not null and rd.picked is not distinct from p_pick then return rd.result || jsonb_build_object('replayed', true); end if;
      raise exception 'cards: wait_done';
    end if;
    v_late := p_now > rd.ends_at + interval '2 seconds';
    v_won := not v_late and p_pick is not null and p_pick = rd.answer;
    if v_won then
      v_reward := 5;
      v_after := (public.cards_credit(p_user, 0, v_reward, p_now) ->> 'shards_after')::integer;
      v_key := 'wait:' || substr(replace(p_id::text, '-', ''), 1, 20);
      insert into public.cards_audit (user_id, kind, idem_key, detail, created_at)
      values (p_user, 'claim', v_key, jsonb_build_object('target', 'wait:' || p_id::text, 'shards', v_reward), p_now);
    else
      select w.shards into v_after from public.cards_wallets w where w.user_id = p_user;
    end if;
    select count(*) into v_left from public.cards_wait_rounds r where r.user_id = p_user and r.local_day = public.cards_local_day(p_user, p_now);
    select e.name into v_name from public.cards_entities e where e.id = rd.answer;
    v_res := jsonb_build_object('won', v_won, 'late', v_late, 'answer', jsonb_build_object('id', rd.answer, 'name', v_name), 'shards', v_reward,
                                'left', greatest(0, 3 - v_left), 'shards_after', coalesce(v_after, 0));
    update public.cards_wait_rounds set answered_at = p_now, won = v_won, shards = v_reward, picked = p_pick, result = v_res where id = p_id;
    return v_res;
  end
  $f$;

  revoke all on function public.cards_wait_start(uuid, text, timestamptz) from public, anon, authenticated;
  revoke all on function public.cards_wait_answer(uuid, uuid, text, timestamptz) from public, anon, authenticated;
  grant execute on function public.cards_wait_start(uuid, text, timestamptz) to service_role;
  grant execute on function public.cards_wait_answer(uuid, uuid, text, timestamptz) to service_role;

  if not exists (select 1 from pg_tables where schemaname = 'public' and tablename = 'cards_wait_rounds' and rowsecurity) then
    raise exception '136-wait-game: the new table has row level security off';
  end if;
  raise notice '136-wait-game: Play while you wait is in place';
  notify pgrst, 'reload schema';
end $c136$;
