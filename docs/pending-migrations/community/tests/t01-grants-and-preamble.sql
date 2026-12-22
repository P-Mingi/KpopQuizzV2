-- t01-grants-and-preamble: SQL cases of plan 11.15 and 17.14 (grants and the preamble).
-- Runs on o1-dev only (scripts/o1/migrate-dev.sh); the same file runs on PGlite in apps/quiz/src/lib/community/sql/devtests.test.ts.
-- Everything happens inside begin ... rollback: no row stays. A failed assertion raises 'FAIL: <what>' and psql stops.
-- Needs: C01 to C06 applied. The fixture fans are made here (auth.users, profiles, world_memberships) and rolled back.
-- o1-transaction: single

begin;
create function pg_temp.err(q text) returns text language plpgsql as $f$
begin execute q; return null; exception when others then return sqlerrm; end $f$;
create function pg_temp.must(cond boolean, what text) returns void language plpgsql as $f$
begin if cond is not true then raise exception 'FAIL: %', what; end if; end $f$;
create function pg_temp.fan(p_name text, p_born date default '1995-06-01') returns uuid language plpgsql as $f$
declare v uuid := gen_random_uuid();
begin
  insert into auth.users (id, email, raw_user_meta_data) values (v, 'cmt-' || v || '@example.test', jsonb_build_object('preferred_username', 'cmt_' || p_name || '_' || substr(v::text, 1, 6)));
  insert into public.profiles (id, username) values (v, 'cmt_' || p_name || '_' || substr(v::text, 1, 6));
  update public.profiles set created_at = now() - interval '400 days' where id = v;
  insert into public.world_memberships (user_id, site_id) values (v, 'kpop') on conflict do nothing;
  return v;
end $f$;

do $t$
declare
  owner uuid; sa uuid; mo uuid; mo2 uuid; fan uuid; fan2 uuid; fan3 uuid; kid uuid; teamacc uuid;
  gid int; sp bigint; ch bigint; r jsonb; r2 jsonb; n int; e text; m1 bigint; m2 bigint; nonce uuid; e2 text;
begin
  perform set_config('lock_timeout', '5s', true);
  select user_id into owner from public.cm_staff where role = 'owner';
  if owner is null then owner := pg_temp.fan('owner'); insert into public.cm_staff (user_id, role) values (owner, 'owner'); end if;
  sa := pg_temp.fan('sa'); mo := pg_temp.fan('mo'); mo2 := pg_temp.fan('mo2'); fan := pg_temp.fan('fan'); fan2 := pg_temp.fan('fan2'); fan3 := pg_temp.fan('fan3'); kid := pg_temp.fan('kid');
  teamacc := pg_temp.fan('team'); insert into public.editorial_accounts (user_id, display_name, beat, active) values (teamacc, 'Team', 'test', true);
  insert into public.groups (name, slug, fandom_name, display_color, text_color, site_id) values ('Cm Test Group', 'cm-test-group', 'fans', '#7c3aed', '#ffffff', 'kpop') returning id into gid;
  perform public.cm_onboard(p_actor => x, p_birth_ym => '1995-06-01', p_rules_version => 1::smallint) from unnest(array[sa, mo, mo2, fan, fan2, fan3]) x;
  perform public.cm_onboard(p_actor => kid, p_birth_ym => (date_trunc('month', now()) - interval '13 years')::date, p_rules_version => 1::smallint);
  sp := (public.cm_space_create(p_actor => owner, p_site => 'kpop', p_kind => 'fandom', p_group_id => gid, p_slug => 'cm-test-space', p_name => 'Cm Test', p_access => 'open')->'space'->>'id')::bigint;
  perform public.cm_grant_role(p_actor => owner, p_space => sp, p_target => sa, p_role => 'space_admin');
  perform public.cm_grant_role(p_actor => owner, p_space => sp, p_target => mo, p_role => 'moderator');
  perform public.cm_grant_role(p_actor => owner, p_space => sp, p_target => mo2, p_role => 'moderator');
  -- CM-1b: a volunteer counts toward opening a space only with a verified two-step factor (synthetic rows, rolled back with the test).
  if to_regclass('auth.mfa_factors') is not null then
    insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
    select gen_random_uuid(), x, 'cm test', 'totp', 'verified', now(), now() from unnest(array[sa, mo, mo2]) x;
  end if;
  perform public.cm_space_set_status(p_actor => owner, p_space => sp, p_status => 'open', p_access => 'open');
  update public.cm_members set probation_until = null where space_id = sp and user_id = mo;
  perform public.cm_join(p_actor => x, p_space => sp) from unnest(array[fan, fan2, fan3]) x;
  select id into ch from public.cm_channels where space_id = sp and kind = 'chat';

  -- anon and authenticated cannot execute a write RPC; service_role can; the public reads are open
  perform pg_temp.must(not has_function_privilege('anon', 'public.cm_send(uuid,bigint,text,uuid,text,jsonb,jsonb,bigint,text,text,jsonb)', 'execute'), 'anon cannot cm_send');
  perform pg_temp.must(not has_function_privilege('authenticated', 'public.cm_send(uuid,bigint,text,uuid,text,jsonb,jsonb,bigint,text,text,jsonb)', 'execute'), 'authenticated cannot cm_send');
  perform pg_temp.must(has_function_privilege('service_role', 'public.cm_send(uuid,bigint,text,uuid,text,jsonb,jsonb,bigint,text,text,jsonb)', 'execute'), 'service_role can cm_send');
  perform pg_temp.must((select bool_and(not has_function_privilege('anon', p.oid, 'execute') and not has_function_privilege('authenticated', p.oid, 'execute'))
    from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cm_mod_apply', 'cm_erase_user', 'cm_notify', 'cm_audit_write', 'cm_filter_report', 'cm_pre', 'cm_raise')), 'internal functions are granted to nobody');
  perform pg_temp.must(has_function_privilege('anon', 'public.cm_request_board(text)', 'execute'), 'anon reads the request board');
  perform pg_temp.must(not has_function_privilege('anon', 'public.cm_history(bigint,bigint,bigint,integer)', 'execute'), 'anon cannot read a room');
  -- each Team account is refused by every write RPC that takes an actor (the preamble runs before anything reads an argument)
  for e in select p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'cm\_%' and has_function_privilege('service_role', p.oid, 'execute')
    and p.proargnames is not null and 'p_actor' = any (p.proargnames) and p.proname not in ('cm_report') order by 1 loop
    n := (select count(*) from pg_proc p where p.proname = e and p.pronamespace = 'public'::regnamespace);
    e2 := pg_temp.err(format('select public.%I(%s)', e, (select string_agg(format('%I => %s', a.nm, case when a.nm = 'p_actor' then quote_literal(teamacc) || '::uuid' else 'null' end), ', ')
      from (select unnest(p.proargnames[1:p.pronargs]) nm from pg_proc p where p.oid = (select min(p2.oid) from pg_proc p2 where p2.proname = e and p2.pronamespace = 'public'::regnamespace)) a)));
    perform pg_temp.must(e2 = 'cm:team_account', 'Team refused by ' || e || ': ' || coalesce(e2, 'no error'));
  end loop;
  perform pg_temp.must(pg_temp.err(format($q$select public.cm_report(p_actor => %L, p_site => 'kpop', p_target_type => 'member', p_target_id => %L, p_reason => 'spam')$q$, teamacc, fan)) = 'cm:team_account', 'Team refused by cm_report');
  perform pg_temp.must(pg_temp.err(format($q$select public.cm_join(p_actor => %L, p_space => %s)$q$, gen_random_uuid(), sp)) = 'cm:unauthorized', 'unknown actor');
  raise notice 'PASS t01-grants-and-preamble';
end $t$;
rollback;
