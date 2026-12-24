// CM-ST04: the sticker sync limit and its two indexes, on PGlite (C01 to C04 from the repository, stand-ins for the CM-ST01 function and the two game tables).
// The SQL files are private (docs/community/sql, never in git): the suite reads them from the main checkout when they are there and skips otherwise.
// Set CM_ST04_SQL_DIR to point at the folder. The clock is faked (Date only) so the minute windows and the 23:50 to 00:30 UTC guard are exact.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { freshDb } from './harness';

import type { PGlite } from '@electric-sql/pglite';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const HERE = path.dirname(fileURLToPath(import.meta.url));
function findDir(): string | null {
  const cands = [process.env.CM_ST04_SQL_DIR ?? ''];
  for (let d = HERE, i = 0; i < 12; i++, d = path.dirname(d)) cands.push(path.join(d, 'docs/community/sql'));
  return cands.find((c) => c && existsSync(path.join(c, 'CM-ST04.sql')) && existsSync(path.join(c, 'CM-ST04.rollback.sql'))) ?? null;
}
const DIR = findDir();
const FILE = DIR ? readFileSync(path.join(DIR, 'CM-ST04.sql'), 'utf8') : '';
const ROLLBACK = DIR ? readFileSync(path.join(DIR, 'CM-ST04.rollback.sql'), 'utf8') : '';

// What CM-ST01 and the games leave in production, as far as ST04 looks: the function, the two tables with no index on user_id.
const STAND_IN = `
create table public.battle_results (id bigint generated always as identity primary key, battle_id bigint, user_id uuid, created_at timestamptz not null default now());
create table public.dle_plays (id bigint generated always as identity primary key, user_id uuid, status text, play_date date);
create function public.cm_sticker_sync(p_actor uuid) returns jsonb language sql as $$ select '{}'::jsonb $$;
`;
const at = (iso: string): void => { vi.setSystemTime(new Date(iso)); };
const NOON = '2026-12-24T12:00:00Z';
const USER = '40000000-0000-4000-8000-000000000001';
const OTHER = '40000000-0000-4000-8000-000000000002';

describe.skipIf(!DIR)('CM-ST04 sticker sync rate limit and indexes', () => {
  let db: PGlite;
  const q = async <T = unknown>(sql: string, p: unknown[] = []): Promise<T[]> => (await db.query<T>(sql, p)).rows;
  const failure = async (sql: string): Promise<string | null> => { try { await db.exec(sql); return null; } catch (e) { return (e as Error).message; } };
  const take = async (who: string, bucket = 'sticker_sync', win = 60, max = 6): Promise<number> =>
    (await q<{ r: { retry_after: number } }>('select public.cm_rate_take($1, $2, $3, $4) as r', [who, bucket, win, max]))[0]!.r.retry_after;
  const probe = async (): Promise<string> => (await q<{ x: string }>(`
    select md5(pg_get_functiondef('public.cm_rate_take(uuid,text,integer,integer)'::regprocedure)) || '|' || (select pg_get_constraintdef(oid) from pg_constraint where conname = 'cm_rate_buckets_bucket_check')
      || '|' || (select count(*) from pg_indexes where schemaname = 'public' and indexname in ('cm_st04_battle_results_user_idx', 'cm_st04_dle_plays_user_idx')) as x`))[0]!.x;

  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] }); at(NOON);
    db = await freshDb(['C01-core.sql', 'C02-chat.sql', 'C03-posts.sql', 'C04-safety.sql']);
    await db.exec(STAND_IN);
    for (const [u, n] of [[USER, 'st4a'], [OTHER, 'st4b']] as const) {
      await db.query('insert into auth.users (id) values ($1)', [u]);
      await db.query('insert into public.profiles (id, username) values ($1, $2)', [u, n]);
      for (const s of ['kpop', 'anime', 'hub']) await db.query('insert into public.world_memberships (user_id, site_id) values ($1, $2)', [u, s]);
    }
  });
  afterAll(() => { vi.useRealTimers(); });

  it('before ST04 the bucket does not exist: cm_rate_take refuses it, the constraint refuses a row', async () => {
    await expect(take(USER)).rejects.toThrow(/body_invalid/);
    expect(await failure(`insert into public.cm_rate_buckets (user_id, bucket, window_start, hits) values ('${USER}', 'sticker_sync', now(), 1)`)).toMatch(/cm_rate_buckets_bucket_check/);
  });

  it('applies, applies again without a change, rolls back to the exact C04 state, applies again', async () => {
    const c04 = await probe();
    expect(await failure(FILE)).toBeNull();
    const applied = await probe();
    expect(applied).not.toBe(c04);
    expect(applied.endsWith('|2')).toBe(true);
    expect(await failure(FILE)).toBeNull();
    expect(await probe()).toBe(applied);
    expect(await failure(ROLLBACK)).toBeNull();
    expect(await probe()).toBe(c04);
    expect(await failure(ROLLBACK)).toBeNull();
    expect(await probe()).toBe(c04);
    expect(await failure(FILE)).toBeNull();
    expect(await probe()).toBe(applied);
  });

  it('refuses to run between 23:50 and 00:30 UTC, file and rollback, and runs just outside', async () => {
    for (const t of ['2026-12-24T23:50:00Z', '2026-12-24T23:59:59Z', '2026-12-25T00:00:00Z', '2026-12-25T00:29:59Z']) {
      at(t);
      expect(await failure(FILE), t).toMatch(/refused between 23:50 and 00:30/);
      expect(await failure(ROLLBACK), t).toMatch(/refused between 23:50 and 00:30/);
    }
    at('2026-12-25T00:30:00Z'); expect(await failure(FILE)).toBeNull();
    at('2026-12-24T23:49:59Z'); expect(await failure(FILE)).toBeNull();
    at(NOON);
  });

  it('refuses when a need is missing', async () => {
    const d = await freshDb(['C01-core.sql', 'C02-chat.sql', 'C03-posts.sql', 'C04-safety.sql']);
    await expect(d.exec(FILE)).rejects.toThrow(/CM-ST01 is not applied/);
    await d.exec('create function public.cm_sticker_sync(p_actor uuid) returns jsonb language sql as $$ select 1::text::jsonb $$;');
    await expect(d.exec(FILE)).rejects.toThrow(/battle_results or dle_plays is missing/);
    const e = await freshDb(['C01-core.sql']);
    await expect(e.exec(FILE)).rejects.toThrow(/C04 is not applied/);
  });

  it('6 calls pass, the 7th within the minute is refused with retry_after, the next minute passes', async () => {
    at('2026-12-24T12:10:20Z');
    for (let i = 1; i <= 6; i++) expect(await take(USER), `call ${i}`).toBe(0);
    const retry = await take(USER);
    expect(retry).toBeGreaterThanOrEqual(1);
    expect(retry).toBeLessThanOrEqual(60);
    expect(retry).toBe(40);   // the window 12:10:00 to 12:11:00 closes in 40 seconds
    expect(await take(USER)).toBeGreaterThan(0);
    at('2026-12-24T12:11:05Z');
    expect(await take(USER)).toBe(0);
  });

  it('the limit is per member and per bucket: another member and the other buckets are not slowed', async () => {
    at('2026-12-24T12:20:10Z');
    for (let i = 0; i < 8; i++) await take(USER);
    expect(await take(USER)).toBeGreaterThan(0);
    expect(await take(OTHER)).toBe(0);
    expect(await take(USER, 'export', 3600, 3)).toBe(0);
    expect(await take(USER, 'gif_trending', 60, 20)).toBe(0);
    await expect(take(USER, 'nope')).rejects.toThrow(/body_invalid/);
  });

  it('cm_rate_take keeps its grants: service_role only', async () => {
    const r = (await q<Record<string, boolean>>(`select has_function_privilege('anon','public.cm_rate_take(uuid,text,integer,integer)','execute') a, has_function_privilege('authenticated','public.cm_rate_take(uuid,text,integer,integer)','execute') b, has_function_privilege('service_role','public.cm_rate_take(uuid,text,integer,integer)','execute') c`))[0]!;
    expect([r.a, r.b, r.c]).toEqual([false, false, true]);
  });

  it('creates the two indexes on user_id, and the rollback removes them, the sticker_sync counters and nothing else', async () => {
    const idx = async (): Promise<string[]> => (await q<{ indexdef: string }>(`select indexdef from pg_indexes where schemaname = 'public' and indexname like 'cm_st04%' order by 1`)).map((x) => x.indexdef);
    expect(await idx()).toEqual(['CREATE INDEX cm_st04_battle_results_user_idx ON public.battle_results USING btree (user_id)', 'CREATE INDEX cm_st04_dle_plays_user_idx ON public.dle_plays USING btree (user_id)']);
    const other = (await q<{ n: number }>(`select count(*)::int n from public.cm_rate_buckets where bucket <> 'sticker_sync'`))[0]!.n;
    expect((await q<{ n: number }>(`select count(*)::int n from public.cm_rate_buckets where bucket = 'sticker_sync'`))[0]!.n).toBeGreaterThan(0);
    expect(await failure(ROLLBACK)).toBeNull();
    expect(await idx()).toEqual([]);
    expect((await q<{ n: number }>(`select count(*)::int n from public.cm_rate_buckets where bucket = 'sticker_sync'`))[0]!.n).toBe(0);
    expect((await q<{ n: number }>(`select count(*)::int n from public.cm_rate_buckets where bucket <> 'sticker_sync'`))[0]!.n).toBe(other);
    await expect(take(USER)).rejects.toThrow(/body_invalid/);
    expect(await take(USER, 'export', 3600, 3)).toBe(0);
  });

  it('uses the index: the per-user game counts do not scan the tables', async () => {
    expect(await failure(FILE)).toBeNull();
    await db.exec(`insert into public.battle_results (battle_id, user_id) select g, ('40000000-0000-4000-8000-' || lpad((g % 2000)::text, 12, '0'))::uuid from generate_series(1, 20000) g;
                   insert into public.dle_plays (user_id, status, play_date) select ('40000000-0000-4000-8000-' || lpad((g % 2000)::text, 12, '0'))::uuid, 'won', current_date from generate_series(1, 20000) g; analyze;`);
    for (const [t, idx] of [['battle_results', 'cm_st04_battle_results_user_idx'], ['dle_plays', 'cm_st04_dle_plays_user_idx']] as const) {
      const plan = (await q<Record<string, string>>(`explain (costs off) select count(*) from public.${t} where user_id = '${USER}'`)).map((r) => r['QUERY PLAN']).join('\n');
      expect(plan, t).toContain(idx);
    }
  });
});
