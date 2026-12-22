-- t03-chat: SQL cases of plan 11.15 and 17.14 (chat: seq, nonce, slow mode, sanctions, history, topic policy).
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

  -- seq strictly increasing, one nonce one row
  for n in 1..3 loop
    r := public.cm_send(p_actor => mo, p_channel => ch, p_kind => 'text', p_body => 'staff line ' || n, p_nonce => gen_random_uuid());
    if n > 1 then perform pg_temp.must((r->'message'->>'seq')::bigint = m1 + 1, 'seq increases by one'); end if;
    m1 := (r->'message'->>'seq')::bigint;
  end loop;
  nonce := gen_random_uuid();
  r := public.cm_send(p_actor => mo, p_channel => ch, p_kind => 'text', p_body => 'once', p_nonce => nonce);
  r2 := public.cm_send(p_actor => mo, p_channel => ch, p_kind => 'text', p_body => 'twice', p_nonce => nonce);
  perform pg_temp.must((r2->>'created')::boolean = false and r2->'message'->>'id' = r->'message'->>'id', 'the same nonce returns the stored row');
  -- slow mode answers retry_after; staff are exempt
  perform public.cm_channel_update(p_actor => sa, p_channel => ch, p_patch => '{"slow_mode_s": 30}'::jsonb);
  perform pg_temp.must(pg_temp.err(format($q$select public.cm_send(p_actor => %L, p_channel => %s, p_kind => 'text', p_body => 'a', p_nonce => %L)$q$, fan, ch, gen_random_uuid())) is null, 'first message passes');
  e := pg_temp.err(format($q$select public.cm_send(p_actor => %L, p_channel => %s, p_kind => 'text', p_body => 'b', p_nonce => %L)$q$, fan, ch, gen_random_uuid()));
  perform pg_temp.must(e = 'cm:slow_mode', 'slow mode refuses');
  perform pg_temp.must(pg_temp.err(format($q$select public.cm_send(p_actor => %L, p_channel => %s, p_kind => 'text', p_body => 'c', p_nonce => %L)$q$, mo, ch, gen_random_uuid())) is null, 'staff are exempt from slow mode');
  -- a non-member gets nothing from cm_history; a member gets rows
  perform set_config('request.jwt.claim.sub', kid::text, true);
  perform pg_temp.must(pg_temp.err(format('set local role authenticated; select public.cm_history(p_channel => %s)', ch)) = 'cm:not_member', 'a non-member gets nothing from cm_history');
  reset role;
  perform set_config('request.jwt.claim.sub', fan::text, true);
  set local role authenticated;
  r := public.cm_history(p_channel => ch);
  perform pg_temp.must(jsonb_array_length(r->'items') >= 4, 'a member reads the room');
  perform pg_temp.must(public.cm_topic_ok('cm:c:' || ch) and not public.cm_topic_ok('cm:c:' || ch || '9') and public.cm_topic_ok('cm:u:' || fan) and not public.cm_topic_ok('cm:u:' || mo) and not public.cm_topic_ok('live:ABCD'), 'cm_topic_ok cases');
  reset role;
  -- muted and banned are refused by cm_send
  perform public.cm_mod_act(p_actor => mo, p_space => sp, p_target_type => 'member', p_target_id => fan2::text, p_actions => '[{"action":"mute","duration_s":3600}]'::jsonb, p_rule => 'R5', p_reason => 'test');
  perform pg_temp.must(pg_temp.err(format($q$select public.cm_send(p_actor => %L, p_channel => %s, p_kind => 'text', p_body => 'x', p_nonce => %L)$q$, fan2, ch, gen_random_uuid())) = 'cm:muted', 'a muted member is refused');
  perform public.cm_mod_act(p_actor => sa, p_space => sp, p_target_type => 'member', p_target_id => fan3::text, p_actions => '[{"action":"ban","duration_s":604800}]'::jsonb, p_rule => 'R5', p_reason => 'test');
  perform pg_temp.must(pg_temp.err(format($q$select public.cm_send(p_actor => %L, p_channel => %s, p_kind => 'text', p_body => 'x', p_nonce => %L)$q$, fan3, ch, gen_random_uuid())) = 'cm:space_banned', 'a banned member is refused');
  -- a held message is the author's alone
  r := public.cm_send(p_actor => mo, p_channel => ch, p_kind => 'text', p_body => 'held line', p_nonce => gen_random_uuid(), p_hold => 'sasaeng');
  perform pg_temp.must((r->>'held')::boolean, 'held');
  perform set_config('request.jwt.claim.sub', fan::text, true);
  set local role authenticated;
  perform pg_temp.must(not exists (select 1 from jsonb_array_elements(public.cm_history(p_channel => ch)->'items') i where i->>'body' = 'held line'), 'a held message is invisible to others');
  reset role;
  raise notice 'PASS t03-chat';
end $t$;
rollback;
