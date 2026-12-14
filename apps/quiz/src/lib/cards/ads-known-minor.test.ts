// CM-1b CMB2: playerKnownMinor reads the private community age band of the signed-in player when NET_COMMUNITY is on, makes no database call when it is off,
// and fails closed (a minor) when the read fails with the community on.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  calls: 0,
  uid: null as string | null,
  band: null as string | null,
  rowError: false,
  authThrows: false,
  queried: [] as string[],
}));

vi.mock('next/headers', () => ({ headers: async () => new Headers({ 'x-vercel-ip-country': 'US' }) }));
vi.mock('@/lib/site/registry', async (orig) => ({ ...(await orig<typeof import('@/lib/site/registry')>()), SITE_ID: 'hub' }));
vi.mock('@/lib/cards/api', () => ({ sessionUserId: async () => h.uid }));
vi.mock('@/lib/editorial/accounts', () => ({ isEditorialUser: async () => false }));
vi.mock('@/lib/supabase/server', () => ({
  createServerClient: async () => {
    h.calls += 1;
    return {
      auth: {
        getUser: async () => {
          if (h.authThrows) throw new Error('auth down');
          return { data: { user: h.uid ? { id: h.uid } : null } };
        },
      },
      from: (table: string) => {
        h.queried.push(table);
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () =>
                h.rowError ? { data: null, error: { message: 'relation "cm_profiles" does not exist' } } : { data: h.band === null ? null : { age_band: h.band }, error: null },
            }),
          }),
        };
      },
    };
  },
}));

import { playerKnownMinor, readAdsContext } from './ads-server';

const KEYS = ['NET_COMMUNITY', 'NET_CARDS_ADS', 'NEXT_PUBLIC_NET_CARDS_ADS', 'NEXT_PUBLIC_ADSENSE_PUB_ID', 'NEXT_PUBLIC_CARDS_BANNER_SLOT'] as const;
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  for (const k of KEYS) { saved[k] = process.env[k]; delete process.env[k]; }
  Object.assign(h, { calls: 0, uid: 'u-1', band: null, rowError: false, authThrows: false, queried: [] });
});
afterEach(() => { for (const k of KEYS) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; } });

describe('playerKnownMinor', () => {
  it('community off: false with no database call, whatever the band would be', async () => {
    h.band = '13_14';
    expect(await playerKnownMinor()).toBe(false);
    expect(h.calls).toBe(0);
    expect(h.queried).toEqual([]);
  });

  it('community on: every band under 18 is a known minor, 18p is not', async () => {
    process.env.NET_COMMUNITY = '1';
    const out: Record<string, boolean> = {};
    for (const band of ['u13', '13_14', '15_17', '18p']) { h.band = band; out[band] = await playerKnownMinor(); }
    expect(out).toEqual({ u13: true, '13_14': true, '15_17': true, '18p': false });
    expect(h.queried.every((t) => t === 'cm_profiles')).toBe(true);
  });

  it('community on: no session or no community profile is not a known minor', async () => {
    process.env.NET_COMMUNITY = '1';
    h.uid = null;
    expect(await playerKnownMinor()).toBe(false);
    expect(h.queried).toEqual([]);
    h.uid = 'u-1'; h.band = null;
    expect(await playerKnownMinor()).toBe(false);
  });

  it('community on: a failed read fails closed (a minor), for the row read and for the session read', async () => {
    process.env.NET_COMMUNITY = '1';
    h.rowError = true;
    expect(await playerKnownMinor()).toBe(true);
    h.rowError = false; h.authThrows = true;
    expect(await playerKnownMinor()).toBe(true);
  });
});

describe('readAdsContext carries the answer', () => {
  beforeEach(() => {
    process.env.NET_CARDS_ADS = '1';
    process.env.NEXT_PUBLIC_NET_CARDS_ADS = '1';
    process.env.NEXT_PUBLIC_ADSENSE_PUB_ID = 'ca-pub-1234567890123456';
    process.env.NEXT_PUBLIC_CARDS_BANNER_SLOT = '1234567890';
  });

  it('community on and a 15 to 17 player: knownMinor is true; an adult: false; community off: false', async () => {
    process.env.NET_COMMUNITY = '1';
    h.band = '15_17';
    expect((await readAdsContext()).knownMinor).toBe(true);
    h.band = '18p';
    expect((await readAdsContext()).knownMinor).toBe(false);
    delete process.env.NET_COMMUNITY;
    h.band = '15_17'; h.calls = 0;
    expect((await readAdsContext()).knownMinor).toBe(false);
    expect(h.calls).toBe(0);
  });
});
