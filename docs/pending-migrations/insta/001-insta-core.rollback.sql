-- 001-insta-core.rollback.sql (lot INSTA-1, lane A; the Instagram queue, undone)
--
-- What:   in ONE DO block, the six insta tables and the three functions are dropped. DESTROYS the queue, the log, the settings, the assets and
--         the ideas (Instagram keeps the published posts). Run 002-idol-birth-facts.rollback.sql separately (it does not depend on this file).
-- Bucket: not touched by SQL (Supabase refuses direct deletes on storage tables). In the dashboard: Storage, insta-media, select all files,
--         Delete, then the bucket menu, Delete bucket.
-- Verify: select count(*) from information_schema.tables where table_schema = 'public' and table_name like 'insta_%';   expect 0
-- Verify: select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname like 'insta_%';   expect 0
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $c001r$
begin
  perform set_config('lock_timeout', '5s', true);

  if to_regclass('public.insta_posts') is null and to_regclass('public.insta_log') is null and to_regclass('public.insta_settings') is null
     and to_regclass('public.insta_slots') is null and to_regclass('public.insta_assets') is null and to_regclass('public.insta_ideas') is null then
    raise notice '001-insta-core.rollback: already rolled back, nothing changed';
    return;
  end if;
  drop table if exists public.insta_log;
  drop table if exists public.insta_ideas cascade;
  drop table if exists public.insta_posts cascade;
  drop table if exists public.insta_assets cascade;
  drop table if exists public.insta_slots cascade;
  drop table if exists public.insta_settings;
  drop function if exists public.insta_claim_post(bigint, text, integer);
  drop function if exists public.insta_posts_final_guard();
  drop function if exists public.insta_touch_updated_at();
  notify pgrst, 'reload schema';
end $c001r$;
