// COUTS-1: the blind test sample of /kpop-games, summed in two parts (the settled weeks, the runs since), is the sample of all the runs.
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { FakeRest, fakeCache } from '@/test-support/fake-rest';

const h = vi.hoisted(() => ({ rest: null as unknown as { client: unknown } }));
vi.mock('next/cache', async () => (await import('@/test-support/fake-rest')).fakeCache);
vi.mock('@/lib/supabase/server', () => ({ createPublicReadClient: () => h.rest.client, createServiceRoleClient: () => h.rest.client, createServerClient: async () => h.rest.client }));

const { addSamples, blindSample, settledUntil } = await import('./data');

const NOW = Date.parse('2026-12-24T10:00:00Z');
const runs = Array.from({ length: 2600 }, (_, i) => ({
  id: `r${String((i * 7919) % 2600).padStart(5, '0')}`, correct: i % 11, rounds: 10, created_at: new Date(NOW - i * 25 * 60_000).toISOString(),
  is_test: i % 50 === 0, completed: i % 7 !== 0, finished_at: i % 7 === 0 ? null : 'x', playlist: i % 9 === 0 ? 'daily' : i % 13 === 0 ? 'live-1' : 'gg',
}));

beforeEach(() => {
  fakeCache.clear();
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://x'); vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'k');
  h.rest = new FakeRest({ bt_runs: runs });
});

describe('blindSample', () => {
  it('equals the sums over every finished real run', async () => {
    const kept = runs.filter((r) => !r.is_test && r.completed && r.playlist === 'gg');
    expect(await blindSample(NOW)).toEqual({
      right: kept.reduce((n, r) => n + r.correct, 0), asked: kept.length * 10, attempts: kept.length, since: kept[kept.length - 1]!.created_at,
    });
  });
  it('the settled part stops on a Monday, a day after it at the earliest', () => {
    expect(new Date(settledUntil(NOW)).toISOString()).toBe('2026-12-21T00:00:00.000Z');
    expect(new Date(settledUntil(Date.parse('2026-12-21T12:00:00Z'))).toISOString()).toBe('2026-12-14T00:00:00.000Z');
    expect(new Date(settledUntil(Date.parse('2026-12-22T00:00:00Z'))).toISOString()).toBe('2026-12-21T00:00:00.000Z');
  });
  it('unknown in one part is unknown in all', () => {
    expect(addSamples(null, { right: 1, asked: 1, attempts: 1, since: null })).toBeNull();
  });
});
