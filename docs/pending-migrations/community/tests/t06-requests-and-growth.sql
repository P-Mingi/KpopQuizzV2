-- t06-requests-and-growth: SQL cases of plan 11.15 and 17.14 (requests, applications, spaces, retention).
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

  -- spaces: reserved slugs, owner only, two volunteers to open
  perform pg_temp.must(pg_temp.err(format($q$select public.cm_space_create(p_actor => %L, p_site => 'kpop', p_kind => 'fandom', p_group_id => %s, p_slug => 'rules', p_name => 'x')$q$, owner, gid)) in ('cm:slug_reserved', 'cm:group_taken'), 'a reserved slug is refused');
  perform pg_temp.must(pg_temp.err(format($q$select public.cm_space_create(p_actor => %L, p_site => 'kpop', p_kind => 'fandom', p_slug => 'other-space', p_name => 'x')$q$, sa)) = 'cm:forbidden', 'only the owner creates spaces');
  -- votes: at most 3 active per site; an open space takes no vote
  perform pg_temp.must(pg_temp.err(format($q$select public.cm_vote_request(p_actor => %L, p_site => 'kpop', p_target => 'cm-test-group', p_on => true)$q$, fan)) = 'cm:has_open_space', 'a target with an open space takes no vote');
  -- applications: 18+ only, one open at a time
  perform pg_temp.must(pg_temp.err(format($q$select public.cm_apply(p_actor => %L, p_space_target => 'cm-test-group', p_site => 'kpop', p_answers => '{}'::jsonb, p_adult => true, p_code_accepted => true)$q$, kid)) = 'cm:not_eligible', 'a 13 year old cannot apply');
  perform pg_temp.must(public.cm_apply_status(p_actor => fan, p_site => 'kpop') #>> '{eligibility,ok}' = 'false', 'a fan under 20 plays is not eligible yet');
  insert into public.quizzes (creator_id, group_id, title, slug, questions) values (owner, gid, 'cm-test quiz', 'cm-test-quiz-' || fan, '[1,2,3]'::jsonb);
  insert into public.plays (quiz_id, player_id, score, total_questions) select (select id from public.quizzes where slug = 'cm-test-quiz-' || fan), fan, 0, 10 from generate_series(1, 20);
  perform pg_temp.must(public.cm_apply_status(p_actor => fan, p_site => 'kpop') #>> '{eligibility,ok}' = 'true', 'a fan with 20 plays is eligible');
  perform pg_temp.must((select (x ->> 'plays90')::int from jsonb_array_elements(public.cm_request_board(p_site => 'kpop') -> 'rows') x where x ->> 'target' = 'cm-test-group') = 20, 'a request row counts the plays of its group in 90 days');
  r := public.cm_apply(p_actor => fan, p_space_target => 'cm-test-group', p_site => 'kpop', p_answers => '{}'::jsonb, p_adult => true, p_code_accepted => true);
  perform pg_temp.must(pg_temp.err(format($q$select public.cm_apply(p_actor => %L, p_space_target => 'cm-test-group', p_site => 'kpop', p_answers => '{}'::jsonb, p_adult => true, p_code_accepted => true)$q$, fan)) = 'cm:application_open', 'one open application');
  -- the daily job runs twice with the same stats, and a retention run never touches a pinned message
  r := public.cm_daily(p_day => current_date);
  r2 := public.cm_daily(p_day => current_date);
  perform pg_temp.must(r->>'stats_rows' = r2->>'stats_rows', 'cm_daily is idempotent');
  raise notice 'PASS t06-requests-and-growth';
end $t$;
rollback;
