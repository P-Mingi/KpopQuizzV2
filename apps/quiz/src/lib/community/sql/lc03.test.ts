// CM-9a: LC03-open-gate.sql, the owner opens a space with 0 volunteers. PGlite, on top of C01 to C06. The SQL files are private (docs/community/sql of the main checkout, never in git):
// the suite reads them from there when they exist and is skipped otherwise. Set CM_9_SQL_DIR to point at the folder. A run from 23:50 to 00:30 UTC uses a faked Date for the files.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { beforeAll, describe, expect, it, vi } from 'vitest';

import { CAST } from '../contract-cases';
import { RULES_VERSION } from '../types';

import { SqlDriver } from './driver';
import { freshDb, inGuardWindow } from './harness';
import { evalVerify, verifyLines } from './verify-lines';

import type { PGlite } from '@electric-sql/pglite';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const HERE = path.dirname(fileURLToPath(import.meta.url));
function findDir(): string | null {
  const cands = [process.env.CM_9_SQL_DIR ?? ''];
  for (let d = HERE, i = 0; i < 12; i++, d = path.dirname(d)) cands.push(path.join(d, 'docs/community/sql'));
  return cands.find((c) => c && existsSync(path.join(c, 'LC03-open-gate.sql')) && existsSync(path.join(c, 'LC03-open-gate.rollback.sql'))) ?? null;
}
const DIR = findDir();
const FILE = DIR ? readFileSync(path.join(DIR, 'LC03-open-gate.sql'), 'utf8') : '';
const ROLLBACK = DIR ? readFileSync(path.join(DIR, 'LC03-open-gate.rollback.sql'), 'utf8') : '';
const CHAIN = ['C01-core.sql', 'C02-chat.sql', 'C03-posts.sql', 'C04-safety.sql', 'C05-growth.sql', 'C06-notifications.sql'];
const SIG = 'public.cm_space_set_status(uuid,bigint,text,text)';
const constant = (text: string, name: string): string => new RegExp(`${name} constant text := '([0-9a-f]{32})'`).exec(text)?.[1] ?? '';
const OLD = constant(FILE, 'c_old');
const NEW = constant(FILE, 'c_new');

async function run(db: PGlite, sql: string): Promise<void> {
  if (vi.isFakeTimers() || !inGuardWindow(new Date())) { await db.exec(sql); return; }
  const at = new Date(); at.setUTCHours(0, 31, 0, 0);
  if (at.getTime() <= Date.now()) at.setUTCDate(at.getUTCDate() + 1);
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(at);
  try { await db.exec(sql); } finally { vi.useRealTimers(); }
}
async function failure(db: PGlite, sql: string): Promise<string | null> { try { await run(db, sql); return null; } catch (e) { return (e as Error).message; } }

describe.skipIf(!DIR)('LC03 open gate', () => {
  let db: PGlite;
  let drv: SqlDriver;
  let oldBody = '';
  let oldAcl = '';
  const U = (k: string): string => drv.world.user[k]!;
  const q = async <T = unknown>(sql: string, p: unknown[] = []): Promise<T[]> => (await db.query<T>(sql, p)).rows;
  const md5 = async (): Promise<string> => (await q<{ m: string }>(`select md5(prosrc) m from pg_proc where oid = '${SIG}'::regprocedure`))[0]!.m;
  const prosrc = async (): Promise<string> => (await q<{ s: string }>(`select prosrc s from pg_proc where oid = '${SIG}'::regprocedure`))[0]!.s;
  const acl = async (): Promise<string> => (await q<{ a: string }>(`select coalesce(proacl::text, '') a from pg_proc where oid = '${SIG}'::regprocedure`))[0]!.a;
  const hasMin = async (): Promise<boolean> => (await q<{ x: boolean }>(`select to_regprocedure('public.cm_space_owner_min()') is not null x`))[0]!.x;
  /** Calls the real function as the service role would; returns the status or the error code and its detail. */
  async function setStatus(who: string, space: number, status: string, access: string | null = null): Promise<{ ok: string } | { err: string; detail: unknown }> {
    try {
      await db.exec('set role service_role');
      const r = await db.query<{ r: { space: { status: string } } }>('select public.cm_space_set_status($1, $2, $3, $4) as r', [U(who), space, status, access]);
      return { ok: r.rows[0]!.r.space.status };
    } catch (e) {
      const x = e as Error & { detail?: string };
      let detail: unknown = null;
      try { detail = x.detail ? JSON.parse(x.detail) : null; } catch { detail = x.detail; }
      return { err: x.message, detail };
    } finally { await db.exec('reset role'); }
  }
  async function mkSpace(kind: 'lounge' | 'fandom', site: string, slug: string, group: number | null): Promise<number> {
    if (kind === 'fandom' && group === null) group = await drv.addGroup({ slug, name: slug, site_id: site as 'kpop' });
    const r = (await drv.call('service', 'cm_space_create', { p_actor: U('mingi'), p_site: site, p_kind: kind, p_group_id: group, p_slug: slug, p_name: slug, p_access: 'invite' })) as { space: { id: number } };
    return r.space.id;
  }
  const status = async (id: number): Promise<string> => (await q<{ s: string }>('select status s from public.cm_spaces where id = $1', [id]))[0]!.s;
  const withTwoStep = async (who: string, space: number, role: string, on = true): Promise<void> => {
    await drv.setTwoStep(who, on);
    await drv.call('service', 'cm_grant_role', { p_actor: U('mingi'), p_space: space, p_target: U(who), p_role: role });
  };

  beforeAll(async () => {
    db = await freshDb(CHAIN);
    drv = await SqlDriver.create(db);
    for (const k of ['mingi', 'hanbyul', 'noor', 'dawoon', 'lucie']) await drv.call('service', 'cm_onboard', { p_actor: U(k), p_birth_ym: CAST[k]!.born, p_rules_version: RULES_VERSION });
    await q(`insert into public.cm_staff (user_id, role, granted_at) values ($1, 'global_admin', now())`, [U('noor')]);
    oldBody = await prosrc();
    oldAcl = await acl();
  });

  it('the file carries the md5 of the C01 body and of its own', async () => {
    expect(OLD).toMatch(/^[0-9a-f]{32}$/);
    expect(NEW).toMatch(/^[0-9a-f]{32}$/);
    expect(await md5()).toBe(OLD);
    expect(constant(ROLLBACK, 'c_old')).toBe(OLD);
    expect(constant(ROLLBACK, 'c_new')).toBe(NEW);
  });

  it('before the file: the owner needs 1 volunteer for a lounge and 2 for a fandom space, a global admin and a fan are refused', async () => {
    const lounge = await mkSpace('lounge', 'kpop', 'lounge', drv.world.group['general-kpop']!);
    const stay = await mkSpace('fandom', 'kpop', 'stray-kids', drv.world.group['stray-kids']!);
    expect(await setStatus('mingi', lounge, 'open', 'open')).toMatchObject({ err: 'cm:unlock_incomplete', detail: { missing: ['moderators:0/1'] } });
    expect(await setStatus('mingi', stay, 'open', 'open')).toMatchObject({ err: 'cm:unlock_incomplete', detail: { missing: ['moderators:0/2'] } });
    expect(await setStatus('noor', stay, 'open')).toMatchObject({ err: 'cm:forbidden', detail: { reason: 'owner_only' } });
    expect(await setStatus('hanbyul', stay, 'open')).toMatchObject({ err: 'cm:forbidden', detail: { reason: 'owner_only' } });
    expect(await status(stay)).toBe('planned');
  });

  it('refuses to run between 23:50 and 00:30 UTC, file and rollback, and changes nothing', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-12-24T23:55:00Z'));
      expect(await failure(db, FILE)).toMatch(/refused between 23:50 and 00:30/);
      expect(await failure(db, ROLLBACK)).toMatch(/refused between 23:50 and 00:30/);
      vi.setSystemTime(new Date('2026-12-25T00:10:00Z'));
      expect(await failure(db, FILE)).toMatch(/refused/);
      vi.setSystemTime(new Date('2026-12-25T00:29:59Z'));
      expect(await failure(db, FILE)).toMatch(/refused/);
    } finally { vi.useRealTimers(); }
    expect(await md5()).toBe(OLD);
    expect(await hasMin()).toBe(false);
  });

  it('refuses, and changes nothing, when the live body is neither the C01 text nor its own', async () => {
    await db.exec(`create or replace function public.cm_space_set_status(p_actor uuid, p_space bigint, p_status text, p_access text default null) returns jsonb language plpgsql security definer set search_path = public as $$ begin return '{}'::jsonb; end $$;`);
    const tampered = await md5();
    expect(await failure(db, FILE)).toMatch(/is not the C01 text/);
    expect(await failure(db, ROLLBACK)).toMatch(/neither the C01 text nor the LC03 text/);
    expect(await md5()).toBe(tampered);
    expect(await hasMin()).toBe(false);
    // Put the C01 body back exactly (the rollback tests below prove the same text again).
    await db.exec(`create or replace function public.cm_space_set_status(p_actor uuid, p_space bigint, p_status text, p_access text default null) returns jsonb language plpgsql security definer set search_path = public as $$${oldBody}$$;`);
    expect(await md5()).toBe(OLD);
    expect(await acl()).toBe(oldAcl);
  });

  it('applies: the body is the expected text, only 3 lines are added, grants are unchanged', async () => {
    expect(await failure(db, FILE)).toBeNull();
    expect(await md5()).toBe(NEW);
    const added = (await prosrc()).split('\n').filter((l) => !oldBody.split('\n').includes(l));
    expect(added.length).toBe(3);
    expect([added[0]!.includes("LC03:"), added[2]!.includes("cm_space_owner_min()")]).toEqual([true, true]);
    // Everything but the 3 added lines is the C01 text, in the same order.
    const kept = (await prosrc()).split('\n').filter((l) => !added.includes(l)).join('\n');
    expect(kept).toBe(oldBody);
    expect(await acl()).toBe(oldAcl);
    expect(await hasMin()).toBe(true);
  });

  it('the Verify lines of the header', async () => {
    const lines = verifyLines(FILE);
    expect(lines.length).toBe(4);
    for (const l of lines) expect([l.sql, await evalVerify(db, l)]).toEqual([l.sql, l.expect]);
    const rb = verifyLines(ROLLBACK);
    expect(rb.length).toBe(3);
  });

  it('a second run changes nothing', async () => {
    const before = [await md5(), await acl(), (await q<{ x: string }>(`select md5(prosrc) x from pg_proc where proname = 'cm_space_owner_min'`))[0]!.x];
    expect(await failure(db, FILE)).toBeNull();
    expect([await md5(), await acl(), (await q<{ x: string }>(`select md5(prosrc) x from pg_proc where proname = 'cm_space_owner_min'`))[0]!.x]).toEqual(before);
  });

  it('grants: anon and authenticated cannot call either function, service_role can call set_status and nobody else the setting', async () => {
    for (const role of ['anon', 'authenticated']) {
      await db.exec(`set role ${role}`);
      try {
        await expect(db.query(`select public.cm_space_set_status($1, 1, 'open', null)`, [U('mingi')])).rejects.toThrow(/permission denied/);
        await expect(db.query('select public.cm_space_owner_min()')).rejects.toThrow(/permission denied/);
      } finally { await db.exec('reset role'); }
    }
    await db.exec('set role service_role');
    try { await expect(db.query('select public.cm_space_owner_min()')).rejects.toThrow(/permission denied/); } finally { await db.exec('reset role'); }
  });

  it('the owner opens a fandom space and a lounge with 0 volunteers; the audit row, the access and opened_at are written', async () => {
    const stay = (await q<{ id: number }>(`select id from public.cm_spaces where slug = 'stray-kids'`))[0]!.id;
    const lounge = (await q<{ id: number }>(`select id from public.cm_spaces where slug = 'lounge'`))[0]!.id;
    expect(await setStatus('mingi', stay, 'open', 'invite')).toEqual({ ok: 'open' });
    expect(await setStatus('mingi', lounge, 'open', 'open')).toEqual({ ok: 'open' });
    expect((await q<{ access: string; opened: boolean }>('select access, opened_at is not null opened from public.cm_spaces where id = $1', [stay]))[0]).toEqual({ access: 'invite', opened: true });
    expect((await q<{ n: number }>(`select count(*)::int n from public.cm_mod_actions where action = 'space_open' and space_id = any($1)`, [[stay, lounge]]))[0]!.n).toBe(2);
    expect((await q<{ n: number }>(`select count(*)::int n from public.cm_members where space_id = $1 and role <> 'member'`, [stay]))[0]!.n).toBe(0);
  });

  it('a hub space opens with 0 volunteers too (the old rule asked for 2)', async () => {
    const hub = await mkSpace('lounge', 'hub', 'lounge', null);
    expect(await setStatus('mingi', hub, 'open', 'open')).toEqual({ ok: 'open' });
  });

  it('the other controls are unchanged: global admin and fan refused, unknown space, illegal moves, same status', async () => {
    const stay = (await q<{ id: number }>(`select id from public.cm_spaces where slug = 'stray-kids'`))[0]!.id;
    const bts = await mkSpace('fandom', 'kpop', 'bts', drv.world.group['bts']!);
    expect(await setStatus('noor', bts, 'open')).toMatchObject({ err: 'cm:forbidden', detail: { reason: 'owner_only' } });
    expect(await setStatus('hanbyul', bts, 'open')).toMatchObject({ err: 'cm:forbidden', detail: { reason: 'owner_only' } });
    expect(await setStatus('mingi', 987654, 'open')).toMatchObject({ err: 'cm:space_not_found' });
    expect(await setStatus('mingi', bts, 'resting')).toMatchObject({ err: 'cm:action_invalid' });
    expect(await setStatus('mingi', bts, 'planned')).toEqual({ ok: 'planned' }); // the same status is a no-op that only moves the access, as in C01
    expect(await setStatus('mingi', stay, 'planned')).toMatchObject({ err: 'cm:action_invalid' });
    expect(await status(bts)).toBe('planned');
    expect(await setStatus('mingi', stay, 'open', 'open')).toEqual({ ok: 'open' }); // same status: allowed, only the access moves
    expect((await q<{ a: string }>('select access a from public.cm_spaces where id = $1', [stay]))[0]!.a).toBe('open');
  });

  it('transitions: open to resting to open to closed; a closed space cannot reopen; a planned space can be closed', async () => {
    const stay = (await q<{ id: number }>(`select id from public.cm_spaces where slug = 'stray-kids'`))[0]!.id;
    expect(await setStatus('mingi', stay, 'resting')).toEqual({ ok: 'resting' });
    expect(await setStatus('mingi', stay, 'open')).toEqual({ ok: 'open' }); // reopening counts the volunteers like the first opening: the owner needs 0
    expect(await setStatus('mingi', stay, 'closed')).toEqual({ ok: 'closed' });
    expect(await setStatus('mingi', stay, 'open')).toMatchObject({ err: 'cm:action_invalid' });
    const dance = await mkSpace('fandom', 'kpop', 'dance-covers', null);
    expect(await setStatus('mingi', dance, 'closed')).toEqual({ ok: 'closed' });
    expect((await q<{ n: number }>(`select count(*)::int n from public.cm_mod_actions where action in ('space_rest', 'space_reopen', 'space_close') and space_id = $1`, [stay]))[0]!.n).toBe(3);
  });

  it('naming a volunteer after the opening still works and counts nothing against the gate', async () => {
    const lounge = (await q<{ id: number }>(`select id from public.cm_spaces where slug = 'lounge' and site_id = 'kpop'`))[0]!.id;
    await withTwoStep('dawoon', lounge, 'moderator');
    expect(await setStatus('mingi', lounge, 'resting')).toEqual({ ok: 'resting' });
    expect(await setStatus('mingi', lounge, 'open')).toEqual({ ok: 'open' });
  });

  it('the setting: 1 asks the owner for one volunteer, a number above the old minimum changes nothing, a negative number means 0', async () => {
    const setMin = (n: number): Promise<unknown> => db.exec(`create or replace function public.cm_space_owner_min() returns integer language sql immutable security definer set search_path = public as $$ select ${n} $$`);
    const fresh = await mkSpace('fandom', 'kpop', 'ateez', null);
    await setMin(1);
    expect(await setStatus('mingi', fresh, 'open')).toMatchObject({ err: 'cm:unlock_incomplete', detail: { missing: ['moderators:0/1'] } });
    await withTwoStep('lucie', fresh, 'moderator');
    expect(await setStatus('mingi', fresh, 'open')).toEqual({ ok: 'open' });
    const other = await mkSpace('fandom', 'kpop', 'txt', null);
    await setMin(7);
    expect(await setStatus('mingi', other, 'open')).toMatchObject({ err: 'cm:unlock_incomplete', detail: { missing: ['moderators:0/2'] } });
    await setMin(-4);
    expect(await setStatus('mingi', other, 'open')).toEqual({ ok: 'open' });
    await setMin(0);
    expect(await q('select public.cm_space_owner_min() v')).toEqual([{ v: 0 }]);
  });

  it('a volunteer without a verified two-step factor still counts as nothing when the setting asks for one', async () => {
    const setMin = (n: number): Promise<unknown> => db.exec(`create or replace function public.cm_space_owner_min() returns integer language sql immutable security definer set search_path = public as $$ select ${n} $$`);
    const sp = await mkSpace('fandom', 'kpop', 'enhypen', null);
    await setMin(1);
    await drv.setTwoStep('dawoon', false);
    await drv.call('service', 'cm_grant_role', { p_actor: U('mingi'), p_space: sp, p_target: U('dawoon'), p_role: 'moderator' });
    expect(await setStatus('mingi', sp, 'open')).toMatchObject({ err: 'cm:unlock_incomplete', detail: { missing: ['moderators:0/1'] } });
    await setMin(0);
  });

  it('the rollback puts the C01 body back (same md5 and grants), drops the setting, keeps open spaces open, and is idempotent', async () => {
    const openBefore = (await q<{ n: number }>(`select count(*)::int n from public.cm_spaces where status = 'open'`))[0]!.n;
    expect(openBefore).toBeGreaterThan(0);
    expect(await failure(db, ROLLBACK)).toBeNull();
    expect(await md5()).toBe(OLD);
    expect(await prosrc()).toBe(oldBody);
    expect(await acl()).toBe(oldAcl);
    expect(await hasMin()).toBe(false);
    expect((await q<{ n: number }>(`select count(*)::int n from public.cm_spaces where status = 'open'`))[0]!.n).toBe(openBefore);
    expect(await failure(db, ROLLBACK)).toBeNull();
    expect(await md5()).toBe(OLD);
    for (const l of verifyLines(ROLLBACK)) expect([l.sql, await evalVerify(db, l)]).toEqual([l.sql, l.expect]);
    // Back to the old rule.
    const planned = await mkSpace('fandom', 'kpop', 'seventeen', null);
    expect(await setStatus('mingi', planned, 'open')).toMatchObject({ err: 'cm:unlock_incomplete', detail: { missing: ['moderators:0/2'] } });
  });

  it('applies again after the rollback, with the same md5', async () => {
    expect(await failure(db, FILE)).toBeNull();
    expect(await md5()).toBe(NEW);
    const planned = (await q<{ id: number }>(`select id from public.cm_spaces where slug = 'seventeen'`))[0]!.id;
    expect(await setStatus('mingi', planned, 'open', 'open')).toEqual({ ok: 'open' });
  });

  it('refuses when C01 is missing', async () => {
    const d = await freshDb([]);
    expect(await failure(d, FILE)).toMatch(/C01 is not applied/);
  });
});
