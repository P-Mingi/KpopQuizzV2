-- KQ-FIX-1 P10 rollback: removes the public.idols rows KQ-FIX-1-P10.sql added, and their public.entity_sources rows.
--
-- What:   a row of P10 (review_reason starting with "KQ-FIX-1-P10:") is removed only while it is as P10 left it (needs_review true, no
--         birth date) and no row of another table points at it (every foreign key to public.idols is checked, so a cascade can never
--         remove a card, a profile or a log). A row that changed or is referenced stays, with a notice.
-- Verify: select count(*) from public.idols where review_reason like 'KQ-FIX-1-P10:%';   expect 0, or the rows of the notice "kept"
-- Verify: select count(*) from public.entity_sources s where s.entity_type = 'idol' and s.fetched_at = timestamptz '2026-12-13 12:00:00+00' and s.field in ('wikidata_qid', 'active') and not exists (select 1 from public.idols i where i.id::text = s.entity_id);   expect 0
-- Refuses: between 23:50 and 00:30 UTC; when public.idols or public.entity_sources is missing; when a foreign key of several columns points at public.idols.
-- o1-transaction: single, ONE DO block. A second run removes nothing more.

do $kqp10r$
declare
  v_utc time := (now() at time zone 'utc')::time;
  r record;
  c record;
  v_ref boolean;
  v_removed integer := 0;
  v_kept integer := 0;
begin
  if v_utc >= time '23:50' or v_utc < time '00:30' then
    raise exception 'KQ-FIX-1-P10 rollback: refused between 23:50 and 00:30 UTC (the daily rollover)';
  end if;
  if to_regclass('public.idols') is null or to_regclass('public.entity_sources') is null then
    raise exception 'KQ-FIX-1-P10 rollback: public.idols or public.entity_sources is missing';
  end if;
  if exists (select 1 from pg_constraint where contype = 'f' and confrelid = 'public.idols'::regclass and array_length(conkey, 1) > 1) then
    raise exception 'KQ-FIX-1-P10 rollback: a foreign key of several columns points at public.idols; check it by hand first';
  end if;
  lock table public.idols in share row exclusive mode;

  for r in select i.id, i.name, i.needs_review, i.birth_date from public.idols i where i.review_reason like 'KQ-FIX-1-P10:%' order by i.id loop
    v_ref := false;
    for c in
      select con.conrelid::regclass as tbl, a.attname as col
      from pg_constraint con
      join pg_attribute a on a.attrelid = con.conrelid and a.attnum = con.conkey[1]
      where con.contype = 'f' and con.confrelid = 'public.idols'::regclass and array_length(con.conkey, 1) = 1
    loop
      execute format('select exists (select 1 from %s where %I = $1)', c.tbl, c.col) into v_ref using r.id;
      exit when v_ref;
    end loop;
    if v_ref or not r.needs_review or r.birth_date is not null then
      v_kept := v_kept + 1;
      raise notice 'KQ-FIX-1-P10 rollback: kept % (id %): referenced or changed since P10', r.name, r.id;
      continue;
    end if;
    delete from public.entity_sources
    where entity_type = 'idol' and entity_id = r.id::text and field in ('wikidata_qid', 'active') and source = 'wikidata'
      and fetched_at = timestamptz '2026-12-13 12:00:00+00';
    delete from public.idols where id = r.id;
    v_removed := v_removed + 1;
  end loop;
  raise notice 'KQ-FIX-1-P10 rollback: removed %, kept %', v_removed, v_kept;
end $kqp10r$;
