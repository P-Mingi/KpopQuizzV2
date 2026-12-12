// INSTA-1 lane C: /api/cron/insta-ideas. Off by default, closed without the secret, silent when the SQL is not applied, counts only in the answer.
// Fake network, in-memory database: no real call.
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fakeDb } from '@/lib/insta/fake-db';

import type { FakeDb } from '@/lib/insta/fake-db';

const state = vi.hoisted(() => ({ authorized: true, skipSite: false, db: null as unknown, created: 0 }));
vi.mock('@/lib/cron-auth', () => ({
  isCronAuthorized: () => state.authorized,
  cronForSite: () => (state.skipSite ? new Response(JSON.stringify({ skipped: true }), { status: 200 }) : null),
}));
vi.mock('@/lib/admin/guard', () => ({ adminNotFound: () => new Response(JSON.stringify({ error: 'not_found' }), { status: 404 }), requireAdmin: async () => ({ ok: false, res: new Response('no', { status: 404 }) }) }));
vi.mock('@/lib/entity-images/route-kit', () => ({ sameOrigin: () => false }));
vi.mock('@/lib/supabase/server', () => ({ createServiceRoleClient: () => { state.created += 1; return (state.db as FakeDb).client; } }));

import { GET } from './route';

const call = (): Promise<Response> => GET(new NextRequest('http://localhost/api/cron/insta-ideas', { headers: { authorization: 'Bearer s' } })) as Promise<Response>;

beforeEach(() => {
  state.authorized = true; state.skipSite = false; state.created = 0;
  state.db = fakeDb({ insta_settings: [{ id: 1 }], insta_ideas: [], insta_log: [] });
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'kpop');
  vi.stubEnv('VERCEL_ENV', 'production');
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url.includes('yg-life')) return new Response('<rss><channel><item><title>Sample news</title><link>https://example.org/n1</link><pubDate>Tue, 08 Dec 2026 09:00:00 GMT</pubDate></item></channel></rss>', { status: 200 });
    return new Response('', { status: 503 });
  }));
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('/api/cron/insta-ideas', () => {
  it('does nothing on a preview deployment (no database opened)', async () => {
    vi.stubEnv('INSTA_ENABLED', '1');
    vi.stubEnv('VERCEL_ENV', 'preview');
    expect(await (await call()).json()).toEqual({ ok: true, skipped: 'not_production' });
    expect(state.created).toBe(0);
  });
  it('404 without the secret', async () => {
    state.authorized = false;
    vi.stubEnv('INSTA_ENABLED', '1');
    expect((await call()).status).toBe(404);
    expect(state.created).toBe(0);
  });
  it('does nothing and opens no database while INSTA_ENABLED is off', async () => {
    expect(await (await call()).json()).toEqual({ ok: true, skipped: 'disabled' });
    expect(state.created).toBe(0);
    expect(vi.mocked(fetch)).not.toHaveBeenCalled();
  });
  it('a build that is not kpop answers its skip', async () => {
    vi.stubEnv('INSTA_ENABLED', '1');
    state.skipSite = true;
    expect(await (await call()).json()).toEqual({ skipped: true });
  });
  it('silent when SQL 001 is not applied', async () => {
    vi.stubEnv('INSTA_ENABLED', '1');
    state.db = fakeDb({});
    expect(await (await call()).json()).toEqual({ ok: true, skipped: 'not_live' });
    expect((state.db as FakeDb).writes).toHaveLength(0);
  });
  it('stores the new ideas and answers counts only', async () => {
    vi.stubEnv('INSTA_ENABLED', '1');
    const body = await (await call()).json();
    expect(body).toEqual({ ok: true, read: { yg_life_rss: 1 }, added: 1, errors: 2 });
    expect(JSON.stringify(body)).not.toContain('Sample news');
    expect((state.db as FakeDb).tables.insta_ideas).toHaveLength(1);
  });
});
