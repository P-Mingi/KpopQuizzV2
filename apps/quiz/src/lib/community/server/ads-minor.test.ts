// LOT-F F1: the server rule of the age for ad requests (ads-minor.ts): bands, failure, guest, flag off.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { adsKnownMinor, useAgeBandReader } from './ads-minor';

const reader = vi.fn<(id: string) => Promise<string | null>>();

beforeEach(() => { process.env.NET_COMMUNITY = '1'; reader.mockReset(); useAgeBandReader(reader); });
afterEach(() => { delete process.env.NET_COMMUNITY; useAgeBandReader(null); });

describe('adsKnownMinor', () => {
  it.each([['u13', true], ['13_14', true], ['15_17', true], ['18p', false], ['never-seen', true]])('band %s gives %s', async (band, minor) => {
    reader.mockResolvedValue(band);
    expect(await adsKnownMinor('u1')).toBe(minor);
  });
  it('no community profile is not known', async () => {
    reader.mockResolvedValue(null);
    expect(await adsKnownMinor('u1')).toBe(false);
  });
  it('a failed read is a minor', async () => {
    reader.mockRejectedValue(new Error('down'));
    expect(await adsKnownMinor('u1')).toBe(true);
  });
  it('signed out: false and no read', async () => {
    expect(await adsKnownMinor(null)).toBe(false);
    expect(reader).not.toHaveBeenCalled();
  });
  it('flag off: false and no read, whatever the band', async () => {
    delete process.env.NET_COMMUNITY;
    reader.mockResolvedValue('13_14');
    expect(await adsKnownMinor('u1')).toBe(false);
    expect(reader).not.toHaveBeenCalled();
  });
});
