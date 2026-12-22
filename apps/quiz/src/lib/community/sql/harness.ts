// COMMUNITY-1 S2 (lane A): a throwaway Postgres in WebAssembly (PGlite) with a stand-in of the production objects the community
// files need, and a runner for the files of docs/pending-migrations/community/. Test code only: nothing in the app imports it.
// The stand-in copies the production shapes the files read or extend (profiles, groups, world_memberships, editorial_accounts,
// plays, creator_notifications with its type check and its preference gate, notification_prefs, badge_definitions, the Supabase
// roles, auth.uid(), realtime.messages and the Live mode policy). It is written from the repo's own migrations.
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { vi } from 'vitest';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../../..');
export const COMMUNITY_SQL = path.join(REPO, 'docs/pending-migrations/community');

/** The files in application order (plan 11.12; AUTOMOD-1 adds AM01, AM01v and AM02 after C07, before the launch spaces). */
export const FILES = [
  'C01-core.sql', 'C02-chat.sql', 'C03-posts.sql', 'C04-safety.sql', 'C05-growth.sql', 'C06-notifications.sql', 'C06v-validate.sql', 'C07-deletion.sql',
  'AM01-automod.sql', 'AM01v-validate.sql', 'AM02-terms.sql',
  'launch/LC01-launch-spaces.sql', 'C08-legacy-import.sql', 'launch/LC02-founding-badge.sql',
] as const;
export type SqlFile = (typeof FILES)[number];
export const rollbackOf = (f: string): string => f.replace(/\.sql$/, '.rollback.sql');
export const readSql = (f: string): string => readFileSync(path.join(COMMUNITY_SQL, f), 'utf8');
export const sqlExists = (f: string): boolean => existsSync(path.join(COMMUNITY_SQL, f));

/** The production live type list of creator_notifications (read by ORCH on 2026-11-24). */
export const LIVE_TYPE_CHECK = `CHECK ((type = ANY (ARRAY['milestone'::text, 'rating'::text, 'comment'::text, 'admin_dm'::text, 'new_follower'::text, 'streak_milestone'::text, 'group_mastered'::text, 'followed_new_quiz'::text, 'badge_earned'::text, 'cheer'::text, 'verse_watch'::text, 'battle_beaten'::text, 'community_reply'::text, 'community_comment'::text])))`;

/** The production gate, verbatim (cm-prod-definitions.md). */
export const LIVE_GATE = `
CREATE OR REPLACE FUNCTION public.gate_notification_prefs()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  cat TEXT;
  prefs public.notification_prefs%ROWTYPE;
BEGIN
  cat := CASE NEW.type
    WHEN 'milestone' THEN 'your_quizzes'
    WHEN 'rating' THEN 'your_quizzes'
    WHEN 'comment' THEN 'your_quizzes'
    WHEN 'new_follower' THEN 'social'
    WHEN 'cheer' THEN 'social'
    WHEN 'battle_beaten' THEN 'social'
    WHEN 'verse_watch' THEN 'social'
    WHEN 'community_reply' THEN 'social'
    WHEN 'community_comment' THEN 'social'
    WHEN 'badge_earned' THEN 'achievements'
    WHEN 'group_mastered' THEN 'achievements'
    WHEN 'streak_milestone' THEN 'achievements'
    WHEN 'followed_new_quiz' THEN 'following'
    WHEN 'admin_dm' THEN 'announcements'
    ELSE NULL
  END;

  SELECT * INTO prefs FROM public.notification_prefs WHERE user_id = NEW.user_id;
  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  IF cat IS NOT NULL AND (prefs.categories->>cat) = 'false' THEN
    RETURN NULL;
  END IF;
  IF NEW.quiz_id IS NOT NULL AND NEW.quiz_id = ANY(prefs.quiz_mutes) THEN
    RETURN NULL;
  END IF;

  RETURN NEW;
END $function$
`;

/** The stand-in of the production objects. C06 and C07 are written against the LIVE_* texts above, not against this simplification. */
export const BASE = `
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to public, anon, authenticated, service_role;

create schema auth;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant usage on schema auth to anon, authenticated, service_role;

create schema realtime;
create table realtime.messages (id bigserial primary key, topic text, extension text, payload jsonb, inserted_at timestamptz default now());
create function realtime.topic() returns text language sql stable as $$ select nullif(current_setting('realtime.topic', true), '') $$;
alter table realtime.messages enable row level security;
create policy live_rooms_receive on realtime.messages for select to authenticated using (extension = 'broadcast' and false);
grant usage on schema realtime to anon, authenticated, service_role;
grant select on realtime.messages to authenticated;

create table public.sites (id text primary key, domain text, brand text, kind text, status text, sort integer);
insert into public.sites values ('kpop', 'kpop.example.test', 'Kpop', 'world', 'live', 1), ('anime', 'bunnyverse.org/anime', 'OtakuQuiz', 'world', 'live', 2), ('hub', 'bunnyverse.org', 'Bunnyverse', 'hub', 'live', 3);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  display_name text,
  avatar_bg text not null default '#EEEDFE',
  avatar_text text not null default '#3C3489',
  bio text default '',
  xp integer not null default 0,
  bias text,
  pinned_badge_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  banned_at timestamptz
);
create table public.groups (
  id serial primary key, name text unique not null, slug text unique not null, fandom_name text not null default 'fan',
  display_color text not null default '#7c3aed', text_color text not null default '#ffffff', site_id text not null default 'kpop' references public.sites(id)
);
create table public.world_memberships (
  user_id uuid not null references public.profiles(id) on delete cascade, site_id text not null references public.sites(id),
  joined_at timestamptz not null default now(), joined_via text not null default 'signup', xp integer, primary key (user_id, site_id)
);
create table public.editorial_accounts (user_id uuid primary key references public.profiles(id) on delete cascade, display_name text, beat text, active boolean not null default true);
create function public.is_editorial(uid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.editorial_accounts where user_id = uid and active)
$$;
create table public.series (group_id integer primary key references public.groups(id) on delete cascade, title_en text not null default 'Series');
create table public.quizzes (
  id uuid primary key default gen_random_uuid(), creator_id uuid references public.profiles(id) on delete cascade, group_id integer not null references public.groups(id),
  title text not null default 'A quiz', slug text unique not null default gen_random_uuid()::text, questions jsonb not null default '[]'::jsonb,
  status text not null default 'published', created_at timestamptz not null default now()
);
create table public.plays (
  id uuid primary key default gen_random_uuid(), player_id uuid references public.profiles(id) on delete set null, quiz_id uuid references public.quizzes(id) on delete set null,
  score integer not null default 0, total_questions integer not null default 10, created_at timestamptz not null default now()
);
create table auth.mfa_factors (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade, friendly_name text, status text not null default 'unverified', factor_type text not null default 'totp', created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.notification_prefs (
  user_id uuid primary key references auth.users(id) on delete cascade, categories jsonb not null default '{}'::jsonb,
  quiz_mutes uuid[] not null default '{}', updated_at timestamptz not null default now()
);
create table public.creator_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null,
  title text not null default '',
  body text,
  quiz_id uuid,
  is_read boolean not null default false,
  created_at timestamptz not null default now(),
  site_id text not null default 'kpop',
  group_key text,
  sources jsonb
);
alter table public.creator_notifications add constraint creator_notifications_type_check ${LIVE_TYPE_CHECK};
create index creator_notifications_unread_group_idx on public.creator_notifications (user_id, group_key) where is_read = false and group_key is not null;
${LIVE_GATE};
create trigger trg_gate_notification_prefs before insert on public.creator_notifications for each row execute function public.gate_notification_prefs();
create table public.badge_definitions (
  id text primary key, name text not null, description text not null, icon_type text not null, color_bg text not null, color_stroke text not null,
  color_text text not null, sort_order integer not null default 0
);
create table public.user_badges (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade,
  badge_id text not null references public.badge_definitions(id), earned_at timestamptz not null default now(), unique (user_id, badge_id)
);
`;

/** AM1-11: AM01, AM01v and AM02 refuse to run from 23:50 to 00:30 UTC. */
export const inGuardWindow = (d: Date): boolean => {
  const m = d.getUTCHours() * 60 + d.getUTCMinutes();
  return m >= 23 * 60 + 50 || m < 30;
};

/**
 * Runs one community file. A file that carries the time guard (AM01, AM01v, AM02) is run with the clock put just after the window when the real time
 * is inside it, so the suite does not fail for 40 minutes a day; a test that already fakes Date keeps its own clock (and so can prove the refusal).
 */
export async function execFile(db: PGlite, f: string): Promise<void> {
  const sql = readSql(f);
  if (!/^AM0/.test(f) || vi.isFakeTimers() || !inGuardWindow(new Date())) {
    await db.exec(sql);
    return;
  }
  const at = new Date();
  at.setUTCHours(0, 31, 0, 0);
  if (at.getTime() <= Date.now()) at.setUTCDate(at.getUTCDate() + 1);
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(at);
  try {
    await db.exec(sql);
  } finally {
    vi.useRealTimers();
  }
}

/** A fresh database with the stand-in and the given community files applied, in order. */
export async function freshDb(files: readonly string[] = []): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(BASE);
  for (const f of files) await execFile(db, f);
  return db;
}

/** Applies files to an existing database (a second run is the idempotency test). */
export async function apply(db: PGlite, files: readonly string[]): Promise<void> {
  for (const f of files) await execFile(db, f);
}

export async function rows<T = Record<string, unknown>>(db: PGlite, sql: string, params: unknown[] = []): Promise<T[]> {
  return (await db.query<T>(sql, params)).rows;
}
export async function one<T = unknown>(db: PGlite, sql: string, params: unknown[] = []): Promise<T> {
  const r = await db.query<Record<string, T>>(sql, params);
  const first = r.rows[0];
  return (first ? Object.values(first)[0] : undefined) as T;
}
/** The error message of a statement that must fail, or null when it passed. */
export async function failure(db: PGlite, sql: string, params: unknown[] = []): Promise<string | null> {
  try {
    if (params.length) await db.query(sql, params); else await db.exec(sql);
    return null;
  } catch (e) {
    return (e as Error).message;
  }
}

/** A snapshot of the catalogue the files leave behind: tables, columns, indexes, constraints, functions, policies, triggers. Equal before and after a second run. */
export async function catalogue(db: PGlite): Promise<string> {
  const q = async (sql: string): Promise<string> => (await rows<Record<string, unknown>>(db, sql)).map((r) => Object.values(r).join('|')).join('\n');
  return [
    await q(`select c.relname || '.' || a.attname || ':' || format_type(a.atttypid, a.atttypmod) || ':' || a.attnotnull::text || ':' || coalesce(pg_get_expr(d.adbin, d.adrelid), '') from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum where n.nspname = 'public' and c.relname like 'cm\\_%' and c.relkind = 'r' and a.attnum > 0 and not a.attisdropped order by 1`),
    await q(`select indexdef from pg_indexes where schemaname = 'public' and tablename like 'cm\\_%' order by 1`),
    await q(`select conrelid::regclass::text || ':' || conname || ':' || pg_get_constraintdef(oid) from pg_constraint where connamespace = 'public'::regnamespace and conrelid::regclass::text like 'cm\\_%' order by 1`),
    await q(`select p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' || md5(pg_get_functiondef(p.oid)) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'cm\\_%' order by 1`),
    await q(`select schemaname || '.' || tablename || ':' || policyname || ':' || cmd || ':' || coalesce(qual, '') from pg_policies where tablename like 'cm\\_%' or policyname like 'cm\\_%' order by 1`),
    await q(`select tgrelid::regclass::text || ':' || tgname from pg_trigger where not tgisinternal and (tgrelid::regclass::text like 'cm\\_%' or tgname like '%cm\\_%') order by 1`),
  ].join('\n--\n');
}
