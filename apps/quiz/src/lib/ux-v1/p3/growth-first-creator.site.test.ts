// The "first quiz was made by" line never prints an editorial pen name (oq_creator_NN) as a person's handle.
import { afterEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ username: '' }));

vi.mock('next/cache', () => ({ unstable_cache: <T,>(fn: T) => fn }));
vi.mock('@/lib/editorial/accounts', () => ({ getTeamIds: async () => new Set<string>() }));
vi.mock('@/lib/duel/server', () => ({ getFansPicked: async () => null }));
vi.mock('@/lib/live/server', () => ({ isLiveOpen: async () => false }));
vi.mock('@/lib/name-all/server', () => ({ getNameAllSet: async () => null, getNameAllStats: async () => null }));
vi.mock('@/lib/personality/data', () => ({ getWmaGroupSlugs: async () => [], getMemberCounts: async () => null }));
vi.mock('@/lib/supabase/server', () => ({
  createServiceRoleClient: () => null,
  createPublicReadClient: () => ({
    from() {
      const q: Record<string, unknown> = {};
      for (const m of ['select', 'eq', 'not', 'order']) q[m] = () => q;
      q.limit = () => Promise.resolve({ data: [{ creator_id: 'u1', profiles: { username: state.username, banned_at: null } }], error: null });
      return q;
    },
  }),
}));

async function firstCreator(username: string): Promise<unknown> {
  state.username = username;
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'anime');
  const { getHubGrowth } = await import('./growth-data');
  return (await getHubGrowth({ id: 1, slug: 'naruto', name: 'Naruto' }, 20, 0)).firstCreator;
}

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

describe('hub first creator', () => {
  it('is not printed for a pen name or the Team account', async () => {
    expect(await firstCreator('oq_creator_07')).toBeNull();
    expect(await firstCreator('otakuquiz_team')).toBeNull();
  });

  it('is printed for a player', async () => {
    expect(await firstCreator('hinata_fan')).toEqual({ username: 'hinata_fan', href: '/u/hinata_fan' });
  });
});
