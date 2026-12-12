// ADS-READY-1 review fix 6: no ad for an admin and none for a Team account. readAdsContext (the banner and the rewarded button) and adsOffFor, the one rule.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ uid: null as string | null, team: new Set<string>(), teamThrows: false, sessionThrows: false }));

vi.mock('next/headers', () => ({ headers: async () => new Headers({ 'x-vercel-ip-country': 'US' }) }));
vi.mock('@/lib/site/registry', async (orig) => ({ ...(await orig<typeof import('@/lib/site/registry')>()), SITE_ID: 'hub' }));
vi.mock('@/lib/cards/api', () => ({ sessionUserId: async () => { if (h.sessionThrows) throw new Error('auth down'); return h.uid; } }));
// The admin list is the real lib/admin/list.ts, read from ADMIN_USER_IDS (set below).
vi.mock('@/lib/editorial/accounts', () => ({ isEditorialUser: async (id: string) => { if (h.teamThrows) throw new Error('team read failed'); return h.team.has(id); } }));

import { adsOffFor } from './ads-exclude';
import { readAdsContext } from './ads-server';

const KEYS = ['NET_CARDS_ADS', 'NEXT_PUBLIC_NET_CARDS_ADS', 'NEXT_PUBLIC_ADSENSE_PUB_ID', 'NEXT_PUBLIC_CARDS_BANNER_SLOT', 'ADMIN_USER_IDS'] as const;
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  for (const k of KEYS) { saved[k] = process.env[k]; delete process.env[k]; }
  process.env.NET_CARDS_ADS = '1';
  process.env.NEXT_PUBLIC_NET_CARDS_ADS = '1';
  process.env.NEXT_PUBLIC_ADSENSE_PUB_ID = 'ca-pub-1234567890123456';
  process.env.NEXT_PUBLIC_CARDS_BANNER_SLOT = '1234567890';
  process.env.ADMIN_USER_IDS = 'admin-1, admin-2';
  h.uid = null; h.team = new Set(['team-1']); h.teamThrows = false; h.sessionThrows = false;
});
afterEach(() => { for (const k of KEYS) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; } });

describe('adsOffFor', () => {
  it('a listed admin and a Team account: no ad; an ordinary player and a signed out visitor: ads', async () => {
    expect(await adsOffFor('admin-2')).toBe(true);
    expect(await adsOffFor('team-1')).toBe(true);
    expect(await adsOffFor('player-9')).toBe(false);
    expect(await adsOffFor(null)).toBe(false);
    expect(await adsOffFor(undefined)).toBe(false);
  });
  it('a failed Team lookup counts as no ad (fail closed)', async () => {
    h.teamThrows = true;
    expect(await adsOffFor('player-9')).toBe(true);
  });
  // Owner decision of 2026-12-08 (ADS-READY-1 point 9): no admin ever sees an ad, second factor or not (an admin's click on an ad is an invalid click).
  it('every listed admin gets no ad, whatever the session (the list, not the guard, decides here); an id that is not listed is a player', async () => {
    expect(await adsOffFor('admin-1')).toBe(true);
    expect(await adsOffFor('admin-2')).toBe(true);
    expect(await adsOffFor('admin-3')).toBe(false);
    process.env.ADMIN_USER_IDS = '';
    expect(await adsOffFor('admin-1')).toBe(false);
  });
});

describe('readAdsContext', () => {
  it('an ordinary player and a visitor get an enabled context with the banner slot', async () => {
    h.uid = 'player-9';
    expect(await readAdsContext()).toMatchObject({ enabled: true, bannerSlot: '1234567890' });
    h.uid = null;
    expect((await readAdsContext()).enabled).toBe(true);
  });
  it('a listed admin gets enabled false: neither the binder banner nor the rewarded button is drawn', async () => {
    h.uid = 'admin-1';
    expect((await readAdsContext()).enabled).toBe(false);
  });
  it('a Team account gets enabled false', async () => {
    h.uid = 'team-1';
    expect((await readAdsContext()).enabled).toBe(false);
  });
  it('a failed session read is a visitor (ads as before), and nothing is looked up when ads are off anyway', async () => {
    h.sessionThrows = true;
    expect((await readAdsContext()).enabled).toBe(true);
    delete process.env.NET_CARDS_ADS;
    h.uid = 'player-9'; h.sessionThrows = false;
    expect((await readAdsContext()).enabled).toBe(false);
  });
});
