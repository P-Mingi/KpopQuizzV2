-- 134-convert-once.rollback.sql (KpopCards CARDS-UPGRADE-1, 2026-12-09; the undo of 134)
--
-- What:   in ONE DO block, drops cards_convert_preview, cards_convert and cards_convert_log and puts the audit kinds of 105 back (without 'convert').
-- Why:    the lever back. REFUSED (exception, nothing changed) once a conversion was made (the message names the count): the log row is the proof that a
--         player's copies were converted, and the audit rows of kind convert would break the kind check.
-- Rows:   0 rows deleted when it runs (it refuses otherwise).
-- Verify: select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'cards_convert_log';   expect 0
-- Verify: select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_convert_preview', 'cards_convert');   expect 0
-- Verify: select pg_get_constraintdef(oid) like '%convert%' from pg_constraint where conname = 'cards_audit_kind_check';   expect f
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $c134r$
declare
  v_rows bigint := 0;
begin
  perform set_config('lock_timeout', '5s', true);

  if to_regclass('public.cards_convert_log') is null and to_regprocedure('public.cards_convert(uuid, text, integer[], timestamptz, integer)') is null then
    raise notice '134-convert-once.rollback: already rolled back, nothing changed';
    return;
  end if;
  if to_regclass('public.cards_convert_log') is not null then select count(*) into v_rows from public.cards_convert_log; end if;
  if v_rows > 0 or exists (select 1 from public.cards_audit where kind = 'convert') then
    raise exception '134-convert-once.rollback: refused, % players converted their copies, nothing changed', v_rows;
  end if;
  drop function if exists public.cards_convert(uuid, text, integer[], timestamptz, integer);
  drop function if exists public.cards_convert_preview(uuid);
  drop table if exists public.cards_convert_log;
  alter table public.cards_audit drop constraint if exists cards_audit_kind_check;
  alter table public.cards_audit add constraint cards_audit_kind_check check (kind in ('open', 'claim', 'craft', 'recycle', 'ad', 'friend', 'demo'));
  raise notice '134-convert-once.rollback: 134 is undone';
  notify pgrst, 'reload schema';
end $c134r$;
