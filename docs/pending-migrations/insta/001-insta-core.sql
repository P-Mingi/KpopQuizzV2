-- 001-insta-core.sql (lot INSTA-1, lane A; spec I3-AUTOMATION.md 5.1, 5.2, 6.2; the Instagram queue of kpopVerse)
--
-- What:   in ONE DO block, six new tables, three functions, two triggers, one private Storage bucket:
--           insta_slots      the weekly calendar slots (weekday, UTC time, lane feed or story, the default post type). Seeded: 7 feed slots and 21 story slots.
--           insta_assets     the owner's photos and Commons photos: file, author, licence, link, a "verified" box.
--           insta_ideas      article ideas from the allowed feeds (YG Life RSS, hello82 Atom, GDELT): title, link, date. Never a ready post.
--           insta_posts      one row per post. post_type quiz, kpopdle, article, explainer, birthday, debate. status draft, to_approve, scheduled,
--                            published, published_by_hand, failed, rejected. payload jsonb (one shape per post_type, see lib/insta/contract.ts).
--                            Idempotence columns of I3 6.2: dedupe_key unique, one scheduled or published post per lane and time, claim_token and
--                            claimed_at, attempts, ig_container_id, ig_child_ids, ig_media_id unique.
--           insta_log        append-only run log. detail is redacted by the code: never a token, never a caption.
--           insta_settings   one row. paused = true and dry_run = true by default: nothing leaves the site until the owner switches them.
--         Functions: insta_touch_updated_at (trigger), insta_posts_final_guard (trigger: a published post never changes status), insta_claim_post
--         (the atomic claim a publisher takes: two crons at once cannot both get a row).
--         Bucket insta-media: private, 15 MB, JPEG, PNG, WebP.
-- Why:    the site prepares the posts, the owner approves them in /admin/insta, a cron publishes through the official Instagram API.
-- Rows:   29 rows written: the settings row and the 28 default slots. No existing table is touched.
-- Access: RLS on, no policy. anon and authenticated lose every privilege; only the service role (server routes and crons) reads and writes.
-- Guards: stops with an exception when only some of the tables exist; a second run changes nothing (notice, return).
-- Undo:   001-insta-core.rollback.sql (drops the tables and functions; the bucket is emptied and deleted in the dashboard)
-- Verify: select count(*) from information_schema.tables where table_schema = 'public' and table_name in ('insta_posts','insta_log','insta_settings','insta_slots','insta_assets','insta_ideas');   expect 6
-- Verify: select count(*) from pg_class where relname in ('insta_posts','insta_log','insta_settings','insta_slots','insta_assets','insta_ideas') and relrowsecurity;   expect 6
-- Verify: select paused, dry_run from public.insta_settings;   expect true | true
-- Verify: select count(*) filter (where lane = 'feed'), count(*) filter (where lane = 'story') from public.insta_slots;   expect 7 | 21
-- Verify: select count(*) from information_schema.role_table_grants where table_schema = 'public' and table_name like 'insta_%' and grantee in ('anon','authenticated');   expect 0
-- Verify: select bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'insta_%';   expect false
-- Verify: select public, file_size_limit from storage.buckets where id = 'insta-media';   expect false | 15728640
-- Verify: select count(*) from pg_policy where polrelid = 'storage.objects'::regclass and (pg_get_expr(polqual, polrelid) like '%insta-media%' or pg_get_expr(polwithcheck, polrelid) like '%insta-media%');   expect 0
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $c001$
declare
  v_found integer;
begin
  perform set_config('lock_timeout', '5s', true);

  select count(*) into v_found from unnest(array['insta_posts','insta_log','insta_settings','insta_slots','insta_assets','insta_ideas']) t
   where to_regclass('public.' || t) is not null;
  if v_found = 6 then
    raise notice '001-insta-core: already applied, nothing changed';
    return;
  end if;
  if v_found <> 0 then
    raise exception '001-insta-core: % of the 6 tables already exist, nothing applied', v_found;
  end if;

  create function public.insta_touch_updated_at() returns trigger language plpgsql as $f$
  begin
    new.updated_at := now();
    return new;
  end
  $f$;

  create table public.insta_slots (
    id         bigint generated always as identity primary key,
    weekday    smallint not null check (weekday between 1 and 7),          -- ISO: 1 Monday ... 7 Sunday
    time_utc   time not null,
    lane       text not null check (lane in ('feed','story')),
    post_type  text check (post_type in ('quiz','kpopdle','article','explainer','birthday','debate')),   -- the default type of the slot, null = any
    label      text,
    enabled    boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (weekday, time_utc, lane)
  );

  create table public.insta_assets (
    id             bigint generated always as identity primary key,
    kind           text not null check (kind in ('owner_upload','commons')),
    file_path      text not null check (char_length(file_path) between 1 and 300),   -- a path in the private bucket insta-media
    author         text,
    licence        text check (licence in ('cc0','public_domain','cc_by','cc_by_sa','owner')),
    source_url     text,                                                  -- the Commons page, or the owner's own link
    commons_title  text,
    subject_adult  boolean not null default false,                        -- the owner ticks "the person is an adult"
    width          integer,
    height         integer,
    sha256         text,
    verified       boolean not null default false,
    verified_by    uuid,
    verified_at    timestamptz,
    created_by     uuid,
    created_at     timestamptz not null default now(),
    updated_at     timestamptz not null default now(),
    constraint insta_assets_verified_ok check (
      not verified or (
        verified_at is not null
        and coalesce(btrim(author), '') <> '' and licence is not null
        and (kind = 'owner_upload' or coalesce(btrim(source_url), '') <> '')
        and (kind = 'owner_upload' or licence <> 'owner')
      )
    ),
    constraint insta_assets_owner_licence check (kind <> 'owner_upload' or licence is null or licence = 'owner')
  );

  create table public.insta_ideas (
    id            bigint generated always as identity primary key,
    source        text not null check (source in ('yg_life_rss','hello82_atom','gdelt')),
    source_title  text not null check (char_length(source_title) between 1 and 300),
    source_url    text not null check (source_url ~ '^https://'),
    source_date   timestamptz,
    status        text not null default 'new' check (status in ('new','accepted','dismissed')),
    post_id       bigint,                                                 -- the draft made from it (foreign key added below)
    created_at    timestamptz not null default now(),
    updated_at    timestamptz not null default now(),
    unique (source, source_url)
  );

  create table public.insta_posts (
    id               bigint generated always as identity primary key,
    site_id          text not null default 'kpop' check (site_id = 'kpop'),
    dedupe_key       text not null unique,                                 -- 'quiz:<quiz uuid>:2026-12-14', 'birthday:<idol id>:2026-12-14' ...
    post_type        text not null check (post_type in ('quiz','kpopdle','article','explainer','birthday','debate')),
    format           text not null check (format in ('carousel','single','story')),
    lane             text generated always as (case when format = 'story' then 'story' else 'feed' end) stored,
    status           text not null default 'draft'
                     check (status in ('draft','to_approve','scheduled','published','published_by_hand','failed','rejected')),
    template         text,                                                 -- the board id: quiz-1-bunnypop, dle-2-hints, news-2-bunnypop, bday-2 ...
    color            text check (color in ('pink','violet','teal')),
    payload          jsonb not null default '{}'::jsonb,
    numbers          jsonb not null default '{}'::jsonb,                   -- every printed number: { value, printed, helper, readAt }
    caption          text not null default '' check (char_length(caption) <= 2200),
    hashtags         text[] not null default '{}' check (cardinality(hashtags) <= 5),
    media            jsonb not null default '[]'::jsonb,                   -- [{ path, sha256, width, height, kind }] the rendered slides
    media_ready      boolean not null default false,
    publish_mode     text not null default 'api' check (publish_mode in ('api','manual')),   -- manual: posted by hand (debate sticker, Canva export)
    asset_id         bigint references public.insta_assets(id) on delete set null,
    idea_id          bigint references public.insta_ideas(id) on delete set null,
    slot_id          bigint references public.insta_slots(id) on delete set null,
    scheduled_at     timestamptz,
    rights           jsonb not null default '{}'::jsonb,                   -- last rights gate result { ok, reason, at }
    options          jsonb not null default '{}'::jsonb,
    approved_by      uuid,
    approved_at      timestamptz,
    rejected_reason  text,
    claim_token      text,
    claimed_at       timestamptz,
    attempts         integer not null default 0 check (attempts >= 0),
    next_attempt_at  timestamptz,
    last_error       text check (char_length(last_error) <= 500),          -- redacted
    ig_container_id  text,
    ig_child_ids     text[] not null default '{}',
    ig_media_id      text unique,
    ig_permalink     text,
    published_via    text check (published_via in ('api','hand')),
    published_at     timestamptz,
    insights         jsonb not null default '{}'::jsonb,
    insights_at      timestamptz,
    created_by       uuid,
    created_at       timestamptz not null default now(),
    updated_at       timestamptz not null default now(),
    constraint insta_posts_published_ok check (status <> 'published' or (published_at is not null and coalesce(published_via = 'api', false))),
    constraint insta_posts_by_hand_ok check (status <> 'published_by_hand' or (published_at is not null and coalesce(published_via = 'hand', false))),
    constraint insta_posts_scheduled_ok check (status <> 'scheduled' or (scheduled_at is not null and media_ready and approved_at is not null)),
    constraint insta_posts_debate_manual check (post_type <> 'debate' or publish_mode = 'manual')
  );
  alter table public.insta_ideas add constraint insta_ideas_post_fk foreign key (post_id) references public.insta_posts(id) on delete set null;

  create index insta_posts_due_idx on public.insta_posts (status, scheduled_at);
  create index insta_posts_type_idx on public.insta_posts (post_type, created_at desc);
  create unique index insta_posts_one_per_slot on public.insta_posts (lane, scheduled_at)
    where status in ('scheduled','published') and scheduled_at is not null;
  create index insta_ideas_status_idx on public.insta_ideas (status, created_at desc);

  create table public.insta_log (
    id        bigint generated always as identity primary key,
    at        timestamptz not null default now(),
    run_id    text not null,
    kind      text not null check (kind in ('prepare','plan','render','publish','insights','token','ai','birthdays','admin')),
    post_id   bigint references public.insta_posts(id) on delete set null,
    outcome   text not null check (outcome in ('ok','dry','skip','fail')),
    detail    jsonb not null default '{}'::jsonb,                          -- redacted: never a token, never a caption, never a birth date
    cost_usd  numeric(10,6) check (cost_usd is null or cost_usd >= 0)      -- AI drafts: the monthly cap sums this column
  );
  create index insta_log_at_idx on public.insta_log (at desc);
  create index insta_log_cost_idx on public.insta_log (at) where cost_usd is not null;

  create table public.insta_settings (
    id                smallint primary key default 1 check (id = 1),
    paused            boolean not null default true,
    paused_reason     text default 'initial',
    dry_run           boolean not null default true,
    caps              jsonb not null default '{"feed_per_day":2,"story_per_day":5,"min_gap_hours":3}'::jsonb,
    auto_types        jsonb not null default '{}'::jsonb,                  -- { "quiz": true, "kpopdle": true }: types that skip the tap
    auto_from         timestamptz,                                         -- null: every type needs the tap (the first 4 weeks)
    birthday_template text not null default 'bday-2' check (birthday_template in ('bday-1','bday-2','bday-3','bday-4','bday-5')),
    account           jsonb not null default '{}'::jsonb,
    quota             jsonb not null default '{}'::jsonb,
    token_set_on      date,
    token_ok          boolean,
    token_checked_at  timestamptz,
    updated_at        timestamptz not null default now(),
    updated_by        uuid,
    constraint insta_settings_auto_never check (
      not (auto_types @> '{"article":true}' or auto_types @> '{"explainer":true}' or auto_types @> '{"birthday":true}' or auto_types @> '{"debate":true}')
    )
  );
  insert into public.insta_settings (id) values (1);

  -- The default calendar of the lot prompt (UTC). Feed: Mon article, Tue quiz, Wed Kpopdle, Thu quiz, Fri explainer, Sat article, Sun quiz.
  -- Stories each day: the Kpopdle hint, the birthdays, the debate (by hand).
  insert into public.insta_slots (weekday, time_utc, lane, post_type, label) values
    (1, '12:00', 'feed', 'article', 'Monday article'),
    (2, '12:00', 'feed', 'quiz', 'Tuesday quiz'),
    (3, '12:00', 'feed', 'kpopdle', 'Wednesday Kpopdle'),
    (4, '12:00', 'feed', 'quiz', 'Thursday quiz'),
    (5, '19:00', 'feed', 'explainer', 'Friday explainer'),
    (6, '19:00', 'feed', 'article', 'Saturday article'),
    (7, '19:00', 'feed', 'quiz', 'Sunday quiz');
  insert into public.insta_slots (weekday, time_utc, lane, post_type, label)
    select d, t.time_utc, 'story', t.post_type, t.label
      from generate_series(1, 7) d,
           (values ('05:00'::time, 'kpopdle', 'Kpopdle hint'), ('09:00'::time, 'birthday', 'Birthdays'), ('16:00'::time, 'debate', 'Debate (by hand)')) as t(time_utc, post_type, label);

  create function public.insta_posts_final_guard() returns trigger language plpgsql as $f$
  begin
    if old.status in ('published','published_by_hand') and new.status <> old.status then
      raise exception 'insta_posts: a % post never changes status', old.status;
    end if;
    return new;
  end
  $f$;
  create trigger insta_posts_final before update on public.insta_posts for each row execute function public.insta_posts_final_guard();

  create trigger insta_posts_touch before update on public.insta_posts for each row execute function public.insta_touch_updated_at();
  create trigger insta_slots_touch before update on public.insta_slots for each row execute function public.insta_touch_updated_at();
  create trigger insta_assets_touch before update on public.insta_assets for each row execute function public.insta_touch_updated_at();
  create trigger insta_ideas_touch before update on public.insta_ideas for each row execute function public.insta_touch_updated_at();
  create trigger insta_settings_touch before update on public.insta_settings for each row execute function public.insta_touch_updated_at();

  -- The atomic claim (I3 6.2 layer 3). Returns the claimed row, or a row of nulls (id is null) when someone else holds it,
  -- the post is not scheduled, or the claim is younger than p_stale_minutes.
  create function public.insta_claim_post(p_id bigint, p_run text, p_stale_minutes integer default 20) returns public.insta_posts
    language plpgsql as $f$
  declare
    r public.insta_posts;
  begin
    update public.insta_posts
       set claim_token = p_run, claimed_at = now()
     where id = p_id and status = 'scheduled'
       and (claim_token is null or claimed_at < now() - make_interval(mins => greatest(p_stale_minutes, 1)))
    returning * into r;
    return r;
  end
  $f$;

  alter table public.insta_posts    enable row level security;
  alter table public.insta_log      enable row level security;
  alter table public.insta_settings enable row level security;
  alter table public.insta_slots    enable row level security;
  alter table public.insta_assets   enable row level security;
  alter table public.insta_ideas    enable row level security;
  revoke all on public.insta_posts, public.insta_log, public.insta_settings, public.insta_slots, public.insta_assets, public.insta_ideas from anon, authenticated;
  grant all on public.insta_posts, public.insta_log, public.insta_settings, public.insta_slots, public.insta_assets, public.insta_ideas to service_role;
  revoke all on function public.insta_touch_updated_at(), public.insta_posts_final_guard(), public.insta_claim_post(bigint, text, integer) from public, anon, authenticated;
  grant execute on function public.insta_claim_post(bigint, text, integer) to service_role;

  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('insta-media', 'insta-media', false, 15728640, array['image/jpeg','image/png','image/webp'])
    on conflict (id) do nothing;
  end if;

  notify pgrst, 'reload schema';
end $c001$;
