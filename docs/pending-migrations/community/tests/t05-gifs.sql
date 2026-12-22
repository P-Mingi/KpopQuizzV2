-- t05-gifs: SQL cases of plan 11.15 and 17.14 (GIFs: shape constraint, limits, blocks).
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

  perform public.cm_gif_media_upsert(p_rows => (select jsonb_agg(jsonb_build_object('provider', 'fixture', 'gif_id', g, 'title', 'Happy dance', 'tags', '[]'::jsonb, 'rating', 'g', 'w', 480, 'h', 270,
    'thumb_url', 'https://media.fixture.test/' || g || '/t.webp', 'thumb_loop_url', 'https://media.fixture.test/' || g || '/t.mp4', 'still_url', 'https://media.fixture.test/' || g || '/s.webp',
    'loop_url', 'https://media.fixture.test/' || g || '/l.mp4', 'webm_url', null, 'resolved_at', now())) from unnest(array['a1', 'a2', 'a3', 'a4']) g));
  -- the table refuses a URL key (the constraint, even through a direct insert)
  perform pg_temp.must(pg_temp.err(format($q$insert into public.cm_messages (channel_id, space_id, site_id, seq, author_id, kind, gif) values (%s, %s, 'kpop', 999999, %L, 'text', '{"p":"fixture","id":"a1","w":200,"h":200,"url":"https://x"}'::jsonb)$q$, ch, sp, mo)) like '%cm_messages_gif_shape%', 'a gif with a url violates cm_messages_gif_shape');
  -- a new member is locked, a mod room is no place for a GIF
  perform pg_temp.must(pg_temp.err(format($q$select public.cm_send(p_actor => %L, p_channel => %s, p_kind => 'text', p_nonce => %L, p_gif => '{"p":"fixture","id":"a1"}'::jsonb)$q$, fan, ch, gen_random_uuid())) = 'cm:gif_locked', 'a new member cannot post a GIF');
  r := public.cm_send(p_actor => mo, p_channel => ch, p_kind => 'text', p_nonce => gen_random_uuid(), p_gif => '{"p":"fixture","id":"a1","alt":"Happy dance"}'::jsonb);
  perform pg_temp.must(r->'message'->'gif' = '{"p":"fixture","id":"a1","w":480,"h":270,"alt":"Happy dance"}'::jsonb, 'w and h come from the media row');
  perform pg_temp.must(pg_temp.err(format($q$select public.cm_send(p_actor => %L, p_channel => %s, p_kind => 'text', p_nonce => %L, p_gif => '{"p":"fixture","id":"a1"}'::jsonb)$q$, mo, ch, gen_random_uuid())) = 'cm:duplicate', 'the same GIF twice in 60 s');
  perform pg_temp.must(pg_temp.err(format($q$select public.cm_send(p_actor => %L, p_channel => %s, p_kind => 'text', p_nonce => %L, p_gif => '{"p":"fixture","id":"nope"}'::jsonb)$q$, mo, ch, gen_random_uuid())) = 'cm:gif_invalid', 'an unknown GIF id');
  -- a post holds at most 3 GIF blocks
  perform pg_temp.must(pg_temp.err(format($q$select public.cm_post_create(p_actor => %L, p_space => %s, p_flair => 'Discussion', p_title => 'Four gifs in one post', p_slug => 'four-gifs', p_body => %L::jsonb, p_body_text => 'four')$q$, mo, sp,
    (select jsonb_build_object('type', 'doc', 'content', jsonb_build_array(jsonb_build_object('type', 'paragraph', 'content', '[]'::jsonb)) || (select jsonb_agg(jsonb_build_object('type', 'gif', 'attrs', jsonb_build_object('p', 'fixture', 'id', g, 'w', 480, 'h', 270))) from unnest(array['a1', 'a2', 'a3', 'a4']) g))))) = 'cm:gif_limit', 'a fourth GIF block raises cm:gif_limit');
  -- blocking a GIF everywhere: the tombstone and one notice per author; authenticated cannot execute the RPC
  perform pg_temp.must(not has_function_privilege('authenticated', 'public.cm_gif_block(uuid,text,text,text,text,bigint)', 'execute'), 'authenticated cannot cm_gif_block');
  -- one carrier of each kind: the message of mo above, a comment of mo2 (probation staff) and a post of sa
  r2 := public.cm_post_create(p_actor => sa, p_space => sp, p_flair => 'Discussion', p_title => 'One gif in this post', p_slug => 'one-gif', p_body_text => 'one',
    p_body => '{"type":"doc","content":[{"type":"paragraph","content":[]},{"type":"gif","attrs":{"p":"fixture","id":"a1","w":480,"h":270}}]}'::jsonb);
  perform public.cm_comment(p_actor => mo2, p_post => (r2->'post'->>'id')::bigint, p_gif => '{"p":"fixture","id":"a1"}'::jsonb);
  r := public.cm_gif_block(p_actor => mo, p_provider => 'fixture', p_gif_id => 'a1', p_rule => 'R4', p_reason => 'test');
  perform pg_temp.must((r->>'places')::int = 3 and (r->>'authors')::int = 3, 'cm_gif_block returns places = 3 for a message, a comment and a post');
  perform pg_temp.must((select count(*) from public.cm_posts p, jsonb_array_elements(p.body->'content') el where el->>'type' = 'gif' and el->'attrs'->>'id' = 'a1' and el->'attrs'->'removed' is null) = 0, 'the post block is a tombstone');
  perform pg_temp.must(not exists (select 1 from public.cm_messages where gif->>'id' = 'a1' and gif->'removed' is null) and not exists (select 1 from public.cm_messages where gif->>'id' = 'a1' and gif->'removed' is null), 'every carrier of the GIF is a tombstone');
  perform pg_temp.must(pg_temp.err(format($q$select public.cm_send(p_actor => %L, p_channel => %s, p_kind => 'text', p_nonce => %L, p_gif => '{"p":"fixture","id":"a1"}'::jsonb)$q$, mo, ch, gen_random_uuid())) = 'cm:gif_blocked', 'a blocked GIF is refused');
  raise notice 'PASS t05-gifs';
end $t$;
rollback;
