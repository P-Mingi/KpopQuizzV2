-- 129-push-zone.sql (KpopCards CARDS-WEEK1, 2026-12-09; the quiet hours of the reminder follow the player's own time zone)
--
-- What:   in ONE DO block:
--           cards_push_subs.tz        NEW column (text, null = Europe/Paris), the IANA zone of the browser that made the subscription
--           cards_push_set_zone(user, endpoint, tz)   NEW, stores the zone on the player's own subscription; the name must be in pg_timezone_names, else nothing
--                                     is stored and the answer is false
--           cards_push_pick(now, limit)   replaced (md5 checked): the same pick-and-mark as 108, with the quiet hours (22:00 to 08:00) and the "one reminder a day"
--                                     read in the zone of each subscription instead of Europe/Paris
--         The send switch (NET_CARDS_PUSH) is not touched: nothing leaves until the owner turns it on. cards_push_upsert is not touched.
-- Why:    the owner's decision of 2026-12-08: a reminder never lands in the night of the player. The browser sends its zone with the subscription
--         (POST /api/cards/push, field tz); a subscription without a zone keeps Paris, as before.
-- Rows:   0 rows changed (the new column is null on every existing row). No policy and no grant of a browser role: the function is for the service role only.
-- Needs:  108 applied (cards_push_subs, cards_push_pick). The body of cards_push_pick must be the one of 108 (md5 eee82cbe0f1dbfe5c4ba2c8d0cf9a0b5) or the one of this
--         file (md5 52675766f24c05b65bc97baacb5c192c); any other body stops the file with an exception and nothing changes.
-- Errors: the exceptions starting "129-push-zone:" name what is missing or different. A second run changes nothing (notice "already applied").
-- Verify: select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'cards_push_subs' and column_name = 'tz';   expect 1
-- Verify: select count(*) from public.cards_push_subs where tz is not null;   expect 0 (on the first run)
-- Verify: select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) = '52675766f24c05b65bc97baacb5c192c' from pg_proc where oid = to_regprocedure('public.cards_push_pick(timestamptz, integer)');   expect t
-- Verify: select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'cards_push_set_zone';   expect 1
-- Verify: select bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_push_set_zone', 'cards_push_pick');   expect f
-- Verify: select has_function_privilege('service_role', 'public.cards_push_set_zone(uuid, text, text)', 'execute');   expect t
-- Undo:   129-push-zone.rollback.sql (puts the body of 108 back, drops the function and the column; the zones stored are lost, the subscriptions are kept)
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $c129$
declare
  v_md5 text;
begin
  perform set_config('lock_timeout', '5s', true);
  perform set_config('client_min_messages', 'warning', true);

  if to_regclass('public.cards_push_subs') is null or to_regprocedure('public.cards_push_pick(timestamptz, integer)') is null then
    raise exception '129-push-zone: run 108-push.sql first';
  end if;
  select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) into v_md5 from pg_proc where oid = to_regprocedure('public.cards_push_pick(timestamptz, integer)');
  if v_md5 not in ('eee82cbe0f1dbfe5c4ba2c8d0cf9a0b5', '52675766f24c05b65bc97baacb5c192c') then
    raise exception '129-push-zone: cards_push_pick() is not the body of 108 (md5 %), nothing changed', v_md5;
  end if;

  alter table public.cards_push_subs add column if not exists tz text;
  if not exists (select 1 from pg_constraint where conname = 'cards_push_subs_tz_check' and conrelid = 'public.cards_push_subs'::regclass) then
    alter table public.cards_push_subs add constraint cards_push_subs_tz_check check (tz is null or length(tz) between 1 and 64);
  end if;

  -- Stores the zone of one of the player's own subscriptions. A name PostgreSQL does not know is refused (false), so the pick never meets a bad zone.
  create or replace function public.cards_push_set_zone(p_user uuid, p_endpoint text, p_tz text)
    returns boolean
    language plpgsql security definer set search_path = public
    as $f$
  declare
    n integer;
  begin
    if p_user is null or p_endpoint is null or p_tz is null or length(p_tz) > 64 then return false; end if;
    if not exists (select 1 from pg_timezone_names z where z.name = p_tz) then return false; end if;
    update public.cards_push_subs set tz = p_tz where user_id = p_user and endpoint = p_endpoint;
    get diagnostics n = row_count;
    return n > 0;
  end
  $f$;

  if v_md5 = 'eee82cbe0f1dbfe5c4ba2c8d0cf9a0b5' then
    create or replace function public.cards_push_pick(p_now timestamptz default now(), p_limit integer default 100)
        returns table (id uuid, user_id uuid, endpoint text)
        language plpgsql security definer set search_path = public
        as $f$
      begin
        -- 129 (CARDS-WEEK1): the quiet hours (22:00 to 08:00) and "one reminder a day" are the PLAYER'S: the clock and the day of the zone stored with the
        -- subscription (cards_push_subs.tz, an IANA name checked on write), Europe/Paris when none. Everything else is 108's rule, unchanged.
        return query
          with due as (
            select s.id as sid, (p_now at time zone coalesce(s.tz, 'Europe/Paris'))::date as lday
            from public.cards_push_subs s
            join public.cards_wallets w on w.user_id = s.user_id
            where s.failures < 5
              and extract(hour from (p_now at time zone coalesce(s.tz, 'Europe/Paris'))) >= 8
              and extract(hour from (p_now at time zone coalesce(s.tz, 'Europe/Paris'))) < 22
              and s.last_sent_day is distinct from (p_now at time zone coalesce(s.tz, 'Europe/Paris'))::date
              and s.notified_anchor is distinct from w.anchor
              and w.stock < coalesce((public.cards_wallet(s.user_id, p_now) ->> 'cap')::integer, 5)
              and not exists (select 1 from public.cards_push_subs o where o.user_id = s.user_id and o.last_sent_day = (p_now at time zone coalesce(s.tz, 'Europe/Paris'))::date)
              and (public.cards_wallet(s.user_id, p_now) ->> 'stock')::integer >= coalesce((public.cards_wallet(s.user_id, p_now) ->> 'cap')::integer, 5)
            order by s.created_at, s.id
            limit greatest(1, least(coalesce(p_limit, 100), 500))
            for update of s skip locked
          )
          update public.cards_push_subs u
            set last_sent_day = due.lday, notified_anchor = (select w2.anchor from public.cards_wallets w2 where w2.user_id = u.user_id)
            from due
            where u.id = due.sid
            returning u.id, u.user_id, u.endpoint;
      end
      $f$;
  else
    raise notice '129-push-zone: cards_push_pick already has the zone rule';
  end if;

  revoke all on function public.cards_push_set_zone(uuid, text, text) from public, anon, authenticated;
  revoke all on function public.cards_push_pick(timestamptz, integer) from public, anon, authenticated;
  grant execute on function public.cards_push_set_zone(uuid, text, text) to service_role;
  grant execute on function public.cards_push_pick(timestamptz, integer) to service_role;

  if has_function_privilege('anon', 'public.cards_push_set_zone(uuid, text, text)', 'execute') or has_function_privilege('authenticated', 'public.cards_push_set_zone(uuid, text, text)', 'execute') then
    raise exception '129-push-zone: a browser role can execute cards_push_set_zone, nothing changed';
  end if;
  raise notice '129-push-zone: the quiet hours follow the zone of the subscription';
  notify pgrst, 'reload schema';
end $c129$;
