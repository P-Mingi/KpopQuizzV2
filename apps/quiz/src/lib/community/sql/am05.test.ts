// AM05 (post cover photos): a photo of the author's own, shown only after a human click. PGlite, on top of C01, C02, C06 and C03. The SQL file is private (docs/community/sql of the main
// checkout, never in git): the whole suite is skipped when it is absent. A run from 23:50 to 00:30 UTC uses a faked Date, like the file's own refusal.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { CAST, doc, seedWorld, uniqueText } from '../contract-cases';
import { CmError } from '../types';

import { SqlDriver } from './driver';
import { catalogue, failure, freshDb } from './harness';
import { evalVerify, verifyLines } from './verify-lines';

import type { PGlite } from '@electric-sql/pglite';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 180_000 });

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../../..');
const DIRS = [path.join(REPO, 'docs/community/sql'), path.resolve(REPO, '../../../docs/community/sql')];
const DIR = DIRS.find((d) => existsSync(path.join(d, 'AM05-covers.sql')) && existsSync(path.join(d, 'AM05-covers.rollback.sql')));
const priv = (f: string): string => readFileSync(path.join(DIR!, f), 'utf8');

const PRIOR = ['C01-core.sql', 'C02-chat.sql', 'C06-notifications.sql', 'C03-posts.sql'] as const;
const T_DAY = '2026-12-14T11:00:00Z';
const DAY = 86_400_000;
const STORAGE = `create schema storage; create table storage.buckets (id text primary key, name text, public boolean not null default false);`;
const REPORTS = `create table if not exists public.cm_reports (id bigint generated always as identity primary key, site_id text, space_id bigint, target_type text, target_id text, target_author uuid, snapshot jsonb,
  reporter_id uuid, notifier jsonb, reason text, details text, priority smallint, status text default 'open', is_notice boolean default false, source text, filter_category text, ip_hash text,
  assigned_to uuid, resolved_by uuid, resolved_at timestamptz, action_id bigint, legal_hold boolean default false, created_at timestamptz default now());`;

const hex = (n: number): string => n.toString(16).padStart(64, '0');
const guid = (n: number): string => `aaaaaaaa-bbbb-4ccc-8ddd-${n.toString(16).padStart(12, '0')}`;

describe.skipIf(!DIR)('AM05 post cover uploads', () => {
  let db: PGlite;
  let d: SqlDriver;
  let seq = 1;
  const U = (k: string): string => d.world.user[k]!;
  const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []): Promise<T[]> => (await db.query<T>(sql, p)).rows;
  const svc = async <T = unknown>(sql: string, p: unknown[] = []): Promise<T> => {
    await db.exec('set role service_role');
    try { return (await db.query<{ r: T }>(sql, p)).rows[0]!.r; } finally { await db.exec('reset role'); }
  };
  const code = async (p: Promise<unknown>): Promise<string> => {
    try { await p; } catch (e) { if (e instanceof CmError) return e.code; const m = /^cm:([a-z0-9_]+)/.exec((e as Error).message); if (m) return m[1]!; throw e; }
    return 'no error';
  };
  type Reg = { upload_id: number; keep: boolean };
  const register = (k: string, over: { sha?: string } = {}): Promise<Reg> => {
    const n = seq++;
    return svc<Reg>('select public.cm_cover_register($1, $2, $3, $4, $5, $6) as r', [U(k), 'kpop', over.sha ?? hex(n), JSON.stringify({ Neutral: 0.9 }), `${U(k)}/${guid(n)}`.concat('.jpg'), `community/covers/${guid(n + 5000)}.jpg`]);
  };
  const mkPost = async (k: string, cover: unknown, space: 'stay' | 'lounge' = 'stay'): Promise<number> => {
    const t = uniqueText('post');
    return ((await d.call('service', 'cm_post_create', { p_actor: U(k), p_space: d.world.space[space], p_flair: 'Discussion', p_title: `A fine title ${Math.random().toString(36).slice(2, 8)}`, p_slug: `a-fine-${Math.random().toString(36).slice(2, 8)}`, p_body: doc(t), p_body_text: t, p_cover: cover })) as { post: { id: number } }).post.id;
  };
  const rawCover = async (id: number): Promise<unknown> => (await q<{ cover: unknown }>('select cover from public.cm_posts where id = $1', [id]))[0]!.cover;
  const cardOf = async (who: string, id: number): Promise<{ cover: Record<string, unknown> | null }> => (await d.call(who, 'cm_get_post', { p_post: id })) as { cover: Record<string, unknown> | null };
  const review = (actor: string, id: number, decision: string, reason: string | null = null): Promise<Record<string, unknown>> =>
    svc('select public.cm_cover_review($1, $2, $3, $4) as r', [U(actor), id, decision, reason]);
  const queue = (actor: string): Promise<{ rows: Array<{ id: number; path: string }> }> => svc('select public.cm_cover_queue($1, $2) as r', [U(actor), 'kpop']);
  const edit = (k: string, id: number, cover: unknown): Promise<unknown> => d.call('service', 'cm_post_edit', { p_actor: U(k), p_post: id, p_title: 'A fine edited title', p_body: doc('edited'), p_body_text: 'edited', p_cover: cover });

  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(T_DAY));
    db = await freshDb([...PRIOR]);
    await db.exec(REPORTS);
    d = await SqlDriver.create(db);
    await seedWorld(d);
    await db.exec(STORAGE);
    expect(await failure(db, priv('AM05-covers.sql'))).toBeNull();
    (d as unknown as { shiftSql: string | null }).shiftSql = null; // the clock helper must also move the new table
    await db.query(`update public.profiles set created_at = now() - interval '2 hours' where id = $1`, [U('fresh')]);
    // lucie is an established moderator of the space; kai is in the 15 to 17 band; both are in the space already
  });
  afterAll(() => { vi.useRealTimers(); });

  it('the Verify lines of the file hold, and a second run changes nothing', async () => {
    const lines = verifyLines(priv('AM05-covers.sql'));
    expect(lines.length).toBeGreaterThanOrEqual(7);
    for (const v of lines) expect(await evalVerify(db, v)).toBe(v.expect);
    const before = await catalogue(db);
    expect(await failure(db, priv('AM05-covers.sql'))).toBeNull();
    expect(await catalogue(db)).toBe(before);
  });

  it('refuses to run between 23:50 and 00:30 UTC', async () => {
    vi.setSystemTime(new Date('2026-12-14T23:55:00Z'));
    try {
      expect(await failure(db, priv('AM05-covers.sql'))).toMatch(/refused between 23:50 and 00:30 UTC/);
      expect(await failure(db, priv('AM05-covers.rollback.sql'))).toMatch(/refused between 23:50 and 00:30 UTC/);
    } finally { vi.setSystemTime(new Date(T_DAY)); }
  });

  it('the private bucket is private, the table has no door for a fan', async () => {
    expect((await q<{ public: boolean }>(`select public from storage.buckets where id = 'cm-covers-private'`))[0]!.public).toBe(false);
    await db.exec('set role authenticated');
    expect(await failure(db, 'select * from public.cm_cover_uploads')).toMatch(/permission denied/);
    await db.exec('reset role');
    await db.exec('set role anon');
    expect(await failure(db, 'select * from public.cm_cover_uploads')).toMatch(/permission denied/);
    expect(await failure(db, `select public.cm_cover_register('${U('lucie')}', 'kpop', '${hex(1)}', '{}', 'x', 'y')`)).toMatch(/permission denied/);
    await db.exec('reset role');
  });

  it('register: tenure of 7 days, 3 a day, a refused photo does not come back, bad paths', async () => {
    const n = seq++;
    expect(await code(svc('select public.cm_cover_register($1, $2, $3, $4, $5, $6) as r', [U('fresh'), 'kpop', hex(n), '{}', `${U('fresh')}/${guid(n)}.jpg`, `community/covers/${guid(n + 9000)}.jpg`]))).toBe('account_too_new');
    expect(await code(svc('select public.cm_cover_register($1, $2, $3, $4, $5, $6) as r', [U('mira'), 'kpop', hex(n), '{}', `${U('lucie')}/${guid(n)}.jpg`, `community/covers/${guid(n + 9000)}.jpg`]))).toBe('cover_invalid');
    expect(await code(svc('select public.cm_cover_register($1, $2, $3, $4, $5, $6) as r', [U('mira'), 'kpop', 'zz', '{}', `${U('mira')}/${guid(n)}.jpg`, `community/covers/${guid(n + 9000)}.jpg`]))).toBe('cover_invalid');
    const a = await register('mira');
    expect(a.keep).toBe(true);
    await register('mira'); await register('mira');
    expect(await code(register('mira'))).toBe('rate_limited');
    await d.advance(DAY + 1000);
    expect((await register('mira')).keep).toBe(true);
  });

  it('a photo from an account that is not 18 or older gets the same answer and is never kept, never queued', async () => {
    const adult = await register('teo');
    const minor = await register('kai');
    expect(Object.keys(minor).sort()).toEqual(Object.keys(adult).sort());
    expect(adult.keep).toBe(true);
    expect(minor.keep).toBe(false);
    const row = (await q<{ status: string; purged_at: string | null }>('select status, purged_at from public.cm_cover_uploads where id = $1', [minor.upload_id]))[0]!;
    expect(row.status).toBe('pending');
    expect(row.purged_at).not.toBeNull(); // no file to purge
    // it can still be carried by a post of its author, with the same card as the adult's pending one
    const ids = (await queue('lucie')).rows.map((r) => r.id);
    expect(ids).not.toContain(minor.upload_id);
  });

  it('the cover of a post: own upload only, pending or approved, once', async () => {
    const mine = await register('hanbyul');
    const theirs = await register('pablo');
    expect(await code(mkPost('hanbyul', { kind: 'upload', upload_id: theirs.upload_id }))).toBe('cover_invalid');
    expect(await code(mkPost('hanbyul', { kind: 'upload', upload_id: 999999 }))).toBe('cover_invalid');
    expect(await code(mkPost('hanbyul', { kind: 'upload', upload_id: 'x' }))).toBe('cover_invalid');
    const id = await mkPost('hanbyul', { kind: 'upload', upload_id: mine.upload_id });
    expect((await q<{ post_id: number }>('select post_id from public.cm_cover_uploads where id = $1', [mine.upload_id]))[0]!.post_id).toBe(id);
    expect(await code(mkPost('hanbyul', { kind: 'upload', upload_id: mine.upload_id }))).toBe('cover_invalid');
    // extra keys (the "path" of the fan's view) are dropped, never stored; the older shapes still work
    await mkPost('hanbyul', { kind: 'generated' });
    expect(await code(mkPost('hanbyul', { kind: 'nonsense' }))).toBe('cover_invalid');
  });

  it('pending: nobody sees the photo, the author alone sees the state; the path is never in a card', async () => {
    const up = await register('sol');
    const id = await mkPost('sol', { kind: 'upload', upload_id: up.upload_id });
    const secret = (await q<{ path: string; public_path: string }>('select path, public_path from public.cm_cover_uploads where id = $1', [up.upload_id]))[0]!;
    for (const who of ['anon', 'noor', 'lucie']) {
      const c = await cardOf(who, id);
      expect(c.cover).toEqual({ kind: 'generated' });
      expect(JSON.stringify(c)).not.toContain(secret.path);
      expect(JSON.stringify(c)).not.toContain(secret.public_path);
    }
    expect((await cardOf('sol', id)).cover).toEqual({ kind: 'generated', review: 'pending' });
    // M3 (spec change): the stored cover never names a pending upload, so a direct read of cm_posts cannot tell that a photo was asked for
    expect(await rawCover(id)).toEqual({ kind: 'generated' });
    await db.exec('set role anon');
    const direct = (await q<{ cover: unknown }>('select cover from public.cm_posts where id = $1', [id]))[0]?.cover;
    await db.exec('reset role');
    expect(direct).toEqual({ kind: 'generated' });
    expect(JSON.stringify(await rawCover(id))).not.toContain(String(up.upload_id));
  });

  it('the queue is for staff, shows what a post uses, and approve then shows the public path', async () => {
    const up = await register('noor');
    const id = await mkPost('noor', { kind: 'upload', upload_id: up.upload_id });
    expect(await code(queue('mira'))).toBe('forbidden');
    const rows = (await queue('mingi')).rows;
    expect(rows.map((r) => r.id)).toContain(up.upload_id);
    expect(JSON.stringify(await queue('mingi'))).not.toMatch(/age|born|band/i);
    expect(await code(review('mira', up.upload_id, 'approve'))).toBe('forbidden');
    expect(await code(review('mingi', up.upload_id, 'maybe'))).toBe('action_invalid');
    expect(await code(review('mingi', up.upload_id, 'refuse'))).toBe('reason_required');
    const out = await review('mingi', up.upload_id, 'approve');
    expect(out.status).toBe('approved');
    const pub = (await q<{ public_path: string }>('select public_path from public.cm_cover_uploads where id = $1', [up.upload_id]))[0]!.public_path;
    for (const who of ['anon', 'mira', 'noor']) expect((await cardOf(who, id)).cover).toEqual({ kind: 'upload', upload_id: up.upload_id, path: pub });
    expect(await code(review('mingi', up.upload_id, 'approve'))).toBe('duplicate'); // already answered
    expect((await q<{ reviewed_by: string }>('select reviewed_by from public.cm_cover_uploads where id = $1', [up.upload_id]))[0]!.reviewed_by).toBe(U('mingi'));
  });

  it('refuse: the photo never shows, the author sees "refused" and nothing else, the same photo cannot be sent again', async () => {
    const sha = hex(777777);
    const up = await register('yuna', { sha });
    const id = await mkPost('yuna', { kind: 'upload', upload_id: up.upload_id });
    await review('mingi', up.upload_id, 'refuse', 'selfie');
    expect((await cardOf('anon', id)).cover).toEqual({ kind: 'generated' });
    expect((await cardOf('yuna', id)).cover).toEqual({ kind: 'generated', review: 'refused' });
    expect(await code(register('yuna', { sha }))).toBe('cover_invalid');
    const files = await svc<{ files: Array<{ id: number; path: string }> }>('select public.cm_cover_expire() as r');
    expect(files.files.map((f) => f.id)).toContain(up.upload_id);
    expect(await svc<number>('select public.cm_cover_purged($1) as r', [[up.upload_id]])).toBe(1);
    const again = await svc<{ files: Array<{ id: number }> }>('select public.cm_cover_expire() as r');
    expect(again.files.map((f) => f.id)).not.toContain(up.upload_id);
  });

  it('changing the photo starts again: the old upload leaves the queue; 72 hours without an answer is "expired"', async () => {
    const a = await register('pablo');
    const id = await mkPost('pablo', { kind: 'upload', upload_id: a.upload_id });
    const b = await register('pablo');
    await d.call('service', 'cm_post_edit', { p_actor: U('pablo'), p_post: id, p_title: 'A fine edited title', p_body: doc('edited'), p_body_text: 'edited', p_cover: { kind: 'upload', upload_id: b.upload_id } });
    expect((await q<{ status: string }>('select status from public.cm_cover_uploads where id = $1', [a.upload_id]))[0]!.status).toBe('expired');
    expect((await queue('mingi')).rows.map((r) => r.id)).toContain(b.upload_id);
    await d.advance(73 * 3600_000);
    await svc('select public.cm_cover_expire() as r');
    expect((await q<{ status: string }>('select status from public.cm_cover_uploads where id = $1', [b.upload_id]))[0]!.status).toBe('expired');
    expect((await cardOf('pablo', id)).cover).toEqual({ kind: 'generated', review: 'expired' });
    expect((await queue('mingi')).rows.map((r) => r.id)).not.toContain(b.upload_id);
  });

  it('an upload no post uses is expired after a day, a withdrawn one at once', async () => {
    const lone = await register('dawoon');
    const w = await register('dawoon');
    expect((await svc<{ withdrawn: boolean }>('select public.cm_cover_withdraw($1, $2) as r', [U('dawoon'), w.upload_id])).withdrawn).toBe(true);
    expect((await svc<{ withdrawn: boolean }>('select public.cm_cover_withdraw($1, $2) as r', [U('noor'), lone.upload_id])).withdrawn).toBe(false);
    await d.advance(25 * 3600_000);
    await svc('select public.cm_cover_expire() as r');
    expect((await q<{ status: string }>('select status from public.cm_cover_uploads where id = $1', [lone.upload_id]))[0]!.status).toBe('expired');
  });

  describe('H1: an edit never publishes or cancels the review state', () => {
    const states = ['pending', 'refused', 'expired', 'approved'] as const;
    for (const st of states) {
      it(`edit of a post whose photo is ${st}: the echoed author view is not stored, the photo keeps its state, no card carries "review" for anyone else`, async () => {
        const up = await register('hanbyul');
        const id = await mkPost('hanbyul', { kind: 'upload', upload_id: up.upload_id });
        if (st === 'approved') await review('mingi', up.upload_id, 'approve');
        if (st === 'refused') await review('mingi', up.upload_id, 'refuse', 'selfie');
        if (st === 'expired') { await d.advance(73 * 3600_000); await svc('select public.cm_cover_expire() as r'); }
        const mine = (await cardOf('hanbyul', id)).cover!;
        await edit('hanbyul', id, mine); // exactly what an editor that echoes the cover would send
        const status = (await q<{ status: string }>('select status from public.cm_cover_uploads where id = $1', [up.upload_id]))[0]!.status;
        expect(status).toBe(st === 'approved' ? 'approved' : st === 'pending' ? 'pending' : st);
        const stored = await rawCover(id);
        expect(JSON.stringify(stored)).not.toContain('review');
        expect(stored).toEqual(st === 'approved' ? { kind: 'upload', upload_id: up.upload_id } : { kind: 'generated' });
        for (const who of ['anon', 'noor', 'lucie']) expect(JSON.stringify(await cardOf(who, id))).not.toContain('review');
        if (st === 'pending') expect((await queue('mingi')).rows.map((r) => r.id)).toContain(up.upload_id);
      });
    }
    it('a generated cover with a review key is stored as the bare shape', async () => {
      const id = await mkPost('hanbyul', { kind: 'generated', review: 'expired', x: 1 });
      expect(await rawCover(id)).toEqual({ kind: 'generated' });
    });
    it('only the author gets the review key, and only for pending, refused or not reviewed in time', async () => {
      const up = await register('sol');
      const id = await mkPost('sol', { kind: 'upload', upload_id: up.upload_id });
      expect((await cardOf('sol', id)).cover).toEqual({ kind: 'generated', review: 'pending' });
      for (const who of ['anon', 'mira', 'lucie', 'mingi']) expect((await cardOf(who, id)).cover).toEqual({ kind: 'generated' });
      // spec change (pass 2): an edit that echoes the generated cover is NOT how a photo is taken back (cm_cover_retract is); the photo keeps waiting
      await edit('sol', id, { kind: 'generated' });
      expect((await cardOf('sol', id)).cover).toEqual({ kind: 'generated', review: 'pending' });
    });
    it('retract: the author takes back a waiting photo; it leaves the queue, cannot be approved, the card goes plain; a non-owner and a second try get the generic refusal', async () => {
      const up = await register('sol');
      const id = await mkPost('sol', { kind: 'upload', upload_id: up.upload_id });
      expect((await queue('mingi')).rows.map((r) => r.id)).toContain(up.upload_id);
      const gen = async (who: string): Promise<string> => { try { await svc('select public.cm_cover_retract($1, $2) as r', [U(who), id]); return 'ok'; } catch (e) { return String((e as Error).message); } };
      const other = await gen('noor');
      expect(other).toMatch(/cover_invalid/);
      expect((await queue('mingi')).rows.map((r) => r.id)).toContain(up.upload_id); // untouched by a stranger
      expect(await gen('sol')).toBe('ok');
      expect((await queue('mingi')).rows.map((r) => r.id)).not.toContain(up.upload_id);
      expect(['duplicate', 'not_found']).toContain(await code(review('mingi', up.upload_id, 'approve')));
      expect((await q<{ status: string }>('select status from public.cm_cover_uploads where id = $1', [up.upload_id]))[0]!.status).toBe('expired');
      expect(await rawCover(id)).toEqual({ kind: 'generated' });
      expect((await cardOf('sol', id)).cover).toEqual({ kind: 'generated' });
      expect(await gen('sol')).toMatch(/cover_invalid/);
      const files = await svc<{ files: Array<{ id: number }> }>('select public.cm_cover_expire() as r');
      expect(files.files.map((f) => f.id)).toContain(up.upload_id); // the file is swept
    });
    it('retract answers the same for an account whose file is not kept, and for a stranger', async () => {
      const adult = await register('teo'); const minor = await register('kai');
      const idT = await mkPost('teo', { kind: 'upload', upload_id: adult.upload_id });
      const idK = await mkPost('kai', { kind: 'upload', upload_id: minor.upload_id });
      const a = await svc<unknown>('select public.cm_cover_retract($1, $2) as r', [U('teo'), idT]);
      const b = await svc<unknown>('select public.cm_cover_retract($1, $2) as r', [U('kai'), idK]);
      expect(b).toEqual(a);
      // retract never touches purged_at: the not-kept row stays marked as having no file, the kept one is left for the sweep
      const pu = async (id: number): Promise<string | null> => (await q<{ p: string | null }>('select purged_at::text p from public.cm_cover_uploads where id = $1', [id]))[0]!.p;
      expect(await pu(minor.upload_id)).not.toBeNull();
      expect(await pu(adult.upload_id)).toBeNull();
      await db.exec('set role authenticated');
      expect(await failure(db, `select public.cm_cover_retract('${U('teo')}', ${idT})`)).toMatch(/permission denied/);
      await db.exec('reset role');
    });
    it('an upload cover with an arbitrary extra key on create is stored without it', async () => {
      const up = await register('yuna');
      const id = await mkPost('yuna', { kind: 'upload', upload_id: up.upload_id, path: 'x/y.jpg', anything: { a: 1 } });
      const stored = JSON.stringify(await rawCover(id));
      expect(stored).not.toMatch(/path|anything|x\/y/);
    });
  });

  describe('M2: the limits are checked before the image is decoded, and a classifier refusal counts', () => {
    it('precheck refuses a new account and a fourth photo, and writes nothing', async () => {
      for (let i = 0; i < 3; i++) await register('mira').catch(() => undefined); // the quota of the day is full
      await db.query(`update public.profiles set created_at = now() - interval '2 hours' where id = $1`, [U('fresh')]);
      const before = (await q<{ n: number }>('select count(*)::int n from public.cm_cover_uploads'))[0]!.n;
      expect(await code(svc('select public.cm_cover_precheck($1) as r', [U('fresh')]))).toBe('account_too_new');
      expect(await svc<{ ok: boolean }>('select public.cm_cover_precheck($1) as r', [U('lucie')])).toEqual({ ok: true });
      expect(await code(svc('select public.cm_cover_precheck($1) as r', [U('mira')]))).toBe('rate_limited');
      expect((await q<{ n: number }>('select count(*)::int n from public.cm_cover_uploads'))[0]!.n).toBe(before);
      await db.exec('set role authenticated');
      expect(await failure(db, `select public.cm_cover_precheck('${U('lucie')}')`)).toMatch(/permission denied/);
      await db.exec('reset role');
    });
    it('three classifier refusals use the quota of the day, and are never kept nor queued', async () => {
      const regNsfw = async (): Promise<Reg> => {
        const n = seq++;
        return svc<Reg>('select public.cm_cover_register($1, $2, $3, $4, $5, $6, true) as r', [U('rin' in CAST ? 'rin' : 'emi'), 'kpop', hex(n), '{}', `${U('rin' in CAST ? 'rin' : 'emi')}/${guid(n)}.jpg`, `community/covers/${guid(n + 5000)}.jpg`]);
      };
      const who = 'rin' in CAST ? 'rin' : 'emi';
      await db.query(`update public.profiles set created_at = now() - interval '30 days' where id = $1`, [U(who)]);
      for (let i = 0; i < 3; i++) expect((await regNsfw()).keep).toBe(false);
      expect(await code(svc('select public.cm_cover_precheck($1) as r', [U(who)]))).toBe('rate_limited');
      expect((await q<{ n: number }>(`select count(*)::int n from public.cm_cover_uploads where user_id = $1 and status = 'refused' and not kept`, [U(who)]))[0]!.n).toBe(3);
    });
  });

  describe('hash ban', () => {
    it('answers a photo refused for someone else exactly like any other refused photo, with no extra detail', async () => {
      const sha = hex(424242);
      const up = await register('pablo', { sha });
      await mkPost('pablo', { kind: 'upload', upload_id: up.upload_id });
      await review('mingi', up.upload_id, 'refuse', 'selfie');
      const bad = async (p: Promise<unknown>): Promise<string> => { try { await p; return 'no error'; } catch (e) { return String((e as Error).message); } };
      const seen = await bad(register('noor', { sha }));
      const n = seq++;
      const badPath = await bad(svc('select public.cm_cover_register($1, $2, $3, $4, $5, $6) as r', [U('noor'), 'kpop', hex(n), '{}', `${U('lucie')}/${guid(n)}.jpg`, `community/covers/${guid(n + 9000)}.jpg`]));
      expect(seen).toBe(badPath);
      expect(seen).not.toMatch(/seen_before/);
    });
  });

  describe('review stays in the reviewer\'s space', () => {
    it('an admin of STAY cannot see or answer a photo of a Lounge post; global staff can', async () => {
      const up = await register('noor');
      await mkPost('noor', { kind: 'upload', upload_id: up.upload_id }, 'lounge');
      expect((await queue('dawoon')).rows.map((r) => r.id)).not.toContain(up.upload_id);
      expect(await code(review('dawoon', up.upload_id, 'approve'))).toBe('forbidden');
      expect((await queue('mingi')).rows.map((r) => r.id)).toContain(up.upload_id);
      expect((await review('mingi', up.upload_id, 'approve')).status).toBe('approved');
    });
  });

  it('nothing here names an age band, and the cast kept its shape', () => {
    expect(Object.keys(CAST).length).toBeGreaterThan(10);
    const fn = priv('AM05-covers.sql').split('\n').filter((l) => !l.startsWith('--') && /raise|raise_exception|cm_raise/.test(l)).join('\n');
    expect(fn).not.toMatch(/adult|minor|age_band/i);
  });

  it('rollback: refuses while a row exists, then restores the C03 text', async () => {
    expect(await failure(db, priv('AM05-covers.rollback.sql'))).toMatch(/holds rows|upload cover/);
    await db.exec(`update public.cm_posts set cover = null where cover->>'kind' = 'upload'`);
    await db.exec(`delete from public.cm_cover_uploads`);
    expect(await failure(db, priv('AM05-covers.rollback.sql'))).toBeNull();
    expect((await q<{ n: number }>(`select count(*)::int n from pg_proc where pronamespace = 'public'::regnamespace and (proname like 'cm\\_cover\\_%' or prosrc like '%AM05%')`))[0]!.n).toBe(0);
    expect((await q<{ r: unknown }>(`select to_regclass('public.cm_cover_uploads') is null as r`))[0]!.r).toBe(true);
    expect(await failure(db, priv('AM05-covers.rollback.sql'))).toBeNull(); // idempotent
    expect(await code(mkPost('lucie', { kind: 'upload', upload_id: 1 }))).toBe('cover_invalid');
    expect(await failure(db, priv('AM05-covers.sql'))).toBeNull(); // and it applies again
  });
});
