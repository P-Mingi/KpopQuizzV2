-- 135-welcome-week.rollback.sql (KpopCards CARDS-UPGRADE-1, 2026-12-09; the undo of 135)
--
-- What:   in ONE DO block, drops cards_welcome_get, cards_welcome_claim and cards_welcome.
-- Why:    the lever back. REFUSED (exception, nothing changed) once a gift was taken (the message names the count): a player who took gift 3 must not get gifts 1 and 2 again.
-- Rows:   0 rows deleted when it runs (it refuses otherwise).
-- Verify: select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'cards_welcome';   expect 0
-- Verify: select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_welcome_get', 'cards_welcome_claim');   expect 0
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $c135r$
declare
  v_rows bigint := 0;
begin
  perform set_config('lock_timeout', '5s', true);

  if to_regclass('public.cards_welcome') is null and to_regprocedure('public.cards_welcome_claim(uuid, text, timestamptz)') is null then
    raise notice '135-welcome-week.rollback: already rolled back, nothing changed';
    return;
  end if;
  if to_regclass('public.cards_welcome') is not null then select count(*) into v_rows from public.cards_welcome; end if;
  if v_rows > 0 then
    raise exception '135-welcome-week.rollback: refused, % welcome gifts were taken, nothing changed', v_rows;
  end if;
  drop function if exists public.cards_welcome_claim(uuid, text, timestamptz);
  drop function if exists public.cards_welcome_get(uuid, timestamptz);
  drop table if exists public.cards_welcome;
  raise notice '135-welcome-week.rollback: 135 is undone';
  notify pgrst, 'reload schema';
end $c135r$;
