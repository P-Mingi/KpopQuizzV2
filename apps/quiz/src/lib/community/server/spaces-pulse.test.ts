// CM-SP01: the route of the Spaces pulse. Flag off 404, no session 401, the user id is the session's (never a query or a body field), a foreign Origin 403,
// the answer is validated and clamped, and a failing database is an error, never a made-up number.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { route } from './route';
import { pulseHandler, usePulseRpc } from './spaces-pulse';

import type { NextRequest } from 'next/server';
import type { VerifiedUser } from './session';

const ME = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const URL0 = 'https://kpopquiz.org/api/community/spaces/pulse';
const user = (id: string): VerifiedUser => ({ id, aal: 'aal1' } as VerifiedUser);
const make = (u: VerifiedUser | null) => route({ auth: 'user', site: 'kpop', env: {} as never, getUser: async () => u }, pulseHandler);
const req = (url = URL0, init: RequestInit = {}): NextRequest => new Request(url, { method: 'GET', ...init }) as unknown as NextRequest;
const GOOD = { online: 6, spaces: [{ space_id: 3, unread: 7, mention: true, active: 5 }], circle: [{ user_id: OTHER, name: 'Mira', avatar_url: 'https://img.example/m.png', team: false }] };

beforeEach(() => { process.env.NET_COMMUNITY = '1'; });
afterEach(() => { delete process.env.NET_COMMUNITY; usePulseRpc(null); vi.restoreAllMocks(); });

describe('GET /api/community/spaces/pulse', () => {
  it('flag off is a 404 flag_off and the database is not asked', async () => {
    delete process.env.NET_COMMUNITY;
    const fn = vi.fn(async () => GOOD); usePulseRpc(fn);
    const res = await make(user(ME))(req());
    expect([res.status, (await res.json()).error]).toEqual([404, 'flag_off']);
    expect(fn).not.toHaveBeenCalled();
  });

  it('no session is a 401 unauthenticated and the database is not asked', async () => {
    const fn = vi.fn(async () => GOOD); usePulseRpc(fn);
    const res = await make(null)(req());
    expect([res.status, (await res.json()).error]).toEqual([401, 'unauthenticated']);
    expect(fn).not.toHaveBeenCalled();
  });

  it('the user id comes from the session: a query or a body naming somebody else changes nothing', async () => {
    const fn = vi.fn(async (_a: { p_user: string; p_site: string }) => GOOD); usePulseRpc(fn);
    const res = await make(user(ME))(req(`${URL0}?p_user=${OTHER}&user=${OTHER}&user_id=${OTHER}&site=anime&p_site=anime`, { headers: { 'x-user-id': OTHER } }));
    expect(res.status).toBe(200);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn.mock.calls[0]![0]).toEqual({ p_user: ME, p_site: 'kpop' });
    const res2 = await make(user(ME))(new Request(URL0, { method: 'POST', headers: { origin: 'https://kpopquiz.org', 'content-type': 'application/json' }, body: JSON.stringify({ p_user: OTHER, user_id: OTHER }) }) as unknown as NextRequest);
    void res2;
    for (const c of fn.mock.calls) expect(c[0].p_user).toBe(ME);
  });

  it('a foreign Origin is a 403 bad_origin; no Origin, or this site, is fine', async () => {
    const fn = vi.fn(async () => GOOD); usePulseRpc(fn);
    const bad = await make(user(ME))(req(URL0, { headers: { origin: 'https://evil.example' } }));
    expect([bad.status, (await bad.json()).error]).toEqual([403, 'bad_origin']);
    expect(fn).not.toHaveBeenCalled();
    expect((await make(user(ME))(req(URL0, { headers: { origin: 'https://kpopquiz.org' } }))).status).toBe(200);
    expect((await make(user(ME))(req())).status).toBe(200);
  });

  it('answers the result, no-store', async () => {
    usePulseRpc(async () => GOOD);
    const res = await make(user(ME))(req());
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual(GOOD);
  });

  it('validates and clamps what the database says', async () => {
    usePulseRpc(async () => ({
      online: 2,
      spaces: [
        { space_id: 1, unread: 4000, mention: 'yes', active: 2 },
        { space_id: 2, unread: -5, mention: true, active: 3.9 },
        { space_id: 2, unread: 1, mention: false, active: null },
        { space_id: 'x', unread: 1 }, { space_id: 0, unread: 1 }, null, 'no',
      ],
      circle: [
        { user_id: OTHER, name: '  Mira  ', avatar_url: 'javascript:alert(1)', team: 'yes', email: 'leak@example.com' },
        { user_id: 'not-a-uuid', name: 'Bad', avatar_url: null, team: false },
        { user_id: ME, name: '', avatar_url: null, team: false },
        ...Array.from({ length: 20 }, (_, i) => ({ user_id: `33333333-3333-4333-8333-${String(i).padStart(12, '0')}`, name: 'p' + i, avatar_url: null, team: true })),
      ],
    }));
    const body = await (await make(user(ME))(req())).json();
    expect(body.spaces).toEqual([{ space_id: 1, unread: 100, mention: false, active: null }, { space_id: 2, unread: 0, mention: true, active: 3 }]);
    expect(body.online).toBeNull();
    expect(body.circle).toHaveLength(12);
    expect(body.circle[0]).toEqual({ user_id: OTHER, name: 'Mira', avatar_url: null, team: false });
    expect(JSON.stringify(body)).not.toContain('leak@example.com');
  });

  it('online: an integer of 3 or more passes; under 3, a float, a string, a missing field are null', async () => {
    const online = async (v: unknown): Promise<unknown> => {
      usePulseRpc(async () => ({ ...(v === undefined ? {} : { online: v }), spaces: [], circle: [] }));
      return (await (await make(user(ME))(req())).json()).online;
    };
    expect(await online(3)).toBe(3);
    expect(await online(250)).toBe(250);
    for (const bad of [2, 0, -4, 3.5, '9', true, {}, [], undefined, null, Number.MAX_SAFE_INTEGER + 2]) expect(await online(bad), String(bad)).toBeNull();
  });

  it('a shape that is not a result is a 500 internal, never invented data; a failing database is an error answer', async () => {
    for (const bad of [null, [], { spaces: [] }, { circle: [] }, 'x']) {
      usePulseRpc(async () => bad);
      const res = await make(user(ME))(req());
      expect([res.status, (await res.json()).error]).toEqual([500, 'internal']);
    }
    usePulseRpc(async () => { throw new Error('connection reset'); });
    const res = await make(user(ME))(req());
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain('connection reset');
  });
});
