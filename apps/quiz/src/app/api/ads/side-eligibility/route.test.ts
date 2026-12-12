// ADS-READY-1 part B: GET /api/ads/side-eligibility.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const session = { token: null as string | null, user: null as { id: string } | null, throws: false, team: new Set<string>(), authError: null as null | { status?: number; code?: string; message: string }, teamThrows: false };

vi.mock('@/lib/supabase/server', () => ({
  createServerClient: async () => {
    if (session.throws) throw new Error('cookies unavailable');
    return {
      auth: {
        getSession: async () => ({ data: { session: session.token ? { access_token: session.token } : null } }),
        getUser: async () => (session.user ? { data: { user: session.user }, error: null } : { data: { user: null }, error: session.authError ?? Object.assign(new Error('bad token'), { status: 401 }) }),
      },
    };
  },
}));
// The admin list is the real lib/admin/list.ts, read from ADMIN_USER_IDS (stubbed to admin-1 below).
vi.mock('@/lib/ads/quiz-side-ad-team', () => ({ isTeamAccountStrict: async (id: string) => { if (session.teamThrows) throw new Error('team_lookup_failed'); return session.team.has(id); } }));

async function get(country: string | null): Promise<Response> {
  const { GET } = await import('./route');
  const { NextRequest } = await import('next/server');
  const headers: Record<string, string> = country === null ? {} : { 'x-vercel-ip-country': country };
  return GET(new NextRequest('https://kpopquiz.org/api/ads/side-eligibility', { headers }));
}

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'kpop');
  vi.stubEnv('SITE_ID', '');
  vi.stubEnv('NET_QUIZ_SIDE_AD', '1');
  vi.stubEnv('NEXT_PUBLIC_NET_QUIZ_SIDE_AD', '1');
  vi.stubEnv('ADMIN_USER_IDS', 'admin-1');
  session.token = null; session.user = null; session.throws = false; session.team = new Set(); session.authError = null; session.teamThrows = false;
});
afterEach(() => vi.unstubAllEnvs());

describe('the route', () => {
  it('is dynamic and never stored: private, no-store', async () => {
    const mod = await import('./route');
    expect(mod.dynamic).toBe('force-dynamic');
    const res = await get('US');
    expect(res.headers.get('cache-control')).toBe('private, no-store');
  });
  it('a visitor outside the consent regions: eligible, region other', async () => {
    const res = await get('US');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ eligible: true, region: 'other' });
  });
  it('a consent country, or no country header: not eligible, region consent', async () => {
    expect(await (await get('FR')).json()).toEqual({ eligible: false, region: 'consent' });
    expect(await (await get('GB')).json()).toEqual({ eligible: false, region: 'consent' });
    expect(await (await get(null)).json()).toEqual({ eligible: false, region: 'consent' });
  });
  it('QUIZ_SIDE_AD_CONSENT_REGIONS is not read: a consent country stays not eligible even with it set', async () => {
    vi.stubEnv('QUIZ_SIDE_AD_CONSENT_REGIONS', '1');
    expect(await (await get('DE')).json()).toEqual({ eligible: false, region: 'consent' });
  });
  it('NET_QUIZ_SIDE_AD=0 answers 404 at once, with the no-store header; so does an unset flag, a missing public flag, and the hub and anime builds', async () => {
    vi.stubEnv('NET_QUIZ_SIDE_AD', '0');
    let res = await get('US');
    expect(res.status).toBe(404);
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    vi.stubEnv('NET_QUIZ_SIDE_AD', '');
    expect((await get('US')).status).toBe(404);
    vi.stubEnv('NET_QUIZ_SIDE_AD', '1');
    vi.stubEnv('NEXT_PUBLIC_NET_QUIZ_SIDE_AD', '');
    expect((await get('US')).status).toBe(404);
    vi.stubEnv('NEXT_PUBLIC_NET_QUIZ_SIDE_AD', '1');
    for (const site of ['hub', 'anime']) {
      vi.resetModules();
      vi.stubEnv('NEXT_PUBLIC_SITE_ID', site);
      res = await get('US');
      expect(res.status, site).toBe(404);
    }
  });
  // Owner decision of 2026-12-08 (ADS-READY-1 point 9): no admin ever sees an ad, second factor or not (an admin's click on an ad is an invalid click).
  it('a listed admin is never eligible, whether or not the session passed the admin check', async () => {
    session.token = 't'; session.user = { id: 'admin-1' };
    expect(await (await get('US')).json()).toEqual({ eligible: false, region: 'other' });
  });
  it('the list is the one read: an id that is not listed is a player, and an empty list excludes nobody', async () => {
    session.token = 't'; session.user = { id: 'admin-2' };
    expect(await (await get('US')).json()).toEqual({ eligible: true, region: 'other' });
    vi.stubEnv('ADMIN_USER_IDS', '');
    session.user = { id: 'admin-1' };
    expect(await (await get('US')).json()).toEqual({ eligible: true, region: 'other' });
  });
  it('a Team account is never eligible', async () => {
    session.token = 't'; session.user = { id: 'team-1' }; session.team = new Set(['team-1']);
    expect(await (await get('US')).json()).toEqual({ eligible: false, region: 'other' });
  });
  it('an ordinary signed in player is eligible; a token the auth server refuses counts as a visitor', async () => {
    session.token = 't'; session.user = { id: 'fan-1' };
    expect(await (await get('US')).json()).toEqual({ eligible: true, region: 'other' });
    session.user = null;
    expect(await (await get('US')).json()).toEqual({ eligible: true, region: 'other' });
  });
  it('a session that cannot be read fails closed: not eligible', async () => {
    session.throws = true;
    expect(await (await get('US')).json()).toEqual({ eligible: false, region: 'other' });
  });
  it('the answer carries nothing else: no id, no country code, no user', async () => {
    session.token = 't'; session.user = { id: 'fan-1' };
    const j = await (await get('US')).json();
    expect(Object.keys(j).sort()).toEqual(['eligible', 'region']);
  });
});

describe('the route fails closed when it cannot tell who asks', () => {
  it('an auth outage with a token present (5xx, no status) is not eligible; an invalid or expired token is a guest', async () => {
    session.token = 't';
    session.authError = { status: 500, message: 'upstream' };
    expect(await (await get('US')).json()).toMatchObject({ eligible: false });
    session.authError = { message: 'fetch failed' };
    expect(await (await get('US')).json()).toMatchObject({ eligible: false });
    session.authError = { status: 401, message: 'invalid JWT' };
    expect(await (await get('US')).json()).toMatchObject({ eligible: true });
    session.authError = { code: 'bad_jwt', message: 'x' };
    expect(await (await get('US')).json()).toMatchObject({ eligible: true });
  });
  it('a failed Team lookup is not eligible, never a guest', async () => {
    session.token = 't'; session.user = { id: 'fan-1' }; session.teamThrows = true;
    expect(await (await get('US')).json()).toMatchObject({ eligible: false });
  });
});
