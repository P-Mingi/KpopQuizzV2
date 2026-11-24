-- hot-queries.sql: EXPLAIN (ANALYZE, BUFFERS) of the six hot queries of plan 11.16 (cm_send, cm_history, the board lists, cm_post_comments,
-- cm_queue, cm_request_board), each at the volume of a busy space (the numbers below), inside begin ... rollback.
-- Runs on o1-dev only, by ORCH in S3 (scripts/o1/migrate-dev.sh): the output is the plan to attach to the PR. Budget: every RPC p95 20 ms in
-- the database at today's size, cm_history 50 rows p95 250 ms (the plan's 11.16). Read "Execution Time" at the end of each plan.
-- The data is synthetic (fixture handles, no real person) and is rolled back. Needs: C01 to C06 applied.
-- Each query is shown twice: the function as the route calls it, and the statement that does the work, so an index problem is visible.
-- o1-transaction: single

begin;
create temp table cm_x (k text primary key, v text);
grant select on cm_x to authenticated;
-- the fixture: 1 space, 1 chat room with 20000 messages by 200 fans, 1 board with 2000 posts and 20 comments on the hot post, 300 reports, 400 requests
do $x$
declare
  owner uuid; mo uuid; gid int; sp bigint; ch bigint; bd bigint; hot bigint; u uuid[] := '{}'; v uuid;
begin
  perform set_config('lock_timeout', '5s', true);
  select user_id into owner from public.cm_staff where role = 'owner';
  if owner is null then
    owner := gen_random_uuid(); insert into auth.users (id) values (owner); insert into public.profiles (id, username) values (owner, 'cmx_owner');
    insert into public.cm_staff (user_id, role) values (owner, 'owner');
  end if;
  mo := gen_random_uuid(); insert into auth.users (id) values (mo); insert into public.profiles (id, username) values (mo, 'cmx_mo');
  insert into public.world_memberships (user_id, site_id) values (mo, 'kpop') on conflict do nothing;
  perform public.cm_onboard(p_actor => mo, p_birth_ym => '1990-01-01', p_rules_version => 1::smallint);
  insert into public.groups (name, slug, fandom_name, display_color, text_color, site_id) values ('Cm Explain Group', 'cm-explain-group', 'fans', '#7c3aed', '#ffffff', 'kpop') returning id into gid;
  sp := (public.cm_space_create(p_actor => owner, p_site => 'kpop', p_kind => 'fandom', p_group_id => gid, p_slug => 'cm-explain', p_name => 'Cm Explain', p_access => 'open')->'space'->>'id')::bigint;
  select id into ch from public.cm_channels where space_id = sp and kind = 'chat';
  select id into bd from public.cm_channels where space_id = sp and kind = 'board';
  perform public.cm_grant_role(p_actor => owner, p_space => sp, p_target => mo, p_role => 'moderator');
  update public.cm_spaces set status = 'open', opened_at = now() where id = sp;
  update public.cm_members set probation_until = null where space_id = sp and user_id = mo;
  for i in 1..200 loop
    v := gen_random_uuid(); u := u || v;
    insert into auth.users (id) values (v); insert into public.profiles (id, username, created_at) values (v, 'cmx_' || i, now() - interval '100 days');
  end loop;
  insert into public.cm_profiles (user_id, rules_version, rules_accepted_at, age_band, onboarded_at) select x, 1, now(), '18p', now() - interval '60 days' from unnest(u) x;
  insert into public.cm_members (space_id, user_id, status, joined_via, visible_messages) select sp, x, 'active', 'join', 50 from unnest(u) x;
  -- messages: seq 1..20000 written the way cm_send writes them
  insert into public.cm_messages (channel_id, space_id, site_id, seq, author_id, kind, body, status, created_at)
    select ch, sp, 'kpop', g, u[1 + (g % 200)], 'text', 'message ' || g, 'visible', now() - (20000 - g) * interval '20 seconds' from generate_series(1, 20000) g;
  update public.cm_channels set last_seq = 20000, last_message_at = now() where id = ch;
  insert into public.cm_posts (space_id, channel_id, site_id, author_id, title, slug, body, body_text, word_count, flair, status, heart_count, comment_count, hot_score, created_at, last_activity_at)
    select sp, bd, 'kpop', u[1 + (g % 200)], 'A post title number ' || g, 'a-post-' || g, '{"type":"doc","content":[]}'::jsonb, 'body ' || g, 20, 'Discussion', 'visible', g % 50, g % 20, (g % 100)::float8,
           now() - (2000 - g) * interval '30 minutes', now() - (2000 - g) * interval '30 minutes' from generate_series(1, 2000) g;
  select id into hot from public.cm_posts where space_id = sp order by id desc limit 1;
  insert into public.cm_comments (post_id, space_id, site_id, author_id, parent_id, depth, body, status, heart_count, created_at)
    select hot, sp, 'kpop', u[1 + (g % 200)], null, 0, 'comment ' || g, 'visible', g % 7, now() - (500 - g) * interval '1 minute' from generate_series(1, 500) g;
  insert into public.cm_reports (site_id, space_id, target_type, target_id, target_author, snapshot, reporter_id, reason, priority, status, source, created_at)
    select 'kpop', sp, 'message', (g * 7)::text, u[1 + (g % 200)], '{}'::jsonb, u[1 + ((g + 1) % 200)], 'insult', 1, 'open', 'fan', now() - g * interval '3 minutes' from generate_series(1, 300) g;
  insert into public.cm_space_requests (site_id, target, group_id, user_id, would_moderate) select 'kpop', 'cm-explain-group', gid, x, false from unnest(u) x;
  insert into cm_x values ('owner', owner::text), ('mo', mo::text), ('sp', sp::text), ('ch', ch::text), ('bd', bd::text), ('hot', hot::text), ('fan', u[1]::text), ('gid', gid::text);
end $x$;
analyze;

-- 1. cm_send: the serialising counter, the insert, and the rate window read (the function, then its three statements)
explain (analyze, buffers) select public.cm_send(p_actor => (select v::uuid from cm_x where k = 'mo'), p_channel => (select v::bigint from cm_x where k = 'ch'), p_kind => 'text', p_body => 'explain line', p_nonce => gen_random_uuid());
explain (analyze, buffers) update public.cm_channels set last_seq = last_seq + 1 where id = (select v::bigint from cm_x where k = 'ch') returning last_seq;
explain (analyze, buffers) select created_at from public.cm_messages where author_id = (select v::uuid from cm_x where k = 'fan') and created_at > now() - interval '1 hour' order by created_at desc;
explain (analyze, buffers) select 1 from public.cm_messages where author_id = (select v::uuid from cm_x where k = 'fan') and client_nonce = gen_random_uuid();

-- 2. cm_history: 50 rows by keyset on seq (the last page, and a page in the middle)
explain (analyze, buffers) select * from public.cm_messages where channel_id = (select v::bigint from cm_x where k = 'ch') and (status <> 'held') order by seq desc limit 50;
explain (analyze, buffers) select * from public.cm_messages where channel_id = (select v::bigint from cm_x where k = 'ch') and seq < 10000 and status <> 'held' order by seq desc limit 50;
select set_config('request.jwt.claim.sub', (select v from cm_x where k = 'fan'), true);
set local role authenticated;
explain (analyze, buffers) select public.cm_history(p_channel => (select v::bigint from cm_x where k = 'ch'));
reset role;

-- 3. the board lists: New, Hot, Top (week), with a flair filter
explain (analyze, buffers) select * from public.cm_posts where space_id = (select v::bigint from cm_x where k = 'sp') and status = 'visible' order by created_at desc, id desc limit 20;
explain (analyze, buffers) select * from public.cm_posts where space_id = (select v::bigint from cm_x where k = 'sp') and status = 'visible' order by hot_score desc, id desc limit 20;
explain (analyze, buffers) select * from public.cm_posts where space_id = (select v::bigint from cm_x where k = 'sp') and status = 'visible' and created_at > now() - interval '7 days' order by heart_count desc, id desc limit 20;
explain (analyze, buffers) select public.cm_board(p_space => (select v::bigint from cm_x where k = 'sp'), p_sort => 'hot');

-- 4. cm_post_comments: the top-level page of 50 with their children
explain (analyze, buffers) select * from public.cm_comments where post_id = (select v::bigint from cm_x where k = 'hot') and depth = 0 order by heart_count desc, created_at limit 50;
explain (analyze, buffers) select public.cm_post_comments(p_post => (select v::bigint from cm_x where k = 'hot'));

-- 5. cm_queue: open reports of a space by priority then age, and the function
explain (analyze, buffers) select * from public.cm_reports where space_id = (select v::bigint from cm_x where k = 'sp') and status = 'open' order by priority, created_at limit 50;
explain (analyze, buffers) select public.cm_queue(p_actor => (select v::uuid from cm_x where k = 'mo'), p_space => (select v::bigint from cm_x where k = 'sp'));

-- 6. cm_request_board: the votes of a site, and the function
explain (analyze, buffers) select target, count(*) from public.cm_space_requests where site_id = 'kpop' and withdrawn_at is null group by target;
explain (analyze, buffers) select public.cm_request_board(p_site => 'kpop');
rollback;
