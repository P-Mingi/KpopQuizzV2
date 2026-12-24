// CM-5: the cover photo routes on injected ports (no model, no storage, no database): a refused photo is never stored, a model that is down is a 503, the answer is the
// same for every member, staff only for the queue, the public copy exists before the database says approved, a refusal deletes both copies, the sweep deletes what the database lists.
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fakeDriver, seedWorld } from '../contract-cases';
import { CmError } from '../types';

import { COVER_MAX_PIXELS, COVER_MIN_MS, encodeCover, getCoverQueue, postCover, postCoverRetract, postCoverReview, runCoverSweep, useCoverPorts } from './covers';
import { useEngineRpc } from './engine-rpc';
import { useFakeCommunity } from './rpc';
import { useTestSession } from './session';

import type { CoverPorts } from './covers';

let d: ReturnType<typeof fakeDriver>;
let me: { id: string; aal: 'aal1' | 'aal2' } | null = null;
const as = (k: string, aal: 'aal1' | 'aal2' = 'aal2'): void => { me = { id: d.world.user[k]!, aal }; };
const calls: Array<[string, Record<string, unknown>]> = [];
const stored: string[] = [];
const removed: string[] = [];
const publicPut: string[] = [];
const slept: number[] = [];
let gone: ((key: string) => boolean) = () => true;
let nsfw = false;
let modelDown = false;
let keep = true;
let regError: CmError | null = null;
let preError: CmError | null = null;
const JPEG = new Uint8Array(400).fill(7);
const ports: CoverPorts = {
  encode: async (b) => (b.length > 1000 ? null : b),
  classify: async () => { if (modelDown) throw new Error('model'); return { nsfw, scores: { Neutral: 0.9 } }; },
  storage: {
    putPrivate: async (p) => { stored.push(p); return true; },
    getPrivate: async () => JPEG,
    putPublic: async (p) => { publicPut.push(p); calls.push(['public_put', { p }]); return true; },
    remove: async (f) => { removed.push(...f.map((x) => `${x.bucket}:${x.path}`)); return new Set(f.map((x) => `${x.bucket}:${x.path}`).filter(gone)); },
    signed: async (p) => `https://signed.example/${p}`,
  },
  now: () => 1_000,
  sleep: async (ms) => { slept.push(ms); },
};
const up = (body: Uint8Array | string = JPEG, headers: Record<string, string> = {}): NextRequest => new NextRequest('http://localhost/api/community/covers', { method: 'POST', headers: { host: 'localhost', origin: 'http://localhost', 'content-type': 'image/jpeg', ...headers }, body: body as BodyInit });
const staffReq = (method: string, body?: unknown): NextRequest => new NextRequest('http://localhost/api/community/mod/covers', { method, headers: { host: 'localhost', origin: 'http://localhost', 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
const ROW = { id: 5, at: '2026-12-24T10:00:00.000Z', path: 'u/p.jpg', public_path: 'community/covers/x.jpg', scores: {}, author: { handle: 'sol_moa' }, post: { id: 9, title: 'A fine title', space_id: 1, slug: 'a' } };

beforeEach(async () => {
  vi.stubEnv('NET_COMMUNITY', '1');
  d = fakeDriver(); await seedWorld(d); useFakeCommunity(d.store);
  useTestSession(async () => me); me = null; nsfw = false; modelDown = false; keep = true; regError = null; preError = null;
  slept.length = 0; gone = () => true; calls.length = 0; stored.length = 0; removed.length = 0; publicPut.length = 0;
  useCoverPorts(ports);
  useEngineRpc(async (name, args) => {
    calls.push([name, args]);
    if (name === 'cm_cover_register') { if (regError) throw regError; return { upload_id: 11, keep: args.p_nsfw === true ? false : keep }; }
    if (name === 'cm_cover_precheck') { if (preError) throw preError; return { ok: true }; }
    if (name === 'cm_cover_queue') return { rows: [ROW] };
    if (name === 'cm_cover_review') return { id: 5, status: args.p_decision === 'approve' ? 'approved' : 'refused', path: ROW.path, public_path: ROW.public_path };
    if (name === 'cm_cover_expire') return { files: [{ id: 3, path: 'u/old.jpg', public_path: 'community/covers/old.jpg' }] };
    return {};
  });
});
afterEach(() => { useCoverPorts(null); useEngineRpc(null); useFakeCommunity(null); useTestSession(null); vi.unstubAllEnvs(); });

describe('POST /api/community/covers', () => {
  it('the minimum time starts after the classifier: a slow classifier is not added on top, and the floor still wraps register and store', async () => {
    as('sol');
    let t = 0;
    const clock: Partial<CoverPorts> = { now: () => t, sleep: async (ms) => { slept.push(ms); t += ms; } };
    useCoverPorts({ ...ports, ...clock, classify: async () => { t += 2700; return { nsfw: false, scores: {} }; } });
    await postCover(up());
    expect(slept).toEqual([COVER_MIN_MS]); // the 2.7 s of the model do not count against the floor
  });
  it('stores a checked photo and answers pending, the same for a member whose file the database drops', async () => {
    as('sol');
    const a = await postCover(up());
    const first = await a.json();
    expect([a.status, first]).toEqual([200, { ok: true, upload_id: 11, state: 'pending' }]);
    expect(stored).toHaveLength(1);
    keep = false; stored.length = 0;
    const b = await postCover(up());
    expect([b.status, await b.json()]).toEqual([200, first]);
    expect(stored).toHaveLength(0);
    const reg = calls.find(([n]) => n === 'cm_cover_register')![1];
    expect(reg).toMatchObject({ p_actor: d.world.user.sol, p_site: 'kpop' });
    expect(String(reg.p_path)).toMatch(new RegExp(`^${d.world.user.sol}/[0-9a-f-]{36}\\.jpg$`));
    expect(String(reg.p_public_path)).toMatch(/^community\/covers\/[0-9a-f-]{36}\.jpg$/);
    expect(reg.p_sha256).toMatch(/^[0-9a-f]{64}$/);
  });
  it('a photo nsfwjs refuses is never stored; it is recorded (it counts in the quota) and answered generically', async () => {
    as('sol'); nsfw = true;
    const r = await postCover(up());
    expect([r.status, (await r.json()).message]).toEqual([422, 'This photo cannot be used.']);
    expect(stored).toEqual([]);
    expect(calls.filter(([n]) => n === 'cm_cover_register').map(([, a]) => a.p_nsfw)).toEqual([true]);
  });
  it('a photo refused before for anyone gets the very same answer as a classifier refusal', async () => {
    as('sol'); nsfw = true;
    const a = await postCover(up());
    const first = [a.status, await a.json()];
    nsfw = false; regError = new CmError('cover_invalid');
    const b = await postCover(up());
    expect([b.status, await b.json()]).toEqual(first);
    expect(stored).toEqual([]);
  });
  it('M2: the limits are asked before the image is decoded or classified', async () => {
    as('sol');
    let decoded = 0; let classified = 0;
    useCoverPorts({ ...ports, encode: async (b) => { decoded += 1; return b; }, classify: async () => { classified += 1; return { nsfw: false, scores: {} }; } });
    preError = new CmError('account_too_new', { retry_after: 100 });
    expect((await postCover(up())).status).toBe(403);
    preError = new CmError('rate_limited', { retry_after: 60, limit: 3 });
    expect((await postCover(up())).status).toBe(429);
    expect([decoded, classified]).toEqual([0, 0]);
    expect(calls.map(([n]) => n)).toEqual(['cm_cover_precheck', 'cm_cover_precheck']);
  });
  it('the answer takes the same minimum time whether the file is kept or not', async () => {
    as('sol');
    await postCover(up());
    keep = false;
    await postCover(up());
    expect(slept).toEqual([COVER_MIN_MS, COVER_MIN_MS]);
  });
  it('M1: a body without Content-Length is cut off at the cap, a declared one is refused at once', async () => {
    as('sol');
    const big = new Uint8Array(4.6 * 1024 * 1024);
    const r = await postCover(up(big));
    expect(r.status).toBe(413);
    expect(calls.map(([n]) => n)).toEqual(['cm_cover_precheck']);
  });
  it('a model that is down is a 503 and nothing is stored or registered', async () => {
    as('sol'); modelDown = true;
    const r = await postCover(up());
    expect(r.status).toBe(503);
    expect(stored).toEqual([]);
    expect(calls.map(([n]) => n)).toEqual(['cm_cover_precheck']);
  });
  it('an unreadable file, a file that is too big, a guest, a foreign Origin, the flag off', async () => {
    as('sol');
    expect((await postCover(up(new Uint8Array(5000)))).status).toBe(415);
    expect((await postCover(up(JPEG, { 'content-length': String(99 * 1024 * 1024) }))).status).toBe(413);
    expect((await postCover(up(JPEG, { origin: 'https://evil.example' }))).status).toBe(403);
    me = null;
    expect((await postCover(up())).status).toBe(401);
    as('sol'); vi.stubEnv('NET_COMMUNITY', '');
    expect((await postCover(up())).status).toBe(404);
    expect(stored).toEqual([]);
  });
  it('the database refusing (new account, 3 a day) is a clean error with its code', async () => {
    as('sol');
    useEngineRpc(async () => { throw new CmError('rate_limited', { retry_after: 60, limit: 3 }); });
    const r = await postCover(up());
    expect([r.status, (await r.json()).error]).toEqual([429, 'rate_limited']);
  });
  it('a file that cannot be saved withdraws the row', async () => {
    as('sol');
    useCoverPorts({ ...ports, storage: { ...ports.storage, putPrivate: async () => false } });
    const r = await postCover(up());
    expect(r.status).toBe(500);
    expect(calls.map(([n]) => n)).toEqual(['cm_cover_precheck', 'cm_cover_register', 'cm_cover_withdraw']);
  });
});

describe('retract', () => {
  const rq = (body: unknown): NextRequest => new NextRequest('http://localhost/api/community/covers/retract', { method: 'POST', headers: { host: 'localhost', origin: 'http://localhost', 'content-type': 'application/json' }, body: JSON.stringify(body) });
  it('the author takes back the waiting photo of a post; the RPC gets the actor and the post', async () => {
    as('sol');
    const r = await postCoverRetract(rq({ post_id: 9 }));
    expect([r.status, await r.json()]).toEqual([200, { ok: true, state: 'withdrawn' }]);
    expect(calls.find(([n]) => n === 'cm_cover_retract')![1]).toEqual({ p_actor: d.world.user.sol, p_post: 9 });
  });
  it('a post that is not theirs, or has nothing waiting, is the generic refusal; a guest and a bad shape are refused', async () => {
    as('noor');
    useEngineRpc(async () => { throw new CmError('cover_invalid'); });
    const r = await postCoverRetract(rq({ post_id: 9 }));
    expect([r.status, (await r.json()).error]).toEqual([404, 'cover_invalid']);
    me = null;
    expect((await postCoverRetract(rq({ post_id: 9 }))).status).toBe(401);
    as('sol');
    expect((await postCoverRetract(rq({ post_id: 'x' }))).status).toBe(400);
  });
});

describe('the staff queue', () => {
  it('lists the photos with short links, for staff at aal2 only', async () => {
    as('lucie');
    const r = await getCoverQueue(staffReq('GET'));
    const j = await r.json();
    expect(r.status).toBe(200);
    expect(j.rows[0]).toMatchObject({ id: 5, url: 'https://signed.example/u/p.jpg', author: { handle: 'sol_moa' } });
    expect(JSON.stringify(j)).not.toContain('community/covers/x.jpg');
    for (const w of [() => as('sol'), () => { me = null; }, () => as('lucie', 'aal1')]) { w(); expect((await getCoverQueue(staffReq('GET'))).status).toBe(404); }
  });
  it('approve: the public copy is written BEFORE the database answers, then the private file goes', async () => {
    as('lucie');
    const r = await postCoverReview(staffReq('POST', { id: 5, decision: 'approve' }));
    expect([r.status, await r.json()]).toEqual([200, { ok: true, id: 5, status: 'approved' }]);
    const order = calls.map(([n]) => n);
    expect(order.indexOf('public_put')).toBeGreaterThan(-1);
    expect(order.indexOf('public_put')).toBeLessThan(order.indexOf('cm_cover_review'));
    expect(publicPut).toEqual(['community/covers/x.jpg']);
    expect(removed).toEqual(['private:u/p.jpg']);
  });
  it('approve: when the database does not approve, the public copy is deleted again', async () => {
    as('lucie');
    useEngineRpc(async (name) => { if (name === 'cm_cover_queue') return { rows: [ROW] }; throw new CmError('duplicate'); });
    const r = await postCoverReview(staffReq('POST', { id: 5, decision: 'approve' }));
    expect(r.status).toBeGreaterThanOrEqual(400);
    expect(publicPut).toEqual(['community/covers/x.jpg']);
    expect(removed).toEqual(['public:community/covers/x.jpg']);
  });
  it('refuse needs a reason, deletes both copies, and writes no public file', async () => {
    as('lucie');
    expect((await postCoverReview(staffReq('POST', { id: 5, decision: 'refuse' }))).status).toBe(422);
    expect((await postCoverReview(staffReq('POST', { id: 5, decision: 'refuse', reason: 'because' }))).status).toBe(422);
    const r = await postCoverReview(staffReq('POST', { id: 5, decision: 'refuse', reason: 'selfie' }));
    expect(r.status).toBe(200);
    expect(publicPut).toEqual([]);
    expect(removed.sort()).toEqual(['private:u/p.jpg', 'public:community/covers/x.jpg']);
  });
  it('a photo that is not in the reviewer queue is a 404, a bad shape is a 400, a fan is a 404', async () => {
    as('lucie');
    expect((await postCoverReview(staffReq('POST', { id: 99, decision: 'approve' }))).status).toBe(404);
    expect((await postCoverReview(staffReq('POST', { id: 5, decision: 'approve', extra: 1 }))).status).toBe(400);
    as('sol');
    expect((await postCoverReview(staffReq('POST', { id: 5, decision: 'approve' }))).status).toBe(404);
    expect(publicPut).toEqual([]);
  });
});

describe('the sweep', () => {
  it('deletes the files the database lists, then says so', async () => {
    const r = await runCoverSweep();
    expect(r).toEqual({ ok: true, purged: 1 });
    expect(removed.sort()).toEqual(['private:u/old.jpg', 'public:community/covers/old.jpg']);
    expect(calls.map(([n]) => n)).toEqual(['cm_cover_expire', 'cm_cover_purged']);
  });
  it('a photo whose file could not be deleted is not marked purged, and is listed again', async () => {
    gone = (k) => k !== 'public:community/covers/old.jpg';
    const r = await runCoverSweep();
    expect(r).toEqual({ ok: true, purged: 0, retry: 1 });
    expect(calls.map(([n]) => n)).toEqual(['cm_cover_expire']);
  });
  it('a database without the file is skipped, not an error', async () => {
    useEngineRpc(async () => { throw new CmError('not_live'); });
    expect(await runCoverSweep()).toEqual({ ok: true, skipped: 'not_live' });
  });
});

describe('encodeCover', () => {
  it('re-encodes a normal image to a JPEG and refuses one over the pixel limit before decoding it', async () => {
    const sharp = (await import('sharp')).default;
    const ok = await sharp({ create: { width: 300, height: 200, channels: 3, background: '#336699' } }).png().toBuffer();
    const out = await encodeCover(new Uint8Array(ok));
    expect(out && out[0] === 0xff && out[1] === 0xd8).toBe(true);
    const side = Math.ceil(Math.sqrt(COVER_MAX_PIXELS)) + 10;
    const huge = await sharp({ create: { width: side, height: side, channels: 3, background: '#000' } }).png({ compressionLevel: 9 }).toBuffer();
    expect(await encodeCover(new Uint8Array(huge))).toBeNull();
    expect(await encodeCover(new Uint8Array(500).fill(3))).toBeNull();
  });
});
