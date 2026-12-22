-- AM01v-validate.sql (AUTOMOD-1, lane CMA): validates the category checks that AM01 added NOT VALID.
--
-- What:   runs `alter table ... validate constraint ...` for cm_filter_terms_category_check, cm_filter_hits_category_check, cm_reports_filter_category_check and
--         cm_filter_proposals_category_check, each one only when it exists and is not yet validated. Nothing else: no row, function or definition changes.
-- Why:    AM01 drops and re-adds each check NOT VALID, so the four tables are locked only for the short add. The check of the existing rows is this paste. VALIDATE takes
--         SHARE UPDATE EXCLUSIVE: reads and writes keep going during the scan. Run inside the transaction of AM01 it would keep the ACCESS EXCLUSIVE lock of the add for
--         the whole scan, which is why it is a separate paste (the same reason as C06v).
-- Rows:   none changed.
-- Needs:  AM01 applied (a database without the widened checks raises).
-- WHEN:   right after AM01, outside 23:50 to 00:30 UTC like the others (the block refuses to run then).
-- Verify: select count(*) from pg_constraint where connamespace = 'public'::regnamespace and conname in ('cm_filter_terms_category_check','cm_filter_hits_category_check','cm_reports_filter_category_check','cm_filter_proposals_category_check') and convalidated;   expect 4
-- Undo:   AM01v-validate.rollback.sql (changes nothing: a validated check accepts exactly the rows the NOT VALID one accepted)
-- o1-transaction: single, ONE DO block. Idempotent: a second run changes nothing.

do $am01v$
declare r record;
begin
  -- AM1-11: the daily jobs run 23:50 to 00:30 UTC; this block refuses to run in that window.
  if (now() at time zone 'UTC')::time >= time '23:50' or (now() at time zone 'UTC')::time < time '00:30' then
    raise exception 'AM01v: refused between 23:50 and 00:30 UTC (the daily jobs run then); paste it again after 00:30 UTC';
  end if;
  perform set_config('lock_timeout', '5s', true);
  for r in select * from (values
      ('cm_filter_terms', 'cm_filter_terms_category_check'), ('cm_filter_hits', 'cm_filter_hits_category_check'),
      ('cm_reports', 'cm_reports_filter_category_check'), ('cm_filter_proposals', 'cm_filter_proposals_category_check')
    ) as t(tbl, cname) loop
    if to_regclass('public.' || r.tbl) is null
       or not exists (select 1 from pg_constraint c where c.conname = r.cname and c.conrelid = ('public.' || r.tbl)::regclass and pg_get_constraintdef(c.oid) like '%''rumour''%') then
      raise exception 'AM01v: % of % is missing or not widened (apply AM01 first)', r.cname, r.tbl;
    end if;
    if exists (select 1 from pg_constraint c where c.conname = r.cname and c.conrelid = ('public.' || r.tbl)::regclass and not c.convalidated) then
      execute format('alter table public.%I validate constraint %I', r.tbl, r.cname);
    end if;
  end loop;
  if exists (select 1 from pg_constraint where connamespace = 'public'::regnamespace
               and conname in ('cm_filter_terms_category_check', 'cm_filter_hits_category_check', 'cm_reports_filter_category_check', 'cm_filter_proposals_category_check') and not convalidated) then
    raise exception 'AM01v self-check: a check is still not validated';
  end if;
end $am01v$;
