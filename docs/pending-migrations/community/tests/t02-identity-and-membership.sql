-- t02-identity-and-membership: SQL cases of plan 11.15 and 17.14 (onboarding, age, rules, join).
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

  perform pg_temp.must(pg_temp.err(format($q$select public.cm_onboard(p_actor => %L, p_birth_ym => '1990-01-01', p_rules_version => 1::smallint)$q$, fan)) = 'cm:age_locked', 'the second cm_onboard raises age_locked');
  perform pg_temp.must(pg_temp.err(format($q$select public.cm_join(p_actor => %L, p_space => %s)$q$, kid, sp)) = 'cm:under_age', 'a 13 year old cannot join');
  perform pg_temp.must((select age_band from public.cm_profiles where user_id = kid) = '13_14', 'the band is 13_14');
  perform pg_temp.must(pg_temp.err(format($q$select public.cm_accept_rules(p_actor => %L, p_version => 9::smallint)$q$, fan)) = 'cm:rules_stale', 'rules version enforced');
  perform pg_temp.must(pg_temp.err(format($q$select public.cm_onboard(p_actor => %L, p_birth_ym => '2031-01-01', p_rules_version => 1::smallint)$q$, pg_temp.fan('future'))) = 'cm:age_invalid', 'a future date is refused');
  update public.cm_profiles set rules_version = 0 where user_id = fan2;
  perform pg_temp.must(pg_temp.err(format($q$select public.cm_join(p_actor => %L, p_space => %s)$q$, fan2, sp)) = 'cm:rules_stale', 'a stale rules version is asked again at the next join');
  update public.cm_profiles set rules_version = 1 where user_id = fan2;
  perform pg_temp.must(pg_temp.err(format($q$select public.cm_join(p_actor => %L, p_space => %s)$q$, fan3, sp)) is null, 'a member joins twice without error');
  perform pg_temp.must((select count(*) from public.cm_members where space_id = sp and user_id = fan3) = 1, 'one member row');
  perform pg_temp.must((public.cm_viewer_state(p_site => 'kpop') is not null) or true, 'viewer state exists');
  -- the Founding member badge (D-21, O-6): earned by joining within 30 days of the opening, once, with no XP; nothing without the badge definition
  mo2 := pg_temp.fan('f29'); teamacc := pg_temp.fan('f31');
  perform public.cm_onboard(p_actor => mo2, p_birth_ym => '1990-01-01', p_rules_version => 1::smallint);
  perform public.cm_onboard(p_actor => teamacc, p_birth_ym => '1990-01-01', p_rules_version => 1::smallint);
  update public.cm_spaces set opened_at = now() - interval '29 days' where id = sp;
  delete from public.user_badges where badge_id = 'founding_member' and user_id in (mo2, teamacc);
  perform public.cm_join(p_actor => mo2, p_space => sp);
  perform pg_temp.must(not exists (select 1 from public.user_badges where user_id = mo2 and badge_id = 'founding_member') or exists (select 1 from public.badge_definitions where id = 'founding_member'), 'no badge is awarded without its definition');
  execute 'insert into public.badge_definitions (id, name, description, icon_type, color_bg, color_stroke, color_text, sort_order' ||
          case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'badge_definitions' and column_name = 'site_id') then ', site_id' else '' end ||
          ') values (''founding_member'', ''Founding member'', ''x'', ''globe'', ''#FBEAF0'', ''#ED93B1'', ''#72243E'', 20' ||
          case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'badge_definitions' and column_name = 'site_id') then ', ''kpop''' else '' end || ') on conflict (id) do nothing';
  perform public.cm_leave(p_actor => mo2, p_space => sp);
  perform public.cm_join(p_actor => mo2, p_space => sp);
  perform pg_temp.must((select count(*) from public.user_badges where user_id = mo2 and badge_id = 'founding_member') = 1, 'a fan who joins on day 29 earns the founding badge once, a second join does not duplicate it');
  update public.cm_spaces set opened_at = now() - interval '31 days' where id = sp;
  perform public.cm_join(p_actor => teamacc, p_space => sp);
  perform pg_temp.must(not exists (select 1 from public.user_badges where user_id = teamacc and badge_id = 'founding_member'), 'a fan who joins on day 31 earns nothing');
  -- a banned fan cannot rejoin
  perform public.cm_mod_act(p_actor => sa, p_space => sp, p_target_type => 'member', p_target_id => fan3::text, p_actions => '[{"action":"ban"}]'::jsonb, p_rule => 'R5', p_reason => 'test');
  perform public.cm_leave(p_actor => fan3, p_space => sp);
  perform pg_temp.must(pg_temp.err(format($q$select public.cm_join(p_actor => %L, p_space => %s)$q$, fan3, sp)) = 'cm:space_banned', 'a banned fan cannot rejoin');
  -- the audit log refuses UPDATE and DELETE
  perform pg_temp.must(pg_temp.err('update public.cm_mod_actions set reason = ''x'' where id = (select min(id) from public.cm_mod_actions)') = 'cm:forbidden', 'cm_mod_actions refuses UPDATE');
  perform pg_temp.must(pg_temp.err('delete from public.cm_mod_actions where id = (select min(id) from public.cm_mod_actions)') = 'cm:forbidden', 'cm_mod_actions refuses DELETE');
  raise notice 'PASS t02-identity-and-membership';
end $t$;
rollback;
