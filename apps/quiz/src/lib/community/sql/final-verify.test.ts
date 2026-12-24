// FINAL-VERIFY: the one read-only check of the community functions of production, proved on PGlite. The live chain (C01 to C07, then the private files 2 to 9 and 11 of RUN-ORDER:
// AM01, AM01v, AM02c, LC01-v2, CM-ST01, CM-DM01, CM-ST02, AM04, AM03, CM-ST03-alt) and then the pending files 12 to 22 (AM06, CM-SP01, CM-ST04, CM-DM02, CM-PC01, then
// CM-9: AM05-covers, CM-07-space-proposal, LC03-open-gate, then AM07-thresholds, AM08-appoint and AM09-daily-lounge), in this order.
// After the last one, the query of FINAL-VERIFY.sql gives expected_functions = matching and wrong = null, and its "-- Verify:" lines give what they say.
// The SQL files are private (docs/community/sql, never in git): the suite reads them by a repo-relative path (set CM_FV_SQL_DIR to override) and skips when they are absent.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { beforeAll, describe, expect, it, vi } from 'vitest';

import { freshDb, inGuardWindow, one, readSql, rows } from './harness';
import { evalVerify, verifyLines } from './verify-lines';

import type { PGlite } from '@electric-sql/pglite';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

const HERE = path.dirname(fileURLToPath(import.meta.url));
const NEEDED = ['FINAL-VERIFY.sql', 'CM-DM01.sql', 'CM-DM02-same-answer.sql', 'CM-PC01-card.sql', 'CM-ST04.sql', 'CM-SP01-pulse.sql', 'AM06-brigade.sql', 'AM04-raid.sql', 'AM03-terms-launch.sql', 'CM-ST03-alt.sql',
  'CM-ST01.sql', 'CM-ST02.sql', 'AM05-covers.sql', 'CM-07-space-proposal.sql', 'LC03-open-gate.sql', 'AM07-thresholds.sql', 'AM08-appoint.sql', 'AM09-daily-lounge.sql', '2-AM01-automod.txt', '3-AM01v-validate.txt', '4-AM02c-terms.txt', '5-LC01-v2.txt'];
function findDir(): string | null {
  const cands = [process.env.CM_FV_SQL_DIR ?? ''];
  for (let d = HERE, i = 0; i < 12; i++, d = path.dirname(d)) cands.push(path.join(d, 'docs/community/sql'));
  return cands.find((c) => c && NEEDED.every((f) => existsSync(path.join(c, f)))) ?? null;
}
const DIR = findDir();
const read = (f: string): string => (DIR ? readFileSync(path.join(DIR, f), 'utf8') : '');

/** Runs a file that carries the 23:50 to 00:30 UTC guard with the clock put just after the window when the real time is inside it. */
async function run(db: PGlite, sql: string): Promise<void> {
  if (vi.isFakeTimers() || !inGuardWindow(new Date())) { await db.exec(sql); return; }
  const at = new Date(); at.setUTCHours(0, 31, 0, 0);
  if (at.getTime() <= Date.now()) at.setUTCDate(at.getUTCDate() + 1);
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(at);
  try { await db.exec(sql); } finally { vi.useRealTimers(); }
}

/** The production objects the files read and the repo has no file for: the KpopCards friends (cards 112), the game tables of the stickers, the passport deletion functions, the avatar column. */
const STAND_IN = `
create table public.cards_friend_codes (code text primary key, user_id uuid not null references auth.users(id) on delete cascade, created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours', used_at timestamptz, used_by uuid);
create table public.cards_friends (user_id uuid not null references auth.users(id) on delete cascade, friend_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(), primary key (user_id, friend_id), check (user_id <> friend_id));
alter table public.cards_friends enable row level security;
alter table public.quizzes add column quiz_type text;
alter table public.profiles add column avatar_url text;
create table public.battles (id uuid primary key default gen_random_uuid(), challenger_hash text);
create table public.battle_results (battle_id uuid, user_id uuid, player_hash text, created_at timestamptz not null default now());
create table public.bt_runs (player_id uuid, completed boolean not null default false, rounds int not null default 0, created_at timestamptz not null default now());
create table public.dle_plays (id uuid primary key default gen_random_uuid(), user_id uuid, game_id text, play_date date, status text);
create schema storage; create table storage.buckets (id text primary key, name text, public boolean not null default false);
`;
const PROD = { run: '6f3228ecfef0fbd97a8c9444494d5d82', purge: '476523d31dd35babb915b880dead29e9', admin: 'b166900ee8a1172bc9269135e9d83873' };
const PASSPORT_STAND_IN = `
create function public.passport_run_deletion(p_user uuid, p_dry_run boolean) returns jsonb language plpgsql as $$ begin return public.admin_delete_account(p_user, false, p_dry_run); end $$;
create function public.passport_world_purge(p_user uuid, p_site text, p_keep boolean, p_dry boolean) returns jsonb language plpgsql as $$ begin return '{}'::jsonb; end $$;
create function public.admin_delete_account(p_user uuid, p_keep_quizzes boolean, p_dry_run boolean) returns jsonb language plpgsql as $$
begin if not p_dry_run then delete from auth.users where id = p_user; end if; return '{}'::jsonb; end $$;
`;
async function c07(d: PGlite): Promise<string> {
  const md5 = async (sig: string): Promise<string> => one<string>(d, `select md5(pg_get_functiondef('${sig}'::regprocedure))`);
  return readSql('C07-deletion.sql').replaceAll(PROD.run, await md5('public.passport_run_deletion(uuid,boolean)')).replaceAll(PROD.purge, await md5('public.passport_world_purge(uuid,text,boolean,boolean)'))
    .replaceAll(PROD.admin, await md5('public.admin_delete_account(uuid,boolean,boolean)'));
}

const LIVE = ['2-AM01-automod.txt', '3-AM01v-validate.txt', '4-AM02c-terms.txt', '5-LC01-v2.txt', 'CM-ST01.sql', 'CM-DM01.sql', 'CM-ST02.sql', 'AM04-raid.sql', 'AM03-terms-launch.sql', 'CM-ST03-alt.sql'] as const;
const PENDING = ['AM06-brigade.sql', 'CM-SP01-pulse.sql', 'CM-ST04.sql', 'CM-DM02-same-answer.sql', 'CM-PC01-card.sql', 'AM05-covers.sql', 'CM-07-space-proposal.sql', 'LC03-open-gate.sql', 'AM07-thresholds.sql', 'AM08-appoint.sql', 'AM09-daily-lounge.sql'] as const;

interface Fn { f: string; m: string; g: string; d: boolean; c: string }
/** The same columns as the query of FINAL-VERIFY.sql, for every function of the public schema. */
async function functions(db: PGlite): Promise<Map<string, Fn>> {
  const r = await rows<Fn>(db, `select p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' as f, md5(p.prosrc) as m, p.prosecdef as d, coalesce(array_to_string(p.proconfig, ','), '') as c,
    case when has_function_privilege('anon', p.oid, 'execute') then 'public' when has_function_privilege('authenticated', p.oid, 'execute') then 'authenticated' when has_function_privilege('service_role', p.oid, 'execute') then 'service' else 'none' end as g
    from pg_proc p where p.pronamespace = 'public'::regnamespace`);
  return new Map(r.map((x) => [x.f, x]));
}

describe.skipIf(!DIR)('FINAL-VERIFY after the live chain and the pending files 12 to 22', () => {
  let db: PGlite;
  let live: Map<string, Fn>;
  const FV = read('FINAL-VERIFY.sql');
  /** The one query of the file: from the top to the line that ends it. */
  const QUERY = FV.split('\n').filter((l) => !l.startsWith('--')).join('\n').split(/;\s*\n/)[0]! + ';';

  beforeAll(async () => {
    db = await freshDb(['C01-core.sql', 'C02-chat.sql', 'C03-posts.sql', 'C04-safety.sql', 'C05-growth.sql', 'C06-notifications.sql', 'C06v-validate.sql']);
    await db.exec(PASSPORT_STAND_IN);
    await db.exec(await c07(db));
    await db.exec(STAND_IN);
    // LC01-v2 reads the groups of the launch and the owner profile
    await db.exec(`insert into public.groups (name, slug, site_id) values ('General Kpop', 'general-kpop', 'kpop'), ('BTS', 'bts', 'kpop'), ('Stray Kids', 'stray-kids', 'kpop');
      insert into auth.users (id) values ('00000000-0000-4000-8000-0000000000f1'); insert into public.profiles (id, username) values ('00000000-0000-4000-8000-0000000000f1', 'mingi');`);
    for (const f of LIVE) await run(db, read(f));
    live = await functions(db);
    for (const f of PENDING) await run(db, read(f));
  });

  it('the query of FINAL-VERIFY.sql gives one row: every function expected is there, as expected, and wrong is null', async () => {
    const r = await rows<{ expected_functions: string; matching: string; wrong: string | null }>(db, QUERY);
    expect(r).toHaveLength(1);
    expect(r[0]!.wrong).toBeNull();
    expect(Number(r[0]!.matching)).toBe(Number(r[0]!.expected_functions));
    const header = /expected_functions = matching = (\d+)/.exec(FV);
    expect(header, 'the header names the count').not.toBeNull();
    expect(Number(r[0]!.expected_functions)).toBe(Number(header![1]));
  });

  it('every function the pending files add or replace is in the table of FINAL-VERIFY (none left out)', async () => {
    const after = await functions(db);
    const listed = new Set([...FV.matchAll(/^\s+\('([^']+)', '[0-9a-f]{32}', '(?:none|service|authenticated|public)'\)/gm)].map((m) => m[1]!));
    const missing: string[] = [];
    for (const [sig, fn] of after) {
      const before = live.get(sig);
      if ((!before || before.m !== fn.m || before.g !== fn.g) && !listed.has(sig)) missing.push(sig);
    }
    expect(missing).toEqual([]);
    for (const sig of live.keys()) expect(after.has(sig), `${sig} is still there`).toBe(true);
  });

  it('the "-- Verify:" lines of FINAL-VERIFY.sql give what they say', async () => {
    const lines = verifyLines(FV);
    expect(lines.length).toBeGreaterThan(0);
    for (const v of lines) expect(await evalVerify(db, v), v.sql).toBe(v.expect);
  });

  // Last on purpose: it breaks the database, so nothing may run after it.
  it('it bites: a changed AM05 body, a widened grant on a CM-07 function and a changed LC03 gate are each named in wrong', async () => {
    await db.exec(`create or replace function public.cm_cover_purged(p_ids bigint[]) returns integer language plpgsql security definer set search_path = public as $$ begin return 0; end $$`);
    await db.exec(`grant execute on function public.cm_space_proposal_purge() to anon`);
    await db.exec(`create or replace function public.cm_space_owner_min() returns integer language sql immutable security definer set search_path = public as $$ select 1 $$`);
    const r = await rows<{ matching: string; expected_functions: string; wrong: string | null }>(db, QUERY);
    expect(r[0]!.wrong).toContain('cm_cover_purged(p_ids bigint[])');
    expect(r[0]!.wrong).toContain('cm_space_proposal_purge()');
    expect(r[0]!.wrong).toContain('cm_space_owner_min()');
    expect(Number(r[0]!.matching)).toBe(Number(r[0]!.expected_functions) - 3);
    const verify = await Promise.all(verifyLines(FV).filter((v) => /cm_space_owner_min|has_function_privilege\('anon', p.oid/.test(v.sql)).map(async (v) => (await evalVerify(db, v)) === v.expect));
    expect(verify.every((x) => !x)).toBe(true);
  });
});
