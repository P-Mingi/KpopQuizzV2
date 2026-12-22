-- C04-safety.sql (COMMUNITY-1, lane A: reports, moderation, appeals, filters, GIF blocks)
--
-- What:   creates the nine safety tables cm_reports, cm_appeals, cm_blocks, cm_filter_terms, cm_filter_hits, cm_link_allow, cm_gif_blocks, cm_rate_buckets and cm_filter_proposals (RLS on;
--         the fan reads only his own appeals and blocks, everyone reads the link allowlist), seeds the owner-reviewed starter filter terms of lane D
--         (238 rows) and the 8 base domains of plan 9.2, and creates the functions of moderation: the internal cm_mod_apply (correction 1) and
--         cm_filter_report, then cm_report (auto-hide), cm_filter_hit, cm_block, cm_mod_act (corrections 1 and 2: one decision, one bundle, one notice), cm_mod_undo,
--         cm_queue_claim, cm_queue, cm_queue_item, cm_appeal and cm_appeal_decide (correction 3), cm_my_notice, cm_my_reports, cm_my_blocks, cm_audit, cm_member_list,
--         cm_member_note, cm_staff_list, cm_sanction_list, cm_filter_upsert, cm_filter_list, cm_link_upsert and the GIF block family of 17.5 (cm_gif_block with its
--         tombstone pass over messages, comments and post bodies, cm_gif_unblock, cm_gif_term_upsert, cm_gif_blocklist, cm_rate_take).
-- Why:    docs/community/PLAN-community.md 9.3 to 9.6, 11.4, 17.5 to 17.8 and docs/community/CONTRACT.md sections 2 and 4. Every function is the SQL port of the
--         fake store (apps/quiz/src/lib/community/fake-store.ts): same checks in the same order, same errors, same result JSON.
-- Rows:   inserts 238 cm_filter_terms rows (private_life 71, sasaeng 45, self_harm 45, contact 36, sexual_idol 34, spam 7) and 8 cm_link_allow rows;
--         nothing else is inserted and no existing table or column is changed (cm_mod_actions already carries the 42 actions and the target types of C01).
-- Needs:  C01, C02 (cm_messages, cm_gif_media), C03 (cm_posts, cm_comments); public.profiles, public.sites, public.creator_notifications.
-- WHEN:   apply by the owner after a backup, never between 23:50 and 00:30 UTC, after C01 to C03; then the Verify lines.
-- Verify: select count(*) from pg_class where relnamespace = 'public'::regnamespace and relname in ('cm_reports','cm_appeals','cm_blocks','cm_filter_terms','cm_filter_hits','cm_link_allow','cm_gif_blocks','cm_rate_buckets','cm_filter_proposals') and relrowsecurity;   expect 9
-- Verify: select category, count(*) from public.cm_filter_terms group by category order by category;   expect contact 36, private_life 71, sasaeng 45, self_harm 45, sexual_idol 34, spam 7 (more when the owner added terms)
-- Verify: inside a rolled-back block, two cm_filter_propose calls for the same term, language and category (or the same domain and site) while the first is pending: the second raises cm:duplicate; after the first is decided it is accepted again.
-- Verify: select count(*) from public.cm_link_allow where site_id is null;   expect 8 (more when the owner added domains)
-- Verify: select has_function_privilege('authenticated', 'public.cm_gif_block(uuid,text,text,text,text,bigint)', 'execute');   expect f
-- Verify: select has_function_privilege('authenticated', 'public.cm_mod_apply(uuid,text,text,bigint,text,text,text,uuid,text,text,boolean,integer,bigint,bigint,bigint,jsonb,jsonb)', 'execute'), has_function_privilege('service_role', 'public.cm_mod_apply(uuid,text,text,bigint,text,text,text,uuid,text,text,boolean,integer,bigint,bigint,bigint,jsonb,jsonb)', 'execute');   expect f, f
-- Verify: select pg_get_constraintdef(oid) like '%gif_block%' from pg_constraint where conname = 'cm_mod_actions_action_check';   expect t
-- Verify: select count(*) from pg_indexes where schemaname = 'public' and indexname in ('cm_reports_one_per_reporter_idx', 'cm_appeals_bundle_user_key', 'cm_gif_blocks_gif_active_idx', 'cm_gif_blocks_term_active_idx');   expect 4
-- Verify: select pg_get_functiondef('public.cm_staff_list(uuid,bigint)'::regprocedure) like '%''appeals_against'', v_ap, ''appeals_reversed'', v_rev%';   expect t (R-D-31: each staff row carries the decided appeals against the fan's own actions and how many were reversed)
-- Verify: inside a rolled-back block (tests/t05-gifs.sql does it): cm_gif_block on a fixture GIF used by 1 message, 1 comment and 1 post returns places = 3 and leaves 0 rows whose gif->>'id' is that id without removed.
-- Verify: select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'cm_appeals' and column_name = 'owner_decision';   expect 1 (CM-1b MOD3: the owner reviews an appeal against a decision the owner took; cm_my_notice carries appeal.owner_decision)
-- Undo:   C04-safety.rollback.sql (refused while cm_reports, cm_appeals, cm_blocks or cm_gif_blocks holds a row)
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $cm04$
begin
  perform set_config('lock_timeout', '5s', true);

  -- Preconditions.
  if to_regclass('public.cm_mod_actions') is null or to_regclass('public.cm_sanctions') is null or to_regclass('public.cm_spaces') is null then raise exception 'C04: C01 is not applied'; end if;
  if to_regclass('public.cm_messages') is null or to_regclass('public.cm_gif_media') is null then raise exception 'C04: C02 is not applied'; end if;
  if to_regclass('public.cm_posts') is null or to_regclass('public.cm_comments') is null then raise exception 'C04: C03 is not applied'; end if;
  if to_regprocedure('public.cm_raise(text,jsonb)') is null or to_regprocedure('public.cm_notify(uuid,text,text,text,uuid,text,jsonb,boolean,bigint)') is null then raise exception 'C04: the C01 helpers are missing'; end if;
  if to_regclass('public.cm_bundle_seq') is null then raise exception 'C04: public.cm_bundle_seq is missing (C01)'; end if;
  if pg_get_constraintdef((select oid from pg_constraint where conname = 'cm_mod_actions_action_check' and conrelid = 'public.cm_mod_actions'::regclass)) not like '%gif_unblock%' then
    raise exception 'C04: cm_mod_actions_action_check lacks the GIF actions (C01 of this lot)';
  end if;

  -- Tables.
  if to_regclass('public.cm_reports') is null then
    create table public.cm_reports (
      id bigint generated always as identity primary key,
      site_id text not null constraint cm_reports_site_id_fkey references public.sites(id),
      space_id bigint constraint cm_reports_space_id_fkey references public.cm_spaces(id) on delete set null,
      target_type text not null constraint cm_reports_target_type_check check (target_type in ('message', 'post', 'comment', 'member', 'space', 'url')),
      target_id text not null,
      target_author uuid,
      snapshot jsonb not null default '{}'::jsonb,
      reporter_id uuid constraint cm_reports_reporter_id_fkey references public.profiles(id) on delete set null,
      notifier jsonb,
      reason text not null constraint cm_reports_reason_check check (reason in ('insult', 'hate', 'sexual', 'minor_risk', 'private_life', 'sasaeng', 'spam', 'spoiler', 'lyrics', 'self_harm', 'illegal', 'impersonation', 'other')),
      details text constraint cm_reports_details_check check (char_length(details) <= 500),
      priority smallint not null constraint cm_reports_priority_check check (priority between 0 and 3),
      status text not null default 'open' constraint cm_reports_status_check check (status in ('open', 'actioned', 'dismissed', 'escalated')),
      is_notice boolean not null default false,
      source text not null default 'fan' constraint cm_reports_source_check check (source in ('fan', 'notice', 'filter')),
      filter_category text constraint cm_reports_filter_category_check check (filter_category in ('abuse', 'sexual_idol', 'private_life', 'sasaeng', 'contact', 'self_harm', 'lyrics', 'spam')),
      ip_hash text,
      assigned_to uuid constraint cm_reports_assigned_to_fkey references public.profiles(id) on delete set null,
      resolved_by uuid constraint cm_reports_resolved_by_fkey references public.profiles(id) on delete set null,
      resolved_at timestamptz,
      action_id bigint,
      legal_hold boolean not null default false,
      created_at timestamptz not null default now()
    );
  end if;
  create unique index if not exists cm_reports_one_per_reporter_idx on public.cm_reports (target_type, target_id, reporter_id) where reporter_id is not null;
  create index if not exists cm_reports_site_queue_idx on public.cm_reports (site_id, status, priority, created_at);
  create index if not exists cm_reports_space_queue_idx on public.cm_reports (space_id, status, priority, created_at);
  create index if not exists cm_reports_target_idx on public.cm_reports (target_type, target_id);
  create index if not exists cm_reports_reporter_idx on public.cm_reports (reporter_id, created_at desc) where reporter_id is not null;

  if to_regclass('public.cm_appeals') is null then
    create table public.cm_appeals (
      id bigint generated always as identity primary key,
      bundle_id bigint not null,
      action_id bigint not null constraint cm_appeals_action_id_fkey references public.cm_mod_actions(id) on delete cascade,
      user_id uuid not null constraint cm_appeals_user_id_fkey references public.profiles(id) on delete cascade,
      body text not null constraint cm_appeals_body_check check (char_length(body) between 1 and 1000),
      status text not null default 'open' constraint cm_appeals_status_check check (status in ('open', 'upheld', 'reversed')),
      assigned_to uuid constraint cm_appeals_assigned_to_fkey references public.profiles(id) on delete set null,
      due_at timestamptz not null,
      decided_by uuid constraint cm_appeals_decided_by_fkey references public.profiles(id) on delete set null,
      decided_at timestamptz,
      decision_note text constraint cm_appeals_decision_note_check check (char_length(decision_note) <= 500),
      created_at timestamptz not null default now()
    );
  end if;
  -- CM-1b MOD3: true when the decision under appeal was taken by the site owner; the owner then reviews it again and the fan is told so.
  alter table public.cm_appeals add column if not exists owner_decision boolean not null default false;
  create unique index if not exists cm_appeals_bundle_user_key on public.cm_appeals (bundle_id, user_id);
  create index if not exists cm_appeals_status_idx on public.cm_appeals (status, created_at);
  create index if not exists cm_appeals_assigned_idx on public.cm_appeals (assigned_to, status);

  if to_regclass('public.cm_blocks') is null then
    create table public.cm_blocks (
      id bigint generated always as identity primary key,
      user_id uuid not null constraint cm_blocks_user_id_fkey references public.profiles(id) on delete cascade,
      other_id uuid not null constraint cm_blocks_other_id_fkey references public.profiles(id) on delete cascade,
      kind text not null constraint cm_blocks_kind_check check (kind in ('mute', 'block')),
      created_at timestamptz not null default now(),
      constraint cm_blocks_user_other_key unique (user_id, other_id),
      constraint cm_blocks_not_self_check check (user_id <> other_id)
    );
  end if;

  if to_regclass('public.cm_filter_terms') is null then
    create table public.cm_filter_terms (
      id bigint generated always as identity primary key,
      term text not null,
      lang text not null constraint cm_filter_terms_lang_check check (lang in ('en', 'fr', 'es', 'id', 'pt', 'ko')),
      category text not null constraint cm_filter_terms_category_check check (category in ('abuse', 'sexual_idol', 'private_life', 'sasaeng', 'contact', 'self_harm', 'lyrics', 'spam')),
      action text not null constraint cm_filter_terms_action_check check (action in ('block', 'hold', 'flag', 'care')),
      near_name boolean not null default false,
      note text,
      created_by uuid constraint cm_filter_terms_created_by_fkey references public.profiles(id) on delete set null,
      created_at timestamptz not null default now(),
      constraint cm_filter_terms_term_category_key unique (term, category)
    );
  end if;

  if to_regclass('public.cm_filter_hits') is null then
    create table public.cm_filter_hits (
      id bigint generated always as identity primary key,
      user_id uuid not null constraint cm_filter_hits_user_id_fkey references public.profiles(id) on delete cascade,
      category text not null constraint cm_filter_hits_category_check check (category in ('abuse', 'sexual_idol', 'private_life', 'sasaeng', 'contact', 'self_harm', 'lyrics', 'spam', 'link', 'gif_term')),
      channel_kind text not null constraint cm_filter_hits_channel_kind_check check (channel_kind in ('chat', 'event', 'board', 'comment', 'mod', 'gif_alt', 'gif_search', 'gif_meta')),
      at timestamptz not null default now()
    );
  end if;
  create index if not exists cm_filter_hits_user_idx on public.cm_filter_hits (user_id, at desc);

  if to_regclass('public.cm_link_allow') is null then
    create table public.cm_link_allow (
      id bigint generated always as identity primary key,
      domain text not null constraint cm_link_allow_domain_check check (domain ~ '^[a-z0-9.-]+$'),
      site_id text constraint cm_link_allow_site_id_fkey references public.sites(id),
      note text,
      added_by uuid constraint cm_link_allow_added_by_fkey references public.profiles(id) on delete set null,
      added_at timestamptz not null default now()
    );
  end if;
  create unique index if not exists cm_link_allow_domain_site_key on public.cm_link_allow (domain, coalesce(site_id, ''));

  if to_regclass('public.cm_gif_blocks') is null then
    create table public.cm_gif_blocks (
      id bigint generated always as identity primary key,
      kind text not null constraint cm_gif_blocks_kind_check check (kind in ('gif', 'term')),
      provider text constraint cm_gif_blocks_provider_check check (provider in ('klipy', 'fixture')),
      gif_id text constraint cm_gif_blocks_gif_id_check check (gif_id ~ '^[A-Za-z0-9_-]{1,64}$'),
      term text constraint cm_gif_blocks_term_check check (char_length(term) <= 50),
      rule text constraint cm_gif_blocks_rule_check check (rule in ('R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8', 'R9', 'R10', 'S1', 'S2', 'S3', 'LAW')),
      reason text constraint cm_gif_blocks_reason_check check (char_length(reason) <= 500),
      places_removed integer not null default 0,
      action_id bigint,
      created_by uuid constraint cm_gif_blocks_created_by_fkey references public.profiles(id) on delete set null,
      created_at timestamptz not null default now(),
      lifted_at timestamptz,
      lifted_by uuid constraint cm_gif_blocks_lifted_by_fkey references public.profiles(id) on delete set null,
      constraint cm_gif_blocks_shape_check check ((kind = 'gif' and gif_id is not null and provider is not null) or (kind = 'term' and term is not null))
    );
  end if;
  create unique index if not exists cm_gif_blocks_gif_active_idx on public.cm_gif_blocks (provider, gif_id) where kind = 'gif' and lifted_at is null;
  create unique index if not exists cm_gif_blocks_term_active_idx on public.cm_gif_blocks (term) where kind = 'term' and lifted_at is null;

  if to_regclass('public.cm_rate_buckets') is null then
    create table public.cm_rate_buckets (
      id bigint generated always as identity primary key,
      user_id uuid not null constraint cm_rate_buckets_user_id_fkey references public.profiles(id) on delete cascade,
      bucket text not null constraint cm_rate_buckets_bucket_check check (bucket in ('gif_search', 'gif_search_day', 'gif_trending', 'export')),
      window_start timestamptz not null,
      hits integer not null default 0,
      constraint cm_rate_buckets_window_key unique (user_id, bucket, window_start)
    );
  end if;

  -- Row level security (11.3): reads through redacting RPCs, except the fan's own appeals and blocks and the public link allowlist.
  if to_regclass('public.cm_notice_hits') is null then
    create table public.cm_notice_hits (
      key text not null constraint cm_notice_hits_key_check check (char_length(key) between 16 and 128),
      window_s integer not null,
      window_start timestamptz not null,
      hits integer not null default 0,
      primary key (key, window_s, window_start)
    );
    create index cm_notice_hits_start_idx on public.cm_notice_hits (window_start);
  end if;
  alter table public.cm_notice_hits enable row level security;
  revoke all on table public.cm_notice_hits from public, anon, authenticated;

  if to_regclass('public.cm_filter_proposals') is null then
    create table public.cm_filter_proposals (
      id bigint generated always as identity primary key,
      kind text not null constraint cm_filter_proposals_kind_check check (kind in ('term', 'link')),
      by_user uuid constraint cm_filter_proposals_by_user_fkey references public.profiles(id) on delete set null,
      term text, lang text constraint cm_filter_proposals_lang_check check (lang in ('en', 'fr', 'es', 'id', 'pt', 'ko')),
      category text constraint cm_filter_proposals_category_check check (category in ('abuse', 'sexual_idol', 'private_life', 'sasaeng', 'contact', 'self_harm', 'lyrics', 'spam')),
      action text constraint cm_filter_proposals_action_check check (action in ('block', 'hold', 'flag', 'care')),
      near_name boolean not null default false,
      domain text constraint cm_filter_proposals_domain_check check (domain ~ '^[a-z0-9.-]+$'),
      site_id text constraint cm_filter_proposals_site_id_fkey references public.sites(id),
      note text,
      status text not null default 'pending' constraint cm_filter_proposals_status_check check (status in ('pending', 'approved', 'rejected')),
      decided_by uuid constraint cm_filter_proposals_decided_by_fkey references public.profiles(id) on delete set null,
      decided_at timestamptz,
      created_at timestamptz not null default now(),
      constraint cm_filter_proposals_shape_check check ((kind = 'term' and term is not null and lang is not null and category is not null and action is not null) or (kind = 'link' and domain is not null))
    );
    create index cm_filter_proposals_status_idx on public.cm_filter_proposals (status, id);
  end if;
  alter table public.cm_filter_proposals enable row level security;
  revoke all on table public.cm_filter_proposals from public, anon, authenticated;
  alter table public.cm_reports enable row level security;
  alter table public.cm_appeals enable row level security;
  alter table public.cm_blocks enable row level security;
  alter table public.cm_filter_terms enable row level security;
  alter table public.cm_filter_hits enable row level security;
  alter table public.cm_link_allow enable row level security;
  alter table public.cm_gif_blocks enable row level security;
  alter table public.cm_rate_buckets enable row level security;
  revoke all on table public.cm_reports, public.cm_appeals, public.cm_blocks, public.cm_filter_terms, public.cm_filter_hits, public.cm_link_allow, public.cm_gif_blocks, public.cm_rate_buckets from public, anon, authenticated;
  grant select on table public.cm_blocks, public.cm_link_allow to authenticated;
  -- a fan reads their own appeal without the staff behind it (security review F2): no assigned_to, no decided_by
  grant select (id, bundle_id, action_id, user_id, body, status, due_at, decided_at, decision_note, created_at) on public.cm_appeals to authenticated;
  grant select on table public.cm_link_allow to anon;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'cm_appeals' and policyname = 'cm_appeals_select_own') then
    create policy cm_appeals_select_own on public.cm_appeals for select to authenticated using (user_id = (select auth.uid()));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'cm_blocks' and policyname = 'cm_blocks_select_own') then
    create policy cm_blocks_select_own on public.cm_blocks for select to authenticated using (user_id = (select auth.uid()));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'cm_link_allow' and policyname = 'cm_link_allow_select') then
    create policy cm_link_allow_select on public.cm_link_allow for select to anon, authenticated using (true);
  end if;

  -- The owner-reviewed starter lists (lane D's DEFAULT_FILTER_ROWS, abuse terms live in verse_banned_terms). A second run inserts nothing.
  insert into public.cm_filter_terms (term, lang, category, action, near_name)
  select v.term, v.lang, v.category, v.action, v.near_name from (values
      ('smut', 'en', 'sexual_idol', 'block', true),
      ('nsfw', 'en', 'sexual_idol', 'block', true),
      ('x reader', 'en', 'sexual_idol', 'block', true),
      ('xreader', 'en', 'sexual_idol', 'block', true),
      ('lemon', 'en', 'sexual_idol', 'block', true),
      ('thirst', 'en', 'sexual_idol', 'block', true),
      ('thirsty', 'en', 'sexual_idol', 'block', true),
      ('18+', 'en', 'sexual_idol', 'block', true),
      ('r18', 'en', 'sexual_idol', 'block', true),
      ('r-18', 'en', 'sexual_idol', 'block', true),
      ('horny', 'en', 'sexual_idol', 'block', true),
      ('nude', 'en', 'sexual_idol', 'block', true),
      ('nudes', 'en', 'sexual_idol', 'block', true),
      ('naked', 'en', 'sexual_idol', 'block', true),
      ('sex', 'en', 'sexual_idol', 'block', true),
      ('sexual', 'en', 'sexual_idol', 'block', true),
      ('erotic', 'en', 'sexual_idol', 'block', true),
      ('sex tape', 'en', 'sexual_idol', 'block', true),
      ('sexually', 'en', 'sexual_idol', 'block', true),
      ('sexe', 'fr', 'sexual_idol', 'block', true),
      ('nue', 'fr', 'sexual_idol', 'block', true),
      ('à poil', 'fr', 'sexual_idol', 'block', true),
      ('sexo', 'es', 'sexual_idol', 'block', true),
      ('desnudo', 'es', 'sexual_idol', 'block', true),
      ('desnuda', 'es', 'sexual_idol', 'block', true),
      ('telanjang', 'id', 'sexual_idol', 'block', true),
      ('seks', 'id', 'sexual_idol', 'block', true),
      ('pelado', 'pt', 'sexual_idol', 'block', true),
      ('pelada', 'pt', 'sexual_idol', 'block', true),
      ('야동', 'ko', 'sexual_idol', 'block', true),
      ('섹스', 'ko', 'sexual_idol', 'block', true),
      ('야설', 'ko', 'sexual_idol', 'block', true),
      ('19금', 'ko', 'sexual_idol', 'block', true),
      ('벗은', 'ko', 'sexual_idol', 'block', true),
      ('dating', 'en', 'private_life', 'hold', true),
      ('girlfriend', 'en', 'private_life', 'hold', true),
      ('boyfriend', 'en', 'private_life', 'hold', true),
      ('dispatch', 'en', 'private_life', 'hold', true),
      ('rumour', 'en', 'private_life', 'hold', true),
      ('rumor', 'en', 'private_life', 'hold', true),
      ('rumours', 'en', 'private_life', 'hold', true),
      ('rumors', 'en', 'private_life', 'hold', true),
      ('scandal', 'en', 'private_life', 'hold', true),
      ('pregnant', 'en', 'private_life', 'hold', true),
      ('pregnancy', 'en', 'private_life', 'hold', true),
      ('hospital', 'en', 'private_life', 'hold', true),
      ('surgery', 'en', 'private_life', 'hold', true),
      ('rehab', 'en', 'private_life', 'hold', true),
      ('divorce', 'en', 'private_life', 'hold', true),
      ('divorced', 'en', 'private_life', 'hold', true),
      ('married', 'en', 'private_life', 'hold', true),
      ('wife', 'en', 'private_life', 'hold', true),
      ('husband', 'en', 'private_life', 'hold', true),
      ('ex girlfriend', 'en', 'private_life', 'hold', true),
      ('ex boyfriend', 'en', 'private_life', 'hold', true),
      ('sibling', 'en', 'private_life', 'hold', true),
      ('siblings', 'en', 'private_life', 'hold', true),
      ('brother', 'en', 'private_life', 'hold', true),
      ('sister', 'en', 'private_life', 'hold', true),
      ('mother', 'en', 'private_life', 'hold', true),
      ('father', 'en', 'private_life', 'hold', true),
      ('mom', 'en', 'private_life', 'hold', true),
      ('dad', 'en', 'private_life', 'hold', true),
      ('parents', 'en', 'private_life', 'hold', true),
      ('secret relationship', 'en', 'private_life', 'hold', true),
      ('cheating', 'en', 'private_life', 'hold', true),
      ('sortir avec', 'fr', 'private_life', 'hold', true),
      ('copine', 'fr', 'private_life', 'hold', true),
      ('copain', 'fr', 'private_life', 'hold', true),
      ('petite amie', 'fr', 'private_life', 'hold', true),
      ('petit ami', 'fr', 'private_life', 'hold', true),
      ('rumeur', 'fr', 'private_life', 'hold', true),
      ('enceinte', 'fr', 'private_life', 'hold', true),
      ('hopital', 'fr', 'private_life', 'hold', true),
      ('chirurgie', 'fr', 'private_life', 'hold', true),
      ('mariage', 'fr', 'private_life', 'hold', true),
      ('scandale', 'fr', 'private_life', 'hold', true),
      ('novia', 'es', 'private_life', 'hold', true),
      ('novio', 'es', 'private_life', 'hold', true),
      ('embarazada', 'es', 'private_life', 'hold', true),
      ('cirugia', 'es', 'private_life', 'hold', true),
      ('divorcio', 'es', 'private_life', 'hold', true),
      ('escandalo', 'es', 'private_life', 'hold', true),
      ('saliendo con', 'es', 'private_life', 'hold', true),
      ('pacaran', 'id', 'private_life', 'hold', true),
      ('pacar', 'id', 'private_life', 'hold', true),
      ('hamil', 'id', 'private_life', 'hold', true),
      ('skandal', 'id', 'private_life', 'hold', true),
      ('rumah sakit', 'id', 'private_life', 'hold', true),
      ('cerai', 'id', 'private_life', 'hold', true),
      ('operasi', 'id', 'private_life', 'hold', true),
      ('namorada', 'pt', 'private_life', 'hold', true),
      ('namorado', 'pt', 'private_life', 'hold', true),
      ('gravida', 'pt', 'private_life', 'hold', true),
      ('열애', 'ko', 'private_life', 'hold', true),
      ('열애설', 'ko', 'private_life', 'hold', true),
      ('임신', 'ko', 'private_life', 'hold', true),
      ('결혼', 'ko', 'private_life', 'hold', true),
      ('이혼', 'ko', 'private_life', 'hold', true),
      ('병원', 'ko', 'private_life', 'hold', true),
      ('스캔들', 'ko', 'private_life', 'hold', true),
      ('사귀', 'ko', 'private_life', 'hold', true),
      ('사귄다', 'ko', 'private_life', 'hold', true),
      ('여친', 'ko', 'private_life', 'hold', true),
      ('남친', 'ko', 'private_life', 'hold', true),
      ('sasaeng', 'en', 'sasaeng', 'hold', true),
      ('sasaengs', 'en', 'sasaeng', 'hold', true),
      ('flight', 'en', 'sasaeng', 'hold', true),
      ('flights', 'en', 'sasaeng', 'hold', true),
      ('airport', 'en', 'sasaeng', 'hold', true),
      ('hotel', 'en', 'sasaeng', 'hold', true),
      ('address', 'en', 'sasaeng', 'hold', true),
      ('lives in', 'en', 'sasaeng', 'hold', true),
      ('dorm', 'en', 'sasaeng', 'hold', true),
      ('dorms', 'en', 'sasaeng', 'hold', true),
      ('dormitory', 'en', 'sasaeng', 'hold', true),
      ('apartment', 'en', 'sasaeng', 'hold', true),
      ('license plate', 'en', 'sasaeng', 'hold', true),
      ('licence plate', 'en', 'sasaeng', 'hold', true),
      ('plate number', 'en', 'sasaeng', 'hold', true),
      ('private number', 'en', 'sasaeng', 'hold', true),
      ('kakao id', 'en', 'sasaeng', 'hold', true),
      ('where is', 'en', 'sasaeng', 'hold', true),
      ('aeroport', 'fr', 'sasaeng', 'hold', true),
      ('adresse', 'fr', 'sasaeng', 'hold', true),
      ('habite a', 'fr', 'sasaeng', 'hold', true),
      ('immeuble', 'fr', 'sasaeng', 'hold', true),
      ('aeropuerto', 'es', 'sasaeng', 'hold', true),
      ('direccion', 'es', 'sasaeng', 'hold', true),
      ('vive en', 'es', 'sasaeng', 'hold', true),
      ('vuelo', 'es', 'sasaeng', 'hold', true),
      ('donde esta', 'es', 'sasaeng', 'hold', true),
      ('bandara', 'id', 'sasaeng', 'hold', true),
      ('alamat', 'id', 'sasaeng', 'hold', true),
      ('penerbangan', 'id', 'sasaeng', 'hold', true),
      ('tinggal di', 'id', 'sasaeng', 'hold', true),
      ('aeroporto', 'pt', 'sasaeng', 'hold', true),
      ('endereco', 'pt', 'sasaeng', 'hold', true),
      ('mora em', 'pt', 'sasaeng', 'hold', true),
      ('voo', 'pt', 'sasaeng', 'hold', true),
      ('사생', 'ko', 'sasaeng', 'hold', true),
      ('사생팬', 'ko', 'sasaeng', 'hold', true),
      ('공항', 'ko', 'sasaeng', 'hold', true),
      ('숙소', 'ko', 'sasaeng', 'hold', true),
      ('호텔', 'ko', 'sasaeng', 'hold', true),
      ('주소', 'ko', 'sasaeng', 'hold', true),
      ('집 주소', 'ko', 'sasaeng', 'hold', true),
      ('출국', 'ko', 'sasaeng', 'hold', true),
      ('입국', 'ko', 'sasaeng', 'hold', true),
      ('항공편', 'ko', 'sasaeng', 'hold', true),
      ('discord.gg', 'en', 'contact', 'block', false),
      ('t.me', 'en', 'contact', 'block', false),
      ('wa.me', 'en', 'contact', 'block', false),
      ('dm me', 'en', 'contact', 'block', false),
      ('add me', 'en', 'contact', 'block', false),
      ('my insta', 'en', 'contact', 'block', false),
      ('my snap', 'en', 'contact', 'block', false),
      ('my tiktok', 'en', 'contact', 'block', false),
      ('my telegram', 'en', 'contact', 'block', false),
      ('kakao id', 'en', 'contact', 'block', false),
      ('whatsapp me', 'en', 'contact', 'block', false),
      ('text me', 'en', 'contact', 'block', false),
      ('ajoute moi', 'fr', 'contact', 'block', false),
      ('mp moi', 'fr', 'contact', 'block', false),
      ('envoie moi un mp', 'fr', 'contact', 'block', false),
      ('mon insta', 'fr', 'contact', 'block', false),
      ('mon snap', 'fr', 'contact', 'block', false),
      ('agregame', 'es', 'contact', 'block', false),
      ('escribeme al privado', 'es', 'contact', 'block', false),
      ('mi insta', 'es', 'contact', 'block', false),
      ('pasame tu insta', 'es', 'contact', 'block', false),
      ('dm aku', 'id', 'contact', 'block', false),
      ('japri', 'id', 'contact', 'block', false),
      ('chat pribadi', 'id', 'contact', 'block', false),
      ('wa aku', 'id', 'contact', 'block', false),
      ('me chama no privado', 'pt', 'contact', 'block', false),
      ('me adiciona', 'pt', 'contact', 'block', false),
      ('meu insta', 'pt', 'contact', 'block', false),
      ('카톡', 'ko', 'contact', 'block', false),
      ('카카오톡 아이디', 'ko', 'contact', 'block', false),
      ('오픈채팅', 'ko', 'contact', 'block', false),
      ('오픈카톡', 'ko', 'contact', 'block', false),
      ('인스타 아이디', 'ko', 'contact', 'block', false),
      ('인스타 맞팔', 'ko', 'contact', 'block', false),
      ('디엠 주세요', 'ko', 'contact', 'block', false),
      ('디엠 줘', 'ko', 'contact', 'block', false),
      ('kill myself', 'en', 'self_harm', 'care', false),
      ('suicide', 'en', 'self_harm', 'care', false),
      ('suicidal', 'en', 'self_harm', 'care', false),
      ('want to die', 'en', 'self_harm', 'care', false),
      ('wanna die', 'en', 'self_harm', 'care', false),
      ('self harm', 'en', 'self_harm', 'care', false),
      ('selfharm', 'en', 'self_harm', 'care', false),
      ('self-harm', 'en', 'self_harm', 'care', false),
      ('end my life', 'en', 'self_harm', 'care', false),
      ('end it all', 'en', 'self_harm', 'care', false),
      ('cut myself', 'en', 'self_harm', 'care', false),
      ('hurt myself', 'en', 'self_harm', 'care', false),
      ('do not want to live', 'en', 'self_harm', 'care', false),
      ('dont want to live', 'en', 'self_harm', 'care', false),
      ('kms', 'en', 'self_harm', 'care', false),
      ('me suicider', 'fr', 'self_harm', 'care', false),
      ('je veux mourir', 'fr', 'self_harm', 'care', false),
      ('envie de mourir', 'fr', 'self_harm', 'care', false),
      ('me tuer', 'fr', 'self_harm', 'care', false),
      ('me faire du mal', 'fr', 'self_harm', 'care', false),
      ('me scarifier', 'fr', 'self_harm', 'care', false),
      ('quiero morir', 'es', 'self_harm', 'care', false),
      ('quiero morirme', 'es', 'self_harm', 'care', false),
      ('suicidarme', 'es', 'self_harm', 'care', false),
      ('matarme', 'es', 'self_harm', 'care', false),
      ('suicidio', 'es', 'self_harm', 'care', false),
      ('hacerme dano', 'es', 'self_harm', 'care', false),
      ('bunuh diri', 'id', 'self_harm', 'care', false),
      ('ingin mati', 'id', 'self_harm', 'care', false),
      ('pengen mati', 'id', 'self_harm', 'care', false),
      ('mau mati', 'id', 'self_harm', 'care', false),
      ('menyakiti diri', 'id', 'self_harm', 'care', false),
      ('quero morrer', 'pt', 'self_harm', 'care', false),
      ('me matar', 'pt', 'self_harm', 'care', false),
      ('me machucar', 'pt', 'self_harm', 'care', false),
      ('자살', 'ko', 'self_harm', 'care', false),
      ('자해', 'ko', 'self_harm', 'care', false),
      ('죽고 싶어', 'ko', 'self_harm', 'care', false),
      ('죽고 싶다', 'ko', 'self_harm', 'care', false),
      ('죽고싶어', 'ko', 'self_harm', 'care', false),
      ('죽고싶다', 'ko', 'self_harm', 'care', false),
      ('죽고 싶어요', 'ko', 'self_harm', 'care', false),
      ('죽고싶어요', 'ko', 'self_harm', 'care', false),
      ('자살하고', 'ko', 'self_harm', 'care', false),
      ('목숨을 끊', 'ko', 'self_harm', 'care', false),
      ('follow for follow', 'en', 'spam', 'block', false),
      ('f4f', 'en', 'spam', 'block', false),
      ('sub4sub', 'en', 'spam', 'block', false),
      ('sub for sub', 'en', 'spam', 'block', false),
      ('free followers', 'en', 'spam', 'block', false),
      ('click my profile', 'en', 'spam', 'block', false),
      ('follow back ya', 'id', 'spam', 'block', false)
  ) as v(term, lang, category, action, near_name)
  on conflict (term, category) do nothing;
  insert into public.cm_link_allow (domain, site_id, note)
  select d.domain, null, 'base list (plan 9.2)' from (values ('kpopquiz.org'), ('bunnyverse.org'), ('youtube.com'), ('youtu.be'), ('open.spotify.com'), ('music.apple.com'), ('weverse.io'), ('wikipedia.org')) as d(domain)
  where not exists (select 1 from public.cm_link_allow l where l.domain = d.domain and l.site_id is null);

  -- Functions.
  -- A database that ran an earlier C04 of this lot (o1-scratch): the rate buckets gained 'export' (R-C-7).
  if pg_get_constraintdef((select c.oid from pg_constraint c where c.conname = 'cm_rate_buckets_bucket_check' and c.conrelid = 'public.cm_rate_buckets'::regclass)) not like '%export%' then
    alter table public.cm_rate_buckets drop constraint cm_rate_buckets_bucket_check;
    alter table public.cm_rate_buckets add constraint cm_rate_buckets_bucket_check check (bucket in ('gif_search', 'gif_search_day', 'gif_trending', 'export'));
  end if;

  execute $f$create or replace function public.cm_c04_audit(p_actor uuid, p_role text, p_site text, p_space bigint, p_action text, p_target_type text, p_target_id text, p_target_user uuid, p_rule text, p_reason text, p_automated boolean, p_duration_s int, p_report bigint, p_appeal bigint, p_bundle bigint, p_detail jsonb)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  insert into public.cm_mod_actions (site_id, space_id, actor_id, actor_role, action, target_type, target_id, target_user, rule, reason, automated, duration_s, report_id, appeal_id, bundle_id, detail)
  values (p_site, p_space, p_actor, p_role, p_action, p_target_type, p_target_id, p_target_user, p_rule, p_reason, coalesce(p_automated, false), p_duration_s, p_report, p_appeal, p_bundle, coalesce(p_detail, '{}'::jsonb))
  returning id into v_id;
  return v_id;
end $$;
  $f$;

  execute $f$create or replace function public.cm_c04_actor_role(p_space bigint, p_uid uuid)
returns text language sql stable security definer set search_path = public as $$
  select coalesce(nullif(public.cm_role_in(p_space, p_uid), 'member'), 'moderator')
$$;
  $f$;

  execute $f$create or replace function public.cm_c04_touch(p_space bigint, p_uid uuid, p_kind text)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.cm_members m
     set visible_posts = m.visible_posts + case when p_kind = 'post' then 1 else 0 end,
         visible_messages = m.visible_messages + case when p_kind = 'post' then 0 else 1 end,
         active_days = m.active_days + case when m.last_seen_at is null or (m.last_seen_at at time zone 'UTC')::date <> (now() at time zone 'UTC')::date then 1 else 0 end,
         last_seen_at = now()
   where m.space_id = p_space and m.user_id = p_uid;
end $$;
  $f$;

  execute $f$create or replace function public.cm_c04_flairs(p_site text, p_kind text)
returns text[] language sql immutable set search_path = public as $$
  select case
    when p_site = 'hub' then array['Discussion','Recommendation','Crossover','Question','Meta']
    when p_kind = 'lounge' and p_site = 'kpop' then array['Discussion','Blog','Recommendation','Question','Quiz talk','Daily thread','Meta']
    when p_kind = 'lounge' then array['Discussion','Blog','Recommendation','Question','Quiz talk','Daily thread','Meta']
    when p_site = 'kpop' then array['Discussion','Blog','Analysis','Question','Quiz talk','Comeback','Fan project','Meta']
    else array['Discussion','Blog','Theory','Question','Quiz talk','Episode','Manga','Meta']
  end
$$;
  $f$;

  execute $f$create or replace function public.cm_filter_report(p_site text, p_space bigint, p_target_type text, p_target_id text, p_author uuid, p_category text, p_snapshot jsonb, p_fx jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_fx jsonb := coalesce(p_fx, '{}'::jsonb); v_reason text; v_prio int;
begin
  select m.reason, m.prio into v_reason, v_prio from (values
    ('private_life', 'private_life', 2), ('sasaeng', 'sasaeng', 0), ('contact', 'other', 1), ('self_harm', 'self_harm', 0), ('lyrics', 'lyrics', 3), ('spam', 'spam', 2)
  ) as m(cat, reason, prio) where m.cat = p_category;
  if v_reason is null then return v_fx; end if;
  insert into public.cm_reports (site_id, space_id, target_type, target_id, target_author, snapshot, reporter_id, notifier, reason, details, priority, status, is_notice, source, filter_category, ip_hash, legal_hold)
  values (p_site, p_space, p_target_type, p_target_id, p_author, coalesce(p_snapshot, '{}'::jsonb), null, null, v_reason, null, v_prio, 'open', false, 'filter', p_category, null, false);
  if v_prio = 0 then
    v_fx := public.cm_fx_add(v_fx, 'alerts', jsonb_build_object('kind', 'p0', 'space_id', p_space, 'ref', p_target_type || ':' || p_target_id));
  end if;
  return v_fx;
end $$;
  $f$;

  execute $f$create or replace function public.cm_mod_apply(p_actor uuid, p_role text, p_site text, p_space bigint, p_action text, p_target_type text, p_target_id text, p_target_user uuid, p_rule text, p_reason text, p_automated boolean, p_duration_s int, p_report bigint, p_appeal bigint, p_bundle bigint, p_detail jsonb, p_fx jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_id bigint;
  v_fx jsonb := coalesce(p_fx, '{}'::jsonb);
  v_detail jsonb := coalesce(p_detail, '{}'::jsonb);
  v_mod jsonb;
  v_until timestamptz;
  v_msg public.cm_messages%rowtype;
  v_cm public.cm_comments%rowtype;
  v_post public.cm_posts%rowtype;
  v_ch public.cm_channels%rowtype;
  v_s record;
  v_ents jsonb;
  v_to bigint;
  v_board bigint;
  v_was_held boolean;
begin
  v_id := public.cm_c04_audit(p_actor, p_role, p_site, p_space, p_action, p_target_type, p_target_id, p_target_user, p_rule, p_reason, p_automated, p_duration_s, p_report, p_appeal, p_bundle, v_detail);
  v_mod := jsonb_build_object('action_id', v_id, 'rule', p_rule, 'automated', coalesce(p_automated, false), 'bundle_id', p_bundle);
  v_until := case when p_duration_s is null then null else now() + make_interval(secs => p_duration_s) end;

  if p_action in ('hide', 'delete') then
    if p_target_type = 'message' then
      select * into v_msg from public.cm_messages where id = p_target_id::bigint;
      if found then
        update public.cm_messages set status = 'hidden', moderation = v_mod, wipe_at = now() + interval '183 days' where id = v_msg.id;
        delete from public.cm_pins where message_id = v_msg.id;
        v_fx := public.cm_fx_add(v_fx, 'removed', jsonb_build_object('channel_id', v_msg.channel_id, 'id', v_msg.id, 'status', 'hidden'));
      end if;
    elsif p_target_type = 'comment' then
      select * into v_cm from public.cm_comments where id = p_target_id::bigint;
      if found then
        if v_cm.status = 'visible' then
          update public.cm_posts set comment_count = greatest(0, comment_count - 1) where id = v_cm.post_id;
        end if;
        update public.cm_comments set status = 'hidden', moderation = v_mod, wipe_at = now() + interval '183 days' where id = v_cm.id;
      end if;
    elsif p_target_type = 'post' then
      update public.cm_posts set status = 'hidden', moderation = v_mod, wipe_at = now() + interval '183 days', indexable = false, pinned_at = null, featured_at = null, featured_by = null where id = p_target_id::bigint;
    end if;

  elsif p_action in ('restore', 'approve') then
    if p_target_type = 'message' then
      select * into v_msg from public.cm_messages where id = p_target_id::bigint;
      if found then
        v_was_held := v_msg.status = 'held';
        update public.cm_messages set status = 'visible', moderation = null, wipe_at = null where id = v_msg.id;
        update public.cm_channels set last_message_at = v_msg.created_at where id = v_msg.channel_id and (last_message_at is null or last_message_at < v_msg.created_at);
        v_fx := public.cm_fx_add(v_fx, 'restored', jsonb_build_object('channel_id', v_msg.channel_id, 'id', v_msg.id));
        if v_was_held and v_msg.author_id is not null then perform public.cm_c04_touch(v_msg.space_id, v_msg.author_id, 'message'); end if;
      end if;
    elsif p_target_type = 'comment' then
      select * into v_cm from public.cm_comments where id = p_target_id::bigint;
      if found then
        v_was_held := v_cm.status = 'held';
        update public.cm_comments set status = 'visible', moderation = null, wipe_at = null where id = v_cm.id;
        update public.cm_posts set comment_count = comment_count + 1 where id = v_cm.post_id;
        if v_was_held and v_cm.author_id is not null then perform public.cm_c04_touch(v_cm.space_id, v_cm.author_id, 'message'); end if;
      end if;
    elsif p_target_type = 'post' then
      select * into v_post from public.cm_posts where id = p_target_id::bigint;
      if found then
        v_was_held := v_post.status = 'held';
        update public.cm_posts set status = 'visible', moderation = null, wipe_at = null where id = v_post.id;
        if v_was_held and v_post.author_id is not null then perform public.cm_c04_touch(v_post.space_id, v_post.author_id, 'post'); end if;
      end if;
    end if;
    if p_action = 'approve' then
      update public.cm_reports set status = 'actioned', resolved_by = p_actor, resolved_at = now(), action_id = v_id
       where target_type = p_target_type and target_id = p_target_id and source = 'filter' and status = 'open';
    end if;

  elsif p_action = 'warn' then
    null;

  elsif p_action in ('mute', 'ban', 'community_mute', 'community_ban', 'age_hold') then
    if p_target_user is null then perform public.cm_raise('action_invalid'); end if;
    insert into public.cm_sanctions (site_id, scope, space_id, user_id, kind, starts_at, ends_at, action_id)
    values (p_site,
            case when p_action in ('mute', 'ban') then 'space' else 'community' end,
            case when p_action in ('mute', 'ban') then p_space else null end,
            p_target_user,
            case p_action when 'mute' then 'mute' when 'community_mute' then 'mute' when 'age_hold' then 'age_hold' else 'ban' end,
            now(), v_until, v_id);
    v_fx := public.cm_fx_add(v_fx, 'kicks', jsonb_build_object('user_id', p_target_user, 'space_id', case when p_action in ('mute', 'ban') then p_space else null end,
                                                                 'kind', case p_action when 'mute' then 'mute' when 'community_mute' then 'mute' when 'age_hold' then 'age_hold' else 'ban' end));
    if p_action = 'age_hold' then
      v_fx := public.cm_fx_add(v_fx, 'alerts', jsonb_build_object('kind', 'escalation', 'space_id', p_space, 'ref', 'age_hold:' || p_target_user));
    end if;

  elsif p_action in ('unmute', 'unban', 'lift') then
    for v_s in
      select s.id, s.user_id, s.space_id from public.cm_sanctions s
       where s.user_id = p_target_user and s.lifted_at is null
         and ((p_action = 'unmute' and s.kind = 'mute' and s.scope = 'space' and s.space_id is not distinct from p_space)
           or (p_action = 'unban' and s.kind = 'ban' and s.scope = 'space' and s.space_id is not distinct from p_space)
           or (p_action = 'lift' and s.scope = 'community'))
    loop
      update public.cm_sanctions set lifted_at = now(), lifted_by = p_actor, lift_action_id = v_id where id = v_s.id;
      v_fx := public.cm_fx_add(v_fx, 'kicks', jsonb_build_object('user_id', v_s.user_id, 'space_id', v_s.space_id, 'kind', 'lift'));
    end loop;

  elsif p_action in ('lock', 'unlock') then
    if p_target_type = 'post' then
      update public.cm_posts set locked_at = case when p_action = 'lock' then now() else null end where id = p_target_id::bigint;
    elsif p_target_type = 'channel' then
      update public.cm_channels set status = case when p_action = 'lock' then 'locked' else 'open' end, locked_until = null where id = p_target_id::bigint;
      v_fx := public.cm_fx_add(v_fx, 'room_state', jsonb_build_object('channel_id', p_target_id::bigint));
    end if;

  elsif p_action in ('feature', 'unfeature') then
    update public.cm_posts set featured_at = case when p_action = 'feature' then now() else null end,
                               featured_by = case when p_action = 'feature' then p_actor else null end,
                               indexable = case when p_action = 'unfeature' then false else indexable end
     where id = p_target_id::bigint;

  elsif p_action = 'move' then
    v_to := (v_detail ->> 'to_space')::bigint;
    select id into v_board from public.cm_channels where space_id = v_to and kind = 'board';
    update public.cm_posts p set space_id = v_to, channel_id = v_board, pinned_at = null,
           flair = case when p.flair = any (public.cm_c04_flairs((select site_id from public.cm_spaces where id = v_to), (select kind from public.cm_spaces where id = v_to))) then p.flair else 'Discussion' end
     where p.id = p_target_id::bigint;
    update public.cm_comments set space_id = v_to where post_id = p_target_id::bigint;

  elsif p_action = 'mark_spoiler' then
    if p_target_type = 'post' then
      update public.cm_posts set spoiler_arc_ord = coalesce((v_detail ->> 'arc_ord')::int, 1) where id = p_target_id::bigint;
    elsif p_target_type = 'message' then
      select coalesce(entities, '{"mentions":[],"spoilers":[],"links":[]}'::jsonb) into v_ents from public.cm_messages where id = p_target_id::bigint;
      update public.cm_messages set entities = jsonb_set(coalesce(v_ents, '{"mentions":[],"links":[]}'::jsonb), '{spoilers}', jsonb_build_array(jsonb_build_object('start', 0, 'end', char_length(coalesce(body, ''))))) where id = p_target_id::bigint;
    elsif p_target_type = 'comment' then
      select coalesce(entities, '{"mentions":[],"spoilers":[],"links":[]}'::jsonb) into v_ents from public.cm_comments where id = p_target_id::bigint;
      update public.cm_comments set entities = jsonb_set(coalesce(v_ents, '{"mentions":[],"links":[]}'::jsonb), '{spoilers}', jsonb_build_array(jsonb_build_object('start', 0, 'end', char_length(coalesce(body, ''))))) where id = p_target_id::bigint;
    end if;

  elsif p_action = 'flair' then
    update public.cm_posts set flair = v_detail ->> 'flair' where id = p_target_id::bigint;

  elsif p_action = 'slow_mode' then
    update public.cm_channels set slow_temp_s = (v_detail ->> 'seconds')::int, slow_temp_until = v_until, slow_temp_new_only = false where id = p_target_id::bigint;
    v_fx := public.cm_fx_add(v_fx, 'room_state', jsonb_build_object('channel_id', p_target_id::bigint));

  elsif p_action = 'lockdown' then
    for v_s in
      select c.id from public.cm_channels c
       where (p_target_type = 'space' and c.space_id = p_target_id::bigint and c.kind in ('chat', 'event')) or (p_target_type <> 'space' and c.id = p_target_id::bigint)
    loop
      update public.cm_channels set status = 'locked', locked_until = v_until where id = v_s.id;
      v_fx := public.cm_fx_add(v_fx, 'room_state', jsonb_build_object('channel_id', v_s.id));
    end loop;
    v_fx := public.cm_fx_add(v_fx, 'alerts', jsonb_build_object('kind', 'lockdown', 'space_id', p_space, 'ref', p_target_type || ':' || p_target_id));
  end if;
  -- report_dismiss and escalate change nothing here: cm_mod_act resolves the reports.
  return jsonb_build_object('id', v_id, 'fx', v_fx);
end $$;
  $f$;

  execute $f$create or replace function public.cm_c04_reliability(p_reporter uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_n int; v_dismissed int;
begin
  select count(*), count(*) filter (where status = 'dismissed') into v_n, v_dismissed from (
    select r.status from public.cm_reports r where r.reporter_id = p_reporter and r.source = 'fan' order by r.created_at desc, r.id desc limit 10
  ) t;
  if v_n = 10 and v_dismissed = 10 then
    update public.cm_profiles set reports_paused_until = now() + interval '7 days' where user_id = p_reporter;
  end if;
end $$;
  $f$;

  execute $f$create or replace function public.cm_mod_act(p_actor uuid, p_target_type text, p_target_id text, p_actions jsonb, p_space bigint default null, p_site text default null, p_rule text default null, p_reason text default null, p_report bigint default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_all constant text[] := array['hide','restore','approve','delete','warn','mute','unmute','ban','unban','community_mute','community_ban','lift','lock','unlock','pin','unpin','feature','unfeature','move','mark_spoiler','flair','slow_mode','lockdown','age_hold','channel_create','channel_update','channel_archive','role_grant','role_revoke','space_create','space_open','space_rest','space_reopen','space_close','rules_update','filter_update','link_update','report_dismiss','appeal_decide','escalate','gif_block','gif_unblock'];
  v_user_sanc constant text[] := array['warn','mute','unmute','ban','unban','community_mute','community_ban','lift','age_hold'];
  v_restricting constant text[] := array['hide','delete','warn','mute','ban','community_mute','community_ban','age_hold','gif_block'];
  v_items jsonb := coalesce(p_actions, '[]'::jsonb);
  v_n int := jsonb_array_length(coalesce(p_actions, '[]'::jsonb));
  v_it jsonb; v_act text; v_dur int; v_det jsonb; v_key text; v_need int; v_cap int; v_sec int;
  v_tt text := p_target_type;
  v_space public.cm_spaces%rowtype; v_has_space boolean := false; v_site text; v_user uuid;
  v_is_content boolean := false; v_cstatus text; v_content_space bigint;
  v_arole text; v_rank int; v_trank int; v_base int; v_ismod boolean; v_user_acts boolean := false;
  v_dest public.cm_spaces%rowtype; v_rule text; v_extra int;
  v_fx jsonb := '{}'::jsonb; v_bundle bigint; v_role text; v_ids jsonb := '[]'::jsonb; v_first bigint; v_res jsonb;
  v_rep public.cm_reports%rowtype; v_status text; v_restr boolean := false; v_notice bigint; v_heavy boolean := false;
  v_r record; v_have_rep boolean := false; v_ap public.cm_appeals%rowtype; v_aph public.cm_mod_actions; v_owner uuid;
begin
  perform public.cm_pre(p_actor);
  if v_n < 1 or v_n > 4 then perform public.cm_raise('action_invalid'); end if;
  -- the target
  if v_tt in ('message', 'post', 'comment') then
    if v_tt = 'message' then select space_id, author_id, status into v_content_space, v_user, v_cstatus from public.cm_messages where id = p_target_id::bigint;
    elsif v_tt = 'post' then select space_id, author_id, status into v_content_space, v_user, v_cstatus from public.cm_posts where id = p_target_id::bigint;
    else select space_id, author_id, status into v_content_space, v_user, v_cstatus from public.cm_comments where id = p_target_id::bigint;
    end if;
    if v_content_space is null then perform public.cm_raise('not_found'); end if;
    select * into v_space from public.cm_spaces where id = v_content_space;
    if p_space is not null and p_space <> v_space.id then perform public.cm_raise('not_found'); end if;
    v_has_space := true; v_is_content := true; v_site := v_space.site_id;
  elsif v_tt = 'member' then
    if not exists (select 1 from public.profiles where id = p_target_id::uuid) then perform public.cm_raise('not_found'); end if;
    v_user := p_target_id::uuid;
    if p_space is not null then
      select * into v_space from public.cm_spaces where id = p_space;
      if not found then perform public.cm_raise('space_not_found'); end if;
      v_has_space := true;
    end if;
    v_site := coalesce(case when v_has_space then v_space.site_id end, p_site, 'kpop');
  elsif v_tt = 'channel' then
    select space_id into v_content_space from public.cm_channels where id = p_target_id::bigint;
    if v_content_space is null then perform public.cm_raise('channel_not_found'); end if;
    select * into v_space from public.cm_spaces where id = v_content_space;
    v_has_space := true; v_site := v_space.site_id;
  elsif v_tt = 'space' then
    select * into v_space from public.cm_spaces where id = p_target_id::bigint;
    if not found then perform public.cm_raise('space_not_found'); end if;
    v_has_space := true; v_site := v_space.site_id;
  elsif v_tt = 'report' then
    select * into v_rep from public.cm_reports where id = p_target_id::bigint;
    if not found then perform public.cm_raise('not_found'); end if;
    if v_rep.space_id is not null then select * into v_space from public.cm_spaces where id = v_rep.space_id; v_has_space := true; end if;
    v_site := v_rep.site_id; v_user := v_rep.target_author;
  elsif v_tt = 'appeal' then
    select * into v_ap from public.cm_appeals where id = p_target_id::bigint;
    if not found then perform public.cm_raise('not_found'); end if;
    select * into v_aph from public.cm_mod_actions a where a.bundle_id = v_ap.bundle_id and not (a.detail ? 'undo_of') order by a.id limit 1;
    if v_aph.space_id is not null then select * into v_space from public.cm_spaces where id = v_aph.space_id; v_has_space := true; end if;
    v_site := coalesce(v_aph.site_id, 'kpop'); v_user := v_ap.user_id;
  else
    perform public.cm_raise('action_invalid');
  end if;
  v_arole := public.cm_role_in(case when v_has_space then v_space.id end, p_actor);
  v_rank := public.cm_rank(v_arole);
  if v_rank < 1 then perform public.cm_raise('forbidden', jsonb_build_object('reason', 'not_staff')); end if;
  if v_tt = 'appeal' and (exists (select 1 from jsonb_array_elements(v_items) e where e.value ->> 'action' is distinct from 'escalate') or v_ap.status <> 'open') then perform public.cm_raise('action_invalid'); end if;
  -- every action, before any effect
  for v_it in select value from jsonb_array_elements(v_items) loop
    v_act := v_it ->> 'action';
    v_dur := (v_it ->> 'duration_s')::int;
    v_det := coalesce(v_it -> 'detail', '{}'::jsonb);
    if v_act is null or not (v_act = any (v_all)) then perform public.cm_raise('action_invalid'); end if;
    if not (
      (v_act in ('hide', 'delete', 'restore', 'approve') and v_is_content)
      or (v_act = any (v_user_sanc) and (v_tt = 'member' or v_is_content))
      or (v_act in ('lock', 'unlock') and v_tt in ('post', 'channel'))
      or (v_act in ('feature', 'unfeature', 'move', 'flair') and v_tt = 'post')
      or (v_act = 'mark_spoiler' and v_is_content)
      or (v_act in ('slow_mode', 'lockdown') and (v_tt = 'channel' or (v_act = 'lockdown' and v_tt = 'space')))
      or v_act in ('report_dismiss', 'escalate')
    ) then perform public.cm_raise('action_invalid'); end if;
    if v_act not in ('community_mute', 'community_ban', 'lift', 'report_dismiss', 'escalate') and not v_has_space then perform public.cm_raise('action_invalid'); end if;
    v_key := case when v_act = 'mute' then case when coalesce(v_dur, 0) > 86400 then 'mute_long' else 'mute_short' end
                  when v_act = 'ban' then case when v_dur is null then 'ban_permanent' else 'ban_timed' end
                  else v_act end;
    v_need := coalesce(public.cm_min_rank(v_key), 5);
    if v_rank < v_need then
      perform public.cm_raise('forbidden', jsonb_build_object('reason', case when v_arole = 'probation' then 'probation' else 'role' end));
    end if;
    if v_act in ('mute', 'community_mute') and (v_dur is null or v_dur not in (3600, 86400, 604800)) then perform public.cm_raise('duration_invalid'); end if;
    if v_act in ('ban', 'community_ban') and v_dur is not null and v_dur not in (604800, 2592000) then perform public.cm_raise('duration_invalid'); end if;
    if v_act = 'slow_mode' then
      v_sec := (v_det ->> 'seconds')::int;
      if v_dur is null or v_dur < 1 or v_dur > 3600 or v_sec is null or v_sec not in (5, 10, 30, 60, 300, 900) then perform public.cm_raise('duration_invalid'); end if;
    end if;
    if v_act = 'lockdown' then
      v_cap := case when v_arole in ('global_admin', 'owner') then 604800 when v_arole = 'space_admin' then 86400 else 900 end;
      if v_dur is null or v_dur < 1 or v_dur > v_cap then perform public.cm_raise('duration_invalid'); end if;
    end if;
    if v_act = 'move' then
      select * into v_dest from public.cm_spaces where id = (v_det ->> 'to_space')::bigint;
      if not found then perform public.cm_raise('space_not_found'); end if;
      if not v_has_space or v_dest.site_id <> v_space.site_id or v_dest.id = v_space.id or v_dest.status = 'closed' then perform public.cm_raise('action_invalid'); end if;
    end if;
    if v_act = 'flair' and not ((v_det ->> 'flair') = any (public.cm_c04_flairs(v_space.site_id, v_space.kind))) then perform public.cm_raise('flair_invalid'); end if;
    if v_act = 'mark_spoiler' and v_tt = 'post' and (v_space.site_id <> 'anime' or coalesce((v_det ->> 'arc_ord')::int, 0) < 1) then perform public.cm_raise('spoiler_invalid'); end if;
    if v_act = 'hide' and v_is_content and v_cstatus not in ('visible', 'held') then perform public.cm_raise('action_invalid'); end if;
    if v_act = 'delete' and v_is_content and v_cstatus = 'deleted' then perform public.cm_raise('action_invalid'); end if;
    if v_act = 'restore' and v_is_content and v_cstatus <> 'hidden' then perform public.cm_raise('action_invalid'); end if;
    if v_act = 'approve' and v_is_content and v_cstatus <> 'held' then perform public.cm_raise('action_invalid'); end if;
    if v_act in ('report_dismiss', 'escalate') and p_report is null and v_tt <> 'appeal' then perform public.cm_raise('action_invalid'); end if;
    if v_act = 'feature' and (not v_is_content or v_cstatus <> 'visible') then perform public.cm_raise('action_invalid'); end if;
    if v_act = any (v_user_sanc) or v_act in ('hide', 'delete') then v_user_acts := true; end if;
    if v_act = any (v_restricting) then v_restr := true; end if;
  end loop;
  -- the target user: a staff member of equal or higher rank, or the owner, is protected
  if v_user is not null and v_user <> p_actor then
    v_base := public.cm_rank(public.cm_role_in(case when v_has_space then v_space.id end, v_user));
    v_ismod := v_has_space and exists (select 1 from public.cm_members m where m.space_id = v_space.id and m.user_id = v_user and m.status = 'active' and m.role = 'moderator');
    v_trank := case when v_ismod then greatest(v_base, 2) else v_base end;
    if v_trank >= 1 and v_user_acts and (v_trank >= v_rank or public.cm_global_role(v_user) = 'owner') then perform public.cm_raise('target_protected'); end if;
  end if;
  if v_user is not null and v_user = p_actor and exists (select 1 from jsonb_array_elements(v_items) e where e.value ->> 'action' in ('mute', 'ban', 'community_mute', 'community_ban', 'warn', 'age_hold')) then
    perform public.cm_raise('target_protected');
  end if;
  if v_restr then
    v_rule := p_rule;
    if v_rule is null or not (v_rule ~ '^(R([1-9]|10)|S[1-3]|LAW)$') then perform public.cm_raise('rule_required'); end if;
    if v_rule ~ '^S[1-3]$' then
      v_extra := substr(v_rule, 2)::int;
      if not v_has_space or v_extra > jsonb_array_length(coalesce(v_space.rules_extra, '[]'::jsonb)) then perform public.cm_raise('rule_required'); end if;
    end if;
    if p_reason is null or btrim(p_reason) = '' then perform public.cm_raise('reason_required'); end if;
    if char_length(p_reason) > 500 then perform public.cm_raise('too_long', jsonb_build_object('limit', 500)); end if;
  end if;
  -- effects
  v_bundle := nextval('public.cm_bundle_seq');
  v_role := public.cm_c04_actor_role(case when v_has_space then v_space.id end, p_actor);
  for v_it in select value from jsonb_array_elements(v_items) loop
    v_res := public.cm_mod_apply(p_actor, v_role, v_site, case when v_has_space then v_space.id end, v_it ->> 'action', v_tt, p_target_id, v_user, p_rule, p_reason, false,
                                 (v_it ->> 'duration_s')::int, p_report, case when v_tt = 'appeal' then p_target_id::bigint end, v_bundle, coalesce(v_it -> 'detail', '{}'::jsonb), v_fx);
    v_fx := v_res -> 'fx';
    v_ids := v_ids || to_jsonb((v_res ->> 'id')::bigint);
    if v_first is null then v_first := (v_res ->> 'id')::bigint; end if;
    if (v_it ->> 'action' = 'mute' and coalesce((v_it ->> 'duration_s')::int, 0) >= 86400) or (v_it ->> 'action' = 'community_mute' and coalesce((v_it ->> 'duration_s')::int, 0) >= 86400)
       or v_it ->> 'action' in ('ban', 'community_ban') or (v_it ->> 'action' in ('delete', 'hide') and v_tt = 'post') then v_heavy := true; end if;
  end loop;
  if v_has_space then
    update public.cm_members set last_staff_action_at = now() where space_id = v_space.id and user_id = p_actor;
  end if;
  -- an appeal sent to the owner: the owner decides it
  if v_tt = 'appeal' then
    select user_id into v_owner from public.cm_staff where role = 'owner' order by id limit 1;
    if v_owner is not null then
      update public.cm_appeals set assigned_to = v_owner where id = v_ap.id;
      v_fx := public.cm_fx_add(v_fx, 'alerts', jsonb_build_object('kind', 'escalation', 'space_id', case when v_has_space then v_space.id end, 'ref', 'appeal:' || v_ap.id));
    end if;
  end if;
  -- the reports of the target are resolved together
  if p_report is not null then
    select * into v_rep from public.cm_reports where id = p_report;
    if not found then perform public.cm_raise('not_found'); end if;
    v_status := case when exists (select 1 from jsonb_array_elements(v_items) e where e.value ->> 'action' = 'report_dismiss') then 'dismissed'
                     when exists (select 1 from jsonb_array_elements(v_items) e where e.value ->> 'action' = 'escalate') then 'escalated' else 'actioned' end;
    for v_r in select id, reporter_id from public.cm_reports where id = v_rep.id or (target_type = v_rep.target_type and target_id = v_rep.target_id and status = 'open') loop
      update public.cm_reports set status = v_status, resolved_by = p_actor, resolved_at = now(), action_id = v_first where id = v_r.id;
      if v_status = 'dismissed' and v_r.reporter_id is not null then perform public.cm_c04_reliability(v_r.reporter_id); end if;
    end loop;
    if v_status = 'escalated' then
      v_fx := public.cm_fx_add(v_fx, 'alerts', jsonb_build_object('kind', 'escalation', 'space_id', case when v_has_space then v_space.id end, 'ref', 'report:' || v_rep.id));
    end if;
  end if;
  if v_restr and v_user is not null then
    v_notice := v_bundle;
    if public.cm_notify(v_user, 'cm_mod', v_site, 'mod:bundle:' || v_bundle, null, 'bundle:' || v_bundle,
                        jsonb_build_object('bundle_id', v_bundle) || case when v_has_space then jsonb_build_object('space_id', v_space.id) else '{}'::jsonb end, false, null) then
      v_fx := public.cm_fx_add(v_fx, 'pings', jsonb_build_object('user_id', v_user, 'type', 'cm_mod'));
    end if;
  end if;
  return jsonb_build_object('bundle_id', v_bundle, 'action_ids', v_ids, 'notice_id', v_notice, 'notify_email', v_notice is not null and v_heavy,
                            'target_user', v_user, 'effects', v_fx);
end $$;
  $f$;

  execute $f$create or replace function public.cm_report(p_actor uuid, p_site text, p_target_type text, p_target_id text, p_reason text, p_space bigint default null, p_details text default null, p_notifier jsonb default null, p_ip_hash text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_fx jsonb := '{}'::jsonb;
  v_space public.cm_spaces%rowtype; v_has_space boolean := false; v_author uuid; v_snap jsonb := '{}'::jsonb; v_site text;
  v_tstatus text; v_tbody text; v_tgif jsonb; v_ttitle text; v_tflair text; v_ttext text; v_content boolean := false; v_csp bigint;
  v_prio int; v_tier text; v_cap int; v_retry int; v_rep bigint; v_paused timestamptz;
  v_pband text; v_ponb timestamptz; v_reporters uuid[]; v_u uuid; v_weight int := 0; v_trusted int := 0; v_rule text; v_fast boolean; v_bundle bigint; v_res jsonb; v_cnt int; v_act_id bigint;
begin
  if p_actor is not null then perform public.cm_pre(p_actor); end if;
  if p_reason is null or not (p_reason = any (array['insult','hate','sexual','minor_risk','private_life','sasaeng','spam','spoiler','lyrics','self_harm','illegal','impersonation','other'])) then
    perform public.cm_raise('reason_invalid');
  end if;
  if char_length(coalesce(p_details, '')) > 500 then perform public.cm_raise('too_long', jsonb_build_object('limit', 500)); end if;
  if p_actor is null and (p_notifier is null or p_notifier ->> 'good_faith' is distinct from 'true' or btrim(coalesce(p_notifier ->> 'explanation', '')) = '' or p_ip_hash is null) then
    perform public.cm_raise('body_invalid');
  end if;
  if p_space is not null then
    select * into v_space from public.cm_spaces where id = p_space;
    if not found then perform public.cm_raise('space_not_found'); end if;
    v_has_space := true;
  end if;
  -- the target
  if p_target_type in ('message', 'post', 'comment') then
    if p_target_type = 'message' then select space_id, author_id, status, body, gif into v_csp, v_author, v_tstatus, v_tbody, v_tgif from public.cm_messages where id = p_target_id::bigint;
    elsif p_target_type = 'comment' then select space_id, author_id, status, body, gif into v_csp, v_author, v_tstatus, v_tbody, v_tgif from public.cm_comments where id = p_target_id::bigint;
    else select space_id, author_id, status, title, flair, left(coalesce(body_text, ''), 2000) into v_csp, v_author, v_tstatus, v_ttitle, v_tflair, v_ttext from public.cm_posts where id = p_target_id::bigint;
    end if;
    if v_csp is null then perform public.cm_raise('not_found'); end if;
    select * into v_space from public.cm_spaces where id = v_csp;
    v_has_space := true; v_content := true;
    v_snap := case when p_target_type = 'post' then jsonb_build_object('kind', 'post', 'title', v_ttitle, 'body_text', v_ttext, 'flair', v_tflair)
                   else jsonb_build_object('kind', p_target_type, 'body', v_tbody, 'gif', v_tgif) end;
  elsif p_target_type = 'member' then
    if not exists (select 1 from public.profiles where id = p_target_id::uuid) then perform public.cm_raise('not_found'); end if;
    v_author := p_target_id::uuid;
    v_snap := jsonb_build_object('kind', 'member', 'handle', (select username from public.profiles where id = v_author));
  elsif p_target_type = 'space' then
    select * into v_space from public.cm_spaces where id = p_target_id::bigint;
    if not found then perform public.cm_raise('space_not_found'); end if;
    v_has_space := true;
  elsif p_actor is null and p_target_type = 'url' and char_length(p_target_id) between 1 and 500 then
    v_snap := jsonb_build_object('kind', 'url', 'url', p_target_id);
  else
    perform public.cm_raise('not_found');
  end if;
  v_site := coalesce(case when v_has_space then v_space.site_id end, p_site);
  if p_actor is not null then
    if v_author is not distinct from p_actor then perform public.cm_raise('cannot_report_self'); end if;
    -- F3: the reporter is onboarded, 15 or more, and can read what they report
    select age_band, onboarded_at into v_pband, v_ponb from public.cm_profiles where user_id = p_actor;
    if v_ponb is null then perform public.cm_raise('not_onboarded'); end if;
    if v_pband not in ('15_17', '18p') then perform public.cm_raise('under_age'); end if;
    if p_target_type = 'message' and not public.cm_can_read_channel((select channel_id from public.cm_messages where id = p_target_id::bigint), p_actor) then perform public.cm_raise('not_found'); end if;
    select reports_paused_until into v_paused from public.cm_profiles where user_id = p_actor;
    if v_paused is not null and v_paused > now() then perform public.cm_raise('report_paused', jsonb_build_object('until', public.cm_iso(v_paused))); end if;
    if exists (select 1 from public.cm_reports r where r.reporter_id = p_actor and r.target_type = p_target_type and r.target_id = p_target_id) then perform public.cm_raise('already_reported'); end if;
    v_tier := case when v_has_space and exists (select 1 from public.cm_members m where m.space_id = v_space.id and m.user_id = p_actor and m.status = 'active') then public.cm_tier(v_space.id, p_actor) else 'member' end;
    v_cap := public.cm_limit_num('reportsPerDay', v_tier);
    if v_cap is not null then
      v_retry := public.cm_window_retry(array(select r.created_at from public.cm_reports r where r.reporter_id = p_actor and r.created_at > now() - interval '1 day'), jsonb_build_array(jsonb_build_object('seconds', 86400, 'max', v_cap)));
      if v_retry > 0 then perform public.cm_raise('rate_limited', jsonb_build_object('retry_after', v_retry)); end if;
    end if;
  end if;
  v_prio := case p_reason when 'minor_risk' then 0 when 'sasaeng' then 0 when 'self_harm' then 0 when 'insult' then 1 when 'hate' then 1 when 'sexual' then 1 when 'illegal' then 1
                          when 'private_life' then 2 when 'spam' then 2 when 'spoiler' then 2 when 'impersonation' then 2 else 3 end;
  insert into public.cm_reports (site_id, space_id, target_type, target_id, target_author, snapshot, reporter_id, notifier, reason, details, priority, status, is_notice, source, filter_category, ip_hash, legal_hold)
  values (v_site, case when v_has_space then v_space.id end, p_target_type, p_target_id, v_author, v_snap, p_actor, case when p_actor is null then p_notifier end, p_reason, p_details, v_prio,
          'open', p_actor is null, case when p_actor is null then 'notice' else 'fan' end, null, case when p_actor is null then p_ip_hash end, p_reason = 'minor_risk')
  returning id into v_rep;
  if v_prio = 0 then
    v_fx := public.cm_fx_add(v_fx, 'alerts', jsonb_build_object('kind', 'p0', 'space_id', case when v_has_space then v_space.id end, 'ref', 'report:' || v_rep));
  end if;
  -- auto-hide while waiting (9.3)
  if p_actor is not null and v_content and v_tstatus = 'visible' and v_has_space then
    select array_agg(distinct r.reporter_id) into v_reporters from public.cm_reports r
     join public.profiles pr on pr.id = r.reporter_id
     where r.source = 'fan' and r.target_type = p_target_type and r.target_id = p_target_id and r.reporter_id is not null
       and r.created_at > now() - interval '24 hours' and pr.created_at <= now() - interval '7 days'
       and exists (select 1 from public.cm_members mm where mm.space_id = v_space.id and mm.user_id = r.reporter_id and mm.status = 'active');
    v_cnt := coalesce(array_length(v_reporters, 1), 0);
    foreach v_u in array coalesce(v_reporters, '{}'::uuid[]) loop
      if public.cm_tier(v_space.id, v_u) = 'trusted' then v_weight := v_weight + 2; v_trusted := v_trusted + 1; else v_weight := v_weight + 1; end if;
    end loop;
    v_fast := p_reason in ('minor_risk', 'sasaeng') and (v_trusted >= 1 or v_cnt >= 2);
    v_rule := case p_reason when 'insult' then 'R1' when 'hate' then 'R1' when 'sexual' then 'R4' when 'minor_risk' then 'R4' when 'private_life' then 'R2' when 'sasaeng' then 'R3'
                            when 'spam' then 'R9' when 'spoiler' then 'R8' when 'lyrics' then 'R7' when 'illegal' then 'LAW' when 'impersonation' then 'R1' else null end;
    if v_rule is null then
      select case r.reason when 'insult' then 'R1' when 'hate' then 'R1' when 'sexual' then 'R4' when 'minor_risk' then 'R4' when 'private_life' then 'R2' when 'sasaeng' then 'R3'
                           when 'spam' then 'R9' when 'spoiler' then 'R8' when 'lyrics' then 'R7' when 'illegal' then 'LAW' when 'impersonation' then 'R1' else null end into v_rule
        from public.cm_reports r
       where r.source = 'fan' and r.target_type = p_target_type and r.target_id = p_target_id and r.reporter_id is not null and r.created_at > now() - interval '24 hours'
         and r.reason not in ('self_harm', 'other')
       order by r.id limit 1;
    end if;
    if (v_weight >= 3 or v_fast) and v_rule is not null then
      v_bundle := nextval('public.cm_bundle_seq');
      v_res := public.cm_mod_apply(null, 'system', v_space.site_id, v_space.id, 'hide', p_target_type, p_target_id, v_author, v_rule,
                                   'Hidden automatically after ' || v_cnt || case when v_cnt = 1 then ' report' else ' reports' end || ', waiting for a moderator.', true, null, v_rep, null, v_bundle,
                                   '{"auto": true}'::jsonb, v_fx);
      v_fx := v_res -> 'fx';
      update public.cm_reports set action_id = (v_res ->> 'id')::bigint where id = v_rep;
      if public.cm_notify(v_author, 'cm_mod', v_space.site_id, 'mod:bundle:' || v_bundle, null, 'bundle:' || v_bundle, jsonb_build_object('bundle_id', v_bundle, 'space_id', v_space.id), false, null) then
        v_fx := public.cm_fx_add(v_fx, 'pings', jsonb_build_object('user_id', v_author, 'type', 'cm_mod'));
      end if;
    end if;
  end if;
  return jsonb_build_object('report_id', v_rep, 'reference', 'N-' || to_char(now() at time zone 'UTC', 'YYMM') || '-' || lpad(v_rep::text, 4, '0'), 'hidden', v_bundle is not null, 'bundle_id', v_bundle, 'effects', v_fx);
end $$;
  $f$;

  execute $f$create or replace function public.cm_filter_hit(p_actor uuid, p_category text, p_channel_kind text, p_space bigint default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_hits int; v_flagged boolean := false; v_site text := 'kpop';
begin
  perform public.cm_pre(p_actor);
  insert into public.cm_filter_hits (user_id, category, channel_kind) values (p_actor, p_category, p_channel_kind);
  select count(*) into v_hits from public.cm_filter_hits where user_id = p_actor and category = p_category and at > now() - interval '86400 seconds';
  if p_category = 'contact' and v_hits >= 3 then
    if not exists (select 1 from public.cm_reports r where r.source = 'filter' and r.filter_category = 'contact' and r.target_id = p_actor::text and r.status = 'open' and r.created_at > now() - interval '86400 seconds') then
      if p_space is not null then select site_id into v_site from public.cm_spaces where id = p_space; end if;
      perform public.cm_filter_report(v_site, p_space, 'member', p_actor::text, p_actor, 'contact', jsonb_build_object('kind', 'contact_hits', 'hits', v_hits), '{}'::jsonb);
    end if;
    v_flagged := true;
  end if;
  return jsonb_build_object('hits_24h', v_hits, 'flagged', v_flagged);
end $$;
  $f$;

  execute $f$create or replace function public.cm_block(p_actor uuid, p_other uuid, p_kind text, p_on boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform public.cm_pre(p_actor);
  if p_other = p_actor then perform public.cm_raise('cannot_block_self'); end if;
  if not exists (select 1 from public.profiles where id = p_other) then perform public.cm_raise('not_found'); end if;
  if not p_on then
    delete from public.cm_blocks where user_id = p_actor and other_id = p_other;
    return jsonb_build_object('ok', true);
  end if;
  if p_kind is null or p_kind not in ('mute', 'block') then perform public.cm_raise('body_invalid'); end if;
  insert into public.cm_blocks (user_id, other_id, kind) values (p_actor, p_other, p_kind)
  on conflict (user_id, other_id) do update set kind = excluded.kind;
  return jsonb_build_object('ok', true);
end $$;
  $f$;

  execute $f$create or replace function public.cm_mod_undo(p_actor uuid, p_bundle bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_rows public.cm_mod_actions[]; v_r public.cm_mod_actions; v_first_at timestamptz; v_bundle bigint; v_fx jsonb := '{}'::jsonb; v_rev text; v_res jsonb; v_n int;
begin
  perform public.cm_pre(p_actor);
  select array_agg(a order by a.id) into v_rows from public.cm_mod_actions a where a.bundle_id = p_bundle and not (a.detail ? 'undo_of');
  v_n := coalesce(array_length(v_rows, 1), 0);
  if v_n = 0 or exists (select 1 from unnest(v_rows) x where x.actor_id is distinct from p_actor) then perform public.cm_raise('not_found'); end if;
  if exists (select 1 from public.cm_mod_actions a where a.detail ->> 'undo_of' = p_bundle::text) then perform public.cm_raise('action_invalid'); end if;
  v_first_at := (v_rows[1]).at;
  if now() - v_first_at > interval '10 seconds' then perform public.cm_raise('undo_expired'); end if;
  v_bundle := nextval('public.cm_bundle_seq');
  foreach v_r in array v_rows loop
    v_rev := case v_r.action when 'hide' then 'restore' when 'delete' then 'restore' when 'mute' then 'unmute' when 'ban' then 'unban' when 'community_mute' then 'lift'
                             when 'community_ban' then 'lift' when 'age_hold' then 'lift' when 'lock' then 'unlock' when 'warn' then 'warn' else null end;
    if v_rev is null then perform public.cm_raise('action_invalid'); end if;
    if v_r.action = 'warn' then continue; end if;
    v_res := public.cm_mod_apply(p_actor, v_r.actor_role, v_r.site_id, v_r.space_id, v_rev, v_r.target_type, v_r.target_id, v_r.target_user, null, null, false, null, null, null, v_bundle,
                                 jsonb_build_object('undo_of', p_bundle), v_fx);
    v_fx := v_res -> 'fx';
  end loop;
  -- the notice is retracted: the fan never sees a notice that was undone within the window
  delete from public.creator_notifications where type = 'cm_mod' and group_key = 'mod:bundle:' || p_bundle;
  return jsonb_build_object('bundle_id', v_bundle, 'effects', v_fx);
end $$;
  $f$;

  execute $f$create or replace function public.cm_queue_claim(p_actor uuid, p_report_ids bigint[], p_space bigint default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_id bigint; v_r public.cm_reports%rowtype; v_assigned jsonb := '[]'::jsonb; v_taken jsonb := '[]'::jsonb;
begin
  perform public.cm_pre(p_actor);
  foreach v_id in array coalesce(p_report_ids, '{}'::bigint[]) loop
    select * into v_r from public.cm_reports where id = v_id;
    if not found then perform public.cm_raise('not_found'); end if;
    if public.cm_rank(public.cm_role_in(v_r.space_id, p_actor)) < 1 then perform public.cm_raise('forbidden', jsonb_build_object('reason', 'not_staff')); end if;
    if v_r.assigned_to is not null and v_r.assigned_to <> p_actor then
      v_taken := v_taken || jsonb_build_object('report_id', v_id, 'handle', coalesce((select username from public.profiles where id = v_r.assigned_to), ''));
    else
      update public.cm_reports set assigned_to = p_actor where id = v_id;
      v_assigned := v_assigned || to_jsonb(v_id);
    end if;
  end loop;
  return jsonb_build_object('assigned', v_assigned, 'taken_by', v_taken);
end $$;
  $f$;

  execute $f$create or replace function public.cm_c04_staff_spaces(p_actor uuid, p_space bigint, p_site text, p_min int)
returns bigint[] language plpgsql security definer set search_path = public as $$
declare v bigint[];
begin
  perform public.cm_pre(p_actor);
  if p_space is not null then
    if not exists (select 1 from public.cm_spaces where id = p_space) then perform public.cm_raise('space_not_found'); end if;
    if public.cm_rank(public.cm_role_in(p_space, p_actor)) < p_min then perform public.cm_raise('forbidden', jsonb_build_object('reason', 'not_staff')); end if;
    return array[p_space];
  end if;
  select array_agg(s.id order by s.id) into v from public.cm_spaces s
   where (p_site is null or s.site_id = p_site) and public.cm_rank(public.cm_role_in(s.id, p_actor)) >= p_min;
  if v is null or array_length(v, 1) is null then perform public.cm_raise('forbidden', jsonb_build_object('reason', 'not_staff')); end if;
  return v;
end $$;
  $f$;

  -- The items of one page of the queue, built in one statement: p_page is the sorted light list (`g` marks a report cluster, `tt` and `tid` its target); an appeal passes through.
  drop function if exists public.cm_c04_queue_group(text, text, boolean, bigint[]);
  execute $f$create or replace function public.cm_c04_queue_groups(p_page jsonb, p_global boolean, p_spaces bigint[])
returns jsonb language sql stable security definer set search_path = public as $$
  with k as (select x.o, x.v from jsonb_array_elements(p_page) with ordinality x(v, o)),
  kg as (select o, v ->> 'tt' as tt, v ->> 'tid' as tid from k where v ? 'g'),
  rs as (
    select kg.o, r.* from kg join public.cm_reports r on r.target_type = kg.tt and r.target_id = kg.tid and r.status in ('open', 'escalated')
                                                        and ((r.space_id is null and p_global) or r.space_id = any (p_spaces))),
  a as (
    select o, array_agg(id order by id) as ids, min(priority) as prio, min(created_at) as cr, bool_or(status = 'escalated') as esc, bool_and(source = 'filter') as allf,
           (array_agg(assigned_to order by id) filter (where assigned_to is not null))[1] as assigned
      from rs group by o),
  h as (select distinct on (o) o, space_id, target_author from rs order by o, priority, created_at, id),
  rn as (select o, array_agg(reason order by mid) as reasons from (select o, reason, min(id) as mid from rs group by o, reason) x group by o),
  t as (
    select kg.o, m.status, m.body, m.channel_id from kg join public.cm_messages m on kg.tt = 'message' and m.id = (case when kg.tt = 'message' then kg.tid::bigint end)
    union all select kg.o, c.status, c.body, null::bigint from kg join public.cm_comments c on kg.tt = 'comment' and c.id = (case when kg.tt = 'comment' then kg.tid::bigint end)
    union all select kg.o, p.status, null, null::bigint from kg join public.cm_posts p on kg.tt = 'post' and p.id = (case when kg.tt = 'post' then kg.tid::bigint end)),
  u as (select pr.id, pr.username, coalesce(pr.display_name, pr.username) as name from public.profiles pr where pr.id in (select assigned from a union select target_author from h)),
  items as (
    select a.o, jsonb_build_object(
      'key', 't:' || kg.tt || ':' || kg.tid,
      'source', case when a.esc then 'escalations' when a.allf then case when t.status = 'held' then 'held' else 'flags' end else 'reports' end,
      'priority', a.prio, 'created_at', public.cm_iso(a.cr), 'sla_due_at', public.cm_iso(a.cr + make_interval(secs => (array[3600, 43200, 86400, 259200])[a.prio + 1])),
      'space_id', h.space_id, 'channel_id', t.channel_id, 'target', jsonb_build_object('type', kg.tt, 'id', kg.tid),
      'title', array_length(a.ids, 1) || case when array_length(a.ids, 1) = 1 then ' report' else ' reports' end || ' · ' || array_to_string(rn.reasons, ', '),
      'reasons', to_jsonb(rn.reasons), 'report_ids', to_jsonb(a.ids), 'report_count', array_length(a.ids, 1), 'appeal_id', null, 'hidden', coalesce(t.status = 'hidden', false),
      'assigned_to', case when a.assigned is null then null else jsonb_build_object('id', a.assigned, 'handle', coalesce(ua.username, ''), 'name', coalesce(ua.name, '')) end,
      'author', case when h.target_author is null then null else jsonb_build_object('id', h.target_author, 'handle', coalesce(uh.username, '')) end,
      'excerpt', case when kg.tt in ('message', 'comment') then to_jsonb(left(coalesce(t.body, ''), 120)) else null end) as item
      from a join kg on kg.o = a.o join rn on rn.o = a.o left join h on h.o = a.o left join t on t.o = a.o left join u ua on ua.id = a.assigned left join u uh on uh.id = h.target_author)
  select coalesce(jsonb_agg(coalesce(i.item, k.v) order by k.o), '[]'::jsonb) from k left join items i on i.o = k.o
$$;
  $f$;

  execute $f$create or replace function public.cm_queue(p_actor uuid, p_space bigint default null, p_site text default null, p_filter text default 'all', p_cursor text default null, p_limit int default 50)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_spaces bigint[]; v_global boolean; v_all jsonb; v_app jsonb := '[]'::jsonb; v_ap record; v_sid bigint; v_rows public.cm_mod_actions[];
  v_sorted jsonb; v_total int; v_start int := coalesce(nullif(p_cursor, '')::int, 0); v_limit int := least(greatest(coalesce(p_limit, 50), 1), 100); v_page jsonb;
begin
  v_spaces := public.cm_c04_staff_spaces(p_actor, p_space, p_site, 1);
  v_global := public.cm_global_role(p_actor) is not null;
  select coalesce(jsonb_agg(jsonb_build_object('key', 't:' || g.tt || ':' || g.tid, 'source',
           case when g.esc then 'escalations' when g.allf then case when g.tstatus = 'held' then 'held' else 'flags' end else 'reports' end,
           'priority', g.prio, 'created_at', public.cm_iso(g.cr), 'g', true, 'tt', g.tt, 'tid', g.tid)), '[]'::jsonb) into v_all
    from (
      select r.target_type tt, r.target_id tid, min(r.priority) prio, min(r.created_at) cr, bool_or(r.status = 'escalated') esc, bool_and(r.source = 'filter') allf,
             case when bool_and(r.source = 'filter') and not bool_or(r.status = 'escalated') then
               case r.target_type when 'message' then (select m.status from public.cm_messages m where m.id = r.target_id::bigint)
                                  when 'comment' then (select c.status from public.cm_comments c where c.id = r.target_id::bigint)
                                  when 'post' then (select p.status from public.cm_posts p where p.id = r.target_id::bigint) end end tstatus
        from public.cm_reports r
       where r.status in ('open', 'escalated') and ((r.space_id is null and v_global) or r.space_id = any (v_spaces))
       group by r.target_type, r.target_id) g;
  for v_ap in select * from public.cm_appeals a where a.status = 'open' order by a.id loop
    select array_agg(a order by a.id) into v_rows from public.cm_mod_actions a where a.bundle_id = v_ap.bundle_id and not (a.detail ? 'undo_of');
    v_sid := (v_rows[1]).space_id;
    if v_sid is null then
      if not v_global then continue; end if;
    elsif not (v_sid = any (v_spaces)) then continue;
    end if;
    if public.cm_rank(public.cm_role_in(v_sid, p_actor)) < 2 then continue; end if;
    v_app := v_app || jsonb_build_object(
      'key', 'appeal:' || v_ap.id, 'source', 'appeals', 'priority', 2, 'created_at', public.cm_iso(v_ap.created_at), 'sla_due_at', public.cm_iso(v_ap.due_at), 'space_id', v_sid, 'channel_id', null,
      'target', jsonb_build_object('type', 'appeal', 'id', v_ap.id::text),
      'title', 'Appeal by @' || coalesce((select username from public.profiles where id = v_ap.user_id), '') || ' · ' || (select string_agg(x.action, ' + ' order by x.id) from unnest(v_rows) x),
      'reasons', '[]'::jsonb, 'report_ids', '[]'::jsonb, 'report_count', 0, 'appeal_id', v_ap.id, 'hidden', false,
      'assigned_to', case when v_ap.assigned_to is null then null else jsonb_build_object('id', v_ap.assigned_to, 'handle', coalesce((select username from public.profiles where id = v_ap.assigned_to), ''), 'name', coalesce((select coalesce(display_name, username) from public.profiles where id = v_ap.assigned_to), '')) end,
      'author', jsonb_build_object('id', v_ap.user_id, 'handle', coalesce((select username from public.profiles where id = v_ap.user_id), '')), 'excerpt', left(v_ap.body, 120));
  end loop;
  v_all := v_all || v_app;
  select coalesce(jsonb_agg(x.v order by (x.v ->> 'priority')::int, x.v ->> 'created_at', x.v ->> 'key'), '[]'::jsonb) into v_sorted
    from jsonb_array_elements(v_all) x(v) where coalesce(p_filter, 'all') = 'all' or x.v ->> 'source' = p_filter;
  v_total := jsonb_array_length(v_sorted);
  select public.cm_c04_queue_groups(coalesce(jsonb_agg(z.v order by z.o), '[]'::jsonb), v_global, v_spaces) into v_page
    from (select t.v, t.o from jsonb_array_elements(v_sorted) with ordinality t(v, o) order by t.o offset v_start limit v_limit) z;
  return jsonb_build_object('items', v_page, 'next_cursor', case when v_start + v_limit < v_total then to_jsonb((v_start + v_limit)::text) else null end);
end $$;
  $f$;

  execute $f$create or replace function public.cm_c04_staff_msg(p_id bigint, p_reported boolean)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', m.id, 'seq', m.seq, 'author', public.cm_author(m.author_id, m.space_id), 'body', m.body, 'gif', m.gif, 'status', m.status, 'at', public.cm_iso(m.created_at), 'reported', p_reported)
    from public.cm_messages m where m.id = p_id
$$;
  $f$;

  drop function if exists public.cm_queue_item(uuid, text);
  execute $f$create or replace function public.cm_queue_item(p_actor uuid, p_key text, p_radius int default 10)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_page jsonb; v_item jsonb; v_ids bigint[]; v_tt text; v_tid text; v_m public.cm_messages%rowtype; v_before jsonb := '[]'::jsonb; v_after jsonb := '[]'::jsonb; v_target jsonb := null;
  v_author uuid; v_sp bigint; v_auth jsonb := null; v_reporters jsonb := '[]'::jsonb; v_r record; v_done int; v_led int; v_ap public.cm_appeals%rowtype; v_apj jsonb := null; v_snap jsonb; v_radius int := least(greatest(coalesce(p_radius, 10), 1), 50);
begin
  v_page := public.cm_queue(p_actor => p_actor, p_limit => 100);
  select x.v into v_item from jsonb_array_elements(v_page -> 'items') x(v) where x.v ->> 'key' = p_key;
  if v_item is null then perform public.cm_raise('not_found'); end if;
  select array(select (e.value)::bigint from jsonb_array_elements_text(v_item -> 'report_ids') e(value)) into v_ids;
  v_tt := v_item -> 'target' ->> 'type'; v_tid := v_item -> 'target' ->> 'id';
  select r.snapshot into v_snap from public.cm_reports r where r.id = any (v_ids) order by r.id limit 1;
  if v_tt = 'message' then
    select * into v_m from public.cm_messages where id = v_tid::bigint;
    if found then
      select coalesce(jsonb_agg(public.cm_c04_staff_msg(b.id, false) order by b.seq), '[]'::jsonb) into v_before from (select id, seq from public.cm_messages where channel_id = v_m.channel_id and seq < v_m.seq order by seq desc limit v_radius) b;
      select coalesce(jsonb_agg(public.cm_c04_staff_msg(b.id, false) order by b.seq), '[]'::jsonb) into v_after from (select id, seq from public.cm_messages where channel_id = v_m.channel_id and seq > v_m.seq order by seq limit v_radius) b;
      v_target := public.cm_c04_staff_msg(v_m.id, true);
    end if;
  end if;
  v_author := nullif(v_item -> 'author' ->> 'id', '')::uuid;
  v_sp := nullif(v_item ->> 'space_id', '')::bigint;
  if v_author is not null then
    v_auth := jsonb_build_object('id', v_author, 'handle', coalesce((select username from public.profiles where id = v_author), ''),
      'account_age_days', floor(extract(epoch from (now() - (select created_at from public.profiles where id = v_author))) / 86400)::int,
      'is_new_member', v_sp is not null and public.cm_tier(v_sp, v_author) = 'new',
      'sanctions_here', (select count(*) from public.cm_sanctions s where s.user_id = v_author and (v_sp is null or s.space_id = v_sp)),
      'prior_upheld_reports', (select count(*) from public.cm_reports r where r.target_author = v_author and r.status = 'actioned'),
      'plays', (select count(*) from public.plays pl where pl.player_id = v_author));
  end if;
  for v_r in select * from public.cm_reports r where r.id = any (v_ids) order by r.id loop
    if v_r.reporter_id is not null then
      select count(*), count(*) filter (where d.status = 'actioned') into v_done, v_led from (
        select r2.status from public.cm_reports r2 where r2.reporter_id = v_r.reporter_id and r2.status in ('actioned', 'dismissed') order by r2.id desc limit 10) d;
      v_reporters := v_reporters || jsonb_build_object('id', v_r.reporter_id, 'handle', (select username from public.profiles where id = v_r.reporter_id),
        'tier', case when v_sp is not null and exists (select 1 from public.cm_members m where m.space_id = v_sp and m.user_id = v_r.reporter_id and m.status = 'active') then to_jsonb(public.cm_tier(v_sp, v_r.reporter_id)) else null end,
        'reliability', case when v_done < 3 then 'new' when v_led::numeric / v_done >= 0.5 then 'reliable' else 'unreliable' end, 'led_to_action', v_led, 'of', v_done, 'reason', v_r.reason, 'at', public.cm_iso(v_r.created_at));
    else
      v_reporters := v_reporters || jsonb_build_object('id', null, 'handle', null, 'tier', null, 'reliability', 'new', 'led_to_action', 0, 'of', 0, 'reason', v_r.reason, 'at', public.cm_iso(v_r.created_at));
    end if;
  end loop;
  if (v_item ->> 'appeal_id') is not null then
    select * into v_ap from public.cm_appeals where id = (v_item ->> 'appeal_id')::bigint;
    v_apj := to_jsonb(v_ap) || jsonb_build_object('action_rows', coalesce((select jsonb_agg(to_jsonb(a) order by a.id) from public.cm_mod_actions a where a.bundle_id = v_ap.bundle_id and not (a.detail ? 'undo_of')), '[]'::jsonb));
  end if;
  return jsonb_build_object('item', v_item, 'snapshot', coalesce(v_snap, '{}'::jsonb), 'context', jsonb_build_object('before', v_before, 'target', v_target, 'after', v_after),
                            'author', v_auth, 'reporters', v_reporters, 'appeal', v_apj);
end $$;
  $f$;

  execute $f$create or replace function public.cm_audit(p_actor uuid, p_space bigint default null, p_site text default null, p_staff uuid default null, p_action text default null, p_from timestamptz default null, p_cursor text default null, p_limit int default 50)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_global boolean; v_start int := coalesce(nullif(p_cursor, '')::int, 0); v_limit int := least(greatest(coalesce(p_limit, 50), 1), 100); v_total int; v_page jsonb; v_vis int;
begin
  perform public.cm_pre(p_actor);
  v_global := public.cm_global_role(p_actor) is not null;
  select count(*) into v_vis from public.cm_mod_actions a
   where (p_site is null or a.site_id = p_site) and (p_space is null or a.space_id = p_space)
     and (v_global or (a.space_id is not null and (public.cm_rank(public.cm_role_in(a.space_id, p_actor)) >= 3
          or (public.cm_rank(public.cm_role_in(a.space_id, p_actor)) = 2 and a.at >= now() - interval '30 days')
          or (public.cm_rank(public.cm_role_in(a.space_id, p_actor)) = 1 and a.actor_id = p_actor))));
  if not v_global and v_vis = 0 and not exists (select 1 from public.cm_spaces s where public.cm_rank(public.cm_role_in(s.id, p_actor)) >= 1) then
    perform public.cm_raise('forbidden', jsonb_build_object('reason', 'not_staff'));
  end if;
  select count(*) into v_total from public.cm_mod_actions a
   where (p_site is null or a.site_id = p_site) and (p_space is null or a.space_id = p_space)
     and (v_global or (a.space_id is not null and (public.cm_rank(public.cm_role_in(a.space_id, p_actor)) >= 3
          or (public.cm_rank(public.cm_role_in(a.space_id, p_actor)) = 2 and a.at >= now() - interval '30 days')
          or (public.cm_rank(public.cm_role_in(a.space_id, p_actor)) = 1 and a.actor_id = p_actor))))
     and (p_staff is null or a.actor_id = p_staff) and (p_action is null or a.action = p_action) and (p_from is null or a.at >= p_from);
  select coalesce(jsonb_agg(z.j order by z.id desc), '[]'::jsonb) into v_page from (
    select a.id, jsonb_build_object('id', a.id, 'at', public.cm_iso(a.at), 'bundle_id', a.bundle_id,
             'actor', case when a.actor_id is null then null else jsonb_build_object('id', a.actor_id, 'handle', coalesce((select username from public.profiles where id = a.actor_id), '')) end,
             'actor_role', a.actor_role, 'action', a.action, 'target_type', a.target_type, 'target_id', a.target_id,
             'target_user', case when a.target_user is null then null else jsonb_build_object('id', a.target_user, 'handle', coalesce((select username from public.profiles where id = a.target_user), '')) end,
             'rule', a.rule, 'reason', a.reason, 'automated', a.automated, 'duration_s', a.duration_s, 'report_id', a.report_id, 'appeal_id', a.appeal_id,
             'undone', exists (select 1 from public.cm_mod_actions u where u.detail ->> 'undo_of' = a.bundle_id::text)) j
      from public.cm_mod_actions a
     where (p_site is null or a.site_id = p_site) and (p_space is null or a.space_id = p_space)
       and (v_global or (a.space_id is not null and (public.cm_rank(public.cm_role_in(a.space_id, p_actor)) >= 3
            or (public.cm_rank(public.cm_role_in(a.space_id, p_actor)) = 2 and a.at >= now() - interval '30 days')
            or (public.cm_rank(public.cm_role_in(a.space_id, p_actor)) = 1 and a.actor_id = p_actor))))
       and (p_staff is null or a.actor_id = p_staff) and (p_action is null or a.action = p_action) and (p_from is null or a.at >= p_from)
     order by a.id desc offset v_start limit v_limit) z;
  return jsonb_build_object('rows', v_page, 'next_cursor', case when v_start + v_limit < v_total then to_jsonb((v_start + v_limit)::text) else null end);
end $$;
  $f$;

  execute $f$create or replace function public.cm_member_list(p_actor uuid, p_space bigint, p_q text default null, p_cursor text default null, p_limit int default 50)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_start int := coalesce(nullif(p_cursor, '')::int, 0); v_limit int := least(greatest(coalesce(p_limit, 50), 1), 100); v_q text := lower(regexp_replace(coalesce(p_q, ''), '^@', '')); v_total int; v_page jsonb;
begin
  perform public.cm_c04_staff_spaces(p_actor, p_space, null, 1);
  select count(*) into v_total from public.cm_members m join public.profiles p on p.id = m.user_id where m.space_id = p_space and m.status = 'active' and lower(p.username) like '%' || v_q || '%';
  select coalesce(jsonb_agg(z.j order by z.id), '[]'::jsonb) into v_page from (
    select m.id, jsonb_build_object('user', public.cm_author(m.user_id, p_space), 'role', m.role, 'probation_until', public.cm_iso(m.probation_until), 'joined_at', public.cm_iso(m.joined_at),
        'tier', public.cm_tier(p_space, m.user_id),
        'sanctions', coalesce((select jsonb_agg(jsonb_build_object('kind', s.kind, 'ends_at', public.cm_iso(s.ends_at), 'rule', (select a.rule from public.cm_mod_actions a where a.id = s.action_id)) order by s.id)
                                from public.cm_sanctions s where s.user_id = m.user_id and s.space_id = p_space), '[]'::jsonb),
        'notes', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'body', n.body, 'at', public.cm_iso(n.created_at)) order by n.id) from public.cm_member_notes n where n.space_id = p_space and n.user_id = m.user_id), '[]'::jsonb)) j
      from public.cm_members m join public.profiles p on p.id = m.user_id
     where m.space_id = p_space and m.status = 'active' and lower(p.username) like '%' || v_q || '%'
     order by m.id offset v_start limit v_limit) z;
  return jsonb_build_object('members', v_page, 'next_cursor', case when v_start + v_limit < v_total then to_jsonb((v_start + v_limit)::text) else null end);
end $$;
  $f$;

  execute $f$create or replace function public.cm_member_note(p_actor uuid, p_space bigint, p_user uuid, p_body text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  perform public.cm_pre(p_actor);
  if not exists (select 1 from public.cm_spaces where id = p_space) then perform public.cm_raise('space_not_found'); end if;
  if public.cm_rank(public.cm_role_in(p_space, p_actor)) < 2 then perform public.cm_raise('forbidden'); end if;
  if not exists (select 1 from public.cm_members where space_id = p_space and user_id = p_user) then perform public.cm_raise('not_found'); end if;
  if btrim(coalesce(p_body, '')) = '' or char_length(p_body) > 500 then perform public.cm_raise('body_invalid'); end if;
  insert into public.cm_member_notes (space_id, user_id, author_id, body) values (p_space, p_user, p_actor, p_body) returning id into v_id;
  return jsonb_build_object('note_id', v_id);
end $$;
  $f$;

  execute $f$create or replace function public.cm_staff_list(p_actor uuid, p_space bigint default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_global boolean; v_out jsonb := '[]'::jsonb; v_r record; v_n30 int; v_rate numeric; v_dec int; v_ap int; v_rev int; v_last timestamptz;
begin
  perform public.cm_pre(p_actor);
  v_global := public.cm_global_role(p_actor) is not null;
  if not v_global then perform public.cm_c04_staff_spaces(p_actor, p_space, null, 3); end if;
  if v_global then
    for v_r in select s.user_id, s.role from public.cm_staff s order by s.id loop
      select count(*) into v_n30 from public.cm_mod_actions a where a.actor_id = v_r.user_id and a.at >= now() - interval '30 days';
      select count(*), count(*) filter (where p.status = 'reversed') into v_ap, v_rev from public.cm_appeals p where p.status <> 'open' and exists (select 1 from public.cm_mod_actions a where a.bundle_id = p.bundle_id and a.actor_id = v_r.user_id and not (a.detail ? 'undo_of'));
      select count(*) into v_dec from public.cm_appeals p where p.decided_by = v_r.user_id;
      v_out := v_out || jsonb_build_object('user', public.cm_author(v_r.user_id, null), 'role', v_r.role, 'space_id', null, 'probation_until', null, 'actions_30d', v_n30,
                                           'reversal_rate', case when v_ap = 0 then null else v_rev::numeric / v_ap end, 'appeals_decided', v_dec, 'appeals_against', v_ap, 'appeals_reversed', v_rev, 'last_staff_action_at', null, 'away', false, 'two_step', public.cm_c04_two_step(v_r.user_id), 'probation_extended', false);
    end loop;
  end if;
  for v_r in select m.* from public.cm_members m where m.status = 'active' and m.role <> 'member' and (p_space is null or m.space_id = p_space)
                and (v_global or public.cm_rank(public.cm_role_in(m.space_id, p_actor)) >= 3) order by m.id loop
    select count(*) into v_n30 from public.cm_mod_actions a where a.actor_id = v_r.user_id and a.at >= now() - interval '30 days';
    select count(*), count(*) filter (where p.status = 'reversed') into v_ap, v_rev from public.cm_appeals p where p.status <> 'open' and exists (select 1 from public.cm_mod_actions a where a.bundle_id = p.bundle_id and a.actor_id = v_r.user_id and not (a.detail ? 'undo_of'));
    select count(*) into v_dec from public.cm_appeals p where p.decided_by = v_r.user_id;
    v_last := greatest(coalesce(v_r.last_staff_action_at, 'epoch'::timestamptz), coalesce(v_r.last_seen_at, 'epoch'::timestamptz));
    v_out := v_out || jsonb_build_object('user', public.cm_author(v_r.user_id, v_r.space_id),
      'role', case when public.cm_role_in(v_r.space_id, v_r.user_id) = 'probation' then 'probation' when v_r.role = 'space_admin' then 'space_admin' else 'moderator' end,
      'space_id', v_r.space_id, 'probation_until', public.cm_iso(v_r.probation_until), 'actions_30d', v_n30, 'reversal_rate', case when v_ap = 0 then null else v_rev::numeric / v_ap end,
      'appeals_decided', v_dec, 'appeals_against', v_ap, 'appeals_reversed', v_rev, 'last_staff_action_at', public.cm_iso(v_r.last_staff_action_at), 'away', now() - v_last > interval '30 days',
      'two_step', public.cm_c04_two_step(v_r.user_id),
      'probation_extended', exists (select 1 from public.cm_mod_actions a where a.action = 'role_grant' and a.space_id = v_r.space_id and a.target_user = v_r.user_id and a.detail ? 'probation_extended'));
  end loop;
  return jsonb_build_object('staff', v_out);
end $$;
  $f$;

  execute $f$create or replace function public.cm_sanction_list(p_actor uuid, p_space bigint default null, p_active boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_global boolean;
begin
  perform public.cm_pre(p_actor);
  v_global := public.cm_global_role(p_actor) is not null;
  if not v_global then perform public.cm_c04_staff_spaces(p_actor, p_space, null, 3); end if;
  return jsonb_build_object('sanctions', coalesce((
    select jsonb_agg(jsonb_build_object('id', s.id, 'site_id', s.site_id, 'scope', s.scope, 'space_id', s.space_id, 'user_id', s.user_id, 'kind', s.kind, 'starts_at', public.cm_iso(s.starts_at),
             'ends_at', public.cm_iso(s.ends_at), 'action_id', s.action_id, 'lifted_at', public.cm_iso(s.lifted_at), 'lifted_by', s.lifted_by, 'lift_action_id', s.lift_action_id,
             'user', public.cm_author(s.user_id, s.space_id)) order by s.id)
      from public.cm_sanctions s
     where (p_space is null or s.space_id = p_space)
       and (not coalesce(p_active, false) or (s.lifted_at is null and (s.ends_at is null or s.ends_at > now())))
       and (v_global or (s.space_id is not null and public.cm_rank(public.cm_role_in(s.space_id, p_actor)) >= 3))), '[]'::jsonb));
end $$;
  $f$;

  execute $f$create or replace function public.cm_c04_pick_decider(p_bundle bigint, p_appellant uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_rows public.cm_mod_actions[]; v_space bigint; v_actor_rank int := 0; v_required int := 0; v_need int; v_pick uuid; v_r public.cm_mod_actions; v_q int;
begin
  select array_agg(a order by a.id) into v_rows from public.cm_mod_actions a
   where a.bundle_id = p_bundle and not (a.detail ? 'undo_of') and a.target_user = p_appellant
     and a.action in ('hide', 'delete', 'warn', 'mute', 'ban', 'community_mute', 'community_ban', 'age_hold', 'gif_block');
  v_space := (v_rows[1]).space_id;
  foreach v_r in array coalesce(v_rows, '{}'::public.cm_mod_actions[]) loop
    v_actor_rank := greatest(v_actor_rank, case when v_r.actor_role = 'system' then 0 else greatest(public.cm_rank(v_r.actor_role), 0) end);
    v_q := case when v_r.action in ('gif_block', 'community_mute', 'community_ban') then 4 when v_r.action = 'age_hold' then 3
                when v_r.action = 'ban' then case when v_r.duration_s is null then 3 else 2 end else 2 end;
    v_required := greatest(v_required, v_q);
  end loop;
  v_need := greatest(2, v_required, case when v_actor_rank >= 3 then least(v_actor_rank + 1, 5) else 0 end);
  select c.uid into v_pick from (
      select s.user_id uid from public.cm_staff s
      union
      select m.user_id from public.cm_members m where m.status = 'active' and m.role <> 'member' and (v_space is null or m.space_id = v_space)
    ) c
   where c.uid <> p_appellant
     and not exists (select 1 from public.cm_mod_actions a where a.bundle_id = p_bundle and a.actor_id = c.uid)
     and not public.is_editorial(c.uid)
     and public.cm_rank(public.cm_role_in(v_space, c.uid)) >= v_need
   order by public.cm_rank(public.cm_role_in(v_space, c.uid)), (select count(*) from public.cm_appeals p where p.assigned_to = c.uid and p.status = 'open'), c.uid::text
   limit 1;
  if v_pick is null then select user_id into v_pick from public.cm_staff where role = 'owner' limit 1; end if;
  if v_pick is null then select user_id into v_pick from public.cm_staff order by id limit 1; end if;
  if v_pick is null then perform public.cm_raise('not_found'); end if;
  return v_pick;
end $$;
  $f$;

  execute $f$create or replace function public.cm_appeal(p_actor uuid, p_bundle bigint, p_body text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_head public.cm_mod_actions; v_n int; v_assignee uuid; v_id bigint; v_due timestamptz; v_owner_dec boolean;
begin
  perform public.cm_pre(p_actor);
  select count(*) into v_n from public.cm_mod_actions a
   where a.bundle_id = p_bundle and not (a.detail ? 'undo_of') and a.action in ('hide', 'delete', 'warn', 'mute', 'ban', 'community_mute', 'community_ban', 'age_hold', 'gif_block');
  if v_n = 0 or exists (select 1 from public.cm_mod_actions a where a.detail ->> 'undo_of' = p_bundle::text)
     or not exists (select 1 from public.cm_mod_actions a where a.bundle_id = p_bundle and not (a.detail ? 'undo_of') and a.target_user = p_actor
                      and a.action in ('hide', 'delete', 'warn', 'mute', 'ban', 'community_mute', 'community_ban', 'age_hold', 'gif_block')) then
    perform public.cm_raise('not_your_notice');
  end if;
  select * into v_head from public.cm_mod_actions a where a.bundle_id = p_bundle and not (a.detail ? 'undo_of') and a.target_user = p_actor
     and a.action in ('hide', 'delete', 'warn', 'mute', 'ban', 'community_mute', 'community_ban', 'age_hold', 'gif_block') order by a.id limit 1;
  if now() - v_head.at > interval '183 days' then perform public.cm_raise('appeal_expired'); end if;
  if exists (select 1 from public.cm_appeals p where p.bundle_id = p_bundle and p.user_id = p_actor) then perform public.cm_raise('appeal_exists'); end if;
  if btrim(coalesce(p_body, '')) = '' then perform public.cm_raise('body_invalid'); end if;
  if char_length(p_body) > 1000 then perform public.cm_raise('too_long', jsonb_build_object('limit', 1000)); end if;
  v_assignee := public.cm_c04_pick_decider(p_bundle, p_actor);
  -- a decision taken by the site owner: nobody outranks the owner, so the owner reviews it again (the fan reads that in the notice)
  v_owner_dec := exists (select 1 from public.cm_mod_actions a where a.bundle_id = p_bundle and not (a.detail ? 'undo_of') and a.target_user = p_actor and a.actor_role = 'owner'
                           and a.action in ('hide', 'delete', 'warn', 'mute', 'ban', 'community_mute', 'community_ban', 'age_hold', 'gif_block'));
  if v_owner_dec then
    select user_id into v_assignee from public.cm_staff where role = 'owner' order by id limit 1;
    if v_assignee is null then perform public.cm_raise('not_found'); end if;
  end if;
  v_due := now() + interval '7 days';
  insert into public.cm_appeals (bundle_id, action_id, user_id, body, status, assigned_to, due_at, owner_decision) values (p_bundle, v_head.id, p_actor, p_body, 'open', v_assignee, v_due, v_owner_dec) returning id into v_id;
  return jsonb_build_object('appeal_id', v_id, 'assigned_to', v_assignee, 'due_at', public.cm_iso(v_due));
end $$;
  $f$;

  execute $f$create or replace function public.cm_appeal_decide(p_actor uuid, p_appeal bigint, p_outcome text, p_note text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_ap public.cm_appeals%rowtype; v_first public.cm_mod_actions; v_r public.cm_mod_actions; v_rank int; v_fx jsonb := '{}'::jsonb; v_bundle bigint; v_role text; v_restored jsonb := '[]'::jsonb;
  v_space bigint; v_site text; v_back text; v_res jsonb; v_blk public.cm_gif_blocks%rowtype;
begin
  perform public.cm_pre(p_actor);
  select * into v_ap from public.cm_appeals where id = p_appeal;
  if not found then perform public.cm_raise('not_found'); end if;
  if v_ap.status <> 'open' then perform public.cm_raise('appeal_closed'); end if;
  select * into v_first from public.cm_mod_actions a where a.bundle_id = v_ap.bundle_id and not (a.detail ? 'undo_of') and a.target_user = v_ap.user_id order by a.id limit 1;
  if exists (select 1 from public.cm_mod_actions a where a.bundle_id = v_ap.bundle_id and not (a.detail ? 'undo_of') and a.target_user = v_ap.user_id and a.actor_id = p_actor)
     and not (v_ap.owner_decision and public.cm_global_role(p_actor) = 'owner') then
    perform public.cm_raise('forbidden', jsonb_build_object('reason', 'own_decision'));
  end if;
  v_rank := public.cm_rank(public.cm_role_in(v_first.space_id, p_actor));
  if v_rank < 2 then perform public.cm_raise('forbidden', jsonb_build_object('reason', case when v_rank = 1 then 'probation' else 'not_staff' end)); end if;
  if v_ap.assigned_to is distinct from p_actor and public.cm_global_role(p_actor) is distinct from 'owner' then perform public.cm_raise('forbidden', jsonb_build_object('reason', 'not_assigned')); end if;
  if btrim(coalesce(p_note, '')) = '' then perform public.cm_raise('note_required'); end if;
  if char_length(p_note) > 500 then perform public.cm_raise('too_long', jsonb_build_object('limit', 500)); end if;
  if p_outcome is null or p_outcome not in ('upheld', 'reversed') then perform public.cm_raise('body_invalid'); end if;
  v_space := v_first.space_id; v_site := coalesce(v_first.site_id, 'kpop');
  v_bundle := nextval('public.cm_bundle_seq');
  v_role := public.cm_c04_actor_role(v_space, p_actor);
  update public.cm_appeals set status = p_outcome, decided_by = p_actor, decided_at = now(), decision_note = p_note where id = v_ap.id;
  perform public.cm_c04_audit(p_actor, v_role, v_site, v_space, 'appeal_decide', 'appeal', v_ap.id::text, v_ap.user_id, null, p_note, false, null, null, v_ap.id, v_bundle, jsonb_build_object('outcome', p_outcome));
  if p_outcome = 'reversed' then
    for v_r in select * from public.cm_mod_actions a where a.bundle_id = v_ap.bundle_id and not (a.detail ? 'undo_of') and a.target_user = v_ap.user_id order by a.id loop
      v_back := case when v_r.action in ('hide', 'delete') then 'restore' when v_r.action = 'mute' then 'unmute' when v_r.action = 'ban' then 'unban'
                     when v_r.action in ('community_mute', 'community_ban', 'age_hold') then 'lift' else null end;
      if v_back is not null then
        v_res := public.cm_mod_apply(p_actor, v_role, v_site, v_r.space_id, v_back, v_r.target_type, v_r.target_id, v_r.target_user, null, p_note, false, null, null, v_ap.id, v_bundle, '{}'::jsonb, v_fx);
        v_fx := v_res -> 'fx';
        v_restored := v_restored || to_jsonb(v_back);
      elsif v_r.action = 'gif_block' then
        select * into v_blk from public.cm_gif_blocks b where b.id = (v_r.detail ->> 'block_id')::bigint and b.lifted_at is null;
        if found then
          update public.cm_gif_blocks set lifted_at = now(), lifted_by = p_actor where id = v_blk.id;
          update public.cm_gif_media set blocked = false where provider = v_blk.provider and gif_id = v_blk.gif_id;
          perform public.cm_c04_audit(p_actor, v_role, v_site, v_r.space_id, 'gif_unblock', 'gif', v_blk.provider || ':' || v_blk.gif_id, null, null, null, false, null, null, v_ap.id, v_bundle, '{}'::jsonb);
          v_restored := v_restored || to_jsonb('gif_unblock'::text);
        end if;
      end if;
    end loop;
  end if;
  if public.cm_notify(v_ap.user_id, 'cm_appeal', v_site, 'appeal:' || v_ap.id, null, 'appeal:' || v_ap.id,
                      jsonb_build_object('appeal_id', v_ap.id, 'bundle_id', v_ap.bundle_id) || case when v_space is not null then jsonb_build_object('space_id', v_space) else '{}'::jsonb end, false, null) then
    v_fx := public.cm_fx_add(v_fx, 'pings', jsonb_build_object('user_id', v_ap.user_id, 'type', 'cm_appeal'));
  end if;
  return jsonb_build_object('appeal_id', v_ap.id, 'status', p_outcome, 'restored', v_restored, 'bundle_id', v_bundle, 'target_user', v_ap.user_id, 'effects', v_fx);
end $$;
  $f$;

  execute $f$create or replace function public.cm_c04_notice(p_uid uuid, p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := p_uid; v_head public.cm_mod_actions; v_n int; v_space public.cm_spaces%rowtype; v_has_space boolean := false; v_content jsonb := null; v_channel jsonb := null;
  v_rep public.cm_reports%rowtype; v_ap public.cm_appeals%rowtype; v_has_ap boolean := false; v_expired boolean; v_what jsonb; v_active timestamptz; v_active_n int; v_any_null boolean; v_sanc_n int; v_lifted_n int;
  v_how text; v_gif boolean; v_m public.cm_messages%rowtype; v_c public.cm_comments%rowtype; v_p public.cm_posts%rowtype; v_ch public.cm_channels%rowtype; v_state text; v_rule text; v_auto boolean;
begin
  select count(*) into v_n from public.cm_mod_actions a
   where a.bundle_id = p_id and not (a.detail ? 'undo_of') and a.target_user = v_uid and a.action in ('hide', 'delete', 'warn', 'mute', 'ban', 'community_mute', 'community_ban', 'age_hold', 'gif_block');
  if v_n = 0 or exists (select 1 from public.cm_mod_actions a where a.detail ->> 'undo_of' = p_id::text) then perform public.cm_raise('not_your_notice'); end if;
  select * into v_head from public.cm_mod_actions a where a.bundle_id = p_id and not (a.detail ? 'undo_of') and a.target_user = v_uid
     and a.action in ('hide', 'delete', 'warn', 'mute', 'ban', 'community_mute', 'community_ban', 'age_hold', 'gif_block') order by a.id limit 1;
  if v_head.space_id is not null then select * into v_space from public.cm_spaces where id = v_head.space_id; v_has_space := found; end if;
  v_gif := v_head.action = 'gif_block';
  if v_gif then
    v_content := jsonb_build_object('kind', 'gif', 'text', coalesce(v_head.detail ->> 'alt', ''), 'gif', null);
  elsif v_head.target_type = 'message' then
    select * into v_m from public.cm_messages where id = v_head.target_id::bigint;
    if found then
      v_content := jsonb_build_object('kind', 'message', 'text', v_m.body, 'gif', v_m.gif);
      select * into v_ch from public.cm_channels where id = v_m.channel_id;
      v_channel := jsonb_build_object('id', v_ch.id, 'slug', v_ch.slug);
    end if;
  elsif v_head.target_type = 'comment' then
    select * into v_c from public.cm_comments where id = v_head.target_id::bigint;
    if found then v_content := jsonb_build_object('kind', 'comment', 'text', v_c.body, 'gif', v_c.gif); end if;
  elsif v_head.target_type = 'post' then
    select * into v_p from public.cm_posts where id = v_head.target_id::bigint;
    if found then v_content := jsonb_build_object('kind', 'post', 'text', v_p.body_text, 'gif', null, 'title', v_p.title); end if;
  end if;
  if v_head.report_id is not null then select * into v_rep from public.cm_reports where id = v_head.report_id; end if;
  select * into v_ap from public.cm_appeals p where p.bundle_id = p_id and p.user_id = v_uid;
  v_has_ap := found;
  v_expired := now() - v_head.at > interval '183 days';
  select coalesce(jsonb_agg(jsonb_build_object('action', a.action, 'duration_s', a.duration_s, 'ends_at', case when a.duration_s is null then null else public.cm_iso(a.at + make_interval(secs => a.duration_s)) end) order by a.id), '[]'::jsonb),
         (array_agg(a.rule order by a.id) filter (where a.rule is not null))[1], bool_or(a.automated)
    into v_what, v_rule, v_auto
    from public.cm_mod_actions a where a.bundle_id = p_id and not (a.detail ? 'undo_of') and a.target_user = v_uid
     and a.action in ('hide', 'delete', 'warn', 'mute', 'ban', 'community_mute', 'community_ban', 'age_hold', 'gif_block');
  v_how := case when v_auto then 'auto_reports' when v_rep.source = 'filter' then 'filter_then_moderator' else 'moderator' end;
  select count(*), count(*) filter (where s.lifted_at is not null), count(*) filter (where s.lifted_at is null and (s.ends_at is null or s.ends_at > now())),
         coalesce(bool_or(s.ends_at is null) filter (where s.lifted_at is null and (s.ends_at is null or s.ends_at > now())), false), max(s.ends_at) filter (where s.lifted_at is null and (s.ends_at is null or s.ends_at > now()))
    into v_sanc_n, v_lifted_n, v_active_n, v_any_null, v_active
    from public.cm_sanctions s where s.action_id in (select a.id from public.cm_mod_actions a where a.bundle_id = p_id and not (a.detail ? 'undo_of') and a.target_user = v_uid);
  v_state := case when v_has_ap then case when v_ap.status = 'open' then 'sent' else v_ap.status end when v_expired then 'expired' else 'open' end;
  return jsonb_build_object(
    'id', p_id, 'at', public.cm_iso(v_head.at), 'site_id', v_head.site_id,
    'space', case when v_has_space then jsonb_build_object('id', v_space.id, 'slug', v_space.slug, 'name', v_space.name, 'fandom_name', v_space.fandom_name) else null end,
    'channel', v_channel, 'what', v_what, 'rule', v_rule, 'reason', coalesce(v_head.reason, ''), 'how', v_how, 'content', v_content,
    'appeal', jsonb_build_object('state', v_state, 'can_appeal', not v_has_ap and not v_expired, 'until', public.cm_iso(v_head.at + interval '183 days'),
                                 'appeal_id', case when v_has_ap then v_ap.id else null end, 'sent_at', case when v_has_ap then public.cm_iso(v_ap.created_at) else null end,
                                 'decided_at', case when v_has_ap then public.cm_iso(v_ap.decided_at) else null end, 'note', case when v_has_ap then v_ap.decision_note else null end,
                                 'owner_decision', case when v_has_ap then v_ap.owner_decision else exists (select 1 from public.cm_mod_actions a where a.bundle_id = p_id and not (a.detail ? 'undo_of') and a.target_user = v_uid and a.actor_role = 'owner'
                                   and a.action in ('hide', 'delete', 'warn', 'mute', 'ban', 'community_mute', 'community_ban', 'age_hold', 'gif_block')) end),
    'active_until', case when v_active_n > 0 and not v_any_null then public.cm_iso(v_active) else null end,
    'lifted', v_sanc_n > 0 and v_sanc_n = v_lifted_n, 'automated', coalesce(v_auto, false));
end $$;
  $f$;

  execute $f$create or replace function public.cm_my_notice(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then perform public.cm_raise('unauthorized'); end if;
  return public.cm_c04_notice(auth.uid(), p_id);
end $$;
  $f$;

  -- The statement of a notice for the staff side (the heavy-case email): the actor is staff of the space of the notice, or global staff.
  execute $f$create or replace function public.cm_notice_of(p_actor uuid, p_user uuid, p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_head public.cm_mod_actions;
begin
  perform public.cm_pre(p_actor);
  select * into v_head from public.cm_mod_actions a where a.bundle_id = p_id and not (a.detail ? 'undo_of') and a.target_user = p_user
     and a.action in ('hide', 'delete', 'warn', 'mute', 'ban', 'community_mute', 'community_ban', 'age_hold', 'gif_block') order by a.id limit 1;
  if not found or exists (select 1 from public.cm_mod_actions a where a.detail ->> 'undo_of' = p_id::text) then perform public.cm_raise('not_your_notice'); end if;
  if public.cm_rank(public.cm_role_in(v_head.space_id, p_actor)) < 1 then perform public.cm_raise('forbidden', jsonb_build_object('reason', 'not_staff')); end if;
  return public.cm_c04_notice(p_user, p_id);
end $$;
  $f$;

  execute $f$create or replace function public.cm_my_reports()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_month text := to_char(now() at time zone 'UTC', 'YYYY-MM');
begin
  if v_uid is null then perform public.cm_raise('unauthorized'); end if;
  return (select jsonb_build_object('total', count(*), 'led_to_action', count(*) filter (where r.status = 'actioned'), 'month', v_month,
            'items', coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'reason', r.reason, 'status', r.status, 'at', public.cm_iso(r.created_at)) order by r.id), '[]'::jsonb))
            from public.cm_reports r where r.reporter_id = v_uid and to_char(r.created_at at time zone 'UTC', 'YYYY-MM') = v_month);
end $$;
  $f$;

  execute $f$create or replace function public.cm_my_blocks()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then perform public.cm_raise('unauthorized'); end if;
  return jsonb_build_object('blocks', coalesce((select jsonb_agg(jsonb_build_object('user', public.cm_author(b.other_id, null), 'kind', b.kind, 'at', public.cm_iso(b.created_at)) order by b.id)
                                                  from public.cm_blocks b where b.user_id = v_uid), '[]'::jsonb));
end $$;
  $f$;

  execute $f$create or replace function public.cm_filter_upsert(p_actor uuid, p_term text, p_lang text, p_category text, p_action text, p_on boolean, p_near_name boolean default false, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_term text := btrim(regexp_replace(lower(normalize(coalesce(p_term, ''), NFKC)), '\s+', ' ', 'g'));
begin
  perform public.cm_pre(p_actor);
  if public.cm_rank(public.cm_role_in(null, p_actor)) < 4 then perform public.cm_raise('forbidden', jsonb_build_object('reason', 'role')); end if;
  if v_term = '' then perform public.cm_raise('body_invalid'); end if;
  if p_on then
    insert into public.cm_filter_terms (term, lang, category, action, near_name, note, created_by)
    values (v_term, p_lang, p_category, p_action, coalesce(p_near_name, false), p_note, p_actor)
    on conflict (term, category) do update set lang = excluded.lang, action = excluded.action, near_name = excluded.near_name, note = excluded.note, created_by = excluded.created_by;
  else
    delete from public.cm_filter_terms where term = v_term and category = p_category;
  end if;
  perform public.cm_c04_audit(p_actor, public.cm_c04_actor_role(null, p_actor), 'kpop', null, 'filter_update', 'filter', p_category || ':' || v_term, null, null, null, false, null, null, null, nextval('public.cm_bundle_seq'), '{}'::jsonb);
  return jsonb_build_object('ok', true);
end $$;
  $f$;

  execute $f$create or replace function public.cm_filter_list(p_actor uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform public.cm_pre(p_actor);
  if public.cm_rank(public.cm_role_in(null, p_actor)) < 4 then perform public.cm_raise('forbidden', jsonb_build_object('reason', 'role')); end if;
  return jsonb_build_object(
    'terms', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'term', t.term, 'lang', t.lang, 'category', t.category, 'action', t.action, 'near_name', t.near_name, 'note', t.note,
                                                           'created_by', t.created_by, 'created_at', public.cm_iso(t.created_at)) order by t.id) from public.cm_filter_terms t), '[]'::jsonb),
    'links', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'domain', l.domain, 'site_id', l.site_id, 'note', l.note, 'added_by', l.added_by, 'added_at', public.cm_iso(l.added_at)) order by l.id) from public.cm_link_allow l), '[]'::jsonb));
end $$;
  $f$;

  execute $f$create or replace function public.cm_link_upsert(p_actor uuid, p_domain text, p_on boolean, p_site text default null, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform public.cm_pre(p_actor);
  if public.cm_rank(public.cm_role_in(null, p_actor)) < 4 then perform public.cm_raise('forbidden', jsonb_build_object('reason', 'role')); end if;
  if p_domain is null or not (p_domain ~ '^[a-z0-9.-]+$') then perform public.cm_raise('body_invalid'); end if;
  if p_on then
    if not exists (select 1 from public.cm_link_allow where domain = p_domain and site_id is not distinct from p_site) then
      insert into public.cm_link_allow (domain, site_id, note, added_by) values (p_domain, p_site, p_note, p_actor);
    end if;
  else
    delete from public.cm_link_allow where domain = p_domain and site_id is not distinct from p_site;
  end if;
  perform public.cm_c04_audit(p_actor, public.cm_c04_actor_role(null, p_actor), 'kpop', null, 'link_update', 'link', p_domain, null, null, null, false, null, null, null, nextval('public.cm_bundle_seq'), '{}'::jsonb);
  return jsonb_build_object('ok', true);
end $$;
  $f$;

  -- A space staff member proposes a term or a link for the Filters tab; global staff decide.
  execute $f$create or replace function public.cm_c04_proposal_view(p_id bigint)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', r.id, 'kind', r.kind, 'by', coalesce((select username from public.profiles where id = r.by_user), ''), 'status', r.status, 'at', public.cm_iso(r.created_at))
         || case when r.term is not null then jsonb_build_object('term', r.term) else '{}'::jsonb end || case when r.lang is not null then jsonb_build_object('lang', r.lang) else '{}'::jsonb end
         || case when r.category is not null then jsonb_build_object('category', r.category) else '{}'::jsonb end || case when r.action is not null then jsonb_build_object('action', r.action) else '{}'::jsonb end
         || case when r.kind = 'term' then jsonb_build_object('near_name', r.near_name) else '{}'::jsonb end || case when r.domain is not null then jsonb_build_object('domain', r.domain) else '{}'::jsonb end
         || case when r.site_id is not null then jsonb_build_object('site', r.site_id) else '{}'::jsonb end || case when r.note is not null then jsonb_build_object('note', r.note) else '{}'::jsonb end
    from public.cm_filter_proposals r where r.id = p_id
$$;
  $f$;

  execute $f$create or replace function public.cm_filter_propose(p_actor uuid, p_kind text, p_term text default null, p_lang text default null, p_category text default null, p_action text default null, p_near_name boolean default false, p_domain text default null, p_site text default null, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_term text := btrim(regexp_replace(lower(normalize(coalesce(p_term, ''), NFKC)), '\s+', ' ', 'g')); v_id bigint;
begin
  perform public.cm_pre(p_actor);
  if public.cm_rank(public.cm_global_role(p_actor)) < 1 and not exists (select 1 from public.cm_spaces s where public.cm_rank(public.cm_role_in(s.id, p_actor)) >= 2) then
    perform public.cm_raise('forbidden', jsonb_build_object('reason', 'not_staff'));
  end if;
  if p_kind = 'term' then
    if v_term = '' or p_lang is null or p_lang not in ('en', 'fr', 'es', 'id', 'pt', 'ko') or p_category is null or p_category not in ('abuse', 'sexual_idol', 'private_life', 'sasaeng', 'contact', 'self_harm', 'lyrics', 'spam')
       or p_action is null or p_action not in ('block', 'hold', 'flag', 'care') then perform public.cm_raise('body_invalid'); end if;
    if exists (select 1 from public.cm_filter_proposals where status = 'pending' and kind = 'term' and term = v_term and lang = p_lang and category = p_category) then perform public.cm_raise('duplicate'); end if;
    insert into public.cm_filter_proposals (kind, by_user, term, lang, category, action, near_name, note) values ('term', p_actor, v_term, p_lang, p_category, p_action, coalesce(p_near_name, false), p_note) returning id into v_id;
  elsif p_kind = 'link' then
    if p_domain is null or not (p_domain ~ '^[a-z0-9.-]+$') then perform public.cm_raise('body_invalid'); end if;
    if exists (select 1 from public.cm_filter_proposals where status = 'pending' and kind = 'link' and domain = p_domain and site_id is not distinct from p_site) then perform public.cm_raise('duplicate'); end if;
    insert into public.cm_filter_proposals (kind, by_user, domain, site_id, note) values ('link', p_actor, p_domain, p_site, p_note) returning id into v_id;
  else
    perform public.cm_raise('body_invalid');
  end if;
  perform public.cm_c04_audit(p_actor, public.cm_c04_actor_role(null, p_actor), 'kpop', null, case when p_kind = 'term' then 'filter_update' else 'link_update' end, case when p_kind = 'term' then 'filter' else 'link' end,
                              case when p_kind = 'term' then p_category || ':' || v_term else p_domain end, null, null, null, false, null, null, null, nextval('public.cm_bundle_seq'), jsonb_build_object('proposal', v_id, 'stage', 'proposed'));
  return jsonb_build_object('proposal', public.cm_c04_proposal_view(v_id));
end $$;
  $f$;

  execute $f$create or replace function public.cm_filter_proposals(p_actor uuid, p_status text default 'pending')
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform public.cm_pre(p_actor);
  if public.cm_rank(public.cm_role_in(null, p_actor)) < 4 then perform public.cm_raise('forbidden', jsonb_build_object('reason', 'role')); end if;
  return jsonb_build_object('proposals', coalesce((select jsonb_agg(public.cm_c04_proposal_view(r.id) order by r.id) from public.cm_filter_proposals r where r.status = coalesce(p_status, 'pending')), '[]'::jsonb));
end $$;
  $f$;

  execute $f$create or replace function public.cm_filter_decide(p_actor uuid, p_id bigint, p_approve boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.cm_filter_proposals%rowtype;
begin
  perform public.cm_pre(p_actor);
  if public.cm_rank(public.cm_role_in(null, p_actor)) < 4 then perform public.cm_raise('forbidden', jsonb_build_object('reason', 'role')); end if;
  select * into r from public.cm_filter_proposals where id = p_id;
  if not found then perform public.cm_raise('not_found'); end if;
  if r.status <> 'pending' then perform public.cm_raise('action_invalid'); end if;
  if p_approve then
    if r.kind = 'term' then perform public.cm_filter_upsert(p_actor => p_actor, p_term => r.term, p_lang => r.lang, p_category => r.category, p_action => r.action, p_on => true, p_near_name => r.near_name, p_note => r.note);
    else perform public.cm_link_upsert(p_actor => p_actor, p_domain => r.domain, p_on => true, p_site => r.site_id, p_note => r.note);
    end if;
  end if;
  update public.cm_filter_proposals set status = case when p_approve then 'approved' else 'rejected' end, decided_by = p_actor, decided_at = now() where id = p_id;
  perform public.cm_c04_audit(p_actor, public.cm_c04_actor_role(null, p_actor), 'kpop', null, case when r.kind = 'term' then 'filter_update' else 'link_update' end, case when r.kind = 'term' then 'filter' else 'link' end,
                              case when r.kind = 'term' then r.category || ':' || r.term else r.domain end, null, null, null, false, null, null, null, nextval('public.cm_bundle_seq'),
                              jsonb_build_object('proposal', r.id, 'stage', case when p_approve then 'approved' else 'rejected' end));
  return jsonb_build_object('proposal', public.cm_c04_proposal_view(p_id));
end $$;
  $f$;

  -- F5 and F11: the email of a public notice never travels in a queue item; the route that mails the art. 16 decision reads it here, by report id.
  execute $f$create or replace function public.cm_report_notifier(p_actor uuid, p_report bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.cm_reports%rowtype;
begin
  perform public.cm_pre(p_actor);
  select * into r from public.cm_reports where id = p_report;
  if not found then perform public.cm_raise('not_found'); end if;
  if public.cm_rank(public.cm_role_in(r.space_id, p_actor)) < 1 then perform public.cm_raise('forbidden', jsonb_build_object('reason', 'not_staff')); end if;
  return jsonb_build_object('email', case when r.is_notice then nullif(r.notifier ->> 'email', '') end,
                            'reference', 'N-' || to_char(r.created_at at time zone 'UTC', 'YYMM') || '-' || lpad(r.id::text, 4, '0'));
end $$;
  $f$;

  -- A shared limiter for the public notice form, where no user exists: the key is an HMAC of the caller and the day made by the route (never the raw IP).
  execute $f$create or replace function public.cm_notice_take(p_key text, p_window_s integer, p_max integer)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_start timestamptz; v_hits integer;
begin
  if p_key is null or char_length(p_key) not between 16 and 128 or p_window_s is null or p_window_s < 1 or p_max is null or p_max < 1 then perform public.cm_raise('body_invalid'); end if;
  v_start := to_timestamp(floor(extract(epoch from now()) / p_window_s) * p_window_s);
  select hits into v_hits from public.cm_notice_hits where key = p_key and window_s = p_window_s and window_start = v_start;
  if coalesce(v_hits, 0) >= p_max then return jsonb_build_object('retry_after', greatest(1, ceil(extract(epoch from (v_start + make_interval(secs => p_window_s) - now())))::int)); end if;
  insert into public.cm_notice_hits (key, window_s, window_start, hits) values (p_key, p_window_s, v_start, 1)
    on conflict (key, window_s, window_start) do update set hits = public.cm_notice_hits.hits + 1;
  return jsonb_build_object('retry_after', 0);
end $$;
  $f$;

  execute $f$create or replace function public.cm_gif_blocklist()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'ids', coalesce((select jsonb_agg(b.provider || ':' || b.gif_id order by b.id) from public.cm_gif_blocks b where b.kind = 'gif' and b.lifted_at is null), '[]'::jsonb),
    'terms', coalesce((select jsonb_agg(b.term order by b.id) from public.cm_gif_blocks b where b.kind = 'term' and b.lifted_at is null), '[]'::jsonb))
$$;
  $f$;

  execute $f$create or replace function public.cm_c04_two_step(p_uid uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare v boolean;
begin
  if to_regclass('auth.mfa_factors') is null then return null; end if;
  execute 'select exists (select 1 from auth.mfa_factors f where f.user_id = $1 and f.status = ''verified'')' into v using p_uid;
  return v;
end $$;
  $f$;

  execute $f$create or replace function public.cm_gif_block_list(p_actor uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform public.cm_pre(p_actor);
  perform public.cm_need_rank(p_actor, null, 'global_admin');
  return jsonb_build_object('blocks', coalesce((
    select jsonb_agg(jsonb_build_object('id', b.id, 'kind', b.kind, 'provider', b.provider, 'gif_id', b.gif_id, 'term', b.term, 'title', m.title, 'still_url', m.still_url, 'rule', b.rule,
             'reason', b.reason, 'places_removed', b.places_removed,
             'created_by', case when b.created_by is null then null else jsonb_build_object('id', b.created_by, 'handle', coalesce((select username from public.profiles where id = b.created_by), '')) end,
             'created_at', public.cm_iso(b.created_at)) order by b.id)
      from public.cm_gif_blocks b left join public.cm_gif_media m on b.kind = 'gif' and m.provider = b.provider and m.gif_id = b.gif_id where b.lifted_at is null), '[]'::jsonb));
end $$;
  $f$;

  -- "Who moderates": the active staff of a site (never on probation, never away).
  execute $f$create or replace function public.cm_public_staff(p_site text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_out jsonb := '[]'::jsonb; r record; v_a jsonb;
begin
  for r in select s.user_id from public.cm_staff s where not public.is_editorial(s.user_id) order by s.id loop
    v_a := public.cm_author(r.user_id, null);
    if v_a is not null and v_a ->> 'flair' is not null then v_out := v_out || jsonb_build_array(jsonb_build_object('handle', v_a ->> 'handle', 'flair', v_a ->> 'flair', 'where', 'All spaces')); end if;
  end loop;
  for r in select m.user_id, sp.id as space_id, sp.name from public.cm_members m join public.cm_spaces sp on sp.id = m.space_id
            where sp.site_id = p_site and sp.status <> 'closed' and m.status = 'active' and m.role <> 'member' and not exists (select 1 from public.cm_staff s where s.user_id = m.user_id)
              and not (m.probation_until is not null and m.probation_until > now())
              and now() - greatest(coalesce(m.last_staff_action_at, 'epoch'::timestamptz), coalesce(m.last_seen_at, 'epoch'::timestamptz)) <= interval '30 days'
            order by sp.id, (select username from public.profiles where id = m.user_id) collate "C" loop
    v_a := public.cm_author(r.user_id, r.space_id);
    if v_a ->> 'flair' is not null then v_out := v_out || jsonb_build_array(jsonb_build_object('handle', v_a ->> 'handle', 'flair', v_a ->> 'flair', 'where', r.name)); end if;
  end loop;
  return jsonb_build_object('staff', v_out);
end $$;
  $f$;

  -- One audit line when a moderator reveals the blurred text of a queue item.
  execute $f$create or replace function public.cm_queue_reveal(p_actor uuid, p_key text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_page jsonb; v_item jsonb; v_tt text; v_site text := 'kpop'; v_space bigint; v_role text;
begin
  v_page := public.cm_queue(p_actor => p_actor, p_limit => 100);
  select x.v into v_item from jsonb_array_elements(v_page -> 'items') x(v) where x.v ->> 'key' = p_key;
  if v_item is null then perform public.cm_raise('not_found'); end if;
  v_tt := v_item -> 'target' ->> 'type';
  if v_tt = 'appeal' then perform public.cm_raise('action_invalid'); end if;
  v_space := nullif(v_item ->> 'space_id', '')::bigint;
  if v_space is not null then select site_id into v_site from public.cm_spaces where id = v_space; end if;
  v_role := public.cm_c04_actor_role(v_space, p_actor);
  perform public.cm_c04_audit(p_actor, v_role, v_site, v_space, 'reveal', case when v_tt = 'url' then 'report' else v_tt end,
                              case when v_tt = 'url' then (v_item -> 'report_ids' ->> 0) else v_item -> 'target' ->> 'id' end, nullif(v_item -> 'author' ->> 'id', '')::uuid,
                              null, null, false, null, nullif(v_item -> 'report_ids' ->> 0, '')::bigint, null, nextval('public.cm_bundle_seq'), jsonb_build_object('key', p_key));
  return jsonb_build_object('ok', true);
end $$;
  $f$;

  execute $f$create or replace function public.cm_gif_block(p_actor uuid, p_provider text, p_gif_id text, p_rule text, p_reason text, p_report bigint default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_top int; v_media public.cm_gif_media%rowtype; v_fx jsonb := '{}'::jsonb; v_tomb jsonb; v_places int := 0; v_msgs jsonb; v_cms jsonb; v_posts int := 0;
  v_authors jsonb := '{}'::jsonb; v_channels bigint[] := '{}'; v_block public.cm_gif_blocks%rowtype; v_role text; v_k text; v_bundle bigint; v_first bigint; v_sp public.cm_spaces%rowtype;
  v_aid bigint; v_p record; v_new jsonb; v_cnt int; v_rowcount int; v_a record; v_site text; v_space bigint; v_places_total int;
begin
  perform public.cm_pre(p_actor);
  select greatest(public.cm_rank(public.cm_global_role(p_actor)), coalesce(max(public.cm_rank(public.cm_role_in(m.space_id, p_actor))), -1)) into v_top
    from public.cm_members m where m.user_id = p_actor and m.status = 'active';
  v_top := greatest(v_top, public.cm_rank(public.cm_global_role(p_actor)));
  if v_top < 2 then perform public.cm_raise('forbidden', jsonb_build_object('reason', case when v_top = 1 then 'probation' else 'not_staff' end)); end if;
  if p_rule is null or not (p_rule ~ '^(R([1-9]|10)|S[1-3]|LAW)$') then perform public.cm_raise('rule_required'); end if;
  if btrim(coalesce(p_reason, '')) = '' then perform public.cm_raise('reason_required'); end if;
  if char_length(p_reason) > 500 then perform public.cm_raise('too_long', jsonb_build_object('limit', 500)); end if;
  if p_gif_id is null or not (p_gif_id ~ '^[A-Za-z0-9_-]{1,64}$') then perform public.cm_raise('gif_invalid'); end if;
  select * into v_media from public.cm_gif_media where provider = p_provider and gif_id = p_gif_id;
  if not found then perform public.cm_raise('gif_invalid'); end if;
  v_tomb := jsonb_build_object('removed', true, 'p', p_provider, 'id', p_gif_id);
  -- messages
  with u as (
    update public.cm_messages set gif = v_tomb where gif ->> 'p' = p_provider and gif ->> 'id' = p_gif_id and not (gif ? 'removed') returning channel_id, author_id, space_id
  ) select coalesce(jsonb_agg(jsonb_build_object('c', channel_id, 'a', author_id, 's', space_id)), '[]'::jsonb) into v_msgs from u;
  with u as (
    update public.cm_comments set gif = v_tomb where gif ->> 'p' = p_provider and gif ->> 'id' = p_gif_id and not (gif ? 'removed') returning author_id, space_id
  ) select coalesce(jsonb_agg(jsonb_build_object('a', author_id, 's', space_id)), '[]'::jsonb) into v_cms from u;
  v_places := jsonb_array_length(v_msgs) + jsonb_array_length(v_cms);
  for v_a in select e.value ->> 'a' a, e.value ->> 's' s, (e.value ->> 'c')::bigint c from jsonb_array_elements(v_msgs) e loop
    if v_a.c is not null and not (v_a.c = any (v_channels)) then v_channels := v_channels || v_a.c; end if;
    if v_a.a is not null and not (v_authors ? v_a.a) then v_authors := v_authors || jsonb_build_object(v_a.a, v_a.s::bigint); end if;
  end loop;
  for v_a in select e.value ->> 'a' a, e.value ->> 's' s from jsonb_array_elements(v_cms) e loop
    if v_a.a is not null and not (v_authors ? v_a.a) then v_authors := v_authors || jsonb_build_object(v_a.a, v_a.s::bigint); end if;
  end loop;
  -- posts: every top-level gif node
  for v_p in select p.id, p.author_id, p.space_id, p.body from public.cm_posts p
              where p.body is not null and jsonb_path_exists(p.body, '$.content[*] ? (@.type == "gif" && @.attrs.id == $id && @.attrs.p == $p)', jsonb_build_object('id', p_gif_id, 'p', p_provider)) loop
    select jsonb_agg(case when n.value ->> 'type' = 'gif' and n.value -> 'attrs' ->> 'id' = p_gif_id and n.value -> 'attrs' ->> 'p' = p_provider and not (n.value -> 'attrs' ? 'removed')
                          then jsonb_set(n.value, '{attrs}', v_tomb) else n.value end order by n.ord),
           count(*) filter (where n.value ->> 'type' = 'gif' and n.value -> 'attrs' ->> 'id' = p_gif_id and n.value -> 'attrs' ->> 'p' = p_provider and not (n.value -> 'attrs' ? 'removed'))
      into v_new, v_cnt from jsonb_array_elements(v_p.body -> 'content') with ordinality n(value, ord);
    if v_cnt > 0 then
      update public.cm_posts set body = jsonb_set(body, '{content}', v_new) where id = v_p.id;
      v_places := v_places + v_cnt;
      if v_p.author_id is not null and not (v_authors ? v_p.author_id::text) then v_authors := v_authors || jsonb_build_object(v_p.author_id::text, v_p.space_id); end if;
    end if;
  end loop;
  update public.cm_gif_media set blocked = true where id = v_media.id;
  select * into v_block from public.cm_gif_blocks b where b.kind = 'gif' and b.provider = p_provider and b.gif_id = p_gif_id and b.lifted_at is null;
  if not found then
    insert into public.cm_gif_blocks (kind, provider, gif_id, rule, reason, places_removed, created_by) values ('gif', p_provider, p_gif_id, p_rule, p_reason, 0, p_actor) returning * into v_block;
  end if;
  update public.cm_gif_blocks set places_removed = places_removed + v_places where id = v_block.id;
  v_role := public.cm_c04_actor_role(null, p_actor);
  -- one bundle, one audit row and one notice per affected author (so each can appeal); none affected: one row for the actor
  if (select count(*) from jsonb_object_keys(v_authors)) = 0 then v_authors := jsonb_build_object(p_actor::text, null); end if;
  for v_k in select jsonb_object_keys(v_authors) loop
    v_bundle := nextval('public.cm_bundle_seq');
    if v_first is null then v_first := v_bundle; end if;
    v_space := nullif(v_authors ->> v_k, '')::bigint;
    v_site := 'kpop';
    if v_space is not null then select site_id into v_site from public.cm_spaces where id = v_space; end if;
    v_aid := public.cm_c04_audit(p_actor, v_role, v_site, v_space, 'gif_block', 'gif', p_provider || ':' || p_gif_id, case when (select count(*) from jsonb_object_keys(v_authors)) > 0 and v_authors ->> v_k is not null then v_k::uuid else null end,
                                 p_rule, p_reason, false, null, p_report, null, v_bundle, jsonb_build_object('block_id', v_block.id, 'alt', coalesce(v_media.title, ''), 'places', v_places));
    update public.cm_gif_blocks set action_id = v_aid where id = v_block.id and action_id is null;
    if v_authors ->> v_k is not null then
      if public.cm_notify(v_k::uuid, 'cm_mod', v_site, 'mod:bundle:' || v_bundle, null, 'bundle:' || v_bundle, jsonb_build_object('bundle_id', v_bundle) || case when v_space is not null then jsonb_build_object('space_id', v_space) else '{}'::jsonb end, false, null) then
        v_fx := public.cm_fx_add(v_fx, 'pings', jsonb_build_object('user_id', v_k::uuid, 'type', 'cm_mod'));
      end if;
    end if;
  end loop;
  if p_report is not null then
    update public.cm_reports set status = 'actioned', resolved_by = p_actor, resolved_at = now(), action_id = (select action_id from public.cm_gif_blocks where id = v_block.id) where id = p_report;
  end if;
  v_fx := jsonb_set(v_fx, '{gif_channels}', to_jsonb(coalesce((select array_agg(c) from (select c from unnest(v_channels) c limit 50) z), '{}'::bigint[])));
  select count(*) into v_cnt from jsonb_object_keys(v_authors);
  return jsonb_build_object('block_id', v_block.id, 'places', v_places, 'channels', to_jsonb(v_channels), 'authors', case when (select count(*) from jsonb_each(v_authors) e where e.value <> 'null'::jsonb) = 0 then 0 else v_cnt end,
                            'bundle_id', v_first, 'effects', v_fx);
end $$;
  $f$;

  execute $f$create or replace function public.cm_gif_unblock(p_actor uuid, p_block bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_b public.cm_gif_blocks%rowtype;
begin
  perform public.cm_pre(p_actor);
  if public.cm_rank(public.cm_global_role(p_actor)) < 4 then perform public.cm_raise('forbidden'); end if;
  select * into v_b from public.cm_gif_blocks where id = p_block and kind = 'gif';
  if not found then perform public.cm_raise('not_found'); end if;
  if v_b.lifted_at is not null then perform public.cm_raise('action_invalid'); end if;
  update public.cm_gif_blocks set lifted_at = now(), lifted_by = p_actor where id = v_b.id;
  update public.cm_gif_media set blocked = false where provider = v_b.provider and gif_id = v_b.gif_id;
  perform public.cm_c04_audit(p_actor, public.cm_c04_actor_role(null, p_actor), 'kpop', null, 'gif_unblock', 'gif', v_b.provider || ':' || v_b.gif_id, null, null, null, false, null, null, null, nextval('public.cm_bundle_seq'), '{}'::jsonb);
  return jsonb_build_object('ok', true);
end $$;
  $f$;

  execute $f$create or replace function public.cm_gif_term_upsert(p_actor uuid, p_term text, p_on boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_term text := btrim(regexp_replace(lower(normalize(coalesce(p_term, ''), NFKC)), '\s+', ' ', 'g'));
begin
  perform public.cm_pre(p_actor);
  if public.cm_rank(public.cm_global_role(p_actor)) < 4 then perform public.cm_raise('forbidden'); end if;
  if v_term = '' or char_length(v_term) > 50 then perform public.cm_raise('body_invalid'); end if;
  if p_on then
    if not exists (select 1 from public.cm_gif_blocks where kind = 'term' and term = v_term and lifted_at is null) then
      insert into public.cm_gif_blocks (kind, term, created_by) values ('term', v_term, p_actor);
    end if;
  else
    update public.cm_gif_blocks set lifted_at = now(), lifted_by = p_actor where kind = 'term' and term = v_term and lifted_at is null;
  end if;
  perform public.cm_c04_audit(p_actor, public.cm_c04_actor_role(null, p_actor), 'kpop', null, 'filter_update', 'filter', 'gif_term:' || v_term, null, null, null, false, null, null, null, nextval('public.cm_bundle_seq'), jsonb_build_object('on', p_on));
  return jsonb_build_object('ok', true);
end $$;
  $f$;

  execute $f$create or replace function public.cm_rate_take(p_actor uuid, p_bucket text, p_window_s int, p_max int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_start timestamptz; v_hits int;
begin
  perform public.cm_pre(p_actor);
  if p_bucket is null or p_bucket not in ('gif_search', 'gif_search_day', 'gif_trending', 'export') or p_window_s < 1 or p_max < 1 then perform public.cm_raise('body_invalid'); end if;
  v_start := to_timestamp(floor(extract(epoch from now()) / p_window_s) * p_window_s);
  insert into public.cm_rate_buckets (user_id, bucket, window_start, hits) values (p_actor, p_bucket, v_start, 1)
  on conflict (user_id, bucket, window_start) do update set hits = public.cm_rate_buckets.hits + 1
  returning hits into v_hits;
  return jsonb_build_object('retry_after', case when v_hits > p_max then greatest(1, ceil(extract(epoch from (v_start + make_interval(secs => p_window_s) - now()))))::int else 0 end);
end $$;
  $f$;

  -- Grants (the internal functions are executable by nobody).
  perform public.cm_grant_fn('cm_report', 'service');
  perform public.cm_grant_fn('cm_filter_hit', 'service');
  perform public.cm_grant_fn('cm_block', 'service');
  perform public.cm_grant_fn('cm_mod_act', 'service');
  perform public.cm_grant_fn('cm_mod_undo', 'service');
  perform public.cm_grant_fn('cm_queue_claim', 'service');
  perform public.cm_grant_fn('cm_queue', 'service');
  perform public.cm_grant_fn('cm_queue_item', 'service');
  perform public.cm_grant_fn('cm_appeal', 'service');
  perform public.cm_grant_fn('cm_appeal_decide', 'service');
  perform public.cm_grant_fn('cm_audit', 'service');
  perform public.cm_grant_fn('cm_member_list', 'service');
  perform public.cm_grant_fn('cm_member_note', 'service');
  perform public.cm_grant_fn('cm_staff_list', 'service');
  perform public.cm_grant_fn('cm_sanction_list', 'service');
  perform public.cm_grant_fn('cm_filter_upsert', 'service');
  perform public.cm_grant_fn('cm_filter_list', 'service');
  perform public.cm_grant_fn('cm_link_upsert', 'service');
  perform public.cm_grant_fn('cm_gif_block', 'service');
  perform public.cm_grant_fn('cm_gif_unblock', 'service');
  perform public.cm_grant_fn('cm_gif_term_upsert', 'service');
  perform public.cm_grant_fn('cm_gif_blocklist', 'service');
  perform public.cm_grant_fn('cm_rate_take', 'service');
  perform public.cm_grant_fn('cm_my_notice', 'authenticated');
  perform public.cm_grant_fn('cm_my_reports', 'authenticated');
  perform public.cm_grant_fn('cm_my_blocks', 'authenticated');
  perform public.cm_grant_fn('cm_c04_audit', 'none');
  perform public.cm_grant_fn('cm_c04_actor_role', 'none');
  perform public.cm_grant_fn('cm_c04_touch', 'none');
  perform public.cm_grant_fn('cm_c04_flairs', 'none');
  perform public.cm_grant_fn('cm_filter_report', 'none');
  perform public.cm_grant_fn('cm_mod_apply', 'none');
  perform public.cm_grant_fn('cm_c04_reliability', 'none');
  perform public.cm_grant_fn('cm_c04_staff_spaces', 'none');
  perform public.cm_grant_fn('cm_c04_staff_msg', 'none');
  perform public.cm_grant_fn('cm_c04_queue_groups', 'none');
  perform public.cm_grant_fn('cm_c04_notice', 'none');
  perform public.cm_grant_fn('cm_report_notifier', 'service');
  perform public.cm_grant_fn('cm_notice_take', 'service');
  perform public.cm_grant_fn('cm_c04_proposal_view', 'none');
  perform public.cm_grant_fn('cm_filter_propose', 'service');
  perform public.cm_grant_fn('cm_filter_proposals', 'service');
  perform public.cm_grant_fn('cm_filter_decide', 'service');
  perform public.cm_grant_fn('cm_c04_two_step', 'none');
  perform public.cm_grant_fn('cm_notice_of', 'service');
  perform public.cm_grant_fn('cm_gif_block_list', 'service');
  perform public.cm_grant_fn('cm_public_staff', 'public');
  perform public.cm_grant_fn('cm_queue_reveal', 'service');
  perform public.cm_grant_fn('cm_c04_pick_decider', 'none');

  -- Self-check.
  if (select count(*) from pg_class where relnamespace = 'public'::regnamespace and relname in ('cm_reports','cm_appeals','cm_blocks','cm_filter_terms','cm_filter_hits','cm_link_allow','cm_gif_blocks','cm_rate_buckets','cm_filter_proposals') and relrowsecurity) <> 9 then
    raise exception 'C04 self-check: the nine tables must have row level security';
  end if;
  if (select count(*) from public.cm_filter_terms where category in ('private_life','sasaeng','self_harm','contact','sexual_idol','spam')) < 238 then raise exception 'C04 self-check: the starter filter terms are missing'; end if;
  if (select count(*) from public.cm_link_allow where site_id is null) < 8 then raise exception 'C04 self-check: the base link domains are missing'; end if;
  if has_function_privilege('authenticated', 'public.cm_gif_block(uuid,text,text,text,text,bigint)', 'execute') or has_function_privilege('anon', 'public.cm_mod_act(uuid,text,text,jsonb,bigint,text,text,text,bigint)', 'execute') then
    raise exception 'C04 self-check: a write function is executable by a browser role';
  end if;
  if not has_function_privilege('service_role', 'public.cm_mod_act(uuid,text,text,jsonb,bigint,text,text,text,bigint)', 'execute') or not has_function_privilege('authenticated', 'public.cm_my_notice(bigint)', 'execute') then
    raise exception 'C04 self-check: a grant is missing';
  end if;
  if (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array['cm_c04_audit', 'cm_c04_actor_role', 'cm_c04_touch', 'cm_c04_flairs', 'cm_filter_report', 'cm_mod_apply', 'cm_c04_reliability', 'cm_mod_act', 'cm_report', 'cm_filter_hit', 'cm_block', 'cm_mod_undo', 'cm_queue_claim', 'cm_c04_staff_spaces', 'cm_queue', 'cm_c04_staff_msg', 'cm_c04_queue_groups', 'cm_c04_notice', 'cm_report_notifier', 'cm_notice_take', 'cm_c04_proposal_view', 'cm_filter_propose', 'cm_filter_proposals', 'cm_filter_decide', 'cm_c04_two_step', 'cm_notice_of', 'cm_gif_block_list', 'cm_public_staff', 'cm_queue_reveal', 'cm_queue_item', 'cm_audit', 'cm_member_list', 'cm_member_note', 'cm_staff_list', 'cm_sanction_list', 'cm_c04_pick_decider', 'cm_appeal', 'cm_appeal_decide', 'cm_my_notice', 'cm_my_reports', 'cm_my_blocks', 'cm_filter_upsert', 'cm_filter_list', 'cm_link_upsert', 'cm_gif_blocklist', 'cm_gif_block', 'cm_gif_unblock', 'cm_gif_term_upsert', 'cm_rate_take'])) < 49 then raise exception 'C04 self-check: a function is missing'; end if;
end $cm04$;
