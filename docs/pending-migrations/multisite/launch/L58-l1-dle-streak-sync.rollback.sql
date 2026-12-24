-- L58-l1-dle-streak-sync.rollback.sql (the undo of L58)
--
-- What:   in ONE DO block, drops public.dle_my_days(text) and public.dle_claim_device(text). Nothing else is touched.
-- Why:    the undo of L58-l1-dle-streak-sync.sql. The daily games pages then fall back to the streak of the device, with no visible error.
-- Rows:   0 rows written. A guest play already given to an account by dle_claim_device stays the account's play (as a play given by dle_find_play of 019).
-- WHEN:   apply by the owner, never between 23:50 and 00:30 UTC (the file refuses to run then).
-- Verify: select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('dle_my_days', 'dle_claim_device');   expect 0
-- Verify: select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'dle\_%' and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'));   expect 4
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $o1l58r$
begin
  perform set_config('lock_timeout', '5s', true);
  if (now() at time zone 'utc')::time >= time '23:50' or (now() at time zone 'utc')::time < time '00:30' then
    raise exception 'L58 rollback: refused between 23:50 and 00:30 UTC, apply it later';
  end if;

  drop function if exists public.dle_my_days(text);
  drop function if exists public.dle_claim_device(text);

  if to_regprocedure('public.dle_my_days(text)') is not null or to_regprocedure('public.dle_claim_device(text)') is not null then
    raise exception 'L58 rollback: a function is still there';
  end if;
  perform pg_notify('pgrst', 'reload schema');
  raise notice 'L58 rollback: dle_my_days and dle_claim_device are gone';
end $o1l58r$;
