-- 002-idol-birth-facts.rollback.sql (lot INSTA-1, lane A; the closed birthday table, undone)
--
-- What:   in ONE DO block, idol_birth_facts and its two functions are dropped. DESTROYS every stored date and flag (the next weekly import refills
--         the adults; the owner's arbitrations and controversy flags are lost).
-- Verify: select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'idol_birth_facts';   expect 0
-- Verify: select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('idol_birthdays_upcoming', 'idol_birth_facts_touch');   expect 0
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $c002r$
begin
  perform set_config('lock_timeout', '5s', true);

  if to_regclass('public.idol_birth_facts') is null and to_regprocedure('public.idol_birthdays_upcoming(date, integer)') is null then
    raise notice '002-idol-birth-facts.rollback: already rolled back, nothing changed';
    return;
  end if;
  drop function if exists public.idol_birthdays_upcoming(date, integer);
  drop table if exists public.idol_birth_facts;
  drop function if exists public.idol_birth_facts_touch();
  notify pgrst, 'reload schema';
end $c002r$;
