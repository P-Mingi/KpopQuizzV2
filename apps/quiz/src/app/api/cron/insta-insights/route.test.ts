// INSTA-1 lane D: /api/cron/insta-insights. Read only on Meta, off by default, closed without the secret, no token in any answer.
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FAKE_TOKEN, FAKE_USER, makeClock, testDb } from '@/lib/insta/publish/testkit';

import type { TestDb } from '@/lib/insta/publish/testkit';

const state = vi.hoisted(() => ({ authorized: true, db: null as unknown, created: 0 }));
vi.mock('@/lib/cron-auth', () => ({ isCronAuthorized: () => state.authorized, cronForSite: () => null }));
vi.mock('@/lib/admin/guard', () => ({ adminNotFound: () => new Response(JSON.stringify({ error: 'not_found' }), { status: 404 }), requireAdmin: async () => ({ ok: false, res: new Response('no', { status: 404 }) }) }));
vi.mock('@/lib/supabase/server', () => ({ createServiceRoleClient: () => { state.created += 1; return (state.db as TestDb).client; } }));

import { GET } from './route';

let db: TestDb;
let sent: Array<{ method: string; url: string; auth: string | undefined }>;
const call = (): Promise<Response> => GET(new NextRequest('http://localhost/api/cron/insta-insights', { headers: { authorization: 'Bearer s' } })) as Promise<Response>;
const body = async (r: Response): Promise<Record<string, unknown>> => (await r.json()) as Record<string, unknown>;
const env = (over: Record<string, string> = {}): void => {
  for (const [k, v] of Object.entries({ NEXT_PUBLIC_SITE_ID: 'kpop', INSTA_ENABLED: '1', VERCEL_ENV: 'production', INSTA_MODE: 'api', INSTA_ACCESS_TOKEN: FAKE_TOKEN, INSTA_IG_USER_ID: FAKE_USER, INSTA_TOKEN_SET_ON: '2026-12-01', ...over })) vi.stubEnv(k, v);
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-14T10:00:00.000Z'));
  state.authorized = true; state.created = 0; sent = [];
  db = testDb({}, makeClock('2026-12-14T10:00:00.000Z'));
  state.db = db;
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: { method?: string; headers?: Record<string, string> }) => {
    sent.push({ method: init?.method ?? 'GET', url, auth: init?.headers?.authorization });
    if (url.includes('/me')) return new Response(JSON.stringify({ user_id: FAKE_USER, username: 'invented', followers_count: 9, media_count: 2 }), { status: 200 });
    if (url.includes('content_publishing_limit')) return new Response(JSON.stringify({ data: [{ quota_usage: 0, config: { quota_total: 50 } }] }), { status: 200 });
    return new Response(JSON.stringify({ data: [] }), { status: 200 });
  }));
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'info').mockImplementation(() => undefined);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('/api/cron/insta-insights', () => {
  it('404 without the secret; disabled by default; a preview deploy does nothing', async () => {
    env(); state.authorized = false;
    expect((await call()).status).toBe(404);
    state.authorized = true;
    vi.stubEnv('INSTA_ENABLED', '');
    expect(await body(await call())).toEqual({ ok: true, skipped: 'disabled' });
    env({ VERCEL_ENV: 'preview' });
    expect(await body(await call())).toEqual({ ok: true, skipped: 'not_production' });
    expect(sent).toHaveLength(0);
  });
  it('not in api mode, or without the token: nothing is read', async () => {
    env({ INSTA_MODE: '' });
    expect(await body(await call())).toEqual({ ok: true, skipped: 'mode' });
    env({ INSTA_ACCESS_TOKEN: '' });
    expect(await body(await call())).toEqual({ ok: true, skipped: 'no_token' });
    expect(sent).toHaveLength(0);
  });
  it('reads only (every request is a GET with the token in the header), even while the pause is on, and answers with counts and no secret', async () => {
    env();
    (db.tables.insta_settings![0] as Record<string, unknown>).paused = true;
    const res = await call();
    const j = await body(res);
    expect(j).toMatchObject({ ok: true, tokenOk: true, postsRead: 0, postsFailed: 0 });
    expect(sent.length).toBeGreaterThan(0);
    for (const s of sent) { expect(s.method).toBe('GET'); expect(s.auth).toBe(`Bearer ${FAKE_TOKEN}`); expect(s.url).not.toContain(FAKE_TOKEN); }
    expect(JSON.stringify(j)).not.toContain(FAKE_TOKEN);
    expect((db.tables.insta_settings![0] as { token_ok: boolean }).token_ok).toBe(true);
  });
  it('a rejected token is recorded: token_ok false and an alert in the journal', async () => {
    env();
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: { message: `Invalid OAuth access token ${FAKE_TOKEN}`, code: 190 } }), { status: 400 })));
    expect(await body(await call())).toMatchObject({ ok: true, tokenOk: false, alert: 'token_check_failed' });
    expect(JSON.stringify(db.tables.insta_log)).not.toContain(FAKE_TOKEN);
  });
});
