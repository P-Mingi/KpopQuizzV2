// LOT-F F1: GET /api/community/me/ads answers { np } and never the age band; 404 with the flag off.
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAgeBandReader } from '@/lib/community/server/ads-minor';
import { useTestSession } from '@/lib/community/server/session';

import { GET } from './route';

const reader = vi.fn<(id: string) => Promise<string | null>>();
const get = (): Promise<Response> => GET(new NextRequest('http://localhost/api/community/me/ads'));

beforeEach(() => { process.env.NET_COMMUNITY = '1'; reader.mockReset(); useAgeBandReader(reader); useTestSession(async () => ({ id: 'u1', aal: 'aal1' })); });
afterEach(() => { delete process.env.NET_COMMUNITY; useAgeBandReader(null); useTestSession(null); });

describe('GET /api/community/me/ads', () => {
  it.each([['13_14', true], ['15_17', true], ['u13', true], ['18p', false]])('band %s answers np %s and nothing else', async (band, np) => {
    reader.mockResolvedValue(band);
    const r = await get();
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ np });
    expect(r.headers.get('cache-control')).toBe('no-store');
  });
  it('a failed read answers np true', async () => {
    reader.mockRejectedValue(new Error('down'));
    expect(await (await get()).json()).toEqual({ np: true });
  });
  it('a guest and an account with no profile answer np false', async () => {
    useTestSession(async () => null);
    expect(await (await get()).json()).toEqual({ np: false });
    expect(reader).not.toHaveBeenCalled();
    useTestSession(async () => ({ id: 'u1', aal: 'aal1' }));
    reader.mockResolvedValue(null);
    expect(await (await get()).json()).toEqual({ np: false });
  });
  it('flag off: refused and nothing read', async () => {
    delete process.env.NET_COMMUNITY;
    const r = await get();
    expect(r.status).toBe(404);
    expect(reader).not.toHaveBeenCalled();
  });
});
