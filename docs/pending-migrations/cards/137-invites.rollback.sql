-- 137-invites.rollback.sql (KpopCards CARDS-UPGRADE-1, 2026-12-09; the undo of 137)
--
-- What:   in ONE DO block, drops the five invite functions, cards_invite_uses and cards_invites.
-- Why:    the lever back. REFUSED (exception, nothing changed) once a link was made or a player was invited (the message names the counts): the rows prove who was invited,
--         which rewards were paid, and the 10 reward cap. The friendships made through a link stay (they are rows of cards_friends).
-- Rows:   0 rows deleted when it runs (it refuses otherwise).
-- Verify: select count(*) from information_schema.tables where table_schema = 'public' and table_name in ('cards_invites', 'cards_invite_uses');   expect 0
-- Verify: select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_invite_get', 'cards_invite_set', 'cards_invite_peek', 'cards_invite_accept', 'cards_invite_settle');   expect 0
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $c137r$
declare
  v_links bigint := 0;
  v_uses bigint := 0;
begin
  perform set_config('lock_timeout', '5s', true);

  if to_regclass('public.cards_invites') is null and to_regclass('public.cards_invite_uses') is null and to_regprocedure('public.cards_invite_get(uuid)') is null then
    raise notice '137-invites.rollback: already rolled back, nothing changed';
    return;
  end if;
  if to_regclass('public.cards_invites') is not null then select count(*) into v_links from public.cards_invites; end if;
  if to_regclass('public.cards_invite_uses') is not null then select count(*) into v_uses from public.cards_invite_uses; end if;
  if v_links + v_uses > 0 then
    raise exception '137-invites.rollback: refused, % links were made and % players were invited, nothing changed', v_links, v_uses;
  end if;
  drop function if exists public.cards_invite_settle(uuid, timestamptz);
  drop function if exists public.cards_invite_accept(uuid, text, text, timestamptz);
  drop function if exists public.cards_invite_peek(text);
  drop function if exists public.cards_invite_set(uuid, text, text, timestamptz);
  drop function if exists public.cards_invite_get(uuid);
  drop table if exists public.cards_invite_uses;
  drop table if exists public.cards_invites;
  raise notice '137-invites.rollback: 137 is undone';
  notify pgrst, 'reload schema';
end $c137r$;
