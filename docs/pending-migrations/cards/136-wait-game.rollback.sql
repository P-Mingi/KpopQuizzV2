-- 136-wait-game.rollback.sql (KpopCards CARDS-UPGRADE-1, 2026-12-09; the undo of 136)
--
-- What:   in ONE DO block, drops cards_wait_start, cards_wait_answer and cards_wait_rounds.
-- Why:    the lever back. REFUSED (exception, nothing changed) once a round was started (the message names the count): the rounds are the proof of the three a day.
-- Rows:   0 rows deleted when it runs (it refuses otherwise).
-- Verify: select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'cards_wait_rounds';   expect 0
-- Verify: select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_wait_start', 'cards_wait_answer');   expect 0
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $c136r$
declare
  v_rows bigint := 0;
begin
  perform set_config('lock_timeout', '5s', true);

  if to_regclass('public.cards_wait_rounds') is null and to_regprocedure('public.cards_wait_start(uuid, text, timestamptz)') is null then
    raise notice '136-wait-game.rollback: already rolled back, nothing changed';
    return;
  end if;
  if to_regclass('public.cards_wait_rounds') is not null then select count(*) into v_rows from public.cards_wait_rounds; end if;
  if v_rows > 0 then
    raise exception '136-wait-game.rollback: refused, % rounds were started, nothing changed', v_rows;
  end if;
  drop function if exists public.cards_wait_answer(uuid, uuid, text, timestamptz);
  drop function if exists public.cards_wait_start(uuid, text, timestamptz);
  drop table if exists public.cards_wait_rounds;
  raise notice '136-wait-game.rollback: 136 is undone';
  notify pgrst, 'reload schema';
end $c136r$;
