// CM-PC01: cm_profile_card on PGlite (C01 only). The SQL file is private (docs/community/sql, never in git): the suite reads it from the main checkout when it is there and skips otherwise.
// Set CM_PC01_SQL_DIR to point at the folder. A run from 23:50 to 00:30 UTC puts the clock after the window for the file, like the other private files.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { beforeAll, describe, expect, it, vi } from 'vitest';

import { freshDb, inGuardWindow } from './harness';

import type { PGlite } from '@electric-sql/pglite';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const HERE = path.dirname(fileURLToPath(import.meta.url));
function findDir(): string | null {
  const cands = [process.env.CM_PC01_SQL_DIR ?? ''];
  for (let d = HERE, i = 0; i < 12; i++, d = path.dirname(d)) cands.push(path.join(d, 'docs/community/sql'));
  return cands.find((c) => c && existsSync(path.join(c, 'CM-PC01-card.sql')) && existsSync(path.join(c, 'CM-PC01-card.rollback.sql'))) ?? null;
}
const DIR = findDir();
const FILE = DIR ? readFileSync(path.join(DIR, 'CM-PC01-card.sql'), 'utf8') : '';
const ROLLBACK = DIR ? readFileSync(path.join(DIR, 'CM-PC01-card.rollback.sql'), 'utf8') : '';

async function run(db: PGlite, sql: string): Promise<void> {
  if (vi.isFakeTimers() || !inGuardWindow(new Date())) { await db.exec(sql); return; }
  const at = new Date(); at.setUTCHours(0, 31, 0, 0);
  if (at.getTime() <= Date.now()) at.setUTCDate(at.getUTCDate() + 1);
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(at);
  try { await db.exec(sql); } finally { vi.useRealTimers(); }
}
async function failure(db: PGlite, sql: string): Promise<string | null> { try { await run(db, sql); return null; } catch (e) { return (e as Error).message; } }

const BANDS = ['u13', '13_14', '15_17', '18p'] as const;
const uid = (i: number): string => `30000000-0000-4000-8000-${String(i).padStart(12, '0')}`;

describe.skipIf(!DIR)('CM-PC01 cm_profile_card', () => {
  let db: PGlite;
  const q = async <T = unknown>(sql: string, p: unknown[] = []): Promise<T[]> => (await db.query<T>(sql, p)).rows;
  const card = async (i: number, space: number | null = null): Promise<string> => JSON.stringify((await q<{ r: unknown }>('select public.cm_profile_card($1, $2) as r', [uid(i), space]))[0]!.r);
  const proc = async (): Promise<string> => (await q<{ s: string }>(`select prosrc as s from pg_proc where pronamespace = 'public'::regnamespace and proname = 'cm_profile_card'`))[0]!.s;

  beforeAll(async () => {
    db = await freshDb(['C01-core.sql']);
    // Same account in every respect (bio, bias, display name pattern), only the age band changes.
    for (const [k, band] of BANDS.entries()) {
      const i = k + 1;
      await q('insert into auth.users (id) values ($1)', [uid(i)]);
      await q(`insert into public.profiles (id, username, display_name, bio, bias) values ($1, $2, 'Same Name', 'I stan too many groups.', 'Bias X')`, [uid(i), `same_${i}`]);
      await q(`insert into public.cm_profiles (user_id, age_band) values ($1, $2)`, [uid(i), band]);
    }
  });

  it('before the file: the bio is returned for 18p only (the leak this file closes)', async () => {
    expect(JSON.parse(await card(4)).bio).toBe('I stan too many groups.');
    expect(JSON.parse(await card(3)).bio).toBeNull();
  });

  it('applies, then the card has the same keys, a null bio and an identical shape for every band', async () => {
    expect(await failure(db, FILE)).toBeNull();
    const parsed = await Promise.all([1, 2, 3, 4].map(async (i) => JSON.parse(await card(i)) as Record<string, unknown>));
    for (const c of parsed) {
      expect(Object.keys(c).sort()).toEqual(['author', 'badges', 'bias', 'bio', 'level', 'since']);
      expect(c.bio).toBeNull();
      expect(c.bias).toBe('Bias X');
    }
    // byte-identical once the only per-account values (id, handle) are masked
    const mask = (i: number, s: string): string => s.replaceAll(uid(i), 'ID').replaceAll(`same_${i}`, 'HANDLE');
    const texts = await Promise.all([1, 2, 3, 4].map(async (i) => mask(i, await card(i))));
    expect(new Set(texts).size).toBe(1);
  });

  it('a banned account, an unknown account and a Team account are no card, whatever the band', async () => {
    await q(`update public.profiles set banned_at = now() where id = $1`, [uid(4)]);
    expect(await card(4)).toBe('null');
    await q(`update public.profiles set banned_at = null where id = $1`, [uid(4)]);
    expect(await card(99)).toBe('null');
    await q(`insert into public.editorial_accounts (user_id, display_name, beat) values ($1, 'T', 'T')`, [uid(2)]);
    expect(await card(2)).toBe('null');
    await q('delete from public.editorial_accounts where user_id = $1', [uid(2)]);
  });

  it('the new text does not read the age band or the bio, and the grants are the ones of C01', async () => {
    const s = await proc();
    expect(s).toContain('PC01');
    expect(s).not.toMatch(/age_band|v_adult|v_p\.bio|cm_profiles/);
    const g = (await q<{ a: boolean; b: boolean; c: boolean }>(`select has_function_privilege('anon', 'public.cm_profile_card(uuid,bigint)', 'execute') a, has_function_privilege('authenticated', 'public.cm_profile_card(uuid,bigint)', 'execute') b, has_function_privilege('service_role', 'public.cm_profile_card(uuid,bigint)', 'execute') c`))[0]!;
    expect(g).toEqual({ a: true, b: true, c: true });
  });

  it('a second run changes nothing', async () => {
    const before = await proc();
    expect(await failure(db, FILE)).toBeNull();
    expect(await proc()).toBe(before);
  });

  it('the rollback puts back the C01 text, applies again after', async () => {
    expect(await failure(db, ROLLBACK)).toBeNull();
    expect(await proc()).toContain('v_adult');
    expect(JSON.parse(await card(4)).bio).toBe('I stan too many groups.');
    expect(await failure(db, ROLLBACK)).toBeNull();
    expect(await failure(db, FILE)).toBeNull();
    expect(JSON.parse(await card(4)).bio).toBeNull();
  });

  it('refuses to run inside the daily job window', async () => {
    const at = new Date(); at.setUTCHours(23, 55, 0, 0);
    vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(at);
    try {
      expect(await failure(db, FILE)).toMatch(/refused between 23:50 and 00:30 UTC/);
      expect(await failure(db, ROLLBACK)).toMatch(/refused between 23:50 and 00:30 UTC/);
    } finally { vi.useRealTimers(); }
  });
});
