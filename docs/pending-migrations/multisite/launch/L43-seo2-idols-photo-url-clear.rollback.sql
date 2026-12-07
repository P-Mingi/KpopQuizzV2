-- L43-seo2-idols-photo-url-clear.rollback.sql (undo of L43-seo2-idols-photo-url-clear.sql; SEO2 of run O1)
--
-- What:   in ONE DO block, puts back public.idols.photo_url from public.o1_l43_idols_photo_url on every backed-up row whose photo_url is still null
--         (a row given another photo since is left alone and named in a notice), removes the restored rows from the backup, and drops the backup
--         table once it is empty. A row left alone keeps its backup row, so nothing is lost. The files themselves are not restored: put back
--         apps/quiz/public/idols from git as well, or the restored paths answer 404.
-- WHEN:   apply by the owner, never between 23:50 and 00:30 UTC.
-- Verify: select to_regclass('public.o1_l43_idols_photo_url');   expect null (or the table, holding only the rows given another photo since L43)
-- Verify: select count(*) from public.idols where photo_url ~* '^\s*(([a-z][a-z0-9+.-]*:)?//[^/?#]+)?/?(\.{1,2}/)*(anime/)?idols/';   expect the figure L43 backed up, less the rows left alone
-- o1-transaction: single, ONE DO block. Creates no table but the backup. A second run changes nothing.

do $l43r$
begin
  perform set_config('lock_timeout', '5s', true);

  declare
    v_done integer := 0;
    v_left integer := 0;
  begin
  if to_regclass('public.o1_l43_idols_photo_url') is null then
    raise notice 'L43 rollback: nothing to undo (no backup table)';
    return;
  end if;

  update public.idols i set photo_url = b.old_photo_url
    from public.o1_l43_idols_photo_url b
   where i.id = b.idol_id and i.photo_url is null;
  get diagnostics v_done = row_count;

  delete from public.o1_l43_idols_photo_url b
   using public.idols i
   where i.id = b.idol_id and i.photo_url = b.old_photo_url;

  select count(*) into v_left from public.o1_l43_idols_photo_url;
  if v_left = 0 then
    drop table public.o1_l43_idols_photo_url;
    raise notice 'L43 rollback: % photo_url put back; backup table dropped', v_done;
  else
    raise notice 'L43 rollback: % photo_url put back; % row(s) left alone (given another photo since L43), kept in public.o1_l43_idols_photo_url', v_done, v_left;
  end if;
  end;
end $l43r$;
