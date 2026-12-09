-- 134-convert-once.sql (KpopCards CARDS-UPGRADE-1, 2026-12-09; the one-time conversion of the copies a player holds)
--
-- What:   in ONE DO block:
--           cards_convert_log     NEW table, one row per player, ever: the conversion is offered once (copies, shards, shards_kept, at)
--           cards_audit           the kind check also accepts 'convert'
--           cards_convert_preview(user)              NEW, what a conversion would give: every unlocked card held 2 times or more, its extras, the shards, the kept split
--           cards_convert(user, key, cards, now)     NEW, converts the extras of the listed cards only (the player's review): each card is left at 1 copy, the shards go
--                                                    to the wallet like a recycle (the kept copies go first, their shards are kept shards), one log row, one audit row
--         cards_recycle is NOT touched (its md5 is checked: this file reuses its split of kept copies). A locked card never loses a copy.
-- Why:    CARDS-UPGRADE-1, contract section 3.3 (decision D-5): copies the player holds today turn into shards once, after the player looked at the list.
-- Rows:   0 rows changed when it runs.
-- Needs:  132 applied (cards_copy_shards), 127 applied (cards_owned.bound, cards_wallets.shards_kept) and cards_recycle with the body of 127 (md5 6f1306476880efe6e5ddbd56c668f9ec).
-- Errors: exceptions starting "134-convert-once:". The functions raise 'cards: user', key, nothing_to_convert, idem_conflict. A second run changes nothing.
-- Verify: select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'cards_convert_log';   expect 1
-- Verify: select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_convert_preview', 'cards_convert');   expect 2
-- Verify: select md5(string_agg(md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')), ',' order by proname)) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_convert_preview', 'cards_convert');   expect 31dc3d72a250c3ff0cd4224672ffed4c
-- Verify: select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) = '6f1306476880efe6e5ddbd56c668f9ec' from pg_proc where oid = to_regprocedure('public.cards_recycle(uuid, text, integer, timestamptz, integer)');   expect t
-- Verify: select bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_convert_preview', 'cards_convert');   expect f
-- Verify: select bool_and(has_function_privilege('service_role', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_convert_preview', 'cards_convert');   expect t
-- Verify: select count(*) from pg_tables where schemaname = 'public' and tablename = 'cards_convert_log' and rowsecurity;   expect 1
-- Verify: select count(*) from public.cards_wallets where shards_kept > shards;   expect 0
-- Verify: select count(*) from public.cards_owned where bound > copies;   expect 0
-- Undo:   134-convert-once.rollback.sql (drops both functions and the table, restores the audit kinds; refused once a conversion was made)
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $c134$
declare
  v_tab integer;
  v_funcs integer;
  v_md5 text;
begin
  perform set_config('lock_timeout', '5s', true);

  if to_regclass('public.cards_owned') is null or to_regclass('public.cards_wallets') is null or to_regclass('public.cards_audit') is null or to_regclass('public.cards_idem') is null then
    raise exception '134-convert-once: run 001 to 110 first (a cards table is missing)';
  end if;
  if to_regprocedure('public.cards_copy_shards(text)') is null then
    raise exception '134-convert-once: run 132-open-upgrade.sql first (cards_copy_shards is missing)';
  end if;
  select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) into v_md5 from pg_proc where oid = to_regprocedure('public.cards_recycle(uuid, text, integer, timestamptz, integer)');
  if v_md5 is distinct from '6f1306476880efe6e5ddbd56c668f9ec' then
    raise exception '134-convert-once: cards_recycle is not the body of 127 (md5 %), run 127-trade-provenance.sql first, nothing changed', v_md5;
  end if;
  select count(*) into v_tab from information_schema.tables where table_schema = 'public' and table_name = 'cards_convert_log';
  select count(*) into v_funcs from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_convert_preview', 'cards_convert');
  if v_tab = 1 and v_funcs = 2 then
    raise notice '134-convert-once: already applied, nothing changed';
    return;
  end if;
  if v_tab > 0 or v_funcs > 0 then
    raise exception '134-convert-once: the state is mixed (% of 1 table, % of 2 functions), nothing changed', v_tab, v_funcs;
  end if;

  create table public.cards_convert_log (
    user_id uuid constraint cards_convert_log_pkey primary key constraint cards_convert_log_user_id_fkey references auth.users(id) on delete cascade,
    copies integer not null constraint cards_convert_log_copies_check check (copies >= 1),
    shards integer not null constraint cards_convert_log_shards_check check (shards >= 0),
    shards_kept integer not null constraint cards_convert_log_kept_check check (shards_kept >= 0 and shards_kept <= shards),
    at timestamptz not null
  );
  alter table public.cards_convert_log enable row level security;
  revoke all on table public.cards_convert_log from public, anon, authenticated;
  grant all on table public.cards_convert_log to service_role;

  alter table public.cards_audit drop constraint if exists cards_audit_kind_check;
  alter table public.cards_audit add constraint cards_audit_kind_check check (kind in ('open', 'claim', 'craft', 'recycle', 'ad', 'friend', 'demo', 'convert'));

  create or replace function public.cards_convert_preview(p_user uuid)
    returns jsonb
    language plpgsql stable security definer set search_path = public
    as $f$
  declare
    v_lines jsonb;
    v_copies integer;
    v_shards integer;
    v_kept integer;
    v_locked integer;
  begin
    if p_user is null then raise exception 'cards: user'; end if;
    select coalesce(jsonb_agg(jsonb_build_object('n', x.card_no, 'edition', x.edition, 'extras', x.extras, 'kept', x.kept,
                                                 'shards', x.extras * x.cs, 'kept_shards', x.kept * x.cs) order by x.card_no), '[]'::jsonb),
           coalesce(sum(x.extras), 0)::integer, coalesce(sum(x.extras * x.cs), 0)::integer, coalesce(sum(x.kept * x.cs), 0)::integer
      into v_lines, v_copies, v_shards, v_kept
      from (select o.card_no, c.edition, o.copies - 1 as extras, greatest(0, least(o.bound, o.copies) - 1) as kept, public.cards_copy_shards(c.rarity) as cs
              from public.cards_owned o join public.cards_catalog c on c.card_no = o.card_no
             where o.user_id = p_user and o.copies > 1 and not o.locked) x;
    select coalesce(sum(o.copies - 1), 0)::integer into v_locked from public.cards_owned o where o.user_id = p_user and o.copies > 1 and o.locked;
    return jsonb_build_object('lines', v_lines, 'copies', v_copies, 'shards', v_shards, 'kept_shards', v_kept, 'locked', v_locked,
                              'done', exists (select 1 from public.cards_convert_log l where l.user_id = p_user));
  end
  $f$;

  create or replace function public.cards_convert(p_user uuid, p_key text, p_cards integer[], p_now timestamptz default now(), p_timer_cap integer default 40)
    returns jsonb
    language plpgsql security definer set search_path = public
    as $f$
  declare
    w public.cards_wallets%rowtype;
    v_today date := (p_now at time zone 'Europe/Paris')::date;
    r jsonb;
    v_hit public.cards_idem%rowtype;
    v_copies integer;
    v_shards integer;
    v_kept integer;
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
      if v_hit.op <> 'convert' then raise exception 'cards: idem_conflict'; end if;
      return v_hit.response || jsonb_build_object('replayed', true);
    end if;
    if exists (select 1 from public.cards_convert_log l where l.user_id = p_user) then raise exception 'cards: nothing_to_convert'; end if;
    select coalesce(sum(o.copies - 1), 0)::integer,
           coalesce(sum((o.copies - 1) * public.cards_copy_shards(c.rarity)), 0)::integer,
           coalesce(sum(greatest(0, least(o.bound, o.copies) - 1) * public.cards_copy_shards(c.rarity)), 0)::integer
      into v_copies, v_shards, v_kept
      from public.cards_owned o join public.cards_catalog c on c.card_no = o.card_no
     where o.user_id = p_user and o.card_no = any (coalesce(p_cards, '{}')) and o.copies > 1 and not o.locked;
    if v_copies < 1 then raise exception 'cards: nothing_to_convert'; end if;
    update public.cards_owned o set copies = 1, bound = least(o.bound, 1)
     where o.user_id = p_user and o.card_no = any (coalesce(p_cards, '{}')) and o.copies > 1 and not o.locked;
    r := public.cards_roll(w.stock, w.anchor, w.paris_day, w.ads_today, w.bonus_today, p_now, w.timer_today, p_timer_cap, 5, w.seen_at + interval '2 hours');
    update public.cards_wallets
       set shards = shards + v_shards, shards_kept = shards_kept + v_kept, stock = (r ->> 'stock')::integer,
           anchor = case when (r ->> 'paused')::boolean then p_now else (r ->> 'anchor')::timestamptz end,
           paris_day = v_today, ads_today = (r ->> 'ads_today')::integer, bonus_today = (r ->> 'bonus_today')::integer, timer_today = (r ->> 'timer_today')::integer,
           seen_at = p_now, version = version + 1, updated_at = p_now
     where user_id = p_user;
    insert into public.cards_convert_log (user_id, copies, shards, shards_kept, at) values (p_user, v_copies, v_shards, v_kept, p_now);
    v_out := jsonb_build_object('converted', v_copies, 'shards', v_shards, 'kept_shards', v_kept, 'replayed', false,
                                'shards_after', w.shards + v_shards, 'kept_after', w.shards_kept + v_kept);
    insert into public.cards_idem (user_id, idem_key, op, response, created_at) values (p_user, p_key, 'convert', v_out, p_now);
    insert into public.cards_audit (user_id, kind, idem_key, detail, created_at) values (p_user, 'convert', p_key, v_out, p_now);
    return v_out;
  end
  $f$;

  revoke all on function public.cards_convert_preview(uuid) from public, anon, authenticated;
  revoke all on function public.cards_convert(uuid, text, integer[], timestamptz, integer) from public, anon, authenticated;
  grant execute on function public.cards_convert_preview(uuid) to service_role;
  grant execute on function public.cards_convert(uuid, text, integer[], timestamptz, integer) to service_role;

  if not exists (select 1 from pg_tables where schemaname = 'public' and tablename = 'cards_convert_log' and rowsecurity) then
    raise exception '134-convert-once: the new table has row level security off';
  end if;
  raise notice '134-convert-once: the one-time conversion is in place';
  notify pgrst, 'reload schema';
end $c134$;
