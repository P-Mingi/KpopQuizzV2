-- C03-posts.sql (COMMUNITY-1, lane A; plan 8.2 to 8.4, 11.2, 11.4, 17.5; docs/community/CONTRACT.md sections 2 and 4)
--
-- What:   creates the board and comment tables of the community: public.cm_posts (generated full-text column, all indexes),
--         cm_post_edits, cm_comments (GIF column with its two constraints), cm_hearts (a trigger keeps the counts and the hot score),
--         cm_polls, cm_poll_votes; their RLS (visible posts and a fan's own held posts, a fan's own hearts, nothing else);
--         the RPCs cm_post_create, cm_post_edit, cm_post_delete, cm_post_pin, cm_comment, cm_comment_edit, cm_comment_delete,
--         cm_heart, cm_poll_vote (service role) and cm_board, cm_get_post, cm_post_comments, cm_comment_children (anon and
--         authenticated); and the internal helpers cm_c03_* (granted to nobody).
-- Why:    D-27, 8.2 to 8.4: posts, 3-level comments, hearts, polls; 17.5: a post holds at most 3 top-level GIF blocks, a comment one
--         GIF; every post and comment write goes through a service-role RPC after the TypeScript filters (D-15).
-- Rows:   creates 6 empty tables. Touches no existing row, table or function.
-- Needs:  C01 (cm_spaces, cm_channels, cm_members, the helpers cm_raise, cm_pre, cm_iso, cm_tier, cm_role_in, ...) and, at run time,
--         C02 (cm_gif_check, cm_gif_media, cm_messages) and C04 (cm_reports, for the queue rows of holds and flags).
-- Verify: select count(*) from pg_class where relname in ('cm_posts','cm_post_edits','cm_comments','cm_hearts','cm_polls','cm_poll_votes') and relkind = 'r' and relrowsecurity;   expect 6
-- Verify: select count(*) from pg_indexes where tablename = 'cm_posts' and indexdef ilike '%using gin%';   expect 1
-- Verify: select count(*) from pg_constraint where conname in ('cm_comments_gif_shape','cm_comments_has_content');   expect 2
-- Verify: select count(*) from information_schema.columns where table_name = 'cm_posts' and column_name = 'series_group_id';   expect 1
-- Verify: select has_function_privilege('anon', 'public.cm_legacy_post(text)', 'execute'), has_function_privilege('anon', 'public.cm_my_export(uuid)', 'execute');   expect t, f
-- Verify: select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cm_post_create','cm_post_edit','cm_post_delete','cm_post_pin','cm_comment','cm_comment_edit','cm_comment_delete','cm_heart','cm_poll_vote','cm_board','cm_get_post','cm_post_comments','cm_comment_children','cm_my_export','cm_legacy_post');   expect 15
-- Verify: select has_function_privilege('authenticated', 'public.cm_post_create(uuid,bigint,text,text,text,jsonb,text,text,jsonb,smallint,boolean,jsonb,text,text,integer)', 'execute'), has_function_privilege('anon', 'public.cm_board(bigint,text,text,text,text,text,integer)', 'execute');   expect f, t
-- Verify: select count(*) from public.cm_posts;   expect 0
-- Verify: inside a rolled-back block, cm_post_create with 4 top-level gif nodes raises cm:gif_limit, and an insert into cm_comments with gif = '{"p":"klipy","id":"a1","w":200,"h":200,"url":"https://x"}' raises cm_comments_gif_shape   (docs/pending-migrations/community/tests/t05-gifs.sql)
-- Verify: select count(*) from information_schema.columns where table_schema = 'public' and table_name in ('cm_posts', 'cm_comments') and column_name = 'wipe_at';   expect 2 (CM-1b RET: the hide time of 183 days, set by C04, read by cm_daily of C05)
-- Undo:   C03-posts.rollback.sql (refused while a post or a comment exists)
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $cm03$
declare
  v_missing text;
  v_n integer;
begin
  perform set_config('lock_timeout', '5s', true);

  -- ---------------------------------------------------------------------------------------------------------------------------
  -- Preconditions
  foreach v_missing in array array['public.cm_spaces', 'public.cm_channels', 'public.cm_members', 'public.cm_profiles'] loop
    if to_regclass(v_missing) is null then raise exception 'C03: % is missing (apply C01 first)', v_missing; end if;
  end loop;
  foreach v_missing in array array['cm_raise', 'cm_pre', 'cm_iso', 'cm_tier', 'cm_role_in', 'cm_rank', 'cm_assert_not_restricted', 'cm_blocked', 'cm_author', 'cm_window_retry', 'cm_limit_windows', 'cm_limit_num', 'cm_const', 'cm_notify', 'cm_audit_write', 'cm_fx_add', 'cm_grant_fn'] loop
    if not exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = v_missing) then
      raise exception 'C03: function public.% is missing (apply C01 first)', v_missing;
    end if;
  end loop;
  if to_regclass('public.cm_bundle_seq') is null then raise exception 'C03: public.cm_bundle_seq is missing (apply C01 first)'; end if;

  -- ---------------------------------------------------------------------------------------------------------------------------
  -- Tables
  if to_regclass('public.cm_posts') is null then
    create table public.cm_posts (
      id bigint generated always as identity primary key,
      space_id bigint not null references public.cm_spaces(id) on delete cascade,
      channel_id bigint not null references public.cm_channels(id) on delete cascade,
      site_id text not null references public.sites(id),
      author_id uuid references public.profiles(id) on delete set null,
      author_kind text not null default 'fan' constraint cm_posts_author_kind_check check (author_kind in ('fan', 'system')),
      title text not null,
      slug text not null constraint cm_posts_slug_check check (slug ~ '^[a-z0-9-]{1,80}$'),
      body jsonb,
      body_text text,
      word_count integer not null default 0,
      summary text constraint cm_posts_summary_check check (char_length(summary) <= 600),
      flair text not null,
      cover jsonb,
      spoiler_arc_ord smallint,
      series_group_id integer,
      status text not null default 'visible' constraint cm_posts_status_check check (status in ('visible', 'held', 'hidden', 'deleted')),
      locked_at timestamptz,
      pinned_at timestamptz,
      featured_at timestamptz,
      featured_by uuid references public.profiles(id) on delete set null,
      search_opt_in boolean not null default false,
      indexable boolean not null default false,
      heart_count integer not null default 0,
      comment_count integer not null default 0,
      hot_score double precision not null default 0,
      last_activity_at timestamptz not null default now(),
      edited_at timestamptz,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      legacy_ref text,
      legal_hold boolean not null default false,
      moderation jsonb,
      tsv tsvector generated always as (setweight(to_tsvector('simple', coalesce(title, '')), 'A') || setweight(to_tsvector('simple', coalesce(body_text, '')), 'B')) stored,
      constraint cm_posts_title_check check (status = 'deleted' or char_length(title) between 8 and 120),
      constraint cm_posts_legacy_ref_key unique (legacy_ref)
    );
  end if;
  -- R-C-1: the series a Lounge post talks about (a database that ran an earlier C03 gets the column here).
  alter table public.cm_posts add column if not exists series_group_id integer;
  -- CM-1b RET: when moderation hides a post its text is wiped 183 days later (cm_daily), unless an appeal is still open; a restore clears it.
  alter table public.cm_posts add column if not exists wipe_at timestamptz;
  if to_regclass('public.series') is not null and not exists (select 1 from pg_constraint where conname = 'cm_posts_series_group_id_fkey' and conrelid = 'public.cm_posts'::regclass) then
    alter table public.cm_posts add constraint cm_posts_series_group_id_fkey foreign key (series_group_id) references public.series(group_id) on delete set null;
  end if;
  create index if not exists cm_posts_space_status_idx on public.cm_posts (space_id, status, created_at desc);
  create index if not exists cm_posts_hot_idx on public.cm_posts (space_id, hot_score desc) where status = 'visible';
  create index if not exists cm_posts_author_idx on public.cm_posts (author_id, created_at desc);
  create index if not exists cm_posts_featured_idx on public.cm_posts (site_id, featured_at desc) where indexable;
  create index if not exists cm_posts_tsv_idx on public.cm_posts using gin (tsv);

  if to_regclass('public.cm_post_edits') is null then
    create table public.cm_post_edits (
      id bigint generated always as identity primary key,
      post_id bigint not null references public.cm_posts(id) on delete cascade,
      old_title text not null,
      old_body jsonb,
      edited_at timestamptz not null default now()
    );
  end if;
  create index if not exists cm_post_edits_post_idx on public.cm_post_edits (post_id);

  if to_regclass('public.cm_comments') is null then
    create table public.cm_comments (
      id bigint generated always as identity primary key,
      post_id bigint not null references public.cm_posts(id) on delete cascade,
      space_id bigint not null references public.cm_spaces(id) on delete cascade,
      site_id text not null references public.sites(id),
      author_id uuid references public.profiles(id) on delete set null,
      parent_id bigint references public.cm_comments(id) on delete cascade,
      depth smallint not null default 0 constraint cm_comments_depth_check check (depth between 0 and 2),
      reply_to_user uuid references public.profiles(id) on delete set null,
      body text constraint cm_comments_body_check check (char_length(body) <= 2000),
      entities jsonb,
      gif jsonb,
      status text not null default 'visible' constraint cm_comments_status_check check (status in ('visible', 'held', 'hidden', 'deleted')),
      heart_count integer not null default 0,
      created_at timestamptz not null default now(),
      edited_at timestamptz,
      legal_hold boolean not null default false,
      moderation jsonb
    );
  end if;
  alter table public.cm_comments add column if not exists wipe_at timestamptz; -- CM-1b RET: same as cm_posts.wipe_at
  create index if not exists cm_comments_post_idx on public.cm_comments (post_id, created_at);
  create index if not exists cm_comments_parent_idx on public.cm_comments (parent_id);
  create index if not exists cm_comments_author_idx on public.cm_comments (author_id, created_at desc);

  -- The GIF column: null, or {p, id, w, h, alt?, spoiler?} with no other key, or the tombstone {removed: true, p, id} (17.5).
  if not exists (select 1 from pg_constraint where conname = 'cm_comments_gif_shape' and conrelid = 'public.cm_comments'::regclass) then
    alter table public.cm_comments add constraint cm_comments_gif_shape check (
      gif is null or (
        jsonb_typeof(gif) = 'object' and (
          (
            gif - array['p', 'id', 'w', 'h', 'alt', 'spoiler'] = '{}'::jsonb
            and gif->>'p' in ('klipy', 'fixture')
            and coalesce(gif->>'id' ~ '^[A-Za-z0-9_-]{1,64}$', false)
            and case when gif->>'w' ~ '^[0-9]{1,4}$' then (gif->>'w')::integer between 16 and 4000 else false end
            and case when gif->>'h' ~ '^[0-9]{1,4}$' then (gif->>'h')::integer between 16 and 4000 else false end
            and (not jsonb_exists(gif, 'alt') or (jsonb_typeof(gif->'alt') = 'string' and char_length(gif->>'alt') <= 100))
            and (not jsonb_exists(gif, 'spoiler') or jsonb_typeof(gif->'spoiler') = 'boolean')
          ) or (
            gif - array['removed', 'p', 'id'] = '{}'::jsonb
            and gif->>'removed' = 'true'
            and gif->>'p' in ('klipy', 'fixture')
            and coalesce(gif->>'id' ~ '^[A-Za-z0-9_-]{1,64}$', false)
          )
        )
      )
    );
  end if;
  if not exists (select 1 from pg_constraint where conname = 'cm_comments_has_content' and conrelid = 'public.cm_comments'::regclass) then
    alter table public.cm_comments add constraint cm_comments_has_content check (status in ('deleted', 'hidden') or body is not null or gif is not null);
  end if;

  if to_regclass('public.cm_hearts') is null then
    create table public.cm_hearts (
      id bigint generated always as identity primary key,
      target_type text not null constraint cm_hearts_target_type_check check (target_type in ('post', 'comment')),
      target_id bigint not null,
      user_id uuid not null references public.profiles(id) on delete cascade,
      created_at timestamptz not null default now(),
      constraint cm_hearts_target_user_key unique (target_type, target_id, user_id)
    );
  end if;

  if to_regclass('public.cm_polls') is null then
    create table public.cm_polls (
      id bigint generated always as identity primary key,
      post_id bigint not null references public.cm_posts(id) on delete cascade,
      options jsonb not null,
      closes_at timestamptz not null,
      created_at timestamptz not null default now(),
      constraint cm_polls_post_key unique (post_id)
    );
  end if;

  if to_regclass('public.cm_poll_votes') is null then
    create table public.cm_poll_votes (
      id bigint generated always as identity primary key,
      poll_id bigint not null references public.cm_polls(id) on delete cascade,
      user_id uuid not null references public.profiles(id) on delete cascade,
      option_id smallint not null,
      created_at timestamptz not null default now(),
      constraint cm_poll_votes_poll_user_key unique (poll_id, user_id)
    );
  end if;

  -- ---------------------------------------------------------------------------------------------------------------------------
  -- RLS: the visible posts (and a fan's own held posts), a fan's own hearts; every other table has no policy (RPC only).
  alter table public.cm_posts enable row level security;
  alter table public.cm_post_edits enable row level security;
  alter table public.cm_comments enable row level security;
  alter table public.cm_hearts enable row level security;
  alter table public.cm_polls enable row level security;
  alter table public.cm_poll_votes enable row level security;
  revoke all on table public.cm_post_edits, public.cm_comments, public.cm_polls, public.cm_poll_votes from public, anon, authenticated;
  revoke all on table public.cm_posts, public.cm_hearts from public, anon, authenticated;
  grant select on table public.cm_posts to anon, authenticated;
  grant select on table public.cm_hearts to authenticated;
  drop policy if exists cm_posts_select on public.cm_posts;
  create policy cm_posts_select on public.cm_posts for select to anon, authenticated
    using (status = 'visible' and exists (select 1 from public.cm_spaces s where s.id = cm_posts.space_id and s.status <> 'closed'));
  drop policy if exists cm_posts_select_own_held on public.cm_posts;
  create policy cm_posts_select_own_held on public.cm_posts for select to authenticated
    using (status = 'held' and author_id = (select auth.uid()));
  drop policy if exists cm_hearts_select_own on public.cm_hearts;
  create policy cm_hearts_select_own on public.cm_hearts for select to authenticated using (user_id = (select auth.uid()));

  -- ---------------------------------------------------------------------------------------------------------------------------
  -- Internal helpers (granted to nobody)

  -- The hot score: (hearts + comments + 1) with a 24 hour half life (8.2).
  execute $f$
  create or replace function public.cm_c03_hot(p_hearts integer, p_comments integer, p_created timestamptz) returns double precision
    language sql stable set search_path = public as $$
    select round(((p_hearts + p_comments + 1) * power(0.5, greatest(0, extract(epoch from (now() - p_created)) / 3600.0) / 24.0))::numeric, 6)::double precision
  $$;
  $f$;

  -- The flair list of a space type (4.2).
  execute $f$
  create or replace function public.cm_c03_flairs(p_site text, p_kind text) returns text[]
    language sql immutable set search_path = public as $$
    select case
      when p_site = 'hub' then array['Discussion', 'Recommendation', 'Crossover', 'Question', 'Meta']
      when p_kind = 'lounge' and p_site = 'kpop' then array['Discussion', 'Blog', 'Recommendation', 'Question', 'Quiz talk', 'Daily thread', 'Meta']
      when p_kind = 'lounge' then array['Discussion', 'Blog', 'Recommendation', 'Question', 'Quiz talk', 'Daily thread', 'Meta']
      when p_site = 'kpop' then array['Discussion', 'Blog', 'Analysis', 'Question', 'Quiz talk', 'Comeback', 'Fan project', 'Meta']
      else array['Discussion', 'Blog', 'Theory', 'Question', 'Quiz talk', 'Episode', 'Manga', 'Meta']
    end
  $$;
  $f$;

  -- The normalised text of the duplicate rule (6.3): NFKC, lower case, one space, trimmed.
  execute $f$
  create or replace function public.cm_c03_norm(p_text text) returns text
    language sql immutable set search_path = public as $$
    select btrim(regexp_replace(lower(normalize(coalesce(p_text, ''), nfkc)), '\s+', ' ', 'g'))
  $$;
  $f$;

  execute $f$
  create or replace function public.cm_c03_words(p_text text) returns integer
    language sql immutable set search_path = public as $$
    select case when btrim(coalesce(p_text, '')) = '' then 0 else array_length(regexp_split_to_array(btrim(p_text), '\s+'), 1) end
  $$;
  $f$;

  -- True when a node holds a gif node somewhere inside (a gif is allowed only at the top level).
  execute $f$
  create or replace function public.cm_c03_doc_nested(p_node jsonb) returns boolean
    language plpgsql immutable set search_path = public as $$
  declare
    v_e jsonb;
  begin
    if jsonb_typeof(p_node->'content') is distinct from 'array' then return false; end if;
    for v_e in select value from jsonb_array_elements(p_node->'content') loop
      if jsonb_typeof(v_e) = 'object' and (v_e->>'type' = 'gif' or public.cm_c03_doc_nested(v_e)) then return true; end if;
    end loop;
    return false;
  end $$;
  $f$;

  -- The checks of a post document and of its GIF nodes (11.15, 17.5): returns the array of stored GIF objects.
  execute $f$
  create or replace function public.cm_c03_check_doc(p_doc jsonb, p_tier text) returns jsonb
    language plpgsql stable set search_path = public as $$
  declare
    v_node jsonb;
    v_attrs jsonb;
    v_input jsonb;
    v_stored jsonb;
    v_gifs jsonb := '[]'::jsonb;
  begin
    if p_doc is null or jsonb_typeof(p_doc) is distinct from 'object' or p_doc->>'type' is distinct from 'doc' or jsonb_typeof(p_doc->'content') is distinct from 'array' then
      perform public.cm_raise('body_invalid');
    end if;
    for v_node in select value from jsonb_array_elements(p_doc->'content') loop
      if jsonb_typeof(v_node) <> 'object' then continue; end if;
      if v_node->>'type' = 'gif' then
        v_attrs := coalesce(v_node->'attrs', '{}'::jsonb);
        if jsonb_typeof(v_attrs) <> 'object' or v_attrs - array['p', 'id', 'w', 'h', 'alt', 'spoiler'] <> '{}'::jsonb then
          perform public.cm_raise('gif_invalid');
        end if;
        v_input := jsonb_build_object('p', v_attrs->'p', 'id', v_attrs->'id');
        if jsonb_typeof(v_attrs->'alt') = 'string' then v_input := v_input || jsonb_build_object('alt', v_attrs->'alt'); end if;
        v_stored := public.cm_gif_check(v_input, p_tier, null);
        if v_stored->>'removed' is null and (v_attrs->'w' is distinct from v_stored->'w' or v_attrs->'h' is distinct from v_stored->'h') then
          perform public.cm_raise('gif_invalid');
        end if;
        v_gifs := v_gifs || jsonb_build_array(v_stored);
      elsif public.cm_c03_doc_nested(v_node) then
        perform public.cm_raise('body_invalid');
      end if;
    end loop;
    if jsonb_array_length(v_gifs) > public.cm_const('gifPerPost') then perform public.cm_raise('gif_limit'); end if;
    return v_gifs;
  end $$;
  $f$;

  -- The cover: null, generated, or a library photo.
  execute $f$
  create or replace function public.cm_c03_check_cover(p_cover jsonb) returns jsonb
    language plpgsql immutable set search_path = public as $$
  begin
    if p_cover is null or p_cover = 'null'::jsonb then return null; end if;
    if jsonb_typeof(p_cover) = 'object' and p_cover->>'kind' = 'generated' then return p_cover; end if;
    if jsonb_typeof(p_cover) = 'object' and p_cover->>'kind' = 'library' and jsonb_typeof(p_cover->'photo_id') = 'number'
       and (p_cover->>'photo_id') ~ '^[0-9]+$' and (p_cover->>'photo_id')::bigint > 0 then
      return p_cover;
    end if;
    perform public.cm_raise('cover_invalid');
    return null;
  end $$;
  $f$;

  -- Mentioned fans who count: distinct, not the actor, active members of the space, never a Team account. Raises mention_limit.
  execute $f$
  create or replace function public.cm_c03_mention_ids(p_space bigint, p_entities jsonb, p_actor uuid, p_tier text) returns uuid[]
    language plpgsql stable set search_path = public as $$
  declare
    v_limit integer := public.cm_limit_num('mentions', p_tier);
    v_count integer := 0;
    v_ids uuid[];
  begin
    if p_entities is null or jsonb_typeof(p_entities->'mentions') is distinct from 'array' then return '{}'::uuid[]; end if;
    v_count := jsonb_array_length(p_entities->'mentions');
    if v_limit is not null and v_count > v_limit then perform public.cm_raise('mention_limit', jsonb_build_object('limit', v_limit)); end if;
    select coalesce(array_agg(distinct u), '{}'::uuid[]) into v_ids from (
      select (e->>'user_id')::uuid as u from jsonb_array_elements(p_entities->'mentions') e where e->>'user_id' ~ '^[0-9a-f-]{36}$'
    ) m
    where m.u <> p_actor
      and exists (select 1 from public.cm_members cm where cm.space_id = p_space and cm.user_id = m.u and cm.status = 'active')
      and not public.is_editorial(m.u);
    return v_ids;
  end $$;
  $f$;

  -- A queue row of a filter hold or flag, or of a held young account (source filter, no reporter): the fake store's filterReport.
  execute $f$
  create or replace function public.cm_c03_filter_row(p_site text, p_space bigint, p_target_type text, p_target_id text, p_author uuid, p_cat text, p_snapshot jsonb, p_fx jsonb, p_reason text default null, p_priority integer default null) returns jsonb
    language plpgsql security definer set search_path = public as $$
  declare
    v_reason text := p_reason;
    v_priority integer := p_priority;
    v_fx jsonb := p_fx;
  begin
    if v_reason is null then
      select m.reason, m.priority into v_reason, v_priority from (values
        ('private_life', 'private_life', 2), ('sasaeng', 'sasaeng', 0), ('contact', 'other', 1), ('self_harm', 'self_harm', 0), ('lyrics', 'lyrics', 3), ('spam', 'spam', 2)
      ) as m(cat, reason, priority) where m.cat = p_cat;
      if v_reason is null then return v_fx; end if;
    end if;
    insert into public.cm_reports (site_id, space_id, target_type, target_id, target_author, snapshot, reason, priority, status, is_notice, source, filter_category, legal_hold)
    values (p_site, p_space, p_target_type, p_target_id, p_author, p_snapshot, v_reason, v_priority, 'open', false, 'filter', p_cat, false);
    if v_priority = 0 then
      v_fx := public.cm_fx_add(v_fx, 'alerts', jsonb_build_object('kind', 'p0', 'space_id', p_space, 'ref', p_target_type || ':' || p_target_id));
    end if;
    return v_fx;
  end $$;
  $f$;

  -- A fan's visible item counts toward their activity (the fake store's touchMember).
  execute $f$
  create or replace function public.cm_c03_touch_member(p_space bigint, p_uid uuid, p_kind text) returns void
    language plpgsql security definer set search_path = public as $$
  begin
    update public.cm_members m set
      visible_posts = m.visible_posts + case when p_kind = 'post' then 1 else 0 end,
      visible_messages = m.visible_messages + case when p_kind = 'post' then 0 else 1 end,
      active_days = m.active_days + case when m.last_seen_at is null or (m.last_seen_at at time zone 'UTC')::date <> (now() at time zone 'UTC')::date then 1 else 0 end,
      last_seen_at = now()
    where m.space_id = p_space and m.user_id = p_uid;
  end $$;
  $f$;

  -- The role written in the audit log for a staff action in a space.
  execute $f$
  create or replace function public.cm_c03_actor_role(p_space bigint, p_uid uuid) returns text
    language sql stable set search_path = public as $$
    select case when r is null or r = 'member' then 'moderator' else r end from (select public.cm_role_in(p_space, p_uid) as r) x
  $$;
  $f$;

  -- RLS visibility of a row: a held item is its author's alone.
  execute $f$
  create or replace function public.cm_c03_seen(p_status text, p_author uuid, p_viewer uuid) returns boolean
    language sql immutable set search_path = public as $$
    select p_status <> 'held' or (p_viewer is not null and p_author is not distinct from p_viewer)
  $$;
  $f$;

  -- The poll as one viewer sees it: results only from 5 votes and only after voting or at close.
  execute $f$
  create or replace function public.cm_c03_poll_out(p_poll bigint, p_viewer uuid) returns jsonb
    language plpgsql stable set search_path = public as $$
  declare
    pl public.cm_polls%rowtype;
    v_total integer;
    v_mine smallint;
    v_closed boolean;
    v_show boolean;
  begin
    select * into pl from public.cm_polls where id = p_poll;
    if not found then return null; end if;
    select count(*) into v_total from public.cm_poll_votes where poll_id = pl.id;
    select option_id into v_mine from public.cm_poll_votes where poll_id = pl.id and user_id = p_viewer;
    v_closed := pl.closes_at <= now();
    v_show := v_total >= 5 and (v_mine is not null or v_closed);
    return jsonb_build_object(
      'id', pl.id, 'options', pl.options, 'closes_at', public.cm_iso(pl.closes_at), 'closed', v_closed, 'voted', v_mine is not null, 'my_option', v_mine,
      'results', case when v_show then (
        select jsonb_agg(jsonb_build_object('id', (o->>'id')::integer, 'votes', n.c, 'percent', round(n.c::numeric / v_total * 100)::integer) order by ord)
          from jsonb_array_elements(pl.options) with ordinality as t(o, ord)
          cross join lateral (select count(*)::integer as c from public.cm_poll_votes v where v.poll_id = pl.id and v.option_id = (o->>'id')::integer) n
      ) else null end,
      'total_votes', case when v_show then v_total else null end
    );
  end $$;
  $f$;

  execute $f$
  create or replace function public.cm_c03_post_card(p_post bigint, p_viewer uuid) returns jsonb
    language plpgsql stable set search_path = public as $$
  declare
    p public.cm_posts%rowtype;
    v_gone boolean;
  begin
    select * into p from public.cm_posts where id = p_post;
    if not found then return null; end if;
    v_gone := p.status in ('hidden', 'deleted');
    return jsonb_build_object(
      'id', p.id, 'space_id', p.space_id, 'slug', p.slug, 'title', case when v_gone then '' else p.title end, 'flair', p.flair,
      'author', case when v_gone then null else public.cm_author(p.author_id, p.space_id) end, 'author_kind', p.author_kind,
      'excerpt', case when v_gone then '' else left(coalesce(p.body_text, ''), 160) end, 'cover', case when v_gone then null else p.cover end, 'status', p.status,
      'held_for_viewer', p.status = 'held' and p_viewer is not null and p.author_id is not distinct from p_viewer,
      'locked', p.locked_at is not null, 'pinned', p.pinned_at is not null, 'featured', p.featured_at is not null,
      'heart_count', p.heart_count, 'comment_count', p.comment_count, 'spoiler_arc_ord', p.spoiler_arc_ord, 'series_group_id', p.series_group_id,
      'created_at', public.cm_iso(p.created_at), 'last_activity_at', public.cm_iso(p.last_activity_at),
      'hearted', p_viewer is not null and exists (select 1 from public.cm_hearts h where h.target_type = 'post' and h.target_id = p.id and h.user_id = p_viewer)
    );
  end $$;
  $f$;

  execute $f$
  create or replace function public.cm_c03_post_full(p_post bigint, p_viewer uuid) returns jsonb
    language plpgsql stable set search_path = public as $$
  declare
    p public.cm_posts%rowtype;
    v_gone boolean;
    v_poll bigint;
  begin
    select * into p from public.cm_posts where id = p_post;
    if not found then return null; end if;
    v_gone := p.status in ('hidden', 'deleted');
    select id into v_poll from public.cm_polls where post_id = p.id;
    return public.cm_c03_post_card(p_post, p_viewer) || jsonb_build_object(
      'body', case when v_gone then null else p.body end, 'summary', case when v_gone then null else p.summary end, 'word_count', p.word_count,
      'edited_at', public.cm_iso(p.edited_at), 'indexable', p.indexable, 'search_opt_in', p.search_opt_in,
      'poll', case when v_poll is not null and not v_gone then public.cm_c03_poll_out(v_poll, p_viewer) else null end,
      'notice_id', case when p_viewer is not null and p.author_id is not distinct from p_viewer and p.status = 'hidden' then (p.moderation->>'bundle_id')::bigint else null end
    );
  end $$;
  $f$;

  -- One comment with its children (up to 3 inline per parent when p_kids, then `more_children`).
  execute $f$
  create or replace function public.cm_c03_comment_out(p_comment bigint, p_viewer uuid, p_kids boolean) returns jsonb
    language plpgsql stable set search_path = public as $$
  declare
    c public.cm_comments%rowtype;
    v_gone boolean;
    v_kids bigint[];
    v_inline integer := public.cm_const('commentChildrenInline');
  begin
    select * into c from public.cm_comments where id = p_comment;
    if not found then return null; end if;
    v_gone := c.status in ('hidden', 'deleted');
    select coalesce(array_agg(k.id order by k.created_at, k.id), '{}'::bigint[]) into v_kids
      from public.cm_comments k where k.parent_id = c.id and public.cm_c03_seen(k.status, k.author_id, p_viewer);
    return jsonb_build_object(
      'id', c.id, 'post_id', c.post_id, 'parent_id', c.parent_id, 'depth', c.depth,
      'author', case when v_gone then null else public.cm_author(c.author_id, c.space_id) end,
      'reply_to', case when c.reply_to_user is not null and not v_gone then jsonb_build_object('id', c.reply_to_user, 'handle', coalesce((select username from public.profiles where id = c.reply_to_user), '')) else null end,
      'body', case when v_gone then null else c.body end, 'entities', case when v_gone then null else c.entities end, 'gif', case when v_gone then null else c.gif end,
      'status', c.status, 'heart_count', c.heart_count,
      'hearted', p_viewer is not null and exists (select 1 from public.cm_hearts h where h.target_type = 'comment' and h.target_id = c.id and h.user_id = p_viewer),
      'at', public.cm_iso(c.created_at), 'edited_at', public.cm_iso(c.edited_at),
      'notice_id', case when p_viewer is not null and c.author_id is not distinct from p_viewer and c.status = 'hidden' then (c.moderation->>'bundle_id')::bigint else null end,
      'children', case when p_kids then coalesce((select jsonb_agg(public.cm_c03_comment_out(x.id, p_viewer, true) order by x.ord) from unnest(v_kids[1:v_inline]) with ordinality as x(id, ord)), '[]'::jsonb) else '[]'::jsonb end,
      'more_children', case when p_kids then greatest(0, coalesce(array_length(v_kids, 1), 0) - v_inline) else coalesce(array_length(v_kids, 1), 0) end
    );
  end $$;
  $f$;

  -- Hearts keep heart_count (and the hot score of a post) in step.
  execute $f$
  create or replace function public.cm_c03_hearts_count() returns trigger
    language plpgsql security definer set search_path = public as $$
  declare
    v_type text := case when tg_op = 'DELETE' then old.target_type else new.target_type end;
    v_id bigint := case when tg_op = 'DELETE' then old.target_id else new.target_id end;
    v_n integer;
  begin
    select count(*)::integer into v_n from public.cm_hearts where target_type = v_type and target_id = v_id;
    if v_type = 'post' then
      update public.cm_posts p set heart_count = v_n, hot_score = public.cm_c03_hot(v_n, p.comment_count, p.created_at) where p.id = v_id;
    else
      update public.cm_comments c set heart_count = v_n where c.id = v_id;
    end if;
    return null;
  end $$;
  $f$;
  drop trigger if exists cm_hearts_count on public.cm_hearts;
  create trigger cm_hearts_count after insert or delete on public.cm_hearts for each row execute function public.cm_c03_hearts_count();

  -- ---------------------------------------------------------------------------------------------------------------------------
  -- Write RPCs (service role)

  drop function if exists public.cm_post_create(uuid, bigint, text, text, text, jsonb, text, text, jsonb, smallint, boolean, jsonb, text, text);

  execute $f$
  create or replace function public.cm_post_create(p_actor uuid, p_space bigint, p_flair text, p_title text, p_slug text, p_body jsonb, p_body_text text,
    p_summary text default null, p_cover jsonb default null, p_spoiler_arc_ord smallint default null, p_search_opt_in boolean default false,
    p_poll jsonb default null, p_hold text default null, p_flag text default null, p_series_group_id integer default null) returns jsonb
    language plpgsql security definer set search_path = public as $$
  declare
    v_series boolean := false;
    sp public.cm_spaces%rowtype;
    v_board public.cm_channels%rowtype;
    v_pcreated timestamptz;
    v_tier text;
    v_staff boolean;
    v_words integer;
    v_gifs jsonb;
    v_cover jsonb;
    v_closes timestamptz;
    v_opts jsonb;
    v_days double precision;
    v_cap integer;
    v_retry integer;
    v_held boolean;
    v_played boolean;
    v_id bigint;
    v_fx jsonb := '{}'::jsonb;
    v_snap jsonb;
    v_g jsonb;
  begin
    perform public.cm_pre(p_actor);
    select * into sp from public.cm_spaces where id = p_space;
    if not found then perform public.cm_raise('space_not_found'); end if;
    select * into v_board from public.cm_channels where space_id = sp.id and kind = 'board';
    if not found then perform public.cm_raise('channel_not_found'); end if;
    perform public.cm_assert_not_restricted(p_actor, sp.id);
    if public.cm_role_in(sp.id, p_actor) is null then perform public.cm_raise('not_member'); end if;
    if sp.status = 'resting' then perform public.cm_raise('space_resting'); end if;
    if sp.status <> 'open' then perform public.cm_raise('space_not_open'); end if;
    v_tier := public.cm_tier(sp.id, p_actor);
    v_staff := v_tier = 'staff';
    if v_board.status <> 'open' and not v_staff then perform public.cm_raise('channel_closed', jsonb_build_object('reason', v_board.status)); end if;
    if p_flair is null or not (p_flair = any (public.cm_c03_flairs(sp.site_id, sp.kind))) then perform public.cm_raise('flair_invalid'); end if;
    if p_flair = 'Daily thread' or (p_flair = 'Meta' and not v_staff) then perform public.cm_raise('forbidden', jsonb_build_object('reason', 'flair')); end if;
    if p_title is null or char_length(p_title) < public.cm_const('titleMin') or char_length(p_title) > public.cm_const('titleMax') then perform public.cm_raise('title_invalid'); end if;
    if p_slug is null or p_slug !~ '^[a-z0-9-]{1,80}$' then perform public.cm_raise('body_invalid'); end if;
    if char_length(coalesce(p_body_text, '')) > public.cm_const('postBodyChars') then perform public.cm_raise('too_long', jsonb_build_object('limit', public.cm_const('postBodyChars'))); end if;
    v_words := public.cm_c03_words(p_body_text);
    if p_flair = 'Blog' and v_words < public.cm_const('blogMinWords') then perform public.cm_raise('blog_too_short', jsonb_build_object('limit', public.cm_const('blogMinWords'))); end if;
    v_gifs := public.cm_c03_check_doc(p_body, v_tier);
    if char_length(coalesce(p_summary, '')) > public.cm_const('summary') then perform public.cm_raise('too_long', jsonb_build_object('limit', public.cm_const('summary'))); end if;
    if p_spoiler_arc_ord is not null and (sp.site_id <> 'anime' or p_spoiler_arc_ord < 1) then perform public.cm_raise('spoiler_invalid'); end if;
    -- R-C-1: only the anime Lounge, only a published series; a spoiler line in a Lounge names its series.
    if p_series_group_id is not null then
      if to_regclass('public.series') is not null then execute 'select exists (select 1 from public.series where group_id = $1)' into v_series using p_series_group_id; end if;
      if sp.site_id <> 'anime' or sp.kind <> 'lounge' or not v_series then perform public.cm_raise('spoiler_invalid'); end if;
    end if;
    if p_spoiler_arc_ord is not null and sp.kind = 'lounge' and p_series_group_id is null then perform public.cm_raise('spoiler_invalid'); end if;
    v_cover := public.cm_c03_check_cover(p_cover);
    if p_poll is not null and p_poll <> 'null'::jsonb then
      if v_tier <> 'trusted' and not v_staff then perform public.cm_raise('poll_locked'); end if;
      v_opts := p_poll->'options';
      begin
        v_closes := (p_poll->>'closes_at')::timestamptz;
      exception when others then
        perform public.cm_raise('poll_invalid');
      end;
      if v_opts is null or jsonb_typeof(v_opts) <> 'array' or v_closes is null then perform public.cm_raise('poll_invalid'); end if;
      v_days := extract(epoch from (v_closes - now())) / 86400.0;
      if jsonb_array_length(v_opts) < public.cm_const('pollOptionMin') or jsonb_array_length(v_opts) > public.cm_const('pollOptionMax')
         or exists (select 1 from jsonb_array_elements(v_opts) e where jsonb_typeof(e) <> 'string' or btrim(e #>> '{}') = '' or char_length(e #>> '{}') > public.cm_const('pollLabel'))
         or v_days < public.cm_const('pollDaysMin') or v_days > public.cm_const('pollDaysMax') then
        perform public.cm_raise('poll_invalid');
      end if;
      if v_tier = 'trusted' and exists (select 1 from public.cm_polls pl join public.cm_posts po on po.id = pl.post_id where po.author_id = p_actor and pl.created_at > now() - interval '1 day') then
        perform public.cm_raise('rate_limited', jsonb_build_object('retry_after', 3600));
      end if;
    end if;
    v_cap := public.cm_limit_num('postsPerDay', v_tier);
    if v_cap is not null then
      v_retry := public.cm_window_retry(
        coalesce((select array_agg(created_at) from public.cm_posts where author_id = p_actor), '{}'::timestamptz[]),
        jsonb_build_array(jsonb_build_object('seconds', 86400, 'max', v_cap)));
      if v_retry > 0 then perform public.cm_raise('rate_limited', jsonb_build_object('retry_after', v_retry)); end if;
    end if;
    select created_at into v_pcreated from public.profiles where id = p_actor;
    v_played := exists (select 1 from public.plays where player_id = p_actor);
    v_held := p_hold is not null or (not v_staff and (now() - v_pcreated < make_interval(hours => public.cm_const('holdAccountHours')) or not v_played));

    insert into public.cm_posts (space_id, channel_id, site_id, author_id, author_kind, title, slug, body, body_text, word_count, summary, flair, cover, spoiler_arc_ord, series_group_id, status, search_opt_in, hot_score)
    values (sp.id, v_board.id, sp.site_id, p_actor, 'fan', p_title, p_slug, p_body, p_body_text, v_words, p_summary, p_flair, v_cover, p_spoiler_arc_ord, p_series_group_id,
            case when v_held then 'held' else 'visible' end, coalesce(p_search_opt_in, false), public.cm_c03_hot(0, 0, now()))
    returning id into v_id;
    for v_g in select value from jsonb_array_elements(v_gifs) loop
      update public.cm_gif_media set sent_count = sent_count + 1, last_sent_at = now() where provider = v_g->>'p' and gif_id = v_g->>'id';
    end loop;
    if p_poll is not null and p_poll <> 'null'::jsonb then
      insert into public.cm_polls (post_id, options, closes_at)
      select v_id, jsonb_agg(jsonb_build_object('id', ord::integer, 'label', lbl) order by ord), v_closes
        from jsonb_array_elements_text(v_opts) with ordinality as t(lbl, ord);
    end if;
    v_snap := jsonb_build_object('kind', 'post', 'title', p_title, 'body_text', left(coalesce(p_body_text, ''), 2000), 'flair', p_flair);
    if p_hold is not null then
      v_fx := public.cm_c03_filter_row(sp.site_id, sp.id, 'post', v_id::text, p_actor, p_hold, v_snap, v_fx);
    elsif v_held then
      v_fx := public.cm_c03_filter_row(sp.site_id, sp.id, 'post', v_id::text, p_actor, null, v_snap || jsonb_build_object('hold', 'new_account'), v_fx, 'other', 2);
    end if;
    if not v_held then
      update public.cm_spaces set last_activity_at = now() where id = sp.id;
      perform public.cm_c03_touch_member(sp.id, p_actor, 'post');
      if p_flag is not null then v_fx := public.cm_c03_filter_row(sp.site_id, sp.id, 'post', v_id::text, p_actor, p_flag, v_snap, v_fx); end if;
    end if;
    return jsonb_build_object('post', public.cm_c03_post_full(v_id, p_actor), 'held', v_held, 'effects', v_fx);
  end $$;
  $f$;

  execute $f$
  drop function if exists public.cm_post_edit(uuid, bigint, text, jsonb, text, text, jsonb, smallint, boolean);
  create or replace function public.cm_post_edit(p_actor uuid, p_post bigint, p_title text, p_body jsonb, p_body_text text, p_summary text default null,
    p_cover jsonb default null, p_spoiler_arc_ord smallint default null, p_search_opt_in boolean default null, p_hold text default null, p_flag text default null) returns jsonb
    language plpgsql security definer set search_path = public as $$
  declare
    p public.cm_posts%rowtype;
    v_tier text;
    v_words integer;
    v_cover jsonb;
    v_fx jsonb := '{}'::jsonb;
  begin
    perform public.cm_pre(p_actor);
    select * into p from public.cm_posts where id = p_post;
    if not found then perform public.cm_raise('not_found'); end if;
    if p.author_id is distinct from p_actor then perform public.cm_raise('not_author'); end if;
    if p.status = 'deleted' then perform public.cm_raise('not_found'); end if;
    if p.status = 'hidden' then perform public.cm_raise('forbidden', jsonb_build_object('reason', 'hidden')); end if;
    perform public.cm_assert_not_restricted(p_actor, p.space_id);
    -- F1: a filter hold is refused on an edit (nothing is published, nothing is queued); a flag files a report
    if p_hold is not null then perform public.cm_raise('edit_held'); end if;
    v_tier := public.cm_tier(p.space_id, p_actor);
    if p_title is null or char_length(p_title) < public.cm_const('titleMin') or char_length(p_title) > public.cm_const('titleMax') then perform public.cm_raise('title_invalid'); end if;
    if char_length(coalesce(p_body_text, '')) > public.cm_const('postBodyChars') then perform public.cm_raise('too_long', jsonb_build_object('limit', public.cm_const('postBodyChars'))); end if;
    v_words := public.cm_c03_words(p_body_text);
    if p.flair = 'Blog' and v_words < public.cm_const('blogMinWords') then perform public.cm_raise('blog_too_short', jsonb_build_object('limit', public.cm_const('blogMinWords'))); end if;
    perform public.cm_c03_check_doc(p_body, v_tier);
    if char_length(coalesce(p_summary, '')) > public.cm_const('summary') then perform public.cm_raise('too_long', jsonb_build_object('limit', public.cm_const('summary'))); end if;
    if p_spoiler_arc_ord is not null and (p.site_id <> 'anime' or p_spoiler_arc_ord < 1) then perform public.cm_raise('spoiler_invalid'); end if;
    if p_cover is not null then v_cover := public.cm_c03_check_cover(p_cover); end if;
    perform public.cm_rate_hit(p_actor, 'edit_post', v_tier);
    insert into public.cm_post_edits (post_id, old_title, old_body) values (p.id, p.title, p.body);
    update public.cm_posts set
      title = p_title, body = p_body, body_text = p_body_text, word_count = v_words, summary = p_summary,
      cover = case when p_cover is not null then v_cover else cover end,
      spoiler_arc_ord = coalesce(p_spoiler_arc_ord, spoiler_arc_ord),
      search_opt_in = coalesce(p_search_opt_in, search_opt_in),
      edited_at = now(), updated_at = now()
    where id = p.id;
    if p_flag is not null then
      v_fx := public.cm_c03_filter_row(p.site_id, p.space_id, 'post', p.id::text, p_actor, p_flag, jsonb_build_object('kind', 'post', 'title', p_title, 'body_text', left(coalesce(p_body_text, ''), 2000), 'flair', p.flair), v_fx);
    end if;
    return jsonb_build_object('post', public.cm_c03_post_full(p.id, p_actor), 'held', p.status = 'held', 'effects', v_fx);
  end $$;
  $f$;

  execute $f$
  create or replace function public.cm_post_delete(p_actor uuid, p_post bigint) returns jsonb
    language plpgsql security definer set search_path = public as $$
  declare
    p public.cm_posts%rowtype;
  begin
    perform public.cm_pre(p_actor);
    select * into p from public.cm_posts where id = p_post;
    if not found then perform public.cm_raise('not_found'); end if;
    if p.author_id is distinct from p_actor then perform public.cm_raise('not_author'); end if;
    if p.status = 'deleted' then perform public.cm_raise('not_found'); end if;
    update public.cm_posts set status = 'deleted', body = null, body_text = null, summary = null, indexable = false, pinned_at = null, featured_at = null, updated_at = now() where id = p.id;
    delete from public.cm_post_edits where post_id = p.id;
    return jsonb_build_object('id', p.id);
  end $$;
  $f$;

  execute $f$
  create or replace function public.cm_post_pin(p_actor uuid, p_post bigint, p_on boolean) returns jsonb
    language plpgsql security definer set search_path = public as $$
  declare
    p public.cm_posts%rowtype;
    sp public.cm_spaces%rowtype;
  begin
    perform public.cm_pre(p_actor);
    select * into p from public.cm_posts where id = p_post;
    if not found then perform public.cm_raise('not_found'); end if;
    select * into sp from public.cm_spaces where id = p.space_id;
    if public.cm_rank(public.cm_role_in(sp.id, p_actor)) < public.cm_rank('moderator') then perform public.cm_raise('forbidden'); end if;
    if p.status <> 'visible' then perform public.cm_raise('not_found'); end if;
    if p_on and p.pinned_at is null then
      if (select count(*) from public.cm_posts x where x.space_id = sp.id and x.pinned_at is not null) >= public.cm_const('boardPins') then
        perform public.cm_raise('limit_reached', jsonb_build_object('limit', public.cm_const('boardPins')));
      end if;
      update public.cm_posts set pinned_at = now() where id = p.id;
    end if;
    if not p_on then update public.cm_posts set pinned_at = null where id = p.id; end if;
    perform public.cm_audit_write(
      p_actor => p_actor, p_role => public.cm_c03_actor_role(sp.id, p_actor), p_site => sp.site_id, p_space => sp.id,
      p_action => case when p_on then 'pin' else 'unpin' end, p_target_type => 'post', p_target_id => p.id::text, p_bundle => nextval('public.cm_bundle_seq'));
    return jsonb_build_object('pinned', coalesce((select jsonb_agg(x.id order by x.id) from public.cm_posts x where x.space_id = sp.id and x.pinned_at is not null), '[]'::jsonb));
  end $$;
  $f$;

  execute $f$
  create or replace function public.cm_comment(p_actor uuid, p_post bigint, p_parent bigint default null, p_body text default null, p_entities jsonb default null,
    p_gif jsonb default null, p_hold text default null, p_flag text default null) returns jsonb
    language plpgsql security definer set search_path = public as $$
  declare
    po public.cm_posts%rowtype;
    sp public.cm_spaces%rowtype;
    par public.cm_comments%rowtype;
    v_tier text;
    v_body text := coalesce(p_body, '');
    v_mentions uuid[];
    v_gif jsonb := null;
    v_norm text;
    v_retry integer;
    v_parent_id bigint := null;
    v_depth integer := 0;
    v_reply_to uuid := null;
    v_held boolean := p_hold is not null;
    v_id bigint;
    v_fx jsonb := '{}'::jsonb;
    v_snap jsonb;
    v_payload jsonb;
    v_u uuid;
    v_comments integer;
  begin
    perform public.cm_pre(p_actor);
    select * into po from public.cm_posts where id = p_post and status = 'visible';
    if not found then perform public.cm_raise('not_found'); end if;
    select * into sp from public.cm_spaces where id = po.space_id;
    perform public.cm_assert_not_restricted(p_actor, sp.id);
    if public.cm_role_in(sp.id, p_actor) is null then perform public.cm_raise('not_member'); end if;
    if sp.status = 'resting' then perform public.cm_raise('space_resting'); end if;
    if sp.status <> 'open' then perform public.cm_raise('space_not_open'); end if;
    if po.locked_at is not null then perform public.cm_raise('post_locked'); end if;
    v_tier := public.cm_tier(sp.id, p_actor);
    if p_parent is not null then
      select * into par from public.cm_comments where id = p_parent and post_id = po.id;
      if not found or par.status <> 'visible' then perform public.cm_raise('reply_invalid'); end if;
      if par.author_id is not null and public.cm_blocked(par.author_id, p_actor) then perform public.cm_raise('blocked'); end if;
    end if;
    if char_length(v_body) > public.cm_const('commentBody') then perform public.cm_raise('too_long', jsonb_build_object('limit', public.cm_const('commentBody'))); end if;
    if v_body ~ '^\s*$' and (p_gif is null or p_gif = 'null'::jsonb) then perform public.cm_raise('body_invalid'); end if;
    v_mentions := public.cm_c03_mention_ids(sp.id, p_entities, p_actor, v_tier);
    if p_gif is not null and p_gif <> 'null'::jsonb then
      v_gif := public.cm_gif_check(p_gif, v_tier, null);
      if exists (
        select 1 from (
          select created_at, gif from public.cm_messages where author_id = p_actor
          union all
          select created_at, gif from public.cm_comments where author_id = p_actor
        ) x where x.gif->>'p' = v_gif->>'p' and x.gif->>'id' = v_gif->>'id' and x.created_at > now() - make_interval(secs => public.cm_const('duplicateWindow'))
      ) then
        perform public.cm_raise('duplicate');
      end if;
    end if;
    v_norm := public.cm_c03_norm(v_body);
    if v_norm <> '' and exists (
      select 1 from (
        select created_at, body from public.cm_messages where author_id = p_actor
        union all
        select created_at, body from public.cm_comments where author_id = p_actor
      ) x where x.body is not null and public.cm_c03_norm(x.body) = v_norm and x.created_at > now() - make_interval(secs => public.cm_const('duplicateWindow'))
    ) then
      perform public.cm_raise('duplicate');
    end if;
    v_retry := public.cm_window_retry(coalesce((select array_agg(created_at) from public.cm_comments where author_id = p_actor), '{}'::timestamptz[]), public.cm_limit_windows('comment', v_tier));
    if v_retry > 0 then perform public.cm_raise('rate_limited', jsonb_build_object('retry_after', v_retry)); end if;
    if v_gif is not null then
      v_retry := public.cm_window_retry(
        coalesce((select array_agg(t) from (
          select created_at as t from public.cm_messages where author_id = p_actor and gif is not null and gif->>'removed' is null
          union all
          select created_at from public.cm_comments where author_id = p_actor and gif is not null and gif->>'removed' is null
        ) s), '{}'::timestamptz[]), public.cm_limit_windows('gif', v_tier));
      if v_retry > 0 then perform public.cm_raise('gif_rate', jsonb_build_object('retry_after', v_retry)); end if;
    end if;
    -- Depth rule: a reply to a level-3 comment attaches to level 3 with "replying to".
    if p_parent is not null then
      v_reply_to := par.author_id;
      if par.depth = 2 then v_parent_id := par.parent_id; v_depth := 2;
      else v_parent_id := par.id; v_depth := par.depth + 1; end if;
    end if;
    insert into public.cm_comments (post_id, space_id, site_id, author_id, parent_id, depth, reply_to_user, body, entities, gif, status)
    values (po.id, sp.id, sp.site_id, p_actor, v_parent_id, v_depth, v_reply_to, nullif(v_body, ''), p_entities, v_gif, case when v_held then 'held' else 'visible' end)
    returning id into v_id;
    if v_gif is not null then
      update public.cm_gif_media set sent_count = sent_count + 1, last_sent_at = now() where provider = v_gif->>'p' and gif_id = v_gif->>'id';
    end if;
    v_snap := jsonb_build_object('kind', 'comment', 'body', nullif(v_body, ''), 'gif', v_gif, 'post_id', po.id);
    if p_hold is not null then v_fx := public.cm_c03_filter_row(sp.site_id, sp.id, 'comment', v_id::text, p_actor, p_hold, v_snap, v_fx); end if;
    if not v_held then
      update public.cm_posts set comment_count = comment_count + 1, last_activity_at = now(), hot_score = public.cm_c03_hot(heart_count, comment_count + 1, created_at) where id = po.id;
      update public.cm_spaces set last_activity_at = now() where id = sp.id;
      perform public.cm_c03_touch_member(sp.id, p_actor, 'message');
      if p_flag is not null then v_fx := public.cm_c03_filter_row(sp.site_id, sp.id, 'comment', v_id::text, p_actor, p_flag, v_snap, v_fx); end if;
      v_payload := jsonb_build_object('space_id', sp.id, 'post_id', po.id, 'comment_id', v_id);
      if p_parent is not null and par.author_id is not null then
        if public.cm_notify(par.author_id, 'cm_reply', sp.site_id, 'reply:comment:' || par.id, p_actor, 'comment:' || v_id, v_payload, true, sp.id) then
          v_fx := public.cm_fx_add(v_fx, 'pings', jsonb_build_object('user_id', par.author_id, 'type', 'cm_reply'));
        end if;
      elsif p_parent is null and po.author_id is not null then
        if public.cm_notify(po.author_id, 'cm_comment', sp.site_id, 'comment:post:' || po.id, p_actor, 'comment:' || v_id, v_payload, true, sp.id) then
          v_fx := public.cm_fx_add(v_fx, 'pings', jsonb_build_object('user_id', po.author_id, 'type', 'cm_comment'));
        end if;
      end if;
      foreach v_u in array v_mentions loop
        if p_parent is not null and v_u is not distinct from par.author_id then continue; end if;
        if public.cm_notify(v_u, 'cm_mention', sp.site_id, 'mention:comment:' || v_id, p_actor, 'comment:' || v_id, v_payload, true, sp.id) then
          v_fx := public.cm_fx_add(v_fx, 'pings', jsonb_build_object('user_id', v_u, 'type', 'cm_mention'));
        end if;
      end loop;
    end if;
    select comment_count into v_comments from public.cm_posts where id = po.id;
    return jsonb_build_object('comment', public.cm_c03_comment_out(v_id, p_actor, false), 'held', v_held, 'post_comment_count', v_comments, 'effects', v_fx);
  end $$;
  $f$;

  execute $f$
  drop function if exists public.cm_comment_edit(uuid, bigint, text, jsonb, boolean);
  create or replace function public.cm_comment_edit(p_actor uuid, p_comment bigint, p_body text, p_entities jsonb default null, p_remove_gif boolean default false, p_hold text default null, p_flag text default null) returns jsonb
    language plpgsql security definer set search_path = public as $$
  declare
    c public.cm_comments%rowtype;
    v_body text := coalesce(p_body, '');
    v_keep boolean;
    v_fx jsonb := '{}'::jsonb;
  begin
    perform public.cm_pre(p_actor);
    select * into c from public.cm_comments where id = p_comment;
    if not found then perform public.cm_raise('not_found'); end if;
    if c.author_id is distinct from p_actor then perform public.cm_raise('not_author'); end if;
    if c.status = 'deleted' then perform public.cm_raise('not_found'); end if;
    if c.status = 'hidden' then perform public.cm_raise('forbidden', jsonb_build_object('reason', 'hidden')); end if;
    perform public.cm_assert_not_restricted(p_actor, c.space_id);
    if p_hold is not null then perform public.cm_raise('edit_held'); end if;
    if now() - c.created_at > make_interval(secs => public.cm_const('editWindowComment')) then perform public.cm_raise('edit_window'); end if;
    if char_length(v_body) > public.cm_const('commentBody') then perform public.cm_raise('too_long', jsonb_build_object('limit', public.cm_const('commentBody'))); end if;
    v_keep := not coalesce(p_remove_gif, false) and c.gif is not null and c.gif->>'removed' is null;
    if v_body ~ '^\s*$' and not v_keep then perform public.cm_raise('body_invalid'); end if;
    perform public.cm_rate_hit(p_actor, 'edit_comment', public.cm_tier(c.space_id, p_actor));
    update public.cm_comments set
      body = v_body, entities = coalesce(p_entities, entities), gif = case when coalesce(p_remove_gif, false) then null else gif end, edited_at = now()
    where id = c.id returning * into c;
    if p_flag is not null then
      v_fx := public.cm_c03_filter_row(c.site_id, c.space_id, 'comment', c.id::text, p_actor, p_flag, jsonb_build_object('kind', 'comment', 'body', nullif(v_body, ''), 'gif', c.gif, 'post_id', c.post_id), v_fx);
    end if;
    return jsonb_build_object('comment', public.cm_c03_comment_out(c.id, p_actor, false), 'effects', v_fx);
  end $$;
  $f$;

  execute $f$
  create or replace function public.cm_comment_delete(p_actor uuid, p_comment bigint) returns jsonb
    language plpgsql security definer set search_path = public as $$
  declare
    c public.cm_comments%rowtype;
  begin
    perform public.cm_pre(p_actor);
    select * into c from public.cm_comments where id = p_comment;
    if not found then perform public.cm_raise('not_found'); end if;
    if c.author_id is distinct from p_actor then perform public.cm_raise('not_author'); end if;
    if c.status = 'deleted' then perform public.cm_raise('not_found'); end if;
    if c.status = 'visible' then update public.cm_posts set comment_count = greatest(0, comment_count - 1) where id = c.post_id; end if;
    update public.cm_comments set status = 'deleted', body = null, gif = null, entities = null where id = c.id;
    return jsonb_build_object('id', c.id, 'post_id', c.post_id);
  end $$;
  $f$;

  execute $f$
  create or replace function public.cm_heart(p_actor uuid, p_target_type text, p_target_id bigint, p_on boolean) returns jsonb
    language plpgsql security definer set search_path = public as $$
  declare
    v_status text;
    v_space bigint;
    v_author uuid;
    v_count integer;
  begin
    perform public.cm_pre(p_actor);
    if p_target_type = 'post' then select status, space_id, author_id into v_status, v_space, v_author from public.cm_posts where id = p_target_id;
    elsif p_target_type = 'comment' then select status, space_id, author_id into v_status, v_space, v_author from public.cm_comments where id = p_target_id;
    end if;
    if v_status is null then perform public.cm_raise('not_found'); end if;
    if v_status <> 'visible' then perform public.cm_raise('not_found'); end if;
    perform public.cm_assert_not_restricted(p_actor, v_space);
    if public.cm_role_in(v_space, p_actor) is null then perform public.cm_raise('not_member'); end if;
    if v_author is not null and public.cm_blocked(v_author, p_actor) then perform public.cm_raise('blocked'); end if;
    if p_on then
      if not exists (select 1 from public.cm_hearts where target_type = p_target_type and target_id = p_target_id and user_id = p_actor) then
        perform public.cm_rate_hit(p_actor, 'heart', public.cm_tier(v_space, p_actor));
      end if;
      insert into public.cm_hearts (target_type, target_id, user_id) values (p_target_type, p_target_id, p_actor) on conflict (target_type, target_id, user_id) do nothing;
    else
      delete from public.cm_hearts where target_type = p_target_type and target_id = p_target_id and user_id = p_actor;
    end if;
    select count(*)::integer into v_count from public.cm_hearts where target_type = p_target_type and target_id = p_target_id;
    return jsonb_build_object('target_type', p_target_type, 'target_id', p_target_id, 'count', v_count, 'hearted', p_on);
  end $$;
  $f$;

  execute $f$
  create or replace function public.cm_poll_vote(p_actor uuid, p_poll bigint, p_option_id smallint) returns jsonb
    language plpgsql security definer set search_path = public as $$
  declare
    pl public.cm_polls%rowtype;
    po public.cm_posts%rowtype;
  begin
    perform public.cm_pre(p_actor);
    select * into pl from public.cm_polls where id = p_poll;
    if not found then perform public.cm_raise('not_found'); end if;
    select * into po from public.cm_posts where id = pl.post_id and status = 'visible';
    if not found then perform public.cm_raise('not_found'); end if;
    perform public.cm_assert_not_restricted(p_actor, po.space_id);
    if public.cm_role_in(po.space_id, p_actor) is null then perform public.cm_raise('not_member'); end if;
    if pl.closes_at <= now() then perform public.cm_raise('poll_closed'); end if;
    if exists (select 1 from public.cm_poll_votes where poll_id = pl.id and user_id = p_actor) then perform public.cm_raise('already_voted'); end if;
    if not exists (select 1 from jsonb_array_elements(pl.options) o where (o->>'id')::integer = p_option_id) then perform public.cm_raise('option_invalid'); end if;
    insert into public.cm_poll_votes (poll_id, user_id, option_id) values (pl.id, p_actor, p_option_id);
    return jsonb_build_object('poll', public.cm_c03_poll_out(pl.id, p_actor));
  end $$;
  $f$;

  -- ---------------------------------------------------------------------------------------------------------------------------
  -- Read RPCs (anon and authenticated; auth.uid() is the viewer)

  execute $f$
  create or replace function public.cm_board(p_space bigint, p_sort text default 'new', p_window text default null, p_flair text default null, p_q text default null,
    p_cursor text default null, p_limit integer default 20) returns jsonb
    language plpgsql stable security definer set search_path = public as $$
  declare
    v_viewer uuid := auth.uid();
    sp public.cm_spaces%rowtype;
    v_sort text := coalesce(p_sort, 'new');
    v_limit integer := least(greatest(coalesce(p_limit, public.cm_const('boardPage')), 1), public.cm_const('boardPage'));
    v_start integer := case when p_cursor ~ '^[0-9]+$' then p_cursor::integer else 0 end;
    v_win interval := case p_window when 'week' then interval '7 days' when 'month' then interval '30 days' else null end;
    v_ids bigint[];
    v_total integer;
    v_q text := lower(p_q);
  begin
    select * into sp from public.cm_spaces where id = p_space;
    if not found or sp.status = 'closed' then perform public.cm_raise('space_not_found'); end if;
    select coalesce(array_agg(x.id order by x.rn), '{}'::bigint[]), count(*)::integer into v_ids, v_total from (
      select p.id, row_number() over (order by
        case when v_sort = 'new' and p.pinned_at is not null then 0 else 1 end,
        case v_sort when 'hot' then p.hot_score when 'top' then p.heart_count::double precision else extract(epoch from p.created_at) end desc,
        p.id desc) as rn
        from public.cm_posts p
       where p.space_id = sp.id and p.status not in ('deleted', 'hidden') and public.cm_c03_seen(p.status, p.author_id, v_viewer)
         and (p_flair is null or p.flair = p_flair)
         and (v_q is null or position(v_q in lower(p.title)) > 0 or position(v_q in lower(coalesce(p.body_text, ''))) > 0)
         and (v_sort <> 'top' or v_win is null or now() - p.created_at <= v_win)
    ) x;
    return jsonb_build_object(
      'posts', coalesce((select jsonb_agg(public.cm_c03_post_card(i, v_viewer) order by ord) from unnest(v_ids[v_start + 1 : v_start + v_limit]) with ordinality as t(i, ord)), '[]'::jsonb),
      'next_cursor', case when v_start + v_limit < v_total then (v_start + v_limit)::text else null end);
  end $$;
  $f$;

  execute $f$
  create or replace function public.cm_get_post(p_post bigint) returns jsonb
    language plpgsql stable security definer set search_path = public as $$
  declare
    v_viewer uuid := auth.uid();
    p public.cm_posts%rowtype;
  begin
    select * into p from public.cm_posts where id = p_post;
    if not found or not public.cm_c03_seen(p.status, p.author_id, v_viewer) then return null; end if;
    if exists (select 1 from public.cm_spaces s where s.id = p.space_id and s.status = 'closed') then return null; end if;
    return public.cm_c03_post_full(p.id, v_viewer);
  end $$;
  $f$;

  execute $f$
  create or replace function public.cm_post_comments(p_post bigint, p_sort text default 'top', p_cursor text default null, p_limit integer default 50) returns jsonb
    language plpgsql stable security definer set search_path = public as $$
  declare
    v_viewer uuid := auth.uid();
    p public.cm_posts%rowtype;
    v_limit integer := least(greatest(coalesce(p_limit, public.cm_const('commentTopLevelPage')), 1), public.cm_const('historyMax'));
    v_start integer := case when p_cursor ~ '^[0-9]+$' then p_cursor::integer else 0 end;
    v_ids bigint[];
    v_total integer;
  begin
    select * into p from public.cm_posts where id = p_post;
    if not found or not public.cm_c03_seen(p.status, p.author_id, v_viewer) then
      return jsonb_build_object('comments', '[]'::jsonb, 'next_cursor', null, 'total', 0);
    end if;
    select coalesce(array_agg(x.id order by x.rn), '{}'::bigint[]), count(*)::integer into v_ids, v_total from (
      select c.id, row_number() over (order by
        case when p_sort = 'new' then -extract(epoch from c.created_at) else -c.heart_count::double precision end,
        case when p_sort = 'new' then 0 else extract(epoch from c.created_at) end,
        c.id) as rn
        from public.cm_comments c where c.post_id = p.id and c.depth = 0 and public.cm_c03_seen(c.status, c.author_id, v_viewer)
    ) x;
    return jsonb_build_object(
      'comments', coalesce((select jsonb_agg(public.cm_c03_comment_out(i, v_viewer, true) order by ord) from unnest(v_ids[v_start + 1 : v_start + v_limit]) with ordinality as t(i, ord)), '[]'::jsonb),
      'next_cursor', case when v_start + v_limit < v_total then (v_start + v_limit)::text else null end,
      'total', p.comment_count);
  end $$;
  $f$;

  execute $f$
  create or replace function public.cm_comment_children(p_parent bigint, p_cursor text default null, p_limit integer default 20) returns jsonb
    language plpgsql stable security definer set search_path = public as $$
  declare
    v_viewer uuid := auth.uid();
    v_kids bigint[];
    v_start integer := case when p_cursor ~ '^[0-9]+$' then p_cursor::integer else public.cm_const('commentChildrenInline') end;
    v_limit integer := least(greatest(coalesce(p_limit, 20), 1), public.cm_const('historyMax'));
  begin
    if not exists (select 1 from public.cm_comments where id = p_parent) then
      return jsonb_build_object('comments', '[]'::jsonb, 'next_cursor', null);
    end if;
    select coalesce(array_agg(k.id order by k.created_at, k.id), '{}'::bigint[]) into v_kids
      from public.cm_comments k where k.parent_id = p_parent and public.cm_c03_seen(k.status, k.author_id, v_viewer);
    return jsonb_build_object(
      'comments', coalesce((select jsonb_agg(public.cm_c03_comment_out(i, v_viewer, true) order by ord) from unnest(v_kids[v_start + 1 : v_start + v_limit]) with ordinality as t(i, ord)), '[]'::jsonb),
      'next_cursor', case when v_start + v_limit < coalesce(array_length(v_kids, 1), 0) then (v_start + v_limit)::text else null end);
  end $$;
  $f$;

  -- R-C-2: the post a legacy URL points at (imported posts carry legacy_ref 'thread:<id>' or 'blog:<id>', C08). A held post is not found.
  execute $f$
  create or replace function public.cm_legacy_post(p_ref text) returns jsonb
    language sql stable security definer set search_path = public as $$
    select jsonb_build_object('space_slug', s.slug, 'post_id', p.id, 'slug', p.slug, 'status', p.status)
      from public.cm_posts p join public.cm_spaces s on s.id = p.space_id where p.legacy_ref = p_ref and p.status <> 'held'
  $$;
  $f$;

  -- R-C-7: the fan's own posts, comments and messages, newest first, at most 2000 of each (the route limits the calls: bucket export).
  execute $f$
  create or replace function public.cm_my_export(p_actor uuid) returns jsonb
    language plpgsql security definer set search_path = public as $$
  begin
    perform public.cm_pre(p_actor);
    return jsonb_build_object(
      'generated_at', public.cm_iso(now()),
      'truncated', (select count(*) from public.cm_posts where author_id = p_actor) > 2000 or (select count(*) from public.cm_comments where author_id = p_actor) > 2000
                   or (select count(*) from public.cm_messages where author_id = p_actor) > 2000,
      'posts', coalesce((select jsonb_agg(jsonb_build_object('id', z.id, 'space_slug', z.slug, 'title', z.title, 'flair', z.flair, 'body_text', z.body_text, 'status', z.status, 'created_at', public.cm_iso(z.created_at)) order by z.id desc)
                           from (select p.id, s.slug, p.title, p.flair, p.body_text, p.status, p.created_at from public.cm_posts p join public.cm_spaces s on s.id = p.space_id
                                  where p.author_id = p_actor order by p.id desc limit 2000) z), '[]'::jsonb),
      'comments', coalesce((select jsonb_agg(jsonb_build_object('id', z.id, 'post_id', z.post_id, 'body', z.body, 'status', z.status, 'created_at', public.cm_iso(z.created_at)) order by z.id desc)
                              from (select c.id, c.post_id, c.body, c.status, c.created_at from public.cm_comments c where c.author_id = p_actor order by c.id desc limit 2000) z), '[]'::jsonb),
      'messages', coalesce((select jsonb_agg(jsonb_build_object('id', z.id, 'channel_id', z.channel_id, 'space_slug', z.slug, 'body', z.body, 'status', z.status, 'created_at', public.cm_iso(z.created_at)) order by z.id desc)
                              from (select m.id, m.channel_id, s.slug, m.body, m.status, m.created_at from public.cm_messages m join public.cm_spaces s on s.id = m.space_id
                                     where m.author_id = p_actor order by m.id desc limit 2000) z), '[]'::jsonb));
  end $$;
  $f$;

  -- ---------------------------------------------------------------------------------------------------------------------------
  -- Grants: the helpers to nobody, the write RPCs to the service role, the reads to anon and authenticated.
  for v_missing in select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'cm\_c03\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', v_missing);
  end loop;
  foreach v_missing in array array['cm_post_create', 'cm_post_edit', 'cm_post_delete', 'cm_post_pin', 'cm_comment', 'cm_comment_edit', 'cm_comment_delete', 'cm_heart', 'cm_poll_vote', 'cm_my_export'] loop
    perform public.cm_grant_fn(v_missing, 'service');
  end loop;
  foreach v_missing in array array['cm_board', 'cm_get_post', 'cm_post_comments', 'cm_comment_children', 'cm_legacy_post'] loop
    perform public.cm_grant_fn(v_missing, 'public');
  end loop;

  -- ---------------------------------------------------------------------------------------------------------------------------
  -- Self-check: the file leaves what it promises.
  select count(*) into v_n from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relrowsecurity
     and relname in ('cm_posts', 'cm_post_edits', 'cm_comments', 'cm_hearts', 'cm_polls', 'cm_poll_votes');
  if v_n <> 6 then raise exception 'C03 self-check: % of 6 tables have RLS on', v_n; end if;
  select count(*) into v_n from pg_constraint where conname in ('cm_comments_gif_shape', 'cm_comments_has_content');
  if v_n <> 2 then raise exception 'C03 self-check: the comment GIF constraints are missing'; end if;
  select count(*) into v_n from pg_indexes where schemaname = 'public' and tablename = 'cm_posts' and indexdef ilike '%using gin%';
  if v_n <> 1 then raise exception 'C03 self-check: the GIN index of cm_posts is missing'; end if;
  select count(*) into v_n from pg_proc where pronamespace = 'public'::regnamespace
     and proname in ('cm_post_create', 'cm_post_edit', 'cm_post_delete', 'cm_post_pin', 'cm_comment', 'cm_comment_edit', 'cm_comment_delete', 'cm_heart', 'cm_poll_vote', 'cm_my_export', 'cm_legacy_post', 'cm_board', 'cm_get_post', 'cm_post_comments', 'cm_comment_children');
  if v_n <> 15 then raise exception 'C03 self-check: % of 15 RPCs exist', v_n; end if;
  if has_function_privilege('authenticated', 'public.cm_post_create(uuid,bigint,text,text,text,jsonb,text,text,jsonb,smallint,boolean,jsonb,text,text,integer)', 'execute')
     or has_function_privilege('anon', 'public.cm_comment(uuid,bigint,bigint,text,jsonb,jsonb,text,text)', 'execute') then
    raise exception 'C03 self-check: a write RPC is executable by a browser role';
  end if;
  if not has_function_privilege('anon', 'public.cm_board(bigint,text,text,text,text,text,integer)', 'execute') then
    raise exception 'C03 self-check: cm_board is not executable by anon';
  end if;
end $cm03$;
