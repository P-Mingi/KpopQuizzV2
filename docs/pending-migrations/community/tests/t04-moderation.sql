-- t04-moderation: SQL cases of plan 11.15 and 17.14 (moderation: roles, reports, auto-hide, bundles, appeals).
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

  update public.cm_profiles set onboarded_at = now() - interval '10 days' where user_id = fan;
  update public.cm_members set visible_messages = 5 where space_id = sp and user_id = fan;
  r := public.cm_send(p_actor => fan, p_channel => ch, p_kind => 'text', p_body => 'reported line', p_nonce => gen_random_uuid());
  m1 := (r->'message'->>'id')::bigint;
  -- probation cannot ban; a moderator cannot sanction a moderator
  update public.cm_members set probation_until = now() + interval '10 days' where space_id = sp and user_id = mo2;
  perform pg_temp.must(pg_temp.err(format($q$select public.cm_mod_act(p_actor => %L, p_space => %s, p_target_type => 'member', p_target_id => %L, p_actions => '[{"action":"ban","duration_s":604800}]'::jsonb, p_rule => 'R5', p_reason => 'x')$q$, mo2, sp, fan)) = 'cm:forbidden', 'probation cannot ban');
  perform pg_temp.must(pg_temp.err(format($q$select public.cm_mod_act(p_actor => %L, p_space => %s, p_target_type => 'member', p_target_id => %L, p_actions => '[{"action":"warn"}]'::jsonb, p_rule => 'R5', p_reason => 'x')$q$, mo, sp, mo2)) = 'cm:target_protected', 'a moderator cannot sanction a moderator');
  perform pg_temp.must(pg_temp.err(format($q$select public.cm_mod_act(p_actor => %L, p_space => %s, p_target_type => 'member', p_target_id => %L, p_actions => '[{"action":"warn"}]'::jsonb, p_rule => 'R5', p_reason => 'x')$q$, fan2, sp, fan)) = 'cm:forbidden', 'a member cannot moderate');
  -- one report per reporter, and the auto-hide at 3 reporters
  perform public.cm_report(p_actor => fan2, p_site => 'kpop', p_target_type => 'message', p_target_id => m1::text, p_reason => 'insult');
  perform pg_temp.must(pg_temp.err(format($q$select public.cm_report(p_actor => %L, p_site => 'kpop', p_target_type => 'message', p_target_id => %L, p_reason => 'spam')$q$, fan2, m1)) = 'cm:already_reported', 'one report per reporter');
  perform public.cm_report(p_actor => mo2, p_site => 'kpop', p_target_type => 'message', p_target_id => m1::text, p_reason => 'insult');
  perform pg_temp.must((select status from public.cm_messages where id = m1) = 'visible', 'two reports do not hide');
  r := public.cm_report(p_actor => fan3, p_site => 'kpop', p_target_type => 'message', p_target_id => m1::text, p_reason => 'insult');
  perform pg_temp.must((r->>'hidden')::boolean and (select status from public.cm_messages where id = m1) = 'hidden', 'three reporters hide');
  -- sasaeng: a trusted reporter is enough
  update public.cm_profiles set onboarded_at = now() - interval '10 days' where user_id = fan2;
  update public.cm_members set trusted_at = now(), visible_messages = 5 where space_id = sp and user_id = fan2;
  r := public.cm_send(p_actor => mo, p_channel => ch, p_kind => 'text', p_body => 'where is he staying', p_nonce => gen_random_uuid());
  m2 := (r->'message'->>'id')::bigint;
  r := public.cm_report(p_actor => fan2, p_site => 'kpop', p_target_type => 'message', p_target_id => m2::text, p_reason => 'sasaeng');
  perform pg_temp.must((r->>'hidden')::boolean, 'one trusted reporter hides a sasaeng report');
  -- a grouped decision is one bundle, one notice; the appeal goes to someone who did not decide
  r := public.cm_send(p_actor => fan, p_channel => ch, p_kind => 'text', p_body => 'second line', p_nonce => gen_random_uuid());
  n := (select count(*) from public.creator_notifications where user_id = fan and type = 'cm_mod');
  r := public.cm_mod_act(p_actor => mo, p_space => sp, p_target_type => 'message', p_target_id => r->'message'->>'id', p_actions => '[{"action":"hide"},{"action":"mute","duration_s":86400}]'::jsonb, p_rule => 'R2', p_reason => 'test');
  perform pg_temp.must(jsonb_array_length(r->'action_ids') = 2 and (select count(distinct bundle_id) from public.cm_mod_actions where id in (select jsonb_array_elements_text(r->'action_ids')::bigint)) = 1, 'two rows, one bundle');
  perform pg_temp.must((select count(*) from public.creator_notifications where user_id = fan and type = 'cm_mod') = n + 1, 'one notice notification');
  r2 := public.cm_appeal(p_actor => fan, p_bundle => (r->>'bundle_id')::bigint, p_body => 'please look again');
  perform pg_temp.must((r2->>'assigned_to')::uuid <> mo and (r2->>'assigned_to')::uuid <> mo2, 'the appeal never goes to the decider or to probation');
  perform pg_temp.must(pg_temp.err(format($q$select public.cm_appeal(p_actor => %L, p_bundle => %s, p_body => 'again')$q$, fan, r->>'bundle_id')) = 'cm:appeal_exists', 'one appeal per bundle');
  r2 := public.cm_appeal_decide(p_actor => (r2->>'assigned_to')::uuid, p_appeal => (r2->>'appeal_id')::bigint, p_outcome => 'reversed', p_note => 'reversed in test');
  perform pg_temp.must((r2->>'status') = 'reversed' and not exists (select 1 from public.cm_sanctions where user_id = fan and kind = 'mute' and lifted_at is null), 'a reversal lifts the mute');
  -- the bell shows words, never the type code (fidelity review item 3)
  perform pg_temp.must(not exists (select 1 from public.creator_notifications where type like 'cm\_%' and title = type), 'no community notification carries its type as its title');
  perform pg_temp.must(exists (select 1 from public.creator_notifications where type = 'cm_mod' and title = 'A moderator removed your message. See why.'), 'a decision notifies with the plan 8.9 words');
  raise notice 'PASS t04-moderation';
end $t$;
rollback;
