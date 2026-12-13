// CM-1b REG2: the rules page of every site is listed only with NET_COMMUNITY_INDEXING, one URL per domain (the anime copy is never listed).
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase/server', () => {
  const q: Record<string, unknown> = {};
  const chain = (): unknown => new Proxy(q, { get: (_t, k) => (k === 'then' ? (res: (v: unknown) => void) => res({ data: [] }) : () => chain()) });
  return { createPublicReadClient: () => ({ from: () => chain() }) };
});

afterEach(() => { delete process.env.NET_COMMUNITY; delete process.env.NET_COMMUNITY_INDEXING; vi.resetModules(); });

async function entries(site: 'kpop' | 'anime' | 'hub'): Promise<string[]> {
  const { communitySitemapEntries } = await import('./sitemap');
  return (await communitySitemapEntries(site)).map((r) => r.path);
}

describe('the rules row of the sitemap', () => {
  it('flags off: nothing for any site', async () => {
    for (const s of ['kpop', 'anime', 'hub'] as const) expect(await entries(s)).toEqual([]);
  });
  it('NET_COMMUNITY alone: no rules row (it waits for NET_COMMUNITY_INDEXING)', async () => {
    process.env.NET_COMMUNITY = '1';
    for (const s of ['kpop', 'anime', 'hub'] as const) expect(await entries(s)).toEqual([]);
  });
  it('NET_COMMUNITY_INDEXING alone without NET_COMMUNITY: nothing', async () => {
    process.env.NET_COMMUNITY_INDEXING = '1';
    for (const s of ['kpop', 'anime', 'hub'] as const) expect(await entries(s)).toEqual([]);
  });
  it('both on: kpop and hub list /community/rules, anime does not', async () => {
    process.env.NET_COMMUNITY = '1';
    process.env.NET_COMMUNITY_INDEXING = '1';
    expect(await entries('kpop')).toEqual(['/community/rules']);
    expect(await entries('hub')).toEqual(['/community/rules']);
    expect(await entries('anime')).toEqual([]);
  });
});
