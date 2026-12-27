// COUTS-1: the smaller reads. Each says what it must keep the same.
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { FakeRest, fakeCache } from '@/test-support/fake-rest';

import { forgetSongPools, songPool } from './blind-test/song-pool';
import { withColumns } from './cards/columns';
import { dleClient } from './dle/client';
import { getToken } from './dle/local';

const h = vi.hoisted(() => ({ rest: null as unknown as { client: unknown } }));
vi.mock('next/cache', async () => (await import('@/test-support/fake-rest')).fakeCache);
vi.mock('@/lib/supabase/server', () => ({ createPublicReadClient: () => h.rest.client, createServiceRoleClient: () => h.rest.client }));

describe('songPool', () => {
  beforeEach(() => forgetSongPools());
  it('one read in ten minutes for calls that share the key, then a new one', async () => {
    const read = vi.fn(async () => [{ id: 1 }]);
    const [a, b] = await Promise.all([songPool('k', read, { on: true, now: 0 }), songPool('k', read, { on: true, now: 1 })]);
    expect(a).toEqual(b);
    await songPool('k', read, { on: true, now: 599_999 });
    expect(read).toHaveBeenCalledTimes(1);
    await songPool('other', read, { on: true, now: 2 });
    await songPool('k', read, { on: true, now: 600_000 });
    expect(read).toHaveBeenCalledTimes(3);
  });
  it('a failed read and an empty pool are not kept; off, every call reads', async () => {
    await expect(songPool('k', async () => { throw new Error('down'); }, { on: true })).rejects.toThrow('down');
    expect(await songPool('k', async () => [], { on: true })).toEqual([]);
    expect(await songPool('k', async () => [7], { on: true })).toEqual([7]);
    const read = vi.fn(async () => [1]);
    await songPool('z', read, { on: false }); await songPool('z', read, { on: false });
    expect(read).toHaveBeenCalledTimes(2);
  });
});

describe('withColumns', () => {
  it("falls back to '*' only for a missing column", async () => {
    const seen: string[] = [];
    expect(await withColumns('a, b', async (c) => { seen.push(c); if (c !== '*') throw new Error('fetchAllRows: column cards_photos.b does not exist'); return 1; })).toBe(1);
    expect(seen).toEqual(['a, b', '*']);
    await expect(withColumns('a', async () => { throw new Error('timeout'); })).rejects.toThrow('timeout');
  });
});

describe('dayIfPlayed', () => {
  const store = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } }; };
  const rpc = vi.fn(async () => ({ data: { game: 'g' }, error: null }));
  beforeEach(() => rpc.mockClear());
  it('no token and no session: nothing asked', async () => {
    expect(await dleClient(rpc, store(), async () => false).dayIfPlayed('g')).toBeNull();
    expect(rpc).not.toHaveBeenCalled();
  });
  it('a token, a session, or a session that cannot be read: asked as before', async () => {
    const s = store(); getToken(s);
    await dleClient(rpc, s, async () => false).dayIfPlayed('g');
    await dleClient(rpc, store(), async () => true).dayIfPlayed('g');
    await dleClient(rpc, store(), async () => { throw new Error('x'); }).dayIfPlayed('g');
    await dleClient(rpc, store()).dayIfPlayed('g');
    expect(rpc).toHaveBeenCalledTimes(4);
  });
});

describe('Name them all stats', () => {
  const RAW = { rounds: 500, perfect_rounds: 250, firsts: [] };
  const set = { group: { id: 3, slug: 'bts', name: 'BTS', fandom: null }, members: [] } as never;
  let rest: FakeRest;
  beforeEach(() => {
    fakeCache.clear();
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://x'); vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'k');
    h.rest = rest = new FakeRest({ name_all_member_results: [{ id: 1, group_id: 3 }, { id: 9, group_id: 4 }] });
    rest.rpcs.name_all_round_stats = () => RAW;
  });
  const hour = (): void => { for (const k of [...fakeCache.store.keys()]) if (k.includes('last-row')) fakeCache.store.delete(k); };
  const calls = (): number => rest.requests.filter((r) => r.table.startsWith('rpc:')).length;
  it('the aggregate runs again only after a new round, and a failure is not kept', async () => {
    const { getNameAllStats } = await import('./name-all/server');
    rest.fails = (t) => t.startsWith('rpc:');
    expect(await getNameAllStats(set)).toBeNull();
    rest.fails = () => false;
    expect((await getNameAllStats(set))?.perfectPct).toBe(50);
    const n = calls();
    hour(); await getNameAllStats(set);
    expect(calls()).toBe(n);
    rest.tables.name_all_member_results!.push({ id: 12, group_id: 3 });
    hour(); await getNameAllStats(set);
    expect(calls()).toBe(n + 1);
  });
});
