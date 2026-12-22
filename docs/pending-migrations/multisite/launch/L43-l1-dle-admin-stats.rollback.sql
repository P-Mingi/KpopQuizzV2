-- L43-l1-dle-admin-stats.rollback.sql (the undo of L43)
--
-- What:   in ONE DO block, drops public.dle_admin_stats(date, date, text). Nothing else is touched; there is no data to undo.
-- Why:    the undo of L43-l1-dle-admin-stats.sql. The admin tab "Jeux du jour" then says "Statistiques indisponibles" and the rest of the site is unchanged.
-- Rows:   0 rows written; drops one function.
-- WHEN:   apply by the owner at any time.
-- Verify: select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'dle_admin_stats';   expect 0
-- Verify: select count(*) from pg_proc where oid = 'public.dle_day_at(timestamptz, text, text, date)'::regprocedure and prosrc like '%players_today%';   expect 1
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $o1l43r$
begin
  perform set_config('lock_timeout', '5s', true);

  drop function if exists public.dle_admin_stats(date, date, text);

  if to_regprocedure('public.dle_admin_stats(date, date, text)') is not null then raise exception 'L43 rollback: dle_admin_stats is still there'; end if;
  raise notice 'L43 rollback: dle_admin_stats is gone';
end $o1l43r$;
