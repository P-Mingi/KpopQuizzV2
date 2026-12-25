-- READ FIRST
-- ADSENSE-2 lot A: release state of the Team quizzes of the anime site. Additive: two new tables and three functions, no change to
-- an existing table, row or policy. Needs public.editorial_accounts and public.quiz_explanations (seo-quiz-explanations.sql). Run it once in the Supabase SQL Editor (one DO block), with the code of lot A or after it.
-- Before it runs the site behaves as before. After it runs: 40 Team quizzes are released, every other published Team quiz is
-- pending (noindex, out of lists and sitemap, still playable by its link). A member's quiz has no row and is never concerned.
-- A Team quiz is one whose creator is in editorial_accounts for the anime site, whatever its username (otakuquiz_team too).
-- Expected on 2026-12-25: 585 Team quizzes, 40 released and 545 pending. Later days have more pending (one daily quiz a day).
-- A Team quiz published after this file is held by anime_release_hold(), called by the code (daily publish and release cron).
-- Pause the releases:   update public.anime_release_settings set paused = true;    Resume: ... set paused = false;
-- Mark a quiz ready:    update public.anime_quiz_release set ready = true where quiz_id in (select id from public.quizzes where slug in ('...'));
-- The releases only take a quiz whose every question has a verified explanation, on top of the ready flag.
-- Before running: add to v_keep below any quiz that has Google clicks (Search Console), with the same entry in PATHS_WITH_CLICKS
-- (apps/quiz/src/lib/anime/release/pages.ts). The first Verify then expects the length of that list.
-- An entry of v_keep may be a slug or the URL as Search Console gives it.
-- The last Verify must be 0: an account named oq_creator_ that is not a Team account is a look-alike to rename first.
-- Undo: 01-anime-quiz-release.rollback.sql
-- Verify: select count(*) from public.anime_quiz_release where origin = 'initial';   expect 40
-- Verify: select paused from public.anime_release_settings;   expect false
-- Verify: select count(*) from public.quizzes q where q.site_id = 'anime' and q.status = 'published' and exists (select 1 from public.editorial_accounts a where a.user_id = q.creator_id and a.site_id = 'anime') and not exists (select 1 from public.anime_quiz_release r where r.quiz_id = q.id);   expect 0
-- Verify: select 'pending: ' || count(*) from public.anime_quiz_release where released_at is null;   expect pending: 545 (or the day's count)
-- Verify: select count(*) from public.anime_quiz_release r join public.quizzes q on q.id = r.quiz_id where r.released_at is null and not exists (select 1 from public.editorial_accounts a where a.user_id = q.creator_id and a.site_id = 'anime');   expect 0
-- Verify: select count(*) from public.profiles p where starts_with(p.username, 'oq_creator_') and not exists (select 1 from public.editorial_accounts a where a.user_id = p.id);   expect 0
do $migration$
declare
  v_t time := (now() at time zone 'UTC')::time;
  v_released int;
  -- The quizzes that start released: the 40 of the keep file, then any quiz with Google clicks.
  v_keep constant text[] := array[
    'u-a-class-1-a-roll-call-who-is-this-hero',
    'plus-ultra-starter-my-hero-academia-basics',
    'faces-of-konoha-who-is-this-ninja',
    'naruto-from-zero-the-friendly-start',
    'demon-slayer-starter-kit-corps-basics',
    'meet-the-corps-name-the-demon-slayer',
    'tokyo-jujutsu-high-roll-call',
    'first-steps-into-jujutsu-kaisen',
    'tokyo-revengers-delinquents-in-three-clues-who-is-this',
    'bonten-bloody-halloween-and-the-final-rewrite-tokyo-revengers-hard-quiz',
    'consorts-officials-and-servants-apothecary-diaries-who-is-who',
    'inside-the-rear-palace-apothecary-diaries-basics',
    'crows-on-court-who-plays-where',
    'ready-set-spike-haikyu-basics',
    'egos-on-the-pitch-who-is-who',
    'strikers-handbook-blue-lock-basics',
    'behind-the-madhouse-curtain-screens-songs-and-films',
    'exam-day-hunter-x-hunter-for-beginners',
    'first-steps-behind-the-walls-attack-on-titan-basics',
    'survey-corps-and-cadets-name-the-character',
    'asterisk-to-mask-bleach-staff-songs-and-films',
    'substitute-start-bleach-for-newcomers',
    'the-notebook-hits-the-ground-death-note-basics',
    'which-one-is-not-a-shinigami-death-note-odd-one-out',
    'joestars-and-their-rivals-who-is-this',
    'ora-or-muda-jojo-true-or-false',
    'a-fake-family-on-day-one-spy-x-family-basics',
    'peanuts-meremere-and-sweet-tooths-spy-x-family-food-quiz',
    'raising-the-flag-one-piece-basics',
    'pirate-feast-meals-drinks-and-sanjis-kitchen-in-one-piece',
    'dragon-ball-basics-toriyama-toei-and-the-monkey-king',
    'dragon-ball-cast-call-who-is-this-fighter',
    'pull-the-cord-chainsaw-man-basics',
    'which-one-doesnt-belong-chainsaw-man-devils-hunters-and-songs',
    'first-gate-solo-leveling-for-newcomers',
    'gate-check-solo-leveling-true-or-false',
    'journeys-beginning-frieren-basics',
    'which-name-does-not-belong-frieren-mages-demons-and-songs',
    'the-alchemists-first-lesson-fma-basics',
    'which-one-is-not-a-homunculus-fullmetal-alchemist-odd-one-out'];
  v_slugs text[];
begin
  perform set_config('lock_timeout', '5s', true);
  if v_t >= time '23:50' or v_t < time '00:30' then
    raise exception 'adsense-2 release: refused between 23:50 and 00:30 UTC, run it later';
  end if;
  if to_regclass('public.quiz_explanations') is null or to_regclass('public.editorial_accounts') is null then
    raise exception 'adsense-2 release: quiz_explanations or editorial_accounts is missing, nothing is applied';
  end if;

  create table if not exists public.anime_quiz_release (
    quiz_id      uuid primary key references public.quizzes(id) on delete cascade,
    ready        boolean not null default false,
    released_at  timestamptz,
    origin       text check (origin in ('initial', 'cron')),
    announced_at timestamptz,
    created_at   timestamptz not null default now()
  );
  create index if not exists anime_quiz_release_released_idx on public.anime_quiz_release (released_at);
  alter table public.anime_quiz_release enable row level security;
  revoke all on public.anime_quiz_release from public, anon, authenticated;
  grant select on public.anime_quiz_release to anon, authenticated;
  grant select, insert, update, delete on public.anime_quiz_release to service_role;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'anime_quiz_release' and policyname = 'anime_quiz_release_public_released') then
    create policy anime_quiz_release_public_released on public.anime_quiz_release for select to anon, authenticated using (released_at is not null);
  end if;

  create table if not exists public.anime_release_settings (
    id     boolean primary key default true check (id),
    paused boolean not null default false
  );
  alter table public.anime_release_settings enable row level security;
  revoke all on public.anime_release_settings from public, anon, authenticated;
  grant select, insert, update on public.anime_release_settings to service_role;
  insert into public.anime_release_settings (id) values (true) on conflict (id) do nothing;

  -- At most one release per call, under one lock: not paused, nothing released by the cron since the slot or in the last
  -- 90 minutes, fewer than 5 today (Europe/Paris), a ready published quiz of a series with no release today.
  create or replace function public.anime_release_next(p_slot timestamptz, p_now timestamptz default now())
  returns table (quiz_slug text, series_slug text)
  language plpgsql security definer set search_path = public
  as $fn$
  declare
    v_day date := (p_now at time zone 'Europe/Paris')::date;
    v_id uuid;
  begin
    perform pg_advisory_xact_lock(hashtext('anime_quiz_release'));
    if p_slot > p_now or exists (select 1 from public.anime_release_settings s where s.paused) then return; end if;
    if exists (select 1 from public.anime_quiz_release r where r.origin = 'cron' and (r.released_at >= p_slot or r.released_at > p_now - interval '90 minutes')) then return; end if;
    if (select count(*) from public.anime_quiz_release r where r.origin = 'cron' and (r.released_at at time zone 'Europe/Paris')::date = v_day) >= 5 then return; end if;
    select r.quiz_id into v_id
      from public.anime_quiz_release r
      join public.quizzes q on q.id = r.quiz_id
     where r.released_at is null and r.ready and q.status = 'published' and q.site_id = 'anime'
       -- Ready for real: every question still in the quiz has its verified explanation, checked on that question.
       -- CASE, so that anything but a list is never read as one.
       and case when jsonb_typeof(q.questions) = 'array' then
             jsonb_array_length(q.questions) > 0
             and not exists (
               select 1 from jsonb_array_elements(q.questions) with ordinality as asked(item, n)
                where not exists (
                  select 1 from public.quiz_explanations x
                   where x.quiz_id = q.id and x.q_index = asked.n - 1 and x.status = 'verified' and x.question = asked.item ->> 'question'))
           else false end
       and not exists (
         select 1 from public.anime_quiz_release r2 join public.quizzes q2 on q2.id = r2.quiz_id
          where r2.origin = 'cron' and q2.group_id = q.group_id and (r2.released_at at time zone 'Europe/Paris')::date = v_day)
     order by (select count(*) from public.anime_quiz_release r3 join public.quizzes q3 on q3.id = r3.quiz_id where r3.released_at is not null and q3.group_id = q.group_id),
              md5(v_day::text || r.quiz_id::text)
     limit 1;
    if v_id is null then return; end if;
    update public.anime_quiz_release r set released_at = p_now, origin = 'cron' where r.quiz_id = v_id and r.released_at is null;
    return query select q.slug::text, g.slug::text from public.quizzes q join public.groups g on g.id = q.group_id where q.id = v_id;
  end
  $fn$;
  revoke all on function public.anime_release_next(timestamptz, timestamptz) from public, anon, authenticated;
  grant execute on function public.anime_release_next(timestamptz, timestamptz) to service_role;

  -- Read by the lists as a column of quizzes (PostgREST computed field): true while the quiz waits for its release.
  create or replace function public.anime_quiz_pending(q public.quizzes)
  returns boolean
  language sql stable security definer set search_path = public
  as $fn$
    select exists (select 1 from public.anime_quiz_release r where r.quiz_id = q.id and r.released_at is null)
  $fn$;
  revoke all on function public.anime_quiz_pending(public.quizzes) from public;
  grant execute on function public.anime_quiz_pending(public.quizzes) to anon, authenticated, service_role;

  -- A published Team quiz of the anime site with no row is held pending (never a member's quiz, never a change to a row).
  create or replace function public.anime_release_hold()
  returns integer
  language sql security definer set search_path = public
  as $fn$
    with held as (
      insert into public.anime_quiz_release (quiz_id)
      select q.id from public.quizzes q
       where q.site_id = 'anime' and q.status = 'published'
         and exists (select 1 from public.editorial_accounts a where a.user_id = q.creator_id and a.site_id = 'anime')
      on conflict (quiz_id) do nothing
      returning 1)
    select count(*)::int from held
  $fn$;
  revoke all on function public.anime_release_hold() from public, anon, authenticated;
  grant execute on function public.anime_release_hold() to service_role;

  -- A slug, a path or a full URL: the slug.
  v_slugs := array(select distinct regexp_replace(regexp_replace(regexp_replace(k, '[?#].*$', ''), '/+$', ''), '^.*/', '') from unnest(v_keep) as k);

  -- The starting state: the 40 quizzes kept released, every other published Team quiz of the anime site pending.
  insert into public.anime_quiz_release (quiz_id, ready, released_at, origin)
  select q.id, kept.yes, case when kept.yes then now() end, case when kept.yes then 'initial' end
    from public.quizzes q
    cross join lateral (select q.slug = any (v_slugs) as yes) kept
   where q.site_id = 'anime' and q.status = 'published'
     and exists (select 1 from public.editorial_accounts a where a.user_id = q.creator_id and a.site_id = 'anime')
  on conflict (quiz_id) do nothing;

  select count(*) into v_released from public.anime_quiz_release where origin = 'initial';
  if v_released <> cardinality(v_slugs) then
    raise exception 'adsense-2 release: % of the % kept quizzes found, nothing is applied', v_released, cardinality(v_slugs);
  end if;
end
$migration$;
