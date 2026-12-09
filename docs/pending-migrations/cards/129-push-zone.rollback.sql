-- 129-push-zone.rollback.sql (KpopCards CARDS-WEEK1, 2026-12-09; the quiet hours back on Europe/Paris)
--
-- What:   in ONE DO block, cards_push_pick gets the body of 108-push.sql back, cards_push_set_zone is dropped and the column cards_push_subs.tz is dropped.
-- Why:    the undo of 129-push-zone.sql. The subscriptions stay; only the zones stored on them are lost.
-- Rows:   0 rows deleted. The values of the column tz are dropped with it.
-- Verify: select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'cards_push_subs' and column_name = 'tz';   expect 0
-- Verify: select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) = 'eee82cbe0f1dbfe5c4ba2c8d0cf9a0b5' from pg_proc where oid = to_regprocedure('public.cards_push_pick(timestamptz, integer)');   expect t
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $c129r$
declare
  v_md5 text;
begin
  perform set_config('lock_timeout', '5s', true);
  perform set_config('client_min_messages', 'warning', true);

  if to_regprocedure('public.cards_push_pick(timestamptz, integer)') is null then
    raise exception '129-push-zone.rollback: cards_push_pick is missing, nothing changed';
  end if;
  select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) into v_md5 from pg_proc where oid = to_regprocedure('public.cards_push_pick(timestamptz, integer)');
  if v_md5 = 'eee82cbe0f1dbfe5c4ba2c8d0cf9a0b5' and to_regprocedure('public.cards_push_set_zone(uuid, text, text)') is null then
    raise notice '129-push-zone.rollback: already rolled back, nothing changed';
    return;
  end if;
  if v_md5 not in ('eee82cbe0f1dbfe5c4ba2c8d0cf9a0b5', '52675766f24c05b65bc97baacb5c192c') then
    raise exception '129-push-zone.rollback: cards_push_pick() is neither the body of 108 nor the one of 129 (md5 %), nothing changed', v_md5;
  end if;

  if v_md5 = '52675766f24c05b65bc97baacb5c192c' then
    create or replace function public.cards_push_pick(p_now timestamptz default now(), p_limit integer default 100)
        returns table (id uuid, user_id uuid, endpoint text)
        language plpgsql security definer set search_path = public
        as $f$
      declare
        v_local timestamp := p_now at time zone 'Europe/Paris';
        v_today date := (p_now at time zone 'Europe/Paris')::date;
      begin
        if extract(hour from v_local) >= 22 or extract(hour from v_local) < 8 then
          return;
        end if;
        return query
          with due as (
            select s.id as sid
            from public.cards_push_subs s
            join public.cards_wallets w on w.user_id = s.user_id
            where s.failures < 5
              and s.last_sent_day is distinct from v_today
              and s.notified_anchor is distinct from w.anchor
              and w.stock < coalesce((public.cards_wallet(s.user_id, p_now) ->> 'cap')::integer, 5)
              and not exists (select 1 from public.cards_push_subs o where o.user_id = s.user_id and o.last_sent_day = v_today)
              and (public.cards_wallet(s.user_id, p_now) ->> 'stock')::integer >= coalesce((public.cards_wallet(s.user_id, p_now) ->> 'cap')::integer, 5)
            order by s.created_at, s.id
            limit greatest(1, least(coalesce(p_limit, 100), 500))
            for update of s skip locked
          )
          update public.cards_push_subs u
            set last_sent_day = v_today, notified_anchor = (select w2.anchor from public.cards_wallets w2 where w2.user_id = u.user_id)
            from due
            where u.id = due.sid
            returning u.id, u.user_id, u.endpoint;
      end
      $f$;
  end if;
  revoke all on function public.cards_push_pick(timestamptz, integer) from public, anon, authenticated;
  grant execute on function public.cards_push_pick(timestamptz, integer) to service_role;

  drop function if exists public.cards_push_set_zone(uuid, text, text);
  alter table public.cards_push_subs drop constraint if exists cards_push_subs_tz_check;
  alter table public.cards_push_subs drop column if exists tz;
  raise notice '129-push-zone.rollback: the quiet hours are Europe/Paris again';
  notify pgrst, 'reload schema';
end $c129r$;
