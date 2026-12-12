// INSTA-1 lane D: /api/cron/insta-schedule. Off by default, closed without the secret, drafts only, never a Meta call. Invented data.
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { makeClock, seedSlots, testDb } from '@/lib/insta/publish/testkit';

import type { TestDb } from '@/lib/insta/publish/testkit';

const state = vi.hoisted(() => ({ authorized: true, skipSite: false, db: null as unknown, created: 0 }));
vi.mock('@/lib/cron-auth', () => ({
  isCronAuthorized: () => state.authorized,
  cronForSite: () => (state.skipSite ? new Response(JSON.stringify({ skipped: true }), { status: 200 }) : null),
}));
vi.mock('@/lib/admin/guard', () => ({ adminNotFound: () => new Response(JSON.stringify({ error: 'not_found' }), { status: 404 }), requireAdmin: async () => ({ ok: false, res: new Response('no', { status: 404 }) }) }));
vi.mock('@/lib/supabase/server', () => ({ createServiceRoleClient: () => { state.created += 1; return (state.db as TestDb).client; } }));
vi.mock('@/lib/editorial/accounts', () => ({ getTeamIds: async () => new Set<string>() }));

import { GET } from './route';

let db: TestDb;
const call = (): Promise<Response> => GET(new NextRequest('http://localhost/api/cron/insta-schedule', { headers: { authorization: 'Bearer s' } })) as Promise<Response>;
const body = async (r: Response): Promise<Record<string, unknown>> => (await r.json()) as Record<string, unknown>;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-13T18:00:00.000Z'));
  state.authorized = true; state.skipSite = false; state.created = 0;
  db = testDb({ debate_questions: [{ id: 'd1', question: 'Which?', side_a: 'A', side_b: 'B' }] }, makeClock('2026-12-13T18:00:00.000Z'));
  seedSlots(db);
  state.db = db;
  vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('no network in this test'); }));
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'info').mockImplementation(() => undefined);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const on = (): void => { vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'kpop'); vi.stubEnv('INSTA_ENABLED', '1'); vi.stubEnv('VERCEL_ENV', 'production'); };

describe('/api/cron/insta-schedule', () => {
  it('404 without the secret', async () => {
    on(); state.authorized = false;
    expect((await call()).status).toBe(404);
    expect(state.created).toBe(0);
  });
  it('disabled by default: 200 with a reason and no database', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'kpop');
    expect(await body(await call())).toEqual({ ok: true, skipped: 'disabled' });
    expect(state.created).toBe(0);
  });
  it('a preview deploy writes nothing', async () => {
    on(); vi.stubEnv('VERCEL_ENV', 'preview');
    expect(await body(await call())).toEqual({ ok: true, skipped: 'not_production' });
    expect(db.writes).toHaveLength(0);
  });
  it('not_live when the SQL is not applied', async () => {
    on(); db.tables.insta_settings = [];
    expect(await body(await call())).toEqual({ ok: true, skipped: 'not_live' });
  });
  it('runs in any mode and while paused: drafts only, no Meta call, counts in the answer', async () => {
    on(); vi.stubEnv('INSTA_MODE', 'kit');
    (db.tables.insta_settings![0] as Record<string, unknown>).paused = true;
    const j = await body(await call());
    expect(j).toMatchObject({ ok: true, weekStart: '2026-12-14T00:00:00.000Z' });
    expect(Number(j.created)).toBeGreaterThan(0);
    expect(db.tables.insta_posts!.every((p) => p.status === 'draft')).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
  });
  it('a failing read answers 200 with a reason and writes no draft', async () => {
    on();
    const orig = db.client.from.bind(db.client);
    (db.client as unknown as { from: unknown }).from = (t: string) => { if (t === 'quizzes' || t === 'debate_questions') throw new Error('read failed'); return orig(t); };
    expect(await body(await call())).toEqual({ ok: false, skipped: 'plan_failed' });
    expect(db.tables.insta_posts).toEqual([]);
  });
});
