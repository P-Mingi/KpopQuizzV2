// CM-6: the shared direct message cases of ../dm-cases.ts on the SQL (C01 to C07, AM01, AM01v, the stand-ins of the KpopCards friends and of the game tables,
// CM-ST01, CM-ST04, CM-DM01, CM-DM02 on PGlite) and on the fake store: the two traces must be the same, answer for answer.
// The DM files are private (docs/community/sql, never in git): the suite reads them from the main checkout when they are there and skips otherwise
// (CM_DM02_SQL_DIR points at another folder). A run from 23:50 to 00:30 UTC puts the clock after the window for the files that carry the time guard.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { beforeAll, describe, expect, it, vi } from 'vitest';

import { ANY_RPC_PARAMS } from '../contract.types';
import { DM_CASES, DM_UUID, fakeDmDriver, runDmCase } from '../dm-cases';

import { apply, freshDb, inGuardWindow, one, readSql } from './harness';

import type { AnyRpcName, Uuid } from '../contract.types';
import type { DmBand, DmDriver, DmWho } from '../dm-cases';
import type { PGlite } from '@electric-sql/pglite';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 300_000 });

const HERE = path.dirname(fileURLToPath(import.meta.url));
function findDir(): string | null {
  const cands = [process.env.CM_DM02_SQL_DIR ?? ''];
  for (let d = HERE, i = 0; i < 12; i++, d = path.dirname(d)) cands.push(path.join(d, 'docs/community/sql'));
  return cands.find((c) => c && existsSync(path.join(c, 'CM-DM02-same-answer.sql')) && existsSync(path.join(c, 'CM-DM01.sql'))) ?? null;
}
const DIR = findDir();
const read = (f: string): string => (DIR && existsSync(path.join(DIR, f)) ? readFileSync(path.join(DIR, f), 'utf8') : '');

async function run(db: PGlite, sql: string): Promise<void> {
  if (vi.isFakeTimers() || !inGuardWindow(new Date())) { await db.exec(sql); return; }
  const at = new Date(); at.setUTCHours(0, 31, 0, 0);
  if (at.getTime() <= Date.now()) at.setUTCDate(at.getUTCDate() + 1);
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(at);
  try { await db.exec(sql); } finally { vi.useRealTimers(); }
}

/** The production objects CM-ST01 and CM-DM01 read and the repo has no file for (the same stand-ins as dm02.test.ts). */
const STAND_IN = `
create table public.cards_friend_codes (code text primary key, user_id uuid not null references auth.users(id) on delete cascade, created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours', used_at timestamptz, used_by uuid);
create table public.cards_friends (user_id uuid not null references auth.users(id) on delete cascade, friend_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(), primary key (user_id, friend_id), check (user_id <> friend_id));
alter table public.cards_friends enable row level security;
alter table public.quizzes add column quiz_type text;
create table public.battles (id uuid primary key default gen_random_uuid(), challenger_hash text);
create table public.battle_results (battle_id uuid, user_id uuid, player_hash text, created_at timestamptz not null default now());
create table public.bt_runs (player_id uuid, completed boolean not null default false, rounds int not null default 0, created_at timestamptz not null default now());
create table public.dle_plays (id uuid primary key default gen_random_uuid(), user_id uuid, game_id text, play_date date, status text);
`;
const PROD = { run: '6f3228ecfef0fbd97a8c9444494d5d82', purge: '476523d31dd35babb915b880dead29e9', admin: 'b166900ee8a1172bc9269135e9d83873' };
const PASSPORT_STAND_IN = `
create function public.passport_run_deletion(p_user uuid, p_dry_run boolean) returns jsonb language plpgsql as $$ begin return public.admin_delete_account(p_user, false, p_dry_run); end $$;
create function public.passport_world_purge(p_user uuid, p_site text, p_keep boolean, p_dry boolean) returns jsonb language plpgsql as $$ begin return '{}'::jsonb; end $$;
create function public.admin_delete_account(p_user uuid, p_keep_quizzes boolean, p_dry_run boolean) returns jsonb language plpgsql as $$
begin if not p_dry_run then delete from auth.users where id = p_user; end if; return '{}'::jsonb; end $$;
`;
async function chain(): Promise<PGlite> {
  const d = await freshDb(['C01-core.sql', 'C02-chat.sql', 'C03-posts.sql', 'C04-safety.sql', 'C05-growth.sql', 'C06-notifications.sql', 'C06v-validate.sql']);
  await d.exec(PASSPORT_STAND_IN);
  const md5 = async (sig: string): Promise<string> => one<string>(d, `select md5(pg_get_functiondef('${sig}'::regprocedure))`);
  await d.exec(readSql('C07-deletion.sql').replaceAll(PROD.run, await md5('public.passport_run_deletion(uuid,boolean)'))
    .replaceAll(PROD.purge, await md5('public.passport_world_purge(uuid,text,boolean,boolean)')).replaceAll(PROD.admin, await md5('public.admin_delete_account(uuid,boolean,boolean)')));
  await apply(d, ['AM01-automod.sql', 'AM01v-validate.sql']);
  await d.exec(STAND_IN);
  await run(d, read('CM-ST01.sql'));
  if (read('CM-ST04.sql')) await run(d, read('CM-ST04.sql'));
  await run(d, read('CM-DM01.sql'));
  await run(d, read('CM-DM02-same-answer.sql'));
  return d;
}

/** Empties the community tables and the cast between two cases, but the tables the files seed (the sticker catalogue, the rules): KEEP. */
const RESET = (keep: readonly string[]): string => `
do $r$ declare t text; begin
  perform set_config('cm.purge', 'on', true);
  for t in select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and (c.relname like 'cm\\_%' or c.relname like 'cards\\_friend%')
             and c.relname <> all (array[${keep.map((k) => `'${k}'`).join(',') || "''"}]::text[]) loop
    execute format('truncate table public.%I restart identity cascade', t);
  end loop;
  delete from public.profiles where true;
  delete from auth.users where true;
end $r$;
reset role;
`;

function sqlDriver(db: PGlite): DmDriver {
  const ids = new Map<string, Uuid>();
  let n = 0;
  return {
    async user(handle: string, band: DmBand) {
      const id = DM_UUID(++n);
      ids.set(handle, id);
      await db.query('insert into auth.users (id) values ($1)', [id]);
      await db.query(`insert into public.profiles (id, username, display_name, created_at) values ($1, $2, $2, now() - interval '400 days')`, [id, handle]);
      await db.query(`insert into public.cm_profiles (user_id, age_band, rules_version, rules_accepted_at, onboarded_at) values ($1, $2, 1, now(), now() - interval '100 days')`, [id, band]);
      return id;
    },
    async linkFriends(a: Uuid, b: Uuid) { await db.query('insert into public.cards_friends (user_id, friend_id) values ($1, $2), ($2, $1)', [a, b]); },
    async call(who: DmWho, name: AnyRpcName, args: Record<string, unknown>) {
      const known = new Set<string>(ANY_RPC_PARAMS[name]);
      const keys = Object.keys(args).filter((k) => args[k] !== undefined && known.has(k));
      const params = keys.map((k) => { const v = args[k]; return v !== null && typeof v === 'object' ? JSON.stringify(v) : v; });
      const sql = `select public.${name}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as r`;
      try {
        if (who === 'service') await db.exec('set role service_role');
        else { await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [ids.get(who)]); await db.exec('set role authenticated'); }
        return (await db.query<{ r: unknown }>(sql, params)).rows[0]?.r ?? null;
      } catch (e) {
        const x = e as { message?: string; detail?: string };
        const m = /^cm:([a-z0-9_]+)$/.exec(x.message ?? '');
        if (!m) throw e;
        let detail: Record<string, unknown> = {};
        try { if (x.detail) detail = JSON.parse(x.detail) as Record<string, unknown>; } catch { /* no detail */ }
        return { error: m[1], ...detail };
      } finally {
        await db.exec('reset role');
        await db.query(`select set_config('request.jwt.claim.sub', '', false)`);
      }
    },
  };
}

describe.skipIf(!DIR)('SQL and fake: the direct message cases give one trace', () => {
  let db: PGlite;
  let keep: string[] = [];
  beforeAll(async () => {
    db = await chain();
    const tables = (await db.query<{ t: string }>(`select c.relname as t from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname like 'cm\\_%'`)).rows.map((r) => r.t);
    for (const t of tables) if ((await db.query(`select 1 from public.${t} limit 1`)).rows.length > 0) keep.push(t);
  });
  for (const k of DM_CASES) {
    it(`${k.id}: ${k.title}`, async () => {
      await db.exec(RESET(keep));
      const sql = await runDmCase(sqlDriver(db), k);
      const fake = await runDmCase(fakeDmDriver(), k);
      expect(fake.trace).toEqual(sql.trace);
    });
  }
});
