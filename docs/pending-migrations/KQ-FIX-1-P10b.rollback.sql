-- KQ-FIX-1 P10b rollback: sets the public.idols rows KQ-FIX-1-P10b.sql reactivated back to inactive, removes the rows it added and their
-- public.entity_sources rows, then drops public.kq_fix_1_p10b_reactivated.
--
-- Reactivated: exactly the ids recorded in public.kq_fix_1_p10b_reactivated are set back to inactive (update ... where id = ... and active), never
--         another row. A recorded row that is already inactive or detached is left, with a notice. The table is dropped at the end.
-- What:   a row of P10b (review_reason starting with "KQ-FIX-1-P10b:") is removed only while it is as P10b left it (needs_review true, no
--         birth date) and no row of another table points at it (every foreign key to public.idols is checked, so a cascade can never
--         remove a card, a profile or a log). A row that changed or is referenced stays, with a notice.
-- Verify: select to_regclass('public.kq_fix_1_p10b_reactivated');   expect null
-- Verify: select count(*) from public.idols where review_reason like 'KQ-FIX-1-P10b:%';   expect 0, or the rows of the notice "kept"
-- Verify: select count(*) from public.entity_sources s where s.entity_type = 'idol' and s.fetched_at = timestamptz '2026-12-13 12:00:00+00' and s.field in ('wikidata_qid', 'active') and not exists (select 1 from public.idols i where i.id::text = s.entity_id);   expect 0
-- Refuses: between 23:50 and 00:30 UTC; when public.idols or public.entity_sources is missing; when a foreign key of several columns points at public.idols.
-- o1-transaction: single, ONE DO block. A second run removes nothing more. A run after the table is gone only does the removal part.

do $kqp10br$
declare
  v_utc time := (now() at time zone 'utc')::time;
  r record;
  c record;
  v_ref boolean;
  v_removed integer := 0;
  v_kept integer := 0;
  v_back integer := 0;
  v_n integer;
begin
  perform set_config('lock_timeout', '5s', true);
  if v_utc >= time '23:50' or v_utc < time '00:30' then
    raise exception 'KQ-FIX-1-P10b rollback: refused between 23:50 and 00:30 UTC (the daily rollover)';
  end if;
  if to_regclass('public.idols') is null or to_regclass('public.entity_sources') is null then
    raise exception 'KQ-FIX-1-P10b rollback: public.idols or public.entity_sources is missing';
  end if;
  if exists (select 1 from pg_constraint where contype = 'f' and confrelid = 'public.idols'::regclass and array_length(conkey, 1) > 1) then
    raise exception 'KQ-FIX-1-P10b rollback: a foreign key of several columns points at public.idols; check it by hand first';
  end if;
  lock table public.idols in share row exclusive mode;

  if to_regclass('public.kq_fix_1_p10b_reactivated') is not null then
    for r in select idol_id, slug, name from public.kq_fix_1_p10b_reactivated order by idol_id loop
      update public.idols set active = false where id = r.idol_id and active and detached_at is null;
      get diagnostics v_n = row_count;
      if v_n = 1 then
        v_back := v_back + 1;
      else
        raise notice 'KQ-FIX-1-P10b rollback: idols id % (% %) was not active and attached, left as it is', r.idol_id, r.slug, r.name;
      end if;
    end loop;
    drop table public.kq_fix_1_p10b_reactivated;
  end if;

  for r in select i.id, i.name, i.needs_review, i.birth_date from public.idols i where i.review_reason like 'KQ-FIX-1-P10b:%' order by i.id loop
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
      raise notice 'KQ-FIX-1-P10b rollback: kept % (id %): referenced or changed since P10b', r.name, r.id;
      continue;
    end if;
    delete from public.entity_sources
    where entity_type = 'idol' and entity_id = r.id::text and field in ('wikidata_qid', 'active') and source = 'wikidata'
      and fetched_at = timestamptz '2026-12-13 12:00:00+00';
    delete from public.idols where id = r.id;
    v_removed := v_removed + 1;
  end loop;
  raise notice 'KQ-FIX-1-P10b rollback: set back to inactive %, removed %, kept %', v_back, v_removed, v_kept;
end $kqp10br$;
