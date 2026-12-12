import { afterEach, describe, expect, it, vi } from 'vitest';

// SEO-2 T-11: the editorial accounts read feeds every hub render (the Team marks). A cache layer that
// answers null, undefined or an error value must give "nobody", never a non-array that a for-of or a spread throws on.
let cacheAnswer: () => Promise<unknown> = async () => [];
vi.mock('next/cache', () => ({ unstable_cache: () => () => cacheAnswer(), revalidateTag: () => undefined }));
vi.mock('@/lib/supabase/server', () => ({ createServiceRoleClient: () => ({}), createPublicReadClient: () => ({}) }));
vi.mock('@/lib/ux-v12', () => ({ isUxV12: () => true }));

afterEach(() => { vi.resetModules(); });

describe('SEO-2 T-11: accounts read that answers a non-array', () => {
  for (const [label, answer] of [['null', null], ['undefined', undefined], ['an error value', { error: 'timeout' }], ['a string', 'x']] as const) {
    it(`getTeamMap and getTeamIds give nobody when the read answers ${label}`, async () => {
      cacheAnswer = async () => answer;
      const { getEditorialAccounts, getTeamMap, getTeamIds } = await import('./accounts');
      await expect(getEditorialAccounts()).resolves.toEqual([]);
      expect((await getTeamMap()).size).toBe(0);
      expect([...(await getTeamIds())]).toEqual([]);
    });
  }
  it('a rejected read still gives nobody', async () => {
    cacheAnswer = async () => { throw new Error('boom'); };
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { getTeamIds } = await import('./accounts');
    expect((await getTeamIds()).size).toBe(0);
    spy.mockRestore();
  });
  it('a real list is kept', async () => {
    cacheAnswer = async () => [{ user_id: 'u1', display_name: 'Team', beat: 'news', active: true }];
    const { getTeamIds } = await import('./accounts');
    expect([...(await getTeamIds())]).toEqual(['u1']);
  });
});
