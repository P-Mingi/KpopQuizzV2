// ADSENSE-2: every public number of OtakuQuiz counts released quizzes only.
import { afterEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ pending: [] as Array<{ quiz_id: string; slug: string; group_id: number }>, rows: [] as Array<{ quizzes: number }> }));
vi.mock('@/lib/anime/release/source', () => ({ pendingRows: async () => state.pending }));
vi.mock('next/cache', () => ({ unstable_cache: <T extends (...a: never[]) => unknown>(fn: T) => fn }));
vi.mock('@/lib/anime/directory', () => ({ getSeriesDirectory: async () => state.rows }));

const STATS = { quizzes: 45, plays: 100, groupsWithQuizzes: 3 };

async function released(site: 'anime' | 'kpop'): Promise<typeof STATS> {
  vi.resetModules();
  vi.unstubAllEnvs();
  if (site !== 'kpop') vi.stubEnv('NEXT_PUBLIC_SITE_ID', site);
  const { releasedStats } = await import('./released-counts');
  return (await releasedStats(STATS as never)) as unknown as typeof STATS;
}

afterEach(() => { vi.unstubAllEnvs(); state.pending = []; state.rows = []; });

describe('the released counts', () => {
  it('two pending quizzes lower the total by two, and a fully pending series is not counted', async () => {
    state.pending = [{ quiz_id: 'a', slug: 'a', group_id: 1 }, { quiz_id: 'b', slug: 'b', group_id: 2 }];
    state.rows = [{ quizzes: 3 }, { quizzes: 0 }, { quizzes: 1 }];
    const s = await released('anime');
    expect(s.quizzes).toBe(43);
    expect(s.groupsWithQuizzes).toBe(2);
    expect(s.plays).toBe(100);
  });

  it('kpop is untouched', async () => {
    state.pending = [{ quiz_id: 'a', slug: 'a', group_id: 1 }];
    expect(await released('kpop')).toEqual(STATS);
  });
});
