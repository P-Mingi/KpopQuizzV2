-- tests/c07-erase.sql (o1-dev only, scripts/o1/migrate-dev.sh; never production): the deletion of a fixture fan leaves tombstones and nothing else.
-- Everything runs inside a transaction that is rolled back. A failed assertion raises.
begin;
do $t$
declare v_user uuid := gen_random_uuid(); v_other uuid := gen_random_uuid(); v_space bigint; v_chan bigint; v_msg bigint; r record; n integer;
begin
  select id into v_space from public.cm_spaces order by id limit 1;
  select id into v_chan from public.cm_channels where space_id = v_space and kind = 'chat' order by id limit 1;
  if v_space is null or v_chan is null then raise exception 'c07-erase: no space with a chat room (apply LC01 and open a space on the dev branch first)'; end if;
  insert into auth.users (id, email, raw_user_meta_data) values (v_user, 'c07-' || v_user || '@example.test', jsonb_build_object('preferred_username', 'c07_' || substr(v_user::text, 1, 8))), (v_other, 'c07-' || v_other || '@example.test', jsonb_build_object('preferred_username', 'c07_' || substr(v_other::text, 1, 8)));
  insert into public.profiles (id, username) values (v_user, 'c07_' || substr(v_user::text, 1, 8)), (v_other, 'c07_' || substr(v_other::text, 1, 8));
  insert into public.cm_members (space_id, user_id, role, status, joined_via) values (v_space, v_user, 'member', 'active', 'owner');
  update public.cm_channels set last_seq = last_seq + 1 where id = v_chan returning last_seq into n;
  insert into public.cm_messages (channel_id, space_id, site_id, seq, author_id, kind, body, status) select v_chan, v_space, site_id, n, v_user, 'text', 'to be wiped', 'visible' from public.cm_spaces where id = v_space returning id into v_msg;
  insert into public.cm_blocks (user_id, other_id, kind) values (v_user, v_other, 'block');
  delete from public.profiles where id = v_user;
  if not exists (select 1 from public.cm_messages where id = v_msg and status = 'deleted' and body is null and author_id is null) then raise exception 'c07-erase: the message is not a tombstone'; end if;
  for r in select c.table_name t, c.column_name c from information_schema.columns c join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name
            where c.table_schema = 'public' and c.table_name like 'cm\_%' and t.table_type = 'BASE TABLE' and c.data_type = 'uuid' and c.table_name <> 'cm_mod_actions' loop
    execute format('select count(*) from public.%I where %I = $1', r.t, r.c) into n using v_user;
    if n <> 0 then raise exception 'c07-erase: % rows of the deleted fan are left in %.%', n, r.t, r.c; end if;
  end loop;
  raise notice 'c07-erase: ok';
end $t$;
rollback;
