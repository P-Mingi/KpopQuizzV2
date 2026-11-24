-- scratch-seed.sql: the cast and the rooms the community e2e (S3) needs on o1-scratch. SCRATCH ONLY: never production, never o1-dev.
-- Real paths: every write goes through a cm_* RPC (onboard, join, grant role, open, post, send, pin, vote, event, mod act).
-- Uses only the existing fixture accounts of o1-scratch (docs/o1/fixtures-scratch.json) and the fixture `mingi` (LC01 owner, tests/scratch-fixtures.sql).
-- Creates NO auth user. Idempotent: run it twice, the second run changes nothing. One DO block, no temp table.
-- o1-transaction: single
--
-- Cast (the creator fixtures oq_creator_* are Team accounts and never join a space, so only the five named fixtures and mingi are used):
--   mingi           owner (aal2 console)
--   o1_admin_reviewer  STAFF: moderator of stray-kids and the K-pop Lounge (aal2)
--   o1_anime_new       moderator of stray-kids and the Anime Lounge
--   o1_kpop_heavy      fan A (member of stray-kids and the K-pop Lounge); moderator of the series space and bts
--   o1_dual            fan B (the same), and moderator of the series space and bts
--   o1_kpop_only       NEW member (recently onboarded), the FAN of the notice and appeal (a hidden and warned message), and the fresh fan of the
--                      onboarding specs: scratch-reset-fresh.sql makes it "never onboarded", this file puts it back (idempotent)
do $seed$
declare
  u_owner uuid; u_a uuid; u_b uuid; u_new uuid; u_fan uuid;
  s1 uuid; y1 uuid;
  everyone uuid[]; u uuid; i int;
  v_stay bigint; v_bts bigint; v_kl bigint; v_al bigint; v_series bigint;
  v_gid int; v_gslug text; v_gname text;
  v_ch bigint; v_msg bigint; v_first bigint;
  v_doc jsonb; v_words text;
  v_target text;

begin
  -- 0. The fixtures must be there and this must be a scratch branch (the fixture mingi only exists there).
  select id into u_owner from public.profiles where username = 'mingi';
  if u_owner is null or not exists (select 1 from auth.users where id = u_owner and email like 'cm-fixture-mingi-%@example.test') then
    raise exception 'scratch-seed: the fixture mingi of tests/scratch-fixtures.sql is missing: this is not o1-scratch';
  end if;
  -- The fixture mingi was written as a bare row (id, email, metadata): GoTrue cannot sign it in without the audience, the role, the
  -- instance and a confirmed email. Completing that one existing row is not creating an auth user (rule 7).
  update auth.users set aud = 'authenticated', role = 'authenticated', instance_id = '00000000-0000-0000-0000-000000000000',
         email_confirmed_at = coalesce(email_confirmed_at, now()), raw_app_meta_data = coalesce(raw_app_meta_data, '{"provider":"email","providers":["email"]}'::jsonb),
         confirmation_token = coalesce(confirmation_token, ''), recovery_token = coalesce(recovery_token, ''), email_change_token_new = coalesce(email_change_token_new, ''),
         email_change = coalesce(email_change, ''), email_change_token_current = coalesce(email_change_token_current, ''), reauthentication_token = coalesce(reauthentication_token, ''),
         phone_change = coalesce(phone_change, ''), phone_change_token = coalesce(phone_change_token, ''),
         created_at = coalesce(created_at, now()), updated_at = coalesce(updated_at, now()), encrypted_password = coalesce(encrypted_password, '')
   where id = u_owner and (aud is null or role is null or instance_id is null or email_confirmed_at is null or confirmation_token is null or recovery_token is null
         or email_change_token_new is null or email_change is null or email_change_token_current is null or reauthentication_token is null or phone_change is null or phone_change_token is null or created_at is null or updated_at is null or encrypted_password is null);
  select id into u_a   from public.profiles where username = 'o1_kpop_heavy';
  select id into u_b   from public.profiles where username = 'o1_dual';
  select id into u_new from public.profiles where username = 'o1_kpop_only';
  select id into s1    from public.profiles where username = 'o1_admin_reviewer';
  select id into y1    from public.profiles where username = 'o1_anime_new';
  u_fan := u_new;
  if u_a is null or u_b is null or u_new is null or s1 is null or y1 is null then
    raise exception 'scratch-seed: a fixture account is missing (fixtures.sh has not run?)';
  end if;
  everyone := array[u_a, u_b, u_new, s1, y1];
  if exists (select 1 from public.editorial_accounts e where e.user_id = any (everyone)) then
    raise exception 'scratch-seed: a Team account is in the cast';
  end if;

  -- 1. Stamps on both sites (the join needs the site stamp), then onboarding: adult band, rules accepted (RPC cm_onboard).
  insert into public.world_memberships (user_id, site_id)
    select x, s from unnest(everyone) as x, unnest(array['kpop', 'anime']) as s on conflict do nothing;
  for i in 1 .. array_length(everyone, 1) loop
    u := everyone[i];
    if not exists (select 1 from public.cm_profiles where user_id = u and onboarded_at is not null) then
      perform public.cm_onboard(u, (date '1990-01-01' + i * interval '1 month')::date, 1::smallint, true, false);
    end if;
  end loop;
  -- Everyone but the NEW fixture was onboarded more than 72 hours ago, so their tier is member (a GIF needs a tier above new).
  update public.cm_profiles set onboarded_at = now() - interval '10 days'
   where user_id = any (everyone) and user_id <> u_new and onboarded_at > now() - interval '9 days';

  -- 2. The spaces: LC01 made them (planned). One anime series space is added on the first anime group that has none.
  select id into v_stay from public.cm_spaces where site_id = 'kpop' and slug = 'stray-kids';
  select id into v_bts  from public.cm_spaces where site_id = 'kpop' and slug = 'bts';
  select id into v_kl   from public.cm_spaces where site_id = 'kpop' and slug = 'lounge';
  select id into v_al   from public.cm_spaces where site_id = 'anime' and slug = 'lounge';
  if v_stay is null or v_bts is null or v_kl is null or v_al is null then raise exception 'scratch-seed: LC01 has not made the launch spaces'; end if;
  select s.id into v_series from public.cm_spaces s where s.site_id = 'anime' and s.kind = 'fandom' order by s.id limit 1;
  if v_series is null then
    select g.id, g.slug, g.name into v_gid, v_gslug, v_gname from public.groups g
     where g.site_id = 'anime' and g.slug ~ '^[a-z0-9-]{2,60}$' and not exists (select 1 from public.cm_spaces x where x.group_id = g.id) order by g.id limit 1;
    if v_gid is null then raise exception 'scratch-seed: no anime group for the series space'; end if;
    perform public.cm_space_create(u_owner, 'anime', 'fandom', v_gslug, v_gname, v_gid, null, 'Every episode, spoilers tagged.', 'Welcome. Tag your spoilers and be kind.', null, null, 'open');
    select id into v_series from public.cm_spaces where site_id = 'anime' and slug = v_gslug;
  end if;

  -- 3. Volunteers (the unlock rule needs them before a space opens): the owner appoints without a join. A volunteer holds two spaces at most.
  perform public.cm_grant_role(u_owner, p.sp, p.who, 'moderator')
    from (values (v_stay, s1), (v_stay, y1), (v_kl, s1), (v_al, y1), (v_series, u_a), (v_series, u_b), (v_bts, u_a), (v_bts, u_b)) as p(sp, who)
   where not exists (select 1 from public.cm_members m where m.space_id = p.sp and m.user_id = p.who and m.role <> 'member' and m.status = 'active');

  -- The probation of 30 days is over for the fixtures (a moderator on probation cannot pin or block a GIF, and the e2e needs both).
  update public.cm_members set probation_until = now() - interval '1 day' where user_id = any (everyone) and role = 'moderator' and probation_until > now();

  -- 4. Open the five spaces (access open: the fans join without a code).
  perform public.cm_space_set_status(u_owner, s.id, 'open', 'open') from public.cm_spaces s where s.id in (v_stay, v_bts, v_kl, v_al, v_series) and s.status = 'planned';
  perform public.cm_space_set_status(u_owner, s.id, 'open', 'open') from public.cm_spaces s where s.id in (v_stay, v_kl, v_al, v_series) and s.status = 'open' and s.access <> 'open';

  -- 5. Joins (RPC cm_join): the fans join stray-kids and the K-pop Lounge; the dual fan is on both sites.
  perform public.cm_join(p.who, p.sp) from (values (u_a, v_stay), (u_b, v_stay), (u_new, v_stay), (u_a, v_kl), (u_b, v_kl), (u_new, v_kl), (u_b, v_al), (u_new, v_al), (s1, v_series), (y1, v_series), (s1, v_al)) as p(who, sp)
   where not exists (select 1 from public.cm_members m where m.space_id = p.sp and m.user_id = p.who and m.status = 'active') and (select status from public.cm_spaces where id = p.sp) = 'open';

  -- The fixtures are past the new-member window (72 hours and five visible messages): set before they write, the counter is theirs to keep.
  update public.cm_members set visible_messages = greatest(visible_messages, 6) where user_id = any (everyone) and user_id <> u_new;

  -- 6. Messages in #general of stray-kids (RPC cm_send), a pin, and a decision with a notice (hide and warn, RPC cm_mod_act).
  select id into v_ch from public.cm_channels where space_id = v_stay and kind = 'chat' order by sort, id limit 1;
  if (select count(*) from public.cm_messages where channel_id = v_ch) = 0 then
    perform public.cm_send(s1, v_ch, 'text', gen_random_uuid(), 'Welcome to STAY space. Read the rules, then say hi.');
    select id into v_first from public.cm_messages where channel_id = v_ch order by seq limit 1;
    perform public.cm_send(u_a, v_ch, 'text', gen_random_uuid(), 'Just got 9/10 on the Stray Kids title tracks quiz. The 2019 one got me.');
    perform public.cm_send(u_b, v_ch, 'text', gen_random_uuid(), 'Hard mode next, who is in?');
    perform public.cm_send(u_a, v_ch, 'text', gen_random_uuid(), 'Hint for question 7: ||it is the MIROH era||');
    perform public.cm_send(u_b, v_ch, 'text', gen_random_uuid(), 'Quiz night is coming, bring your best era.');
  end if;
  select id into v_first from public.cm_messages where channel_id = v_ch order by seq limit 1;
  if v_first is not null and not exists (select 1 from public.cm_pins where channel_id = v_ch) then perform public.cm_pin(s1, v_first, true); end if;
  -- A notice with no appeal yet for the FAN (an appeal is single use: a second pass needs a new decision).
  if not exists (select 1 from public.cm_mod_actions a where a.target_user = u_fan and a.action = 'warn'
                  and not exists (select 1 from public.cm_appeals p where p.bundle_id = a.bundle_id)) then
    -- a line the fan already wrote and nobody actioned; only when there is none is one sent (a new member may send 20 an hour)
    select id into v_msg from public.cm_messages where channel_id = v_ch and author_id = u_fan and status = 'visible' order by seq desc limit 1;
    if v_msg is null then
      perform public.cm_send(u_fan, v_ch, 'text', gen_random_uuid(), 'E2E seed: another heated line ' || to_char(now(), 'HH24MISS') || ' that a moderator hid.');
      select id into v_msg from public.cm_messages where channel_id = v_ch and author_id = u_fan and status = 'visible' order by seq desc limit 1;
    end if;
    perform public.cm_mod_act(s1, 'message', v_msg::text, '[{"action":"hide"},{"action":"warn"}]'::jsonb, v_stay, null, 'R5', 'E2E seed: this line was heated, please keep the room kind.');
  end if;
  -- the other rooms get one line each
  for v_ch, u in select c.id, x from (values (v_kl, s1), (v_al, y1), (v_series, u_a)) as t(s, x) join public.cm_channels c on c.space_id = t.s and c.kind = 'chat' loop
    if (select count(*) from public.cm_messages where channel_id = v_ch) = 0 then perform public.cm_send(u, v_ch, 'text', gen_random_uuid(), 'Welcome. Say hi and tell us what you are into this week.'); end if;
  end loop;

  -- 7. Posts (staff authors: a post of a new account is held). A spoiler post in the series space, a Blog of 150 words in stray-kids.
  select array_to_string(array(select 'word' || g from generate_series(1, 170) g), ' ') into v_words;
  v_doc := jsonb_build_object('type', 'doc', 'content', jsonb_build_array(jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(jsonb_build_object('type', 'text', 'text', v_words)))));
  if not exists (select 1 from public.cm_posts where space_id = v_stay) then
    perform public.cm_post_create(s1, v_stay, 'Meta', 'Welcome to STAY space', 'welcome-to-stay-space',
      jsonb_build_object('type', 'doc', 'content', jsonb_build_array(jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(jsonb_build_object('type', 'text', 'text', 'Read the rules, then say hi. Spoilers in tags, be kind to new fans.'))))),
      'Read the rules, then say hi. Spoilers in tags, be kind to new fans.');
    perform public.cm_post_create(y1, v_stay, 'Blog', 'Why ODDINARY is the turning point of the discography', 'why-oddinary-is-the-turning-point', v_doc, v_words);
    perform public.cm_post_create(y1, v_stay, 'Question', 'Which era should a new STAY start with?', 'which-era-should-a-new-stay-start-with',
      jsonb_build_object('type', 'doc', 'content', jsonb_build_array(jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(jsonb_build_object('type', 'text', 'text', 'Tell us your favourite era and why.'))))),
      'Tell us your favourite era and why.');
  end if;
  if not exists (select 1 from public.cm_posts where space_id = v_series) then
    perform public.cm_post_create(u_a, v_series, 'Theory', 'What the last episode changes for the finale', 'what-the-last-episode-changes',
      jsonb_build_object('type', 'doc', 'content', jsonb_build_array(jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(jsonb_build_object('type', 'text', 'text', 'The reveal near the end changes how the whole arc reads. Spoilers inside.'))))),
      'The reveal near the end changes how the whole arc reads. Spoilers inside.', null, null, 3::smallint);
  end if;
  if not exists (select 1 from public.cm_posts where space_id = v_kl) then
    perform public.cm_post_create(s1, v_kl, 'Discussion', 'What are you listening to this week?', 'what-are-you-listening-to-this-week',
      jsonb_build_object('type', 'doc', 'content', jsonb_build_array(jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(jsonb_build_object('type', 'text', 'text', 'Share one song and one line about why.'))))),
      'Share one song and one line about why.');
  end if;
  if not exists (select 1 from public.cm_posts where space_id = v_bts) and (select status from public.cm_spaces where id = v_bts) = 'open' then
    perform public.cm_post_create(u_a, v_bts, 'Discussion', 'Your first ARMY memory', 'your-first-army-memory',
      jsonb_build_object('type', 'doc', 'content', jsonb_build_array(jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(jsonb_build_object('type', 'text', 'text', 'Tell us how it started for you.'))))),
      'Tell us how it started for you.');
  end if;

  -- 8. An event, the resting space (bts) and a request row for it.
  if not exists (select 1 from public.cm_events where space_id = v_stay) then
    perform public.cm_event_upsert(s1, v_stay, 'quiz_night', 'Quiz night in STAY space', now() + interval '2 days', now() + interval '2 days 1 hour');
  end if;
  perform public.cm_space_set_status(u_owner, v_bts, 'resting') where (select status from public.cm_spaces where id = v_bts) = 'open';
  -- A request row: the resting space asks to be reopened (scratch has no kpop group without a space).
  v_target := 'bts';
  if not exists (select 1 from public.cm_space_requests where user_id = u_a and site_id = 'kpop' and withdrawn_at is null) then
    begin
      perform public.cm_vote_request(u_a, 'kpop', v_target, true, false);
    exception when others then raise notice 'scratch-seed: request vote skipped (%)', sqlerrm;
    end;
  end if;

  -- 9. Work for the staff queue: one held line (a sasaeng phrase, held for staff) and one P0 report from a single fan (two reporters would hide it).
  select id into v_ch from public.cm_channels where space_id = v_stay and kind = 'chat' order by sort, id limit 1;
  if not exists (select 1 from public.cm_reports where space_id = v_stay) then
    perform public.cm_send(u_a, v_ch, 'text', gen_random_uuid(), 'Stray Kids airport arrival this evening, who is going?', null, null, null, 'sasaeng');
    select id into v_msg from public.cm_messages where channel_id = v_ch and author_id = u_b and status = 'visible' order by seq limit 1;
    if v_msg is not null then perform public.cm_report(u_a, 'kpop', 'message', v_msg::text, 'sasaeng', v_stay, 'E2E seed: this line asks where they are.'); end if;
  end if;
end
$seed$;
