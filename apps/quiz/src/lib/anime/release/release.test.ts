// ADSENSE-2 A1 and A2: the shared definition (pending rows, fail to today) and the release lane of the cron.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ result: { data: [] as unknown[] | null, error: null as null | { message: string } }, reads: 0 }));
const query = (): Record<string, unknown> => {
  const q: Record<string, unknown> = {};
  for (const m of ['select', 'is', 'eq', 'order']) q[m] = () => q;
  q.range = async () => { h.reads += 1; return h.result; };
  return q;
};
vi.mock('next/cache', () => ({ unstable_cache: (fn: (...a: unknown[]) => unknown) => fn, revalidateTag: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({ createServiceRoleClient: () => ({ from: query }), createPublicReadClient: () => ({ from: query }) }));
vi.mock('@/lib/indexnow', () => ({ pingIndexNow: vi.fn() }));

import { getPendingQuizzes, isPending, pendingFrom, releasedCount, releasedOnly, releasedPage } from './state';
import { runReleaseLane } from './run';

import type { ReleaseDeps } from './run';

beforeEach(() => {
  h.reads = 0;
  h.result = { data: [{ quiz_id: 'p1', quizzes: { slug: 'pending-one', group_id: 3 } }], error: null };
});

describe('what is pending', () => {
  it('reads the pending rows on the anime and hub builds, never on kpop', async () => {
    const p = await getPendingQuizzes('anime');
    expect(isPending(p, { id: 'p1' })).toBe(true);
    expect(isPending(p, { slug: 'pending-one' })).toBe(true);
    expect(isPending(p, { id: 'r1', slug: 'released-one' })).toBe(false);
    expect((await getPendingQuizzes('hub')).ids.size).toBe(1);
    h.reads = 0;
    expect((await getPendingQuizzes('kpop')).ids.size).toBe(0);
    expect(h.reads).toBe(0);
  });

  it('a missing table or a failed read hides nothing', async () => {
    h.result = { data: null, error: { message: 'relation "anime_quiz_release" does not exist' } };
    const p = await getPendingQuizzes('anime');
    expect([p.ids.size, p.slugs.size, p.perGroup.size]).toEqual([0, 0, 0]);
  });

  it('filters rows and counts', () => {
    const p = pendingFrom([{ quiz_id: 'p1', slug: 'pending-one', group_id: 3 }]);
    const rows = [{ slug: 'a' }, { slug: 'pending-one' }, { slug: 'b' }];
    expect(releasedOnly(p, rows).map((r) => r.slug)).toEqual(['a', 'b']);
    expect(releasedCount(p, 3, 4)).toBe(3);
    expect(releasedCount(p, 9, 4)).toBe(4);
  });

  it('pages a list as if the pending quizzes did not exist', async () => {
    const p = pendingFrom([{ quiz_id: 'p1', slug: 'pending-one', group_id: 3 }]);
    const all = ['a', 'pending-one', 'b', 'c', 'd'].map((slug) => ({ slug }));
    const q = { range: async (from: number, to: number) => ({ data: all.slice(from, to + 1), error: null }) };
    expect((await releasedPage<{ slug: string }>(p, q, 1, 2)).data?.map((r) => r.slug)).toEqual(['b', 'c']);
  });
});

describe('the release lane', () => {
  const NOW = Date.parse('2027-01-15T20:45:00Z'); // 21:45 Paris, the latest possible slot
  function deps(over: { released?: string | null; rpcError?: boolean; due?: unknown[] } = {}): ReleaseDeps & { pinged: string[][]; marked: string[] } {
    const pinged: string[][] = [];
    const marked: string[] = [];
    const due = over.due ?? [];
    return {
      pinged, marked,
      expire: vi.fn(),
      ping: async (urls) => { pinged.push(urls); },
      db: {
        rpc: async () => over.rpcError ? { data: null, error: { message: 'no function' } } : { data: over.released ? [{ quiz_slug: over.released }] : [], error: null },
        from: () => {
          const q: Record<string, unknown> = {};
          for (const m of ['select', 'is', 'eq', 'lt']) q[m] = () => q;
          q.limit = async () => ({ data: due, error: null });
          q.update = () => ({ in: async (_c: string, ids: string[]) => { marked.push(...ids); return { error: null }; } });
          return q;
        },
      },
    };
  }

  it('releases one quiz and expires the lists', async () => {
    const d = deps({ released: 'new-one' });
    expect(await runReleaseLane(NOW, d)).toEqual({ released: 'new-one', announced: 0, reason: 'released' });
    expect(d.expire).toHaveBeenCalled();
    expect(d.pinged).toEqual([]);
  });

  it('outside the hours nothing is called; without the function nothing is released', async () => {
    expect((await runReleaseLane(Date.parse('2027-01-15T23:00:00Z'), deps({ released: 'x' }))).reason).toBe('no_slot');
    expect(await runReleaseLane(NOW, deps({ rpcError: true }))).toEqual({ released: null, announced: 0, reason: 'unavailable' });
  });

  it('announces the anime URLs of the quizzes released long enough ago, once marked', async () => {
    const d = deps({ due: [{ quiz_id: 'q1', quizzes: { slug: 'old-one', groups: { slug: 'naruto' } } }] });
    expect((await runReleaseLane(NOW, d)).announced).toBe(1);
    expect(d.pinged).toEqual([['https://bunnyverse.org/anime/q/old-one', 'https://bunnyverse.org/anime/naruto-quiz']]);
    expect(d.marked).toEqual(['q1']);
  });
});
