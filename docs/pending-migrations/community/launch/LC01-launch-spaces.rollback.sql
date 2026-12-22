-- LC01-launch-spaces.rollback.sql (COMMUNITY-1, lane A): undoes LC01-launch-spaces.sql.
--
-- Refused while one of the five launch spaces has a member, a message or a post. Otherwise deletes the five spaces (their rooms follow), their space_create audit rows
-- (the only delete the audit log allows: cm.purge is set for this transaction) and the owner row when LC01 wrote it. Idempotent.
-- Verify: select count(*) from public.cm_spaces where (site_id, slug) in (('kpop','lounge'),('kpop','bts'),('kpop','stray-kids'),('anime','lounge'),('hub','lounge'));   expect 0
-- Verify: select count(*) from public.cm_staff where note = 'LC01';   expect 0
-- o1-transaction: single, ONE DO block.

do $lc01r$
declare
  v_ids bigint[];
  n bigint;
begin
  perform set_config('lock_timeout', '5s', true);
  if to_regclass('public.cm_spaces') is null then return; end if;
  select coalesce(array_agg(id), '{}') into v_ids from public.cm_spaces
   where (site_id, slug) in (('kpop', 'lounge'), ('kpop', 'bts'), ('kpop', 'stray-kids'), ('anime', 'lounge'), ('hub', 'lounge'));
  select count(*) into n from public.cm_members where space_id = any (v_ids);
  if n > 0 then raise exception 'LC01 rollback refused: % member row(s) in the launch spaces', n; end if;
  if to_regclass('public.cm_messages') is not null then
    execute 'select count(*) from public.cm_messages where space_id = any ($1)' into n using v_ids;
    if n > 0 then raise exception 'LC01 rollback refused: % message(s) in the launch spaces', n; end if;
  end if;
  if to_regclass('public.cm_posts') is not null then
    execute 'select count(*) from public.cm_posts where space_id = any ($1)' into n using v_ids;
    if n > 0 then raise exception 'LC01 rollback refused: % post(s) in the launch spaces', n; end if;
  end if;
  perform set_config('cm.purge', 'on', true);
  delete from public.cm_mod_actions where action = 'space_create' and space_id = any (v_ids);
  perform set_config('cm.purge', 'off', true);
  delete from public.cm_spaces where id = any (v_ids);
  delete from public.cm_staff where note = 'LC01';
  if exists (select 1 from public.cm_spaces where id = any (v_ids)) then raise exception 'LC01 rollback: a launch space is left'; end if;
end $lc01r$;
