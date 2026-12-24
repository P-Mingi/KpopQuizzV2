// CM-7: cm_space_propose and its four sister functions (Request a space) on PGlite, on top of C01 to C05 and the shared cast of the contract cases.
// The SQL file is private (docs/community/sql, never in git): the suite reads it from the main checkout when it is there and skips otherwise.
// Set CM_07_SQL_DIR to point at the folder. A run from 23:50 to 00:30 UTC puts the clock after the window for the file, like the other private files.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { beforeAll, describe, expect, it, vi } from 'vitest';

import { CAST } from '../contract-cases';
import { RULES_VERSION } from '../types';

import { SqlDriver } from './driver';
import { FakeProposals } from '../server/fake-proposals';

import { freshDb, inGuardWindow } from './harness';

import type { PGlite } from '@electric-sql/pglite';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const HERE = path.dirname(fileURLToPath(import.meta.url));
function findDir(): string | null {
  const cands = [process.env.CM_07_SQL_DIR ?? ''];
  for (let d = HERE, i = 0; i < 12; i++, d = path.dirname(d)) cands.push(path.join(d, 'docs/community/sql'));
  return cands.find((c) => c && existsSync(path.join(c, 'CM-07-space-proposal.sql'))) ?? null;
}
const DIR = findDir();
const FILE = DIR ? readFileSync(path.join(DIR, 'CM-07-space-proposal.sql'), 'utf8') : '';
const ROLLBACK = DIR ? readFileSync(path.join(DIR, 'CM-07-space-proposal.rollback.sql'), 'utf8') : '';
const UP_TO_C05 = ['C01-core.sql', 'C02-chat.sql', 'C03-posts.sql', 'C04-safety.sql', 'C05-growth.sql'];
/** The cast is onboarded through cm_onboard, which C06 defines; the file itself needs C05 only (the "C05 is missing" case below). */
const CHAIN = [...UP_TO_C05, 'C06-notifications.sql'];

async function run(db: PGlite, sql: string): Promise<void> {
  if (vi.isFakeTimers() || !inGuardWindow(new Date())) { await db.exec(sql); return; }
  const at = new Date(); at.setUTCHours(0, 31, 0, 0);
  if (at.getTime() <= Date.now()) at.setUTCDate(at.getUTCDate() + 1);
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(at);
  try { await db.exec(sql); } finally { vi.useRealTimers(); }
}
async function failure(db: PGlite, sql: string): Promise<string | null> { try { await run(db, sql); return null; } catch (e) { return (e as Error).message; } }

interface Proposed { id: number; status: string; created: boolean; created_at: string; known_name: string | null }

describe.skipIf(!DIR)('CM-07 space proposals', () => {
  let db: PGlite;
  let drv: SqlDriver;
  const U = (k: string): string => drv.world.user[k]!;
  const q = async <T = unknown>(sql: string, p: unknown[] = []): Promise<T[]> => (await db.query<T>(sql, p)).rows;
  const propose = async (who: string, name: string, why = 'People who love this group quiz together', rules: unknown = ['Be kind'], site = 'kpop', flagged = false): Promise<Proposed> =>
    (await q<{ r: Proposed }>('select public.cm_space_propose($1, $2, $3, $4, $5::jsonb, $6) as r', [U(who), site, name, why, JSON.stringify(rules), flagged]))[0]!.r;
  const proposeErr = async (who: string, name: string, why = 'People who love this group quiz together', rules: unknown = ['Be kind'], site = 'kpop'): Promise<string | null> =>
    failure(db, `select public.cm_space_propose('${U(who)}', '${site}', '${name.replaceAll("'", "''")}', '${why.replaceAll("'", "''")}', '${JSON.stringify(rules).replaceAll("'", "''")}'::jsonb, false)`);
  const clear = async (): Promise<void> => { await db.exec('delete from public.cm_space_proposals where true'); };

  beforeAll(async () => {
    db = await freshDb(CHAIN);
    expect(await failure(db, FILE)).toBeNull();
    drv = await SqlDriver.create(db);
    for (const k of ['mingi', 'hanbyul', 'mira', 'kai', 'bean', 'noor']) await drv.call('service', 'cm_onboard', { p_actor: U(k), p_birth_ym: CAST[k]!.born, p_rules_version: RULES_VERSION });
    await q(`insert into public.cm_staff (user_id, role, granted_at) values ($1, 'global_admin', now())`, [U('noor')]);
  });

  it('applies, applies again without a change, rolls back, applies again', async () => {
    const cat = async (): Promise<string> => (await q<{ x: string }>(`select string_agg(x, ';' order by x) as x from (select p.proname || md5(pg_get_functiondef(p.oid)) as x from pg_proc p where p.proname like 'cm_space_propos%' union all select indexdef from pg_indexes where tablename = 'cm_space_proposals' union all select conname || pg_get_constraintdef(oid) from pg_constraint where conrelid = to_regclass('public.cm_space_proposals')) t`))[0]!.x ?? '';
    const before = await cat();
    expect(before).toContain('cm_space_propose');
    expect(await failure(db, FILE)).toBeNull();
    expect(await cat()).toBe(before);
    expect(await failure(db, ROLLBACK)).toBeNull();
    expect(await cat()).toBe('');
    expect(await failure(db, ROLLBACK)).toBeNull();
    expect(await failure(db, FILE)).toBeNull();
    expect(await cat()).toBe(before);
  });

  it('refuses to run between 23:50 and 00:30 UTC, file and rollback', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-12-24T23:55:00Z'));
      expect(await failure(db, FILE)).toMatch(/refused between 23:50 and 00:30/);
      expect(await failure(db, ROLLBACK)).toMatch(/refused between 23:50 and 00:30/);
      vi.setSystemTime(new Date('2026-12-25T00:10:00Z'));
      expect(await failure(db, FILE)).toMatch(/refused/);
    } finally { vi.useRealTimers(); }
  });

  it('refuses when C05 is missing', async () => {
    const d = await freshDb(['C01-core.sql', 'C02-chat.sql', 'C03-posts.sql', 'C04-safety.sql']);
    expect(await failure(d, FILE)).toMatch(/C05 is not applied/);
  });

  it('the Verify lines of the header', async () => {
    expect((await q<{ n: number }>(`select count(*)::int n from pg_class where relnamespace = 'public'::regnamespace and relname = 'cm_space_proposals' and relrowsecurity`))[0]!.n).toBe(1);
    expect((await q<{ n: number }>(`select count(*)::int n from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cm_space_propose','cm_space_proposals_mine','cm_space_proposal_queue','cm_space_proposal_decide','cm_space_proposal_purge')`))[0]!.n).toBe(5);
    expect((await q<{ n: number }>(`select count(*)::int n from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'cm_space_propos%' and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))`))[0]!.n).toBe(0);
    expect((await q<{ n: number }>('select count(*)::int n from public.cm_space_proposals'))[0]!.n).toBe(0);
  });

  it('grants: anon and authenticated cannot call, nor read the table; service_role can', async () => {
    for (const role of ['anon', 'authenticated']) {
      await db.exec(`set role ${role}`);
      try {
        await expect(db.query(`select public.cm_space_proposals_mine($1, 'kpop')`, [U('hanbyul')])).rejects.toThrow(/permission denied/);
        await expect(db.query('select * from public.cm_space_proposals')).rejects.toThrow(/permission denied/);
      } finally { await db.exec('reset role'); }
    }
    await db.exec('set role service_role');
    try { expect((await db.query(`select public.cm_space_proposals_mine($1, 'kpop') r`, [U('hanbyul')])).rows.length).toBe(1); } finally { await db.exec('reset role'); }
  });

  it('a fan sends a proposal: pending, the group of the site gives known_name, a free name gives null', async () => {
    await clear();
    const a = await propose('hanbyul', '  Stray   Kids ', 'Eras, stages and quizzes for STAY', ['No spoilers in titles', '  ', 'Be kind to other fandoms']);
    expect(a).toMatchObject({ status: 'pending', created: true, known_name: 'Stray Kids' });
    const b = await propose('hanbyul', 'Ticket swap', 'A place to swap concert tickets with other fans', ['One rule']);
    expect(b).toMatchObject({ created: true, known_name: null });
    const row = (await q<{ name: string; rules: string[]; flagged: boolean; known_group: number | null }>('select name, rules, flagged, known_group from public.cm_space_proposals where id = $1', [a.id]))[0]!;
    expect(row.name).toBe('Stray Kids');
    expect(row.rules).toEqual(['No spoilers in titles', 'Be kind to other fandoms']);
    expect(row.known_group).toBe(drv.world.group['stray-kids']);
  });

  it('a name from another site never matches (known_name is read from the groups of the site asked)', async () => {
    await clear();
    expect((await propose('mira', 'Anime Mix', 'A place for the mix of series we watch', ['Be kind'], 'kpop')).known_name).toBeNull();
    expect((await propose('mira', 'Anime Mix', 'A place for the mix of series we watch', ['Be kind'], 'anime')).known_name).toBe('Anime Mix');
  });

  it('the same name sent again while pending returns the first one, created false, no new row', async () => {
    await clear();
    const a = await propose('mira', 'ILLIT', 'The newest group of the season');
    const again = await propose('mira', 'illit', 'Another sentence that is long enough');
    expect([again.id, again.created]).toEqual([a.id, false]);
    expect((await q<{ n: number }>('select count(*)::int n from public.cm_space_proposals'))[0]!.n).toBe(1);
  });

  it('shapes: a one letter name, a short or long why, no rule, 4 rules, a long rule, a bad site all give bad_shape', async () => {
    await clear();
    expect(await proposeErr('mira', 'A')).toMatch(/cm:bad_shape/);
    expect(await proposeErr('mira', 'Fine name', 'too short')).toMatch(/cm:bad_shape/);
    expect(await proposeErr('mira', 'Fine name', 'x'.repeat(141))).toMatch(/cm:bad_shape/);
    expect(await proposeErr('mira', 'Fine name', 'A good reason of some length', [])).toMatch(/cm:bad_shape/);
    expect(await proposeErr('mira', 'Fine name', 'A good reason of some length', ['', '  '])).toMatch(/cm:bad_shape/);
    expect(await proposeErr('mira', 'Fine name', 'A good reason of some length', ['a', 'b', 'c', 'd'])).toMatch(/cm:bad_shape/);
    expect(await proposeErr('mira', 'Fine name', 'A good reason of some length', ['x'.repeat(81)])).toMatch(/cm:bad_shape/);
    expect(await proposeErr('mira', 'Fine name', 'A good reason of some length', { a: 1 })).toMatch(/cm:bad_shape/);
    expect(await proposeErr('mira', 'Fine name', 'A good reason of some length', ['ok'], 'mars')).toMatch(/cm:bad_shape/);
    expect((await q<{ n: number }>('select count(*)::int n from public.cm_space_proposals'))[0]!.n).toBe(0);
  });

  it('eligibility: a fan not onboarded, a team account, a banned account and a 13 year old are all refused with the same not_eligible or a plain refusal, and nothing is stored', async () => {
    await clear();
    const got: Array<string | null> = [];
    for (const k of ['fresh', 'bean']) got.push(await proposeErr(k, 'Fine name'));
    expect(got.every((m) => /cm:not_eligible/.test(m ?? ''))).toBe(true);
    expect(await proposeErr('team', 'Fine name')).toMatch(/cm:team_account/);
    expect(await proposeErr('banned', 'Fine name')).toMatch(/cm:platform_banned/);
    expect((await q<{ n: number }>('select count(*)::int n from public.cm_space_proposals'))[0]!.n).toBe(0);
  });

  it('a fan 15 to 17 years old can ask as well (the same answer as an adult)', async () => {
    await clear();
    const a = await propose('kai', 'Kai space', 'A place where we learn dances together');
    expect(a).toMatchObject({ created: true, status: 'pending' });
    const e = await q<{ m: string; st: string }>('select jsonb_object_keys(public.cm_space_proposals_mine($1, $2)->0) as m, 1::text st', [U('kai'), 'kpop']);
    expect(e.map((x) => x.m).sort()).toEqual(['created_at', 'decline_code', 'id', 'name', 'status']);
  });

  it('limits: 3 pending per site, 2 new in 24 hours', async () => {
    await clear();
    await propose('mira', 'One'); await propose('mira', 'Two');
    expect(await proposeErr('mira', 'Three')).toMatch(/cm:rate_limited/);
    await db.exec(`update public.cm_space_proposals set created_at = now() - interval '2 days' where true`);
    expect((await propose('mira', 'Three')).created).toBe(true);
    expect(await proposeErr('mira', 'Four')).toMatch(/cm:rate_limited/);
    await db.exec(`update public.cm_space_proposals set created_at = now() - interval '3 days' where true`);
    expect((await propose('mira', 'Five', 'A reason that is long enough', ['r'], 'anime')).created).toBe(true);
  });

  it('a name an open space already has is refused (has_open_space)', async () => {
    await clear();
    await q(`insert into public.cm_spaces (site_id, kind, slug, name, status) values ('kpop', 'lounge', 'dance-covers', 'Dance covers', 'open')`);
    expect(await proposeErr('hanbyul', 'dance COVERS')).toMatch(/cm:has_open_space/);
    await q(`update public.cm_spaces set status = 'planned' where slug = 'dance-covers'`);
    expect((await propose('hanbyul', 'Dance covers')).created).toBe(true);
  });

  it('mine: only the fan\'s own, newest first, with no text of others and no author', async () => {
    await clear();
    await propose('hanbyul', 'First one'); await db.exec(`update public.cm_space_proposals set created_at = now() - interval '2 days' where true`);
    await propose('hanbyul', 'Second one'); await propose('mira', 'Mira only');
    const mine = (await q<{ r: Array<Record<string, unknown>> }>('select public.cm_space_proposals_mine($1, $2) r', [U('hanbyul'), 'kpop']))[0]!.r;
    expect(mine.map((x) => x.name)).toEqual(['Second one', 'First one']);
    expect(mine.every((x) => x.status === 'pending' && x.decline_code === null)).toBe(true);
    expect(Object.keys(mine[0]!).sort()).toEqual(['created_at', 'decline_code', 'id', 'name', 'status']);
    expect((await q<{ r: unknown[] }>('select public.cm_space_proposals_mine($1, $2) r', [U('hanbyul'), 'anime']))[0]!.r).toEqual([]);
  });

  it('queue and decision: a fan is forbidden, the owner and a global admin read oldest first, a decline needs a code, a decision is final', async () => {
    await clear();
    const a = await propose('hanbyul', 'Alpha space', 'The first reason of the day goes here', ['r1'], 'kpop', true);
    await db.exec(`update public.cm_space_proposals set created_at = now() - interval '1 hour' where id = ${a.id}`);
    const b = await propose('mira', 'Beta space', 'The second reason of the day goes here', ['r1', 'r2']);
    const queueSql = (who: string, status = 'pending'): Promise<string | null> => failure(db, `select public.cm_space_proposal_queue('${U(who)}', 'kpop', '${status}', 50)`);
    expect(await queueSql('hanbyul')).toMatch(/cm:forbidden/);
    const read = async (who: string): Promise<Array<Record<string, unknown>>> => (await q<{ r: Array<Record<string, unknown>> }>(`select public.cm_space_proposal_queue($1, 'kpop', 'pending', 50) r`, [U(who)]))[0]!.r;
    for (const who of ['mingi', 'noor']) {
      const r = await read(who);
      expect(r.map((x) => x.name)).toEqual(['Alpha space', 'Beta space']);
      expect(r[0]).toMatchObject({ flagged: true, author: 'hanbyul_skz', known: false, status: 'pending' });
    }
    const decide = (who: string, id: number, st: string, reason: string | null): Promise<string | null> => failure(db, `select public.cm_space_proposal_decide('${U(who)}', ${id}, '${st}', ${reason ? `'${reason}'` : 'null'})`);
    expect(await decide('hanbyul', a.id, 'opened', null)).toMatch(/cm:forbidden/);
    expect(await decide('mingi', a.id, 'declined', null)).toMatch(/cm:bad_shape/);
    expect(await decide('mingi', a.id, 'declined', 'free text here')).toMatch(/cm:bad_shape/);
    expect(await decide('mingi', a.id, 'pending', null)).toMatch(/cm:bad_shape/);
    expect(await decide('mingi', 999999, 'opened', null)).toMatch(/cm:not_found/);
    expect(await decide('mingi', a.id, 'declined', 'meetups')).toBeNull();
    expect(await decide('mingi', a.id, 'opened', null)).toMatch(/cm:action_invalid/);
    expect(await decide('noor', b.id, 'opened', null)).toBeNull();
    expect((await read('mingi')).length).toBe(0);
    const mine = (await q<{ r: Array<Record<string, unknown>> }>('select public.cm_space_proposals_mine($1, $2) r', [U('hanbyul'), 'kpop']))[0]!.r;
    expect(mine[0]).toMatchObject({ status: 'declined', decline_code: 'meetups' });
    const row = (await q<{ decided_by: string; decided_at: string | null }>('select decided_by, decided_at from public.cm_space_proposals where id = $1', [a.id]))[0]!;
    expect([row.decided_by, row.decided_at !== null]).toEqual([U('mingi'), true]);
  });

  it('the table refuses a decided row without its decision or a decline without a code', async () => {
    await clear();
    const a = await propose('mira', 'Gamma space', 'A third reason that is long enough');
    expect(await failure(db, `update public.cm_space_proposals set status = 'declined' where id = ${a.id}`)).toMatch(/cm_space_proposals_decided_check/);
    expect(await failure(db, `update public.cm_space_proposals set status = 'opened' where id = ${a.id}`)).toMatch(/cm_space_proposals_decided_check/);
    expect(await failure(db, `update public.cm_space_proposals set decline_code = 'other' where id = ${a.id}`)).toMatch(/cm_space_proposals_decided_check/);
  });

  it('purge: decided rows after 180 days, pending rows after 365, nothing younger', async () => {
    await clear();
    const a = await propose('mira', 'Old decided', 'A reason that is long enough here'); const b = await propose('hanbyul', 'Old pending', 'A reason that is long enough here'); const c = await propose('hanbyul', 'Young pending', 'A reason that is long enough here');
    await db.exec(`update public.cm_space_proposals set status = 'opened', decided_at = now() - interval '200 days', created_at = now() - interval '210 days' where id = ${a.id}`);
    await db.exec(`update public.cm_space_proposals set created_at = now() - interval '400 days' where id = ${b.id}`);
    expect((await q<{ n: number }>('select public.cm_space_proposal_purge() n'))[0]!.n).toBe(2);
    expect((await q<{ id: number }>('select id from public.cm_space_proposals'))[0]!.id).toBe(c.id);
  });

  it('an account deletion takes the fan\'s proposals with it', async () => {
    await clear();
    await propose('mira', 'To be erased');
    await db.exec(`delete from auth.users where id = '${U('mira')}'`);
    expect((await q<{ n: number }>('select count(*)::int n from public.cm_space_proposals'))[0]!.n).toBe(0);
  });

  it('the in-memory twin (fake-proposals.ts) answers the same as the SQL on one scenario', async () => {
    await clear();
    await drv.call('service', 'cm_onboard', { p_actor: U('sol'), p_birth_ym: CAST.sol!.born, p_rules_version: RULES_VERSION });
    const staff = new Set([U('mingi'), U('noor')]);
    const eligible = new Set(['hanbyul', 'sol', 'kai'].map(U));
    const handles = Object.fromEntries(Object.entries(CAST).map(([k, c]) => [U(k), c.handle]));
    const fake = new FakeProposals({ staff, eligible, handles, groups: { kpop: ['Stray Kids', 'BTS', 'General K-pop'], anime: ['Anime Mix'] }, openSpaces: { kpop: [] } });
    const sqlIds: number[] = [];
    const fakeIds: number[] = [];
    const norm = (v: unknown, ids: number[]): unknown => JSON.parse(JSON.stringify(v, (k, x) => (k === 'created_at' ? 'T' : k === 'id' && typeof x === 'number' ? `#${ids.indexOf(x) + 1 || 'new'}` : x)));
    const casts: Record<string, string[]> = { cm_space_propose: ['uuid', 'text', 'text', 'text', 'jsonb', 'boolean'], cm_space_proposals_mine: ['uuid', 'text'], cm_space_proposal_queue: ['uuid', 'text', 'text', 'int'], cm_space_proposal_decide: ['uuid', 'bigint', 'text', 'text'] };
    const params: Record<string, string[]> = { cm_space_propose: ['p_actor', 'p_site', 'p_name', 'p_why', 'p_rules', 'p_flagged'], cm_space_proposals_mine: ['p_user', 'p_site'], cm_space_proposal_queue: ['p_actor', 'p_site', 'p_status', 'p_limit'], cm_space_proposal_decide: ['p_actor', 'p_id', 'p_status', 'p_reason'] };
    const both = async (fn: string, who: string, rest: unknown[], ord?: number): Promise<void> => {
      const argsFor = (ids: number[]): unknown[] => [U(who), ...rest.map((x) => (x === '$ord' ? ids[ord! - 1] : x))];
      const argsF = argsFor(fakeIds);
      const argsS = argsFor(sqlIds);
      let a: unknown;
      let b: unknown;
      try { a = await fake.rpc(fn, Object.fromEntries(params[fn]!.map((n, i) => [n, argsF[i]]))); } catch (e) { a = { error: (e as { code?: string }).code ?? (e as Error).message }; }
      try {
        const sql = `select public.${fn}(${casts[fn]!.map((c, i) => `$${i + 1}::${c}`).join(', ')}) as r`;
        b = (await db.query<{ r: unknown }>(sql, argsS.map((x) => (typeof x === 'object' && x !== null ? JSON.stringify(x) : x)))).rows[0]!.r;
      } catch (e) { b = { error: /cm:([a-z_]+)/.exec((e as Error).message)?.[1] ?? (e as Error).message }; }
      if (fn === 'cm_space_propose' && (a as { created?: boolean }).created) { fakeIds.push((a as { id: number }).id); sqlIds.push((b as { id: number }).id); }
      expect(norm(a, fakeIds), `${fn} ${who} ${JSON.stringify(rest)}`).toEqual(norm(b, sqlIds));
    };
    const W = 'We would like a place for this and we keep it kind';
    await both('cm_space_propose', 'hanbyul', ['kpop', '  Stray   Kids ', W, ['Be kind', ' ', 'No spoilers'], false]);
    await both('cm_space_propose', 'hanbyul', ['kpop', 'stray kids', W, ['Other'], false]);
    await both('cm_space_propose', 'hanbyul', ['kpop', 'Ticket swap', W, ['One'], true]);
    await both('cm_space_propose', 'hanbyul', ['kpop', 'Third one', W, ['One'], false]);
    await both('cm_space_propose', 'hanbyul', ['anime', 'Anime Mix', W, ['One'], false]);
    await both('cm_space_propose', 'sol', ['kpop', 'A', W, ['One'], false]);
    await both('cm_space_propose', 'sol', ['kpop', 'Fine name', 'short', ['One'], false]);
    await both('cm_space_propose', 'sol', ['kpop', 'Fine name', W, [], false]);
    await both('cm_space_propose', 'sol', ['kpop', 'Fine name', W, ['a', 'b', 'c', 'd'], false]);
    await both('cm_space_propose', 'sol', ['mars', 'Fine name', W, ['a'], false]);
    await both('cm_space_propose', 'bean', ['kpop', 'Fine name', W, ['a'], false]);
    await both('cm_space_propose', 'sol', ['kpop', 'BTS', W, ['a'], false]);
    await both('cm_space_proposals_mine', 'hanbyul', ['kpop']);
    await both('cm_space_proposals_mine', 'sol', ['kpop']);
    await both('cm_space_proposal_queue', 'hanbyul', ['kpop', 'pending', 50]);
    await both('cm_space_proposal_queue', 'mingi', ['kpop', 'pending', 50]);
    await both('cm_space_proposal_queue', 'noor', ['anime', 'pending', 50]);
    await both('cm_space_proposal_queue', 'noor', ['kpop', 'weird', 50]);
    await both('cm_space_proposal_decide', 'hanbyul', ['$ord', 'opened', null], 1);
    await both('cm_space_proposal_decide', 'mingi', ['$ord', 'declined', null], 2);
    await both('cm_space_proposal_decide', 'mingi', ['$ord', 'declined', 'free words'], 2);
    await both('cm_space_proposal_decide', 'mingi', ['$ord', 'pending', null], 2);
    await both('cm_space_proposal_decide', 'mingi', ['$ord', 'declined', 'meetups'], 2);
    await both('cm_space_proposal_decide', 'noor', ['$ord', 'opened', null], 1);
    await both('cm_space_proposal_decide', 'noor', ['$ord', 'opened', null], 1);
    await both('cm_space_proposal_decide', 'mingi', [999999, 'opened', null]);
    await both('cm_space_proposals_mine', 'hanbyul', ['kpop']);
    await both('cm_space_proposal_queue', 'mingi', ['kpop', 'declined', 50]);
  });
});
