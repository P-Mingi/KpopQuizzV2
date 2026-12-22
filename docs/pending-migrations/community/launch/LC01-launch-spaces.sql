-- LC01-launch-spaces.sql (COMMUNITY-1, lane A: the launch spaces and the owner row; run at S6, K-10)
--
-- What:   inserts the owner's cm_staff row (the profile with username 'mingi', refused when it is a Team account) and the five launch spaces through cm_space_create, all
--         status planned and access invite: the K-pop Lounge (kpopquiz.org, group general-kpop), BTS (ARMY) and Stray Kids (STAY) (kpopquiz.org, groups bts and stray-kids),
--         the Anime Lounge (OtakuQuiz, group anime-mix) and the Bunnyverse Lounge (bunnyverse.org, no group). Each space gets its board (Posts) and #general; the first
--         Lounge of each site gets the staff-only mod room: 3 mod rooms (kpop, anime, hub). Fandom colours come from the groups table.
-- Why:    plan 5.1 (launch set) and 11.12: nothing opens by itself. A fandom space opens only with 2 trained volunteers appointed by the owner in the console
--         (cm_grant_role, then cm_space_set_status), a Lounge with 1; the Bunnyverse Lounge stays planned behind the unlock rule. Moderators are never hard-coded here.
-- Rows:   1 cm_staff, 5 cm_spaces, 5 boards, 5 #general rooms, 3 mod rooms, 5 audit rows (space_create). No existing row is changed.
-- Needs:  C01 to C05 applied (the tables cm_messages, cm_posts, cm_reports, cm_space_requests exist and cm_space_create is defined); the groups general-kpop, bts,
--         stray-kids (site kpop) and anime-mix (site anime); the profile 'mingi' (not a Team account).
-- WHEN:   apply by the owner at S6 (K-10), never between 23:50 and 00:30 UTC.
-- Verify: select count(*) from public.cm_spaces where (site_id, slug) in (('kpop','lounge'),('kpop','bts'),('kpop','stray-kids'),('anime','lounge'),('hub','lounge'));   expect 5
-- Verify: select count(*) from public.cm_channels where kind = 'board';   expect 5 (more once the owner creates other spaces)
-- Verify: select count(*) from public.cm_channels where kind = 'chat' and slug = 'general';   expect 5
-- Verify: select count(*) from public.cm_channels where kind = 'mod';   expect 3
-- Verify: select count(*) from public.cm_staff where role = 'owner' and user_id = (select id from public.profiles where username = 'mingi');   expect 1
-- Verify: select count(*) from public.cm_spaces where status = 'planned' and access = 'invite';   expect 5
-- Undo:   LC01-launch-spaces.rollback.sql (refused while a launch space has a member, a message or a post)
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $lc01$
declare
  v_owner uuid;
  v_g record;
  v_n int;
begin
  perform set_config('lock_timeout', '5s', true);

  -- Preconditions.
  if to_regclass('public.cm_spaces') is null or to_regclass('public.cm_messages') is null or to_regclass('public.cm_posts') is null
     or to_regclass('public.cm_reports') is null or to_regclass('public.cm_space_requests') is null then
    raise exception 'LC01: C01 to C05 must be applied first';
  end if;
  if to_regprocedure('public.cm_space_create(uuid,text,text,text,text,integer,text,text,text,text,text,text)') is null then
    raise exception 'LC01: cm_space_create is missing (C01)';
  end if;
  for v_g in select * from (values ('general-kpop', 'kpop'), ('bts', 'kpop'), ('stray-kids', 'kpop'), ('anime-mix', 'anime')) as g(slug, site) loop
    if not exists (select 1 from public.groups where slug = v_g.slug and site_id = v_g.site) then
      raise exception 'LC01: the group % of site % is missing', v_g.slug, v_g.site;
    end if;
  end loop;
  select id into v_owner from public.profiles where username = 'mingi';
  if v_owner is null then raise exception 'LC01: the profile mingi is missing'; end if;
  if public.is_editorial(v_owner) then raise exception 'LC01: mingi is a Team account and cannot be the owner'; end if;
  if exists (select 1 from public.cm_staff where role = 'owner' and user_id <> v_owner) then
    raise exception 'LC01: another owner row exists';
  end if;

  -- The owner row.
  insert into public.cm_staff (user_id, role, granted_by, note) values (v_owner, 'owner', null, 'LC01')
  on conflict (user_id) do nothing;

  -- The five spaces, in this order (the first Lounge of a site gets the mod room).
  if not exists (select 1 from public.cm_spaces where site_id = 'kpop' and slug = 'lounge') then
    perform public.cm_space_create(p_actor => v_owner, p_site => 'kpop', p_kind => 'lounge', p_slug => 'lounge', p_name => 'K-pop Lounge',
      p_group_id => (select id from public.groups where slug = 'general-kpop'), p_tagline => 'Every K-pop fan, one room', p_access => 'invite');
  end if;
  if not exists (select 1 from public.cm_spaces where site_id = 'kpop' and slug = 'bts') then
    perform public.cm_space_create(p_actor => v_owner, p_site => 'kpop', p_kind => 'fandom', p_slug => 'bts', p_name => 'BTS', p_fandom_name => 'ARMY space',
      p_group_id => (select id from public.groups where slug = 'bts'), p_color => (select display_color from public.groups where slug = 'bts'),
      p_text_color => (select text_color from public.groups where slug = 'bts'), p_access => 'invite');
  end if;
  if not exists (select 1 from public.cm_spaces where site_id = 'kpop' and slug = 'stray-kids') then
    perform public.cm_space_create(p_actor => v_owner, p_site => 'kpop', p_kind => 'fandom', p_slug => 'stray-kids', p_name => 'Stray Kids', p_fandom_name => 'STAY space',
      p_group_id => (select id from public.groups where slug = 'stray-kids'), p_tagline => 'Stages, eras and quizzes. Every STAY is welcome.',
      p_color => (select display_color from public.groups where slug = 'stray-kids'), p_text_color => (select text_color from public.groups where slug = 'stray-kids'), p_access => 'invite');
  end if;
  if not exists (select 1 from public.cm_spaces where site_id = 'anime' and slug = 'lounge') then
    perform public.cm_space_create(p_actor => v_owner, p_site => 'anime', p_kind => 'lounge', p_slug => 'lounge', p_name => 'Anime Lounge',
      p_group_id => (select id from public.groups where slug = 'anime-mix'), p_tagline => 'Every anime fan, one room', p_access => 'invite');
  end if;
  if not exists (select 1 from public.cm_spaces where site_id = 'hub' and slug = 'lounge') then
    perform public.cm_space_create(p_actor => v_owner, p_site => 'hub', p_kind => 'lounge', p_slug => 'lounge', p_name => 'Bunnyverse Lounge',
      p_tagline => 'One room for every fandom', p_access => 'invite');
  end if;

  -- Self-check.
  select count(*) into v_n from public.cm_spaces where (site_id, slug) in (('kpop', 'lounge'), ('kpop', 'bts'), ('kpop', 'stray-kids'), ('anime', 'lounge'), ('hub', 'lounge'));
  if v_n <> 5 then raise exception 'LC01: expected 5 launch spaces, found %', v_n; end if;
  select count(*) into v_n from public.cm_channels c join public.cm_spaces s on s.id = c.space_id
   where c.kind = 'mod' and s.kind = 'lounge' and s.slug = 'lounge';
  if v_n <> 3 then raise exception 'LC01: expected 3 mod rooms, found %', v_n; end if;
  select count(*) into v_n from public.cm_channels c join public.cm_spaces s on s.id = c.space_id
   where (s.site_id, s.slug) in (('kpop', 'lounge'), ('kpop', 'bts'), ('kpop', 'stray-kids'), ('anime', 'lounge'), ('hub', 'lounge')) and c.kind in ('board', 'chat');
  if v_n <> 10 then raise exception 'LC01: expected 5 boards and 5 chats, found % rooms', v_n; end if;
  if not exists (select 1 from public.cm_staff where role = 'owner' and user_id = v_owner) then raise exception 'LC01: the owner row is missing'; end if;
end $lc01$;
