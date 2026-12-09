// INSTA-1 lane D: /api/cron/insta-publish. Closed to callers without the secret, a no-op while the flags or the pause say so, read only in a dry run,
// and the token only ever in the Authorization header. Invented posts, a stub fetch standing in for Instagram, an in-memory database.
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FAKE_TOKEN, FAKE_USER, fakeJpeg, fakeMediaHost, makeClock, seedPost, testDb } from '@/lib/insta/publish/testkit';

import type { TestDb } from '@/lib/insta/publish/testkit';

const state = vi.hoisted(() => ({ authorized: true, skipSite: false, db: null as unknown, created: 0, wired: true }));
vi.mock('@/lib/cron-auth', () => ({
  isCronAuthorized: () => state.authorized,
  cronForSite: () => (state.skipSite ? new Response(JSON.stringify({ skipped: true }), { status: 200 }) : null),
}));
vi.mock('@/lib/admin/guard', () => ({ adminNotFound: () => new Response(JSON.stringify({ error: 'not_found' }), { status: 404 }), requireAdmin: async () => ({ ok: false, res: new Response('no', { status: 404 }) }) }));
vi.mock('@/lib/supabase/server', () => ({ createServiceRoleClient: () => { state.created += 1; return (state.db as TestDb).client; } }));
vi.mock('@/lib/insta/publish/wire', async () => {
  const actual = await vi.importActual<typeof import('@/lib/insta/publish/wire')>('@/lib/insta/publish/wire');
  return {
    ...actual,
    slideRenderer: () => (state.wired ? { jpegs: async () => [fakeJpeg(1)] } : actual.slideRenderer()),
    mediaHost: () => fakeMediaHost(),
  };
});

import { GET } from './route';

let db: TestDb;
const call = (): Promise<Response> => GET(new NextRequest('http://localhost/api/cron/insta-publish', { headers: { authorization: 'Bearer s' } })) as Promise<Response>;
const body = async (r: Response): Promise<Record<string, unknown>> => (await r.json()) as Record<string, unknown>;

interface Sent { method: string; url: string; auth: string | undefined; body: string | undefined }
let sent: Sent[];
function stubInstagram(): void {
  let n = 0;
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) => {
    const method = init?.method ?? 'GET';
    sent.push({ method, url, auth: init?.headers?.authorization, body: init?.body });
    const ok = (j: unknown) => new Response(JSON.stringify(j), { status: 200 });
    if (url.includes('/media_publish')) return ok({ id: 'M1' });
    if (method === 'POST') return ok({ id: `C${++n}` });
    if (url.includes('content_publishing_limit')) return ok({ data: [{ quota_usage: 1, config: { quota_total: 50 } }] });
    if (url.includes('fields=permalink')) return ok({ permalink: 'https://www.instagram.com/p/M1/' });
    if (url.includes('status_code')) return ok({ status_code: 'FINISHED' });
    return ok({ data: [] });
  }));
}

function env(over: Record<string, string> = {}): void {
  for (const [k, v] of Object.entries({ NEXT_PUBLIC_SITE_ID: 'kpop', INSTA_ENABLED: '1', VERCEL_ENV: 'production', INSTA_MODE: 'api', INSTA_ACCESS_TOKEN: FAKE_TOKEN, INSTA_IG_USER_ID: FAKE_USER, ...over })) vi.stubEnv(k, v);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-14T10:00:00.000Z'));
  state.authorized = true; state.skipSite = false; state.created = 0; state.wired = true; sent = [];
  db = testDb({}, makeClock('2026-12-14T10:00:00.000Z'));
  state.db = db;
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'info').mockImplementation(() => undefined);
  stubInstagram();
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('/api/cron/insta-publish: the doors', () => {
  it('404 without the secret, whatever the flags', async () => {
    env(); state.authorized = false;
    expect((await call()).status).toBe(404);
    expect(state.created).toBe(0);
  });
  it('a build that is not kpop answers its skip', async () => {
    env(); state.skipSite = true;
    expect(await body(await call())).toEqual({ skipped: true });
    expect(state.created).toBe(0);
  });
  it('INSTA_ENABLED off (the default): 200 with a reason, no database, no Meta', async () => {
    env({ INSTA_ENABLED: '' });
    expect(await body(await call())).toEqual({ ok: true, skipped: 'disabled' });
    expect(state.created).toBe(0);
    expect(sent).toHaveLength(0);
  });
  it('a preview deploy never publishes', async () => {
    env({ VERCEL_ENV: 'preview' });
    expect(await body(await call())).toEqual({ ok: true, skipped: 'not_production' });
    expect(state.created).toBe(0);
  });
  it('the SQL not applied: not_live, nothing written', async () => {
    env(); db.tables.insta_settings = [];
    expect(await body(await call())).toEqual({ ok: true, skipped: 'not_live' });
    expect(db.writes).toHaveLength(0);
  });
  it('INSTA_MODE kit (the default) never calls Meta', async () => {
    env({ INSTA_MODE: '' }); seedPost(db);
    expect(await body(await call())).toEqual({ ok: true, skipped: 'mode' });
    expect(sent).toHaveLength(0);
    expect(db.writes).toHaveLength(0);
  });
  it('the general pause stops it (and it is on by default in the SQL)', async () => {
    env(); seedPost(db); (db.tables.insta_settings![0] as Record<string, unknown>).paused = true;
    expect(await body(await call())).toEqual({ ok: true, skipped: 'paused' });
    expect(sent).toHaveLength(0);
  });
  it('no token or no account id: no_token', async () => {
    env({ INSTA_ACCESS_TOKEN: '' }); seedPost(db);
    expect(await body(await call())).toEqual({ ok: true, skipped: 'no_token' });
    vi.stubEnv('INSTA_ACCESS_TOKEN', FAKE_TOKEN); vi.stubEnv('INSTA_IG_USER_ID', 'abc');
    expect(await body(await call())).toEqual({ ok: true, skipped: 'no_token' });
    expect(sent).toHaveLength(0);
  });
});

describe('/api/cron/insta-publish: the run', () => {
  it('dry run (the default): the post is not published and Meta receives no write', async () => {
    env(); seedPost(db);
    const j = await body(await call());
    expect(j).toMatchObject({ ok: true, dry: true, outcome: 'dry' });
    expect(sent.filter((s) => s.method !== 'GET')).toHaveLength(0);
    expect(db.tables.insta_posts![0]!.status).toBe('scheduled');
  });

  it('INSTA_DRY_RUN=0 is not enough while insta_settings.dry_run is true', async () => {
    env({ INSTA_DRY_RUN: '0' }); seedPost(db);
    expect(await body(await call())).toMatchObject({ dry: true, outcome: 'dry' });
    expect(sent.filter((s) => s.method !== 'GET')).toHaveLength(0);
  });

  it('both off: one container, one publish, the token only in the Authorization header, nothing secret in the answer', async () => {
    env({ INSTA_DRY_RUN: '0' }); seedPost(db);
    (db.tables.insta_settings![0] as Record<string, unknown>).dry_run = false;
    const res = await call();
    const text = JSON.stringify(await res.clone().json());
    expect(await body(res)).toMatchObject({ ok: true, dry: false, outcome: 'published', postId: 1 });
    expect(sent.filter((s) => s.url.endsWith('/media') && s.method === 'POST')).toHaveLength(1);
    expect(sent.filter((s) => s.url.includes('/media_publish'))).toHaveLength(1);
    for (const s of sent) {
      expect(s.auth).toBe(`Bearer ${FAKE_TOKEN}`);
      expect(s.url).not.toContain(FAKE_TOKEN);
      expect(s.body ?? '').not.toContain(FAKE_TOKEN);
    }
    expect(text).not.toContain(FAKE_TOKEN);
    expect(JSON.stringify(db.tables.insta_log)).not.toContain(FAKE_TOKEN);
    expect(db.tables.insta_posts![0]!.status).toBe('published');
  });

  it('two crons at once: one publish', async () => {
    env({ INSTA_DRY_RUN: '0' }); seedPost(db);
    (db.tables.insta_settings![0] as Record<string, unknown>).dry_run = false;
    await Promise.all([call(), call()]);
    expect(sent.filter((s) => s.url.includes('/media_publish'))).toHaveLength(1);
  });

  it('with the renderer not wired (the state until ORCH wires lane B) nothing is published and the failure is counted and alerted', async () => {
    state.wired = false;
    env({ INSTA_DRY_RUN: '0' }); seedPost(db);
    (db.tables.insta_settings![0] as Record<string, unknown>).dry_run = false;
    const j = await body(await call());
    expect(j).toMatchObject({ ok: true, outcome: 'failed' });
    expect(String(j.reason)).toContain('renderer not wired');
    expect(sent.filter((s) => s.method !== 'GET')).toHaveLength(0);
    expect(db.tables.insta_posts![0]).toMatchObject({ status: 'scheduled', attempts: 1 });
    expect(db.tables.insta_log!.some((l) => (l.detail as { alert?: string }).alert === 'renderer_not_wired')).toBe(true);
  });

  it('a store failure answers 200 with a reason, not an error page', async () => {
    env(); seedPost(db);
    (state.db as TestDb).client.from = (() => { throw new Error(`db down ${FAKE_TOKEN}`); }) as never;
    const r = await call();
    expect(r.status).toBe(200);
    expect(await body(r)).toEqual({ ok: false, skipped: 'preflight_failed' });
    expect(JSON.stringify((console.error as ReturnType<typeof vi.fn>).mock.calls)).not.toContain(FAKE_TOKEN);
  });
});
