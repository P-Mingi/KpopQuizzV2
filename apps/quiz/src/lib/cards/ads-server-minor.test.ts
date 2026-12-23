// LOT-F F1: the hub's ads context with the age band (ads-server.ts): bands, failure, guest, flag off.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => { process.env.NEXT_PUBLIC_SITE_ID = 'hub'; return { uid: 'u1' as string | null, session: vi.fn(), reader: vi.fn() }; });
vi.mock('next/headers', () => ({ headers: async () => new Headers({ 'x-vercel-ip-country': 'FR' }) }));
vi.mock('./api', () => ({ sessionUserId: async () => { h.session(); return h.uid; } }));
vi.mock('./ads-exclude', () => ({ adsOffFor: async () => false }));

import { useAgeBandReader } from '@/lib/community/server/ads-minor';

import { adPersonalisation, scriptAttributes, ATTR_AGE_TREATMENT } from './ads';
import { readAdsContext } from './ads-server';

const ALL = { gdprApplies: true, eventStatus: 'useractioncomplete', purpose: { consents: { '1': true, '3': true, '4': true } } };

beforeEach(() => {
  Object.assign(process.env, { NET_COMMUNITY: '1', NET_CARDS_ADS: '1', NEXT_PUBLIC_NET_CARDS_ADS: '1', NEXT_PUBLIC_ADSENSE_PUB_ID: 'ca-pub-1234567890123456' });
  h.uid = 'u1'; h.session.mockReset(); h.reader.mockReset(); useAgeBandReader(h.reader);
});
afterEach(() => {
  for (const k of ['NET_COMMUNITY', 'NET_CARDS_ADS', 'NEXT_PUBLIC_NET_CARDS_ADS', 'NEXT_PUBLIC_ADSENSE_PUB_ID']) delete process.env[k];
  useAgeBandReader(null);
});

describe('readAdsContext and the age band', () => {
  it.each([['13_14', true], ['15_17', true], ['18p', false]])('band %s: knownMinor %s, and a minor is non personalised with the tag', async (band, minor) => {
    h.reader.mockResolvedValue(band);
    const ctx = await readAdsContext();
    expect(ctx.enabled).toBe(true);
    expect(ctx.knownMinor).toBe(minor);
    expect(adPersonalisation(ALL, { knownMinor: ctx.knownMinor })).toBe(minor ? 'non_personalised' : 'personalised');
    expect(ATTR_AGE_TREATMENT in scriptAttributes(ctx)!).toBe(minor);
    if (minor) expect(scriptAttributes(ctx)![ATTR_AGE_TREATMENT]).toBe('1');
  });
  it('a failed read is a minor', async () => {
    h.reader.mockRejectedValue(new Error('down'));
    expect((await readAdsContext()).knownMinor).toBe(true);
  });
  it('a guest and no community profile are not known; the guest costs no read', async () => {
    h.uid = null;
    expect((await readAdsContext()).knownMinor).toBe(false);
    expect(h.reader).not.toHaveBeenCalled();
    h.uid = 'u1'; h.reader.mockResolvedValue(null);
    expect((await readAdsContext()).knownMinor).toBe(false);
  });
  it('flag off: the same context as before, with zero calls (no session read, no age read)', async () => {
    delete process.env.NET_COMMUNITY;
    h.reader.mockResolvedValue('13_14');
    const before = h.session.mock.calls.length;
    const ctx = await readAdsContext();
    expect(ctx.knownMinor).toBe(false);
    expect(h.reader).not.toHaveBeenCalled();
    // the only session read left is the one of the admin and Team check, as before this lot
    expect(h.session.mock.calls.length - before).toBe(1);
    expect(Object.keys(ctx).sort()).toEqual(['bannerSlot', 'client', 'consentRequired', 'country', 'enabled', 'knownMinor', 'rewarded', 'test']);
  });
});
