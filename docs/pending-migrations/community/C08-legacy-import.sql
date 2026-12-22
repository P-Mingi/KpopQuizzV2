-- C08-legacy-import.sql (COMMUNITY-1, lane A; plan 11.12 and D-27; OPTIONAL, run after LC01)
--
-- What:   copies the threads and the blogs that fans posted from /community before this lot (verse_threads and verse_essays with origin =
--         'community', visible threads and featured blogs) and their visible comments (verse_discussions) into cm_posts and cm_comments.
--         A thread becomes a post with the flair Discussion (its text is the first visible top-level comment of its author, the others are
--         comments); a blog becomes a post with the flair Blog (its TipTap document is kept). Each goes to the space of its group (the fandom
--         space whose group_id matches), else the Lounge of the site of the group. cm_posts.legacy_ref is 'thread:<id>' or 'blog:<id>', unique:
--         a post already imported is never imported again, and only the comments of a post imported by this run are copied (a second run
--         changes nothing). Comments keep the 3 visible levels of the new system (a reply to a level-3 comment attaches to level 3).
--         The legacy rows, their photos, hearts and reports are untouched. Photos are not carried over (plan D-12). A title under 8
--         characters gets " (fan post)" appended, one over 120 is cut; a blog is not featured here (the author must opt in).
--         A post whose group has no space and no Lounge is skipped and counted in the notice.
--         AUTOMOD-1 (MOD10): nothing is imported unscreened. Every legacy text has a verdict in cm_legacy_screen (AM01; the screening run of the
--         engine fills it: source_table 'verse_threads' for a thread, 'verse_essays' for a blog, 'verse_discussions' for a comment, source_id the
--         row id). Verdict block: the thread, blog or comment is NOT imported (counted in the notice). Verdict hold or flag: it is imported as
--         held (status 'held', not shown to fans) and a queue row is filed for the moderators (an unmapped category files reason other, priority 2).
--         Verdict pass: imported as visible, as before. A thread is judged on the worse of its own row and the row of its first comment (its text).
--         FAIL CLOSED: a row with no screen verdict is NOT imported, and is counted in the notice as "not screened". Run the screening first; a
--         file run on an empty cm_legacy_screen imports nothing. The comment counters count visible comments only.
-- Why:    D-27: nothing a fan wrote is lost; the old URLs /community/thread/{id} and /community/blog/{id} then 301 to the new post.
-- Rows:   inserts one cm_posts row per eligible thread or blog and one cm_comments row per eligible comment; updates the comment counters and
--         last_activity_at of the posts it inserted.
-- Needs:  C01 to C05, AM01 (cm_legacy_screen, filled by the screening run), LC01, the v12 community posts and comments (verse_threads.origin, verse_essays.origin), 133, 135, 144.
-- Dry run (read only, run it first; it prints what the file will import):
--         select (select count(*) from public.verse_threads where origin = 'community' and status = 'visible')
--              + (select count(*) from public.verse_essays where origin = 'community' and status = 'featured');   -- eligible posts
--         select count(*) from public.verse_discussions d where d.status = 'visible' and (d.thread_id in (select id from public.verse_threads where origin = 'community' and status = 'visible')
--                or (d.entity_type = 'essay' and d.entity_id in (select id::text from public.verse_essays where origin = 'community' and status = 'featured')));   -- comments, the first comment of a thread included
-- Verify: select count(*) from public.cm_posts where legacy_ref like 'thread:%' or legacy_ref like 'blog:%';   expect the first dry-run number (minus the skipped ones of the notice)
-- Verify: select count(*) from public.cm_posts p where p.legacy_ref like 'thread:%' and p.author_id is not null and (public.is_editorial(p.author_id) or exists (select 1 from public.profiles x where x.id = p.author_id and x.banned_at is not null));   expect 0
-- Verify: select count(*) from public.cm_posts where legacy_ref is not null and legacy_ref not like 'daily:%' and author_kind <> 'fan';   expect 0
-- Verify: select count(*) from public.verse_threads where origin = 'community';   expect the same number as before the file
-- Verify: select count(*) from public.cm_posts p join public.cm_legacy_screen s on s.source_table = 'verse_threads' and 'thread:' || s.source_id = p.legacy_ref where s.verdict = 'block';   expect 0
-- Verify: select count(*) from public.cm_posts p join public.cm_legacy_screen s on s.source_table = 'verse_threads' and 'thread:' || s.source_id = p.legacy_ref where p.status = 'visible' and s.verdict <> 'pass';   expect 0
-- Undo:   C08-legacy-import.rollback.sql (deletes exactly the posts with a thread: or blog: legacy_ref, and their comments, hearts, polls and filter queue rows with them)
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $cm08$
declare
  v_t record; v_c record; v_space bigint; v_site text; v_board bigint; v_post bigint; v_first bigint; v_body text; v_doc jsonb; v_title text; v_slug text;
  v_map jsonb; v_parent jsonb; v_depth int; v_pid bigint; v_new bigint; v_owner uuid; v_imported int := 0; v_skipped int := 0; v_comments int := 0;
  v_sv jsonb; v_sv2 jsonb; v_status text; v_blocked int := 0; v_unscreened int := 0; v_held int := 0; v_fx jsonb;
begin
  perform set_config('lock_timeout', '5s', true);

  if to_regclass('public.verse_threads') is null or to_regclass('public.verse_essays') is null or to_regclass('public.verse_discussions') is null then
    raise exception 'C08: the v12 community tables are missing (verse_threads, verse_essays, verse_discussions)';
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'verse_threads' and column_name = 'origin')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'verse_essays' and column_name = 'origin') then
    raise exception 'C08: verse_threads.origin or verse_essays.origin is missing (v12-community-posts.sql)';
  end if;
  if to_regclass('public.cm_posts') is null or to_regclass('public.cm_comments') is null or to_regclass('public.cm_spaces') is null then raise exception 'C08: apply C01 to C05 first'; end if;
  if not exists (select 1 from public.cm_spaces) then raise exception 'C08: no space exists yet (apply launch/LC01-launch-spaces.sql first)'; end if;
  if to_regclass('public.cm_legacy_screen') is null or to_regprocedure('public.cm_c03_filter_row(text,bigint,text,text,uuid,text,jsonb,jsonb,text,integer)') is null then
    raise exception 'C08: apply AM01 first (cm_legacy_screen is missing: a legacy text with no screen verdict is not imported)';
  end if;

  -- A legacy author is imported only if the account may be in the community: not Team, not banned from the platform, not known to be under 15 (security review F9).
  -- An author with no age on file is imported as before: the age is asked at onboarding, not before.
  execute $f$
create or replace function public.cm_c08_author_ok(p_uid uuid) returns boolean
language sql stable set search_path = public as $$
  select not public.is_editorial(p_uid)
     and not exists (select 1 from public.profiles where id = p_uid and banned_at is not null)
     and not exists (select 1 from public.cm_profiles where user_id = p_uid and age_band in ('u13', '13_14'))
$$;
  $f$;

  -- The screen verdict of a legacy row: {verdict, category}, or null when the row was never screened. The worse of two verdicts: block, hold, flag, pass.
  execute $f$
create or replace function public.cm_c08_screen(p_table text, p_id text) returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object('verdict', verdict, 'category', category) from public.cm_legacy_screen where source_table = p_table and source_id = p_id
$$;
  $f$;
  execute $f$
create or replace function public.cm_c08_worse(p_a jsonb, p_b jsonb) returns jsonb
language sql immutable set search_path = public as $$
  select case when p_b is null then p_a
              when p_a is null then p_b
              when array_position(array['pass', 'flag', 'hold', 'block'], p_b ->> 'verdict') > array_position(array['pass', 'flag', 'hold', 'block'], p_a ->> 'verdict') then p_b
              else p_a end
$$;
  $f$;

  -- Threads.
  for v_t in select t.id, t.group_id, t.slug, t.title, t.created_by, t.created_at, t.updated_at, g.site_id
               from public.verse_threads t join public.groups g on g.id = t.group_id
              where t.origin = 'community' and t.status = 'visible' order by t.id loop
    if v_t.created_by is not null and not public.cm_c08_author_ok(v_t.created_by) then v_skipped := v_skipped + 1; continue; end if;
    select s.id, s.site_id into v_space, v_site from public.cm_spaces s where s.kind = 'fandom' and s.group_id = v_t.group_id and s.status <> 'closed' order by s.id limit 1;
    if v_space is null then
      select s.id, s.site_id into v_space, v_site from public.cm_spaces s where s.kind = 'lounge' and s.site_id = v_t.site_id and s.status <> 'closed' order by s.id limit 1;
    end if;
    if v_space is null then v_skipped := v_skipped + 1; continue; end if;
    select c.id into v_board from public.cm_channels c where c.space_id = v_space and c.kind = 'board';
    if v_board is null then v_skipped := v_skipped + 1; continue; end if;
    -- the text: the first visible top-level comment of the author of the thread
    select d.id, d.body into v_first, v_body from public.verse_discussions d
     where d.thread_id = v_t.id and d.status = 'visible' and d.parent_id is null and d.author is not distinct from v_t.created_by order by d.id limit 1;
    if v_first is null then v_body := v_t.title; end if;
    -- MOD10: the verdict of the thread is the worse of its own row and the row of the comment that is its text; a missing row means not imported.
    v_sv := public.cm_c08_screen('verse_threads', v_t.id::text);
    v_sv2 := case when v_first is not null then public.cm_c08_screen('verse_discussions', v_first::text) else null end;
    if v_sv is null or (v_first is not null and v_sv2 is null) then v_unscreened := v_unscreened + 1; continue; end if;
    v_sv := public.cm_c08_worse(v_sv, v_sv2);
    if v_sv ->> 'verdict' = 'block' then v_blocked := v_blocked + 1; continue; end if;
    v_status := case when v_sv ->> 'verdict' = 'pass' then 'visible' else 'held' end;
    v_title := case when char_length(v_t.title) < 8 then v_t.title || ' (fan post)' else left(v_t.title, 120) end;
    v_slug := left(regexp_replace(lower(coalesce(nullif(v_t.slug, ''), 'post')), '[^a-z0-9-]', '-', 'g'), 80);
    v_doc := jsonb_build_object('type', 'doc', 'content', (select coalesce(jsonb_agg(jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(jsonb_build_object('type', 'text', 'text', line)))), '[]'::jsonb)
                                                          from regexp_split_to_table(v_body, E'\n') as line where btrim(line) <> ''));
    v_owner := case when exists (select 1 from public.profiles p where p.id = v_t.created_by) then v_t.created_by else null end;
    v_post := null;
    insert into public.cm_posts (space_id, channel_id, site_id, author_id, author_kind, title, slug, body, body_text, word_count, flair, status, created_at, updated_at, last_activity_at, legacy_ref)
    values (v_space, v_board, v_site, v_owner, 'fan', v_title, v_slug, v_doc, v_body, coalesce(cardinality(regexp_split_to_array(btrim(v_body), '\s+')), 0), 'Discussion', v_status,
            v_t.created_at, v_t.updated_at, v_t.created_at, 'thread:' || v_t.id)
    on conflict (legacy_ref) do nothing returning id into v_post;
    if v_post is null then continue; end if;
    v_imported := v_imported + 1;
    if v_status = 'held' then
      v_held := v_held + 1;
      perform public.cm_c03_filter_row(v_site, v_space, 'post', v_post::text, v_owner, v_sv ->> 'category',
        jsonb_build_object('kind', 'post', 'title', v_title, 'body_text', left(coalesce(v_body, ''), 2000), 'flair', 'Discussion', 'legacy', 'thread:' || v_t.id, 'verdict', v_sv ->> 'verdict'),
        '{}'::jsonb, case when v_sv ->> 'category' is null then 'other' end, case when v_sv ->> 'category' is null then 2 end);
    end if;
    v_map := '{}'::jsonb;
    for v_c in select d.id, d.body, d.parent_id, d.author, d.created_at from public.verse_discussions d
                where d.thread_id = v_t.id and d.status = 'visible' and d.id is distinct from v_first order by d.id loop
      if v_c.author is not null and not public.cm_c08_author_ok(v_c.author) then continue; end if;
      v_sv := public.cm_c08_screen('verse_discussions', v_c.id::text);
      if v_sv is null then v_unscreened := v_unscreened + 1; continue; end if;
      if v_sv ->> 'verdict' = 'block' then v_blocked := v_blocked + 1; continue; end if;
      v_parent := case when v_c.parent_id is not null then v_map -> v_c.parent_id::text else null end;
      v_depth := 0; v_pid := null;
      if v_parent is not null then
        if (v_parent ->> 'depth')::int >= 2 then v_pid := nullif(v_parent ->> 'parent', '')::bigint; v_depth := 2;
        else v_pid := (v_parent ->> 'id')::bigint; v_depth := (v_parent ->> 'depth')::int + 1; end if;
      end if;
      insert into public.cm_comments (post_id, space_id, site_id, author_id, parent_id, depth, reply_to_user, body, status, created_at)
      values (v_post, v_space, v_site, case when exists (select 1 from public.profiles p where p.id = v_c.author) then v_c.author else null end, v_pid, v_depth,
              case when v_parent is not null and exists (select 1 from public.profiles p where p.id = nullif(v_parent ->> 'author', '')::uuid) then nullif(v_parent ->> 'author', '')::uuid else null end,
              left(v_c.body, 2000), case when v_sv ->> 'verdict' = 'pass' then 'visible' else 'held' end, v_c.created_at)
      returning id into v_new;
      v_map := v_map || jsonb_build_object(v_c.id::text, jsonb_build_object('id', v_new, 'depth', v_depth, 'parent', v_pid, 'author', v_c.author));
      v_comments := v_comments + 1;
      if v_sv ->> 'verdict' <> 'pass' then
        v_held := v_held + 1;
        perform public.cm_c03_filter_row(v_site, v_space, 'comment', v_new::text, case when exists (select 1 from public.profiles p where p.id = v_c.author) then v_c.author else null end, v_sv ->> 'category',
          jsonb_build_object('kind', 'comment', 'body', left(v_c.body, 2000), 'post_id', v_post, 'legacy', 'comment:' || v_c.id, 'verdict', v_sv ->> 'verdict'),
          '{}'::jsonb, case when v_sv ->> 'category' is null then 'other' end, case when v_sv ->> 'category' is null then 2 end);
      end if;
    end loop;
    update public.cm_posts p set comment_count = (select count(*) from public.cm_comments c where c.post_id = p.id and c.status = 'visible'),
           last_activity_at = greatest(p.created_at, coalesce((select max(c.created_at) from public.cm_comments c where c.post_id = p.id and c.status = 'visible'), p.created_at))
     where p.id = v_post;
  end loop;

  -- Blogs.
  for v_t in select e.id, e.group_id, e.author, e.title, e.slug, e.content, e.created_at, e.updated_at, g.site_id
               from public.verse_essays e join public.groups g on g.id = e.group_id
              where e.origin = 'community' and e.status = 'featured' order by e.id loop
    if v_t.author is not null and not public.cm_c08_author_ok(v_t.author) then v_skipped := v_skipped + 1; continue; end if;
    select s.id, s.site_id into v_space, v_site from public.cm_spaces s where s.kind = 'fandom' and s.group_id = v_t.group_id and s.status <> 'closed' order by s.id limit 1;
    if v_space is null then
      select s.id, s.site_id into v_space, v_site from public.cm_spaces s where s.kind = 'lounge' and s.site_id = v_t.site_id and s.status <> 'closed' order by s.id limit 1;
    end if;
    if v_space is null then v_skipped := v_skipped + 1; continue; end if;
    select c.id into v_board from public.cm_channels c where c.space_id = v_space and c.kind = 'board';
    if v_board is null then v_skipped := v_skipped + 1; continue; end if;
    -- MOD10: the verdict of the blog; a missing row means not imported.
    v_sv := public.cm_c08_screen('verse_essays', v_t.id::text);
    if v_sv is null then v_unscreened := v_unscreened + 1; continue; end if;
    if v_sv ->> 'verdict' = 'block' then v_blocked := v_blocked + 1; continue; end if;
    v_status := case when v_sv ->> 'verdict' = 'pass' then 'visible' else 'held' end;
    v_doc := case when v_t.content ->> 'type' = 'doc' then v_t.content
                  else jsonb_build_object('type', 'doc', 'content', '[]'::jsonb) end;
    select coalesce(string_agg(x #>> '{}', ' '), '') into v_body from jsonb_path_query(v_doc, 'strict $.**.text') as x;
    v_title := case when char_length(v_t.title) < 8 then v_t.title || ' (fan post)' else left(v_t.title, 120) end;
    v_slug := left(regexp_replace(lower(coalesce(nullif(v_t.slug, ''), 'blog-' || v_t.id)), '[^a-z0-9-]', '-', 'g'), 80);
    v_owner := case when exists (select 1 from public.profiles p where p.id = v_t.author) then v_t.author else null end;
    v_post := null;
    insert into public.cm_posts (space_id, channel_id, site_id, author_id, author_kind, title, slug, body, body_text, word_count, flair, status, created_at, updated_at, last_activity_at, legacy_ref)
    values (v_space, v_board, v_site, v_owner, 'fan', v_title, v_slug, v_doc, v_body, case when btrim(v_body) = '' then 0 else cardinality(regexp_split_to_array(btrim(v_body), '\s+')) end,
            'Blog', v_status, v_t.created_at, v_t.updated_at, v_t.created_at, 'blog:' || v_t.id)
    on conflict (legacy_ref) do nothing returning id into v_post;
    if v_post is null then continue; end if;
    v_imported := v_imported + 1;
    if v_status = 'held' then
      v_held := v_held + 1;
      perform public.cm_c03_filter_row(v_site, v_space, 'post', v_post::text, v_owner, v_sv ->> 'category',
        jsonb_build_object('kind', 'post', 'title', v_title, 'body_text', left(coalesce(v_body, ''), 2000), 'flair', 'Blog', 'legacy', 'blog:' || v_t.id, 'verdict', v_sv ->> 'verdict'),
        '{}'::jsonb, case when v_sv ->> 'category' is null then 'other' end, case when v_sv ->> 'category' is null then 2 end);
    end if;
    v_map := '{}'::jsonb;
    for v_c in select d.id, d.body, d.parent_id, d.author, d.created_at from public.verse_discussions d
                where d.entity_type = 'essay' and d.entity_id = v_t.id::text and d.status = 'visible' order by d.id loop
      if v_c.author is not null and not public.cm_c08_author_ok(v_c.author) then continue; end if;
      v_sv := public.cm_c08_screen('verse_discussions', v_c.id::text);
      if v_sv is null then v_unscreened := v_unscreened + 1; continue; end if;
      if v_sv ->> 'verdict' = 'block' then v_blocked := v_blocked + 1; continue; end if;
      v_parent := case when v_c.parent_id is not null then v_map -> v_c.parent_id::text else null end;
      v_depth := 0; v_pid := null;
      if v_parent is not null then
        if (v_parent ->> 'depth')::int >= 2 then v_pid := nullif(v_parent ->> 'parent', '')::bigint; v_depth := 2;
        else v_pid := (v_parent ->> 'id')::bigint; v_depth := (v_parent ->> 'depth')::int + 1; end if;
      end if;
      insert into public.cm_comments (post_id, space_id, site_id, author_id, parent_id, depth, reply_to_user, body, status, created_at)
      values (v_post, v_space, v_site, case when exists (select 1 from public.profiles p where p.id = v_c.author) then v_c.author else null end, v_pid, v_depth,
              case when v_parent is not null and exists (select 1 from public.profiles p where p.id = nullif(v_parent ->> 'author', '')::uuid) then nullif(v_parent ->> 'author', '')::uuid else null end,
              left(v_c.body, 2000), case when v_sv ->> 'verdict' = 'pass' then 'visible' else 'held' end, v_c.created_at)
      returning id into v_new;
      v_map := v_map || jsonb_build_object(v_c.id::text, jsonb_build_object('id', v_new, 'depth', v_depth, 'parent', v_pid, 'author', v_c.author));
      v_comments := v_comments + 1;
      if v_sv ->> 'verdict' <> 'pass' then
        v_held := v_held + 1;
        perform public.cm_c03_filter_row(v_site, v_space, 'comment', v_new::text, case when exists (select 1 from public.profiles p where p.id = v_c.author) then v_c.author else null end, v_sv ->> 'category',
          jsonb_build_object('kind', 'comment', 'body', left(v_c.body, 2000), 'post_id', v_post, 'legacy', 'comment:' || v_c.id, 'verdict', v_sv ->> 'verdict'),
          '{}'::jsonb, case when v_sv ->> 'category' is null then 'other' end, case when v_sv ->> 'category' is null then 2 end);
      end if;
    end loop;
    update public.cm_posts p set comment_count = (select count(*) from public.cm_comments c where c.post_id = p.id and c.status = 'visible'),
           last_activity_at = greatest(p.created_at, coalesce((select max(c.created_at) from public.cm_comments c where c.post_id = p.id and c.status = 'visible'), p.created_at))
     where p.id = v_post;
  end loop;

  raise notice 'C08: % posts imported, % comments copied, % of them held for the moderators, % skipped (no space for their group or an author who may not be there), % blocked by the screen, % not screened (not imported)', v_imported, v_comments, v_held, v_skipped, v_blocked, v_unscreened;

  -- Self-check: every eligible thread or blog is imported, or was counted as skipped, blocked or not screened.
  if (select count(*) from public.cm_posts where legacy_ref like 'thread:%' or legacy_ref like 'blog:%')
       + v_skipped + v_blocked + v_unscreened < (select count(*) from public.verse_threads where origin = 'community' and status = 'visible') + (select count(*) from public.verse_essays where origin = 'community' and status = 'featured') then
    raise exception 'C08: an eligible thread or blog is neither imported nor skipped';
  end if;
  drop function if exists public.cm_c08_author_ok(uuid);
  drop function if exists public.cm_c08_screen(text, text);
  drop function if exists public.cm_c08_worse(jsonb, jsonb);
end $cm08$;
