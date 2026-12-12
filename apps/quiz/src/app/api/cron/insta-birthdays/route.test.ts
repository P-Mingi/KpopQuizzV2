// INSTA-1 lane A: /api/cron/insta-birthdays. Off by default, closed to callers without the secret, silent when the SQL is not applied,
// counts only in the answer, and no write outside idol_birth_facts and insta_log. Invented idols, fake network, in-memory database.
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

const MB = '00000000-0000-4000-8000-000000000001';
const call = (): Promise<Response> => GET(new NextRequest('http://localhost/api/cron/insta-birthdays', { headers: { authorization: 'Bearer s' } })) as Promise<Response>;

function stubNetwork(): void {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url.includes('wikidata.org')) {
      return new Response(JSON.stringify({ results: { bindings: [{ person: { value: 'http://www.wikidata.org/entity/Q900001' }, birth_dates: { value: '1990-05-17/p11' }, mbids: { value: MB }, deaths: { value: '0' } }] } }), { status: 200 });
    }
    return new Response(JSON.stringify({ type: 'Person', 'life-span': { begin: '1990-05-17' } }), { status: 200 });
  }));
}

beforeEach(() => {
  state.authorized = true; state.skipSite = false; state.created = 0;
  state.db = fakeDb({ insta_settings: [{ id: 1 }], idols: [{ id: 1, wikidata_qid: 'Q900001' }], idol_birth_facts: [], insta_log: [] });
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'kpop');
  vi.stubEnv('VERCEL_ENV', 'production');
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('/api/cron/insta-birthdays', () => {
  it('does nothing on a preview deployment (no database opened)', async () => {
    vi.stubEnv('INSTA_ENABLED', '1'); vi.stubEnv('BIRTHDAYS_IMPORT', '1');
    vi.stubEnv('VERCEL_ENV', 'preview');
    expect(await (await call()).json()).toEqual({ ok: true, skipped: 'not_production' });
    expect(state.created).toBe(0);
  });
  it('404 without the secret, whatever the flags', async () => {
    state.authorized = false;
    vi.stubEnv('INSTA_ENABLED', '1'); vi.stubEnv('BIRTHDAYS_IMPORT', '1');
    expect((await call()).status).toBe(404);
    expect(state.created).toBe(0);
  });

  it('does nothing and touches no database when a flag is off (default)', async () => {
    expect(await (await call()).json()).toEqual({ ok: true, skipped: 'disabled' });
    vi.stubEnv('INSTA_ENABLED', '1');
    expect(await (await call()).json()).toEqual({ ok: true, skipped: 'disabled' });
    vi.stubEnv('INSTA_ENABLED', ''); vi.stubEnv('BIRTHDAYS_IMPORT', '1');
    expect(await (await call()).json()).toEqual({ ok: true, skipped: 'disabled' });
    expect(state.created).toBe(0);
  });

  it('a build that is not kpop answers its skip', async () => {
    vi.stubEnv('INSTA_ENABLED', '1'); vi.stubEnv('BIRTHDAYS_IMPORT', '1');
    state.skipSite = true;
    expect(await (await call()).json()).toEqual({ skipped: true });
    expect(state.created).toBe(0);
  });

  it('answers not_live and writes nothing when the SQL is not applied', async () => {
    vi.stubEnv('INSTA_ENABLED', '1'); vi.stubEnv('BIRTHDAYS_IMPORT', '1');
    state.db = fakeDb({});
    expect(await (await call()).json()).toEqual({ ok: true, skipped: 'not_live' });
    expect((state.db as FakeDb).writes).toHaveLength(0);
  });

  it('runs the import with both flags on: counts only, writes idol_birth_facts and one log line', async () => {
    vi.stubEnv('INSTA_ENABLED', '1'); vi.stubEnv('BIRTHDAYS_IMPORT', '1');
    stubNetwork();
    const body = await (await call()).json();
    expect(body).toMatchObject({ ok: true, considered: 1, agreedAdults: 1, disputes: 0, minors: 0, errors: 0 });
    expect(JSON.stringify(body)).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    const db = state.db as FakeDb;
    expect(new Set(db.writes.map((w) => w.table))).toEqual(new Set(['idol_birth_facts', 'insta_log']));
    const log = db.tables.insta_log![0]!;
    expect(log).toMatchObject({ kind: 'birthdays', outcome: 'ok' });
    expect(JSON.stringify(log)).not.toMatch(/\d{4}-\d{2}-\d{2}/);
  });
});
