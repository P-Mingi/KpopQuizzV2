-- L43-seo2-idols-photo-url-clear.sql (owner, 2026-12-07, SEO-2A answers point 3, option A: apps/quiz/public/idols is deleted; SEO2 of run O1)
--
-- What:   in ONE DO block, sets public.idols.photo_url to null on every row whose photo_url names a file of the deleted folder apps/quiz/public/idols:
--         a site path /idols/... or /anime/idols/... (any case, relative or on any host), the same rule as isUnrecordedPhoto in
--         apps/quiz/src/lib/ux-v1/a0/unrecorded-photos.ts. Each such row is written first to public.o1_l43_idols_photo_url (the idol id and the
--         photo_url before), a backup table with RLS on, no policy and no grant to the browser roles (service role only), so the rollback restores
--         exactly those rows. No other column, table or row is touched. The number of rows is read when it runs, never written here.
-- Why:    the folder had no recorded source or licence (docs/o1/reports/SEO2/unverified-photos.md, owner rule: no idol photo without a verified
--         licence). SEO-2A deletes it, so these addresses answer 404 after the deploy. The Verse member pages, the Verse search and the Verse quests
--         draw idols.photo_url as it is: with null they draw the initials, never a broken picture.
-- Rows:   updates public.idols.photo_url on the matching rows (118 when the owner counted them on 2026-12-07); inserts as many rows into the new
--         backup table. A second run finds no matching row and changes nothing.
-- Effect: kpopquiz.org /verse member pages, /verse search and quests (admins only while VERSE_PUBLIC is off): initials in place of these photos.
--         No public page, sitemap or game changes. The rosters of the Name them all games and the quizzes that still name /idols/ files are not
--         touched here (docs/seo/OWNER-SEO-2.md lists them; the site draws their monogram or text already).
-- Needs:  124 (public.idols), the Supabase roles anon, authenticated and service_role.
-- WHEN:   apply by the owner after the SEO-2A PR is merged and deployed, never between 23:50 and 00:30 UTC. Run the first Verify line BEFORE this
--         file (it is the backup count to expect), the others after it.
-- Verify: select count(*) from public.idols where photo_url ~* '^\s*(([a-z][a-z0-9+.-]*:)?//[^/?#]+)?/?(\.{1,2}/)*(anime/)?idols/';   expect 118 before the run (owner, 2026-12-07; another figure means rows changed since, the file then clears and backs up that figure), 0 after it
-- Verify: select count(*) from public.o1_l43_idols_photo_url;   expect the figure of the first line read before the run (118 on 2026-12-07)
-- Verify: select count(*) from public.o1_l43_idols_photo_url b join public.idols i on i.id = b.idol_id where i.photo_url is not null;   expect 0
-- Verify: select relrowsecurity from pg_class where oid = 'public.o1_l43_idols_photo_url'::regclass;   expect t
-- Verify: select count(*) from pg_policies where schemaname = 'public' and tablename = 'o1_l43_idols_photo_url';   expect 0
-- Verify: select has_table_privilege('anon', 'public.o1_l43_idols_photo_url', 'select'), has_table_privilege('authenticated', 'public.o1_l43_idols_photo_url', 'select'), has_table_privilege('service_role', 'public.o1_l43_idols_photo_url', 'select');   expect f, f, t
-- Undo:   L43-seo2-idols-photo-url-clear.rollback.sql (puts back the photo_url of every backed-up row that is still null, then drops the backup
--         table once every row is restored)
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Creates no table but the backup. Idempotent: a second run changes nothing.

do $l43$
begin
  perform set_config('lock_timeout', '5s', true);

  declare
    v_pattern constant text := '^\s*(([a-z][a-z0-9+.-]*:)?//[^/?#]+)?/?(\.{1,2}/)*(anime/)?idols/';
    v_backed integer := 0;
    v_cleared integer := 0;
  begin
  -- Prerequisites.
  if to_regclass('public.idols') is null then raise exception 'L43: public.idols is missing (124)'; end if;
  if (select count(*) from pg_roles where rolname in ('anon', 'authenticated', 'service_role')) <> 3 then
    raise exception 'L43: the roles anon, authenticated and service_role are expected (Supabase)';
  end if;

  -- The backup the rollback reads. RLS on and no policy; never readable by the browser roles; the service role keeps its grant.
  if to_regclass('public.o1_l43_idols_photo_url') is null then
    create table public.o1_l43_idols_photo_url (
      idol_id integer primary key references public.idols(id) on delete cascade,
      old_photo_url text not null,
      cleared_at timestamptz not null default now()
    );
  end if;
  alter table public.o1_l43_idols_photo_url enable row level security;
  revoke all on table public.o1_l43_idols_photo_url from public, anon, authenticated;
  grant select, insert, update, delete on table public.o1_l43_idols_photo_url to service_role;

  -- Back up, then clear, the rows that still name a file of the deleted folder. A row backed up by an earlier run keeps its first value.
  insert into public.o1_l43_idols_photo_url (idol_id, old_photo_url)
  select i.id, i.photo_url
    from public.idols i
   where i.photo_url ~* v_pattern
  on conflict (idol_id) do nothing;
  get diagnostics v_backed = row_count;

  update public.idols i set photo_url = null
   where i.photo_url ~* v_pattern
     and exists (select 1 from public.o1_l43_idols_photo_url b where b.idol_id = i.id);
  get diagnostics v_cleared = row_count;

  if exists (select 1 from public.idols i where i.photo_url ~* v_pattern) then
    raise exception 'L43: a row still names a /idols/ file after the update (nothing is changed)';
  end if;
  raise notice 'L43: % photo_url cleared, % new backup row(s)', v_cleared, v_backed;
  end;
end $l43$;
