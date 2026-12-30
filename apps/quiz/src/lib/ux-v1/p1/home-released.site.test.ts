// ADSENSE-2: the series rail and the Trending list of /anime count released quizzes and keep the series with a guide.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { recordingDb } from '@/lib/site/test-recorder';

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock('next/cache', () => ({ unstable_cache: <T extends (...a: never[]) => unknown>(fn: T) => fn }));
vi.mock('@/lib/supabase/server', () => ({ createPublicReadClient: () => state.db, createServiceRoleClient: () => state.db }));
vi.mock('@/lib/anime/release/source', () => ({ pendingRows: async () => [{ quiz_id: 'p1', slug: 'p1', group_id: 1 }, { quiz_id: 'p2', slug: 'p2', group_id: 3 }] }));
vi.mock('@/lib/db/queries/quizzes', () => ({
  getBrowseQuizzes: async () => [
    { id: 'x', slug: 'outside', group_slug: 'aquatope', cover_image_url: null },
    { id: 'y', slug: 'inside', group_slug: 'naruto', cover_image_url: null },
  ],
  getMostLikedQuizzes: async () => [],
  getQuizOfTheDay: async () => null,
}));

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

async function load(): Promise<typeof import('./home-data')> {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'anime');
  const row = (id: string, group: number) => ({ id, group_id: group, created_at: '2026-10-01T00:00:00Z' });
  state.db = recordingDb({
    quizzes: () => [row('q1', 1), row('p1', 1), row('q2', 2), row('p2', 3)],
    groups: [{ id: 1, slug: 'naruto', name: 'Naruto' }, { id: 2, slug: 'aquatope', name: 'Aquatope' }, { id: 3, slug: 'death-note', name: 'Death Note' }],
  });
  return import('./home-data');
}

describe('the home of OtakuQuiz', () => {
  it('counts released quizzes, leaves out a series with none, and keeps the rail to the series with a guide', async () => {
    const { getHomeGroups } = await load();
    const { groups, visibleGroups } = await getHomeGroups();
    expect(groups.map((g) => g.slug)).toEqual(['naruto']);
    expect(groups[0]!.quizzes).toBe(1);
    expect(visibleGroups).toBe(2);
  });

  it('Trending keeps the series with a guide', async () => {
    const { getHomeLists } = await load();
    const { trending } = await getHomeLists();
    expect(trending.map((q) => q.slug)).toEqual(['inside']);
  });
});
