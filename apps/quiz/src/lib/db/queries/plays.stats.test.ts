// COUTS-1: the stats of a quiz page come from the plays table as before, and are read again only when the quiz was played.
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { FakeRest, fakeCache } from '@/test-support/fake-rest';

const h = vi.hoisted(() => ({ rest: null as unknown as { client: unknown } }));
vi.mock('next/cache', async () => (await import('@/test-support/fake-rest')).fakeCache);
vi.mock('@/lib/supabase/server', () => ({ createPublicReadClient: () => h.rest.client, createServerClient: async () => h.rest.client }));

const { getQuizExtraStats } = await import('./plays');

const play = (id: string, quiz: string, score: number, time: number | null) => ({ id, quiz_id: quiz, score, time_taken_seconds: time });
let rest: FakeRest;
const readsOfPlays = (): number => rest.requests.filter((r) => r.table === 'plays').length;
const nextHour = (): void => { for (const k of [...fakeCache.store.keys()]) if (k.includes('db:plays:marks')) fakeCache.store.delete(k); };

beforeEach(() => {
  fakeCache.clear();
  h.rest = rest = new FakeRest({
    quizzes: [{ id: 'q1', status: 'published', site_id: 'kpop', total_completions: 4, total_score_sum: 29 }, { id: 'q2', status: 'published', site_id: 'kpop', total_completions: 0, total_score_sum: 0 }],
    plays: [play('a', 'q1', 10, 42), play('b', 'q1', 10, 31), play('c', 'q1', 7, 60), play('d', 'q1', 2, null), play('e', 'q2', 3, 50), play('f', 'q3', 10, 55)],
  });
});

describe('getQuizExtraStats', () => {
  it('the figures of the plays table', async () => {
    expect(await getQuizExtraStats('q1', 10)).toEqual({ fastestTimeSeconds: 31, perfectScoreCount: 2, passingPlays: 3, totalPlaysWithScore: 4 });
    // a revised quiz has its counters at 0 and keeps its plays: the plays are what is shown
    expect((await getQuizExtraStats('q2', 10)).totalPlaysWithScore).toBe(1);
  });

  it('no play: the next hours read no plays row; one more play: read again', async () => {
    await getQuizExtraStats('q1', 10);
    expect(readsOfPlays()).toBe(4);
    nextHour();
    await getQuizExtraStats('q1', 10);
    expect(readsOfPlays()).toBe(4);
    rest.tables.plays!.push(play('g', 'q1', 10, 20));
    Object.assign(rest.tables.quizzes![0]!, { total_completions: 5, total_score_sum: 39 });
    nextHour();
    expect(await getQuizExtraStats('q1', 10)).toEqual({ fastestTimeSeconds: 20, perfectScoreCount: 3, passingPlays: 4, totalPlaysWithScore: 5 });
  });

  it('a quiz the list does not have, or a list that fails: the hourly read, the same figures', async () => {
    expect((await getQuizExtraStats('q3', 10)).perfectScoreCount).toBe(1);
    fakeCache.clear();
    rest.fails = (t) => t === 'quizzes';
    expect((await getQuizExtraStats('q1', 10)).totalPlaysWithScore).toBe(4);
  });

  it('a failed plays read throws and is not kept', async () => {
    rest.fails = (t) => t === 'plays';
    await expect(getQuizExtraStats('q1', 10)).rejects.toThrow('timeout');
    rest.fails = () => false;
    expect((await getQuizExtraStats('q1', 10)).totalPlaysWithScore).toBe(4);
  });
});
