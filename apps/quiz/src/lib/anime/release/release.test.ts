// ADSENSE-2 A1 and A2: the shared definition (pending rows, fail to today) and the release lane of the cron.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => {
  process.env.NEXT_PUBLIC_SITE_ID = 'anime';
  return { result: { data: [] as unknown[] | null, error: null as null | { message: string } }, reads: 0 };
});
const query = (): Record<string, unknown> => {
  const q: Record<string, unknown> = {};
  for (const m of ['select', 'is', 'eq', 'order']) q[m] = () => q;
  q.range = async () => { h.reads += 1; return h.result; };
  return q;
};
vi.mock('next/cache', () => ({ unstable_cache: (fn: (...a: unknown[]) => unknown) => fn, revalidateTag: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({ createServiceRoleClient: () => ({ from: query }), createPublicReadClient: () => ({ from: query }) }));
vi.mock('@/lib/indexnow', () => ({ pingIndexNow: vi.fn() }));

import { createClient } from '@supabase/supabase-js';

import { internalPath, isClicked, PATHS_WITH_CLICKS } from './pages';
import { getPendingQuizzes, isPending, pendingFrom, releasedCount, PENDING_COLUMN, quizPage, quizTop, releasedOnly } from './state';
import { ANNOUNCE_BATCH, FETCH_TIMEOUT_MS, runReleaseLane, saysNoindex } from './run';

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

  it.each(['/anime/q/pending-one', 'https://bunnyverse.org/anime/q/pending-one', '/q/pending-one', 'https://bunnyverse.org/anime/q/pending-one/?x=1'])('the entry %s protects the quiz', (entry) => {
    expect(isPending(pendingFrom([{ quiz_id: 'p1', slug: 'pending-one', group_id: 3 }], new Set([entry])), { id: 'p1' })).toBe(false);
  });

  it('every entry with clicks normalises to a quiz, a hub or a trivia page', () => {
    const shape = /^\/q\/[a-z0-9-]+$|^\/[a-z0-9-]+-(quiz|trivia)$/;
    const forms = ['https://bunnyverse.org/anime/naruto-quiz', '/anime/naruto-trivia', '/anime-mix-quiz', 'https://bunnyverse.org/anime/q/a-b'];
    for (const entry of [...PATHS_WITH_CLICKS, ...forms]) expect(internalPath(entry), entry).toMatch(shape);
    expect(forms.map(internalPath)).toEqual(['/naruto-quiz', '/naruto-trivia', '/anime-mix-quiz', '/q/a-b']);
    expect(isClicked('/naruto-quiz', new Set([forms[0]!]))).toBe(true);
  });

  /** The real PostgREST builder over a fake server that does not know the pending column. */
  it('a failed database filter falls back to the filter in code', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const urls: string[] = [];
    const client = createClient('http://db.test', 'key', {
      global: {
        fetch: async (input: RequestInfo | URL) => {
          const url = new URL(String(input));
          urls.push(url.search);
          return url.searchParams.has(PENDING_COLUMN)
            ? new Response(JSON.stringify({ code: '42703', message: 'column does not exist' }), { status: 400 })
            : new Response(JSON.stringify(['a', 'pending-one', 'b', 'c'].map((slug) => ({ slug }))), { status: 200, headers: { 'content-type': 'application/json' } });
        },
      },
    });
    const query = (): never => client.from('quizzes').select('slug').order('slug') as never;
    expect((await quizPage<{ slug: string }>(query(), 1, 2)).data?.map((r) => r.slug)).toEqual(['b', 'c']);
    expect((await quizTop<{ slug: string }>(query(), 2)).data?.map((r) => r.slug)).toEqual(['a', 'b']);
    expect(urls).toHaveLength(4);
    expect(urls.filter((u) => u.includes(PENDING_COLUMN))).toHaveLength(2);
  });

  it('never cuts a quiz page with Google clicks', () => {
    const rows = [{ quiz_id: 'p1', slug: 'pending-one', group_id: 3 }];
    expect(isPending(pendingFrom(rows, new Set(['/q/pending-one'])), { id: 'p1' })).toBe(false);
  });

  /** A query that filters the pending column as the database does and records its reads. */
  function listQuery(slugs: string[]): { calls: string[]; q: never } {
    const calls: string[] = [];
    let rows = slugs.map((slug) => ({ slug }));
    const q = {
      is: (column: string, value: boolean) => { calls.push(`is ${column} ${value}`); rows = rows.filter((r) => r.slug !== 'pending-one'); return q; },
      range: async (from: number, to: number) => { calls.push(`range ${from} ${to}`); return { data: rows.slice(from, to + 1), error: null }; },
      limit: async (n: number) => { calls.push(`limit ${n}`); return { data: rows.slice(0, n), error: null }; },
    };
    return { calls, q: q as never };
  }
  const SLUGS = ['a', 'pending-one', 'b', 'c', 'd'];

  it('leaves the pending quizzes out in the database, one read of the size asked', async () => {
    const page = listQuery(SLUGS);
    expect((await quizPage<{ slug: string }>(page.q, 1, 2)).data?.map((r) => r.slug)).toEqual(['b', 'c']);
    expect(page.calls).toEqual([`is ${PENDING_COLUMN} false`, 'range 1 2']);
    const top = listQuery(SLUGS);
    expect((await quizTop<{ slug: string }>(top.q, 2)).data?.map((r) => r.slug)).toEqual(['a', 'b']);
    expect(top.calls).toEqual([`is ${PENDING_COLUMN} false`, 'limit 2']);
  });

  it('nothing pending: the query is the caller\'s, untouched', async () => {
    h.result = { data: [], error: null };
    const page = listQuery(SLUGS);
    await quizPage(page.q, 0, 20);
    expect(page.calls).toEqual(['range 0 19']);
  });
});

describe('the release lane', () => {
  const NOW = Date.parse('2027-01-15T20:45:00Z'); // 21:45 Paris, the latest possible slot
  function deps(over: { released?: string | null; rpcError?: boolean; due?: unknown[]; noindex?: string[]; pingThrows?: boolean } = {}): ReleaseDeps & { pinged: string[][]; marked: string[]; before: string[] } {
    const before: string[] = [];
    const pinged: string[][] = [];
    const marked: string[] = [];
    const due = over.due ?? [];
    return {
      pinged, marked, before,
      warm: async (url) => !(over.noindex ?? []).includes(url),
      expire: vi.fn(),
      ping: async (urls) => { if (over.pingThrows) throw new Error('indexnow down'); pinged.push(urls); },
      db: {
        rpc: async () => over.rpcError ? { data: null, error: { message: 'no function' } } : { data: over.released ? [{ quiz_slug: over.released }] : [], error: null },
        from: () => {
          const q: Record<string, unknown> = {};
          for (const m of ['select', 'is', 'eq', 'order']) q[m] = () => q;
          q.lte = (_c: string, v: string) => { before.push(v); return q; };
          q.limit = async () => ({ data: due, error: null });
          q.update = () => ({ in: async (_c: string, ids: string[]) => { marked.push(...ids); return { error: null }; } });
          return q;
        },
      },
    };
  }

  it('catches up a Team quiz with no row before the release, at any hour', async () => {
    for (const [at, held] of [[NOW, 1], [Date.parse('2027-01-15T23:00:00Z'), 0]] as const) {
      const calls: string[] = [];
      const d = deps();
      d.db.rpc = async (name: string) => { calls.push(name); return { data: name === 'anime_release_hold' ? held : [], error: null }; };
      await runReleaseLane(at, d);
      expect(calls[0]).toBe('anime_release_hold');
      expect(vi.mocked(d.expire).mock.calls.length).toBe(held);
    }
  });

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

  it('announces only what was released 90 minutes ago or more and no longer says noindex', async () => {
    const due = [{ quiz_id: 'q1', quizzes: { slug: 'old-one', groups: { slug: 'naruto' } } }, { quiz_id: 'q2', quizzes: { slug: 'stale-one', groups: { slug: 'bleach' } } }];
    const d = deps({ due, noindex: ['https://bunnyverse.org/anime/q/stale-one'] });
    expect((await runReleaseLane(NOW, d)).announced).toBe(1);
    expect(d.before).toEqual([new Date(NOW - 90 * 60_000).toISOString()]);
    expect(d.pinged).toEqual([['https://bunnyverse.org/anime/q/old-one', 'https://bunnyverse.org/anime/naruto-quiz']]);
    expect(d.marked).toEqual(['q1']);
  });

  it('a release is reported even when the announcement fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const d = deps({ released: 'new-one', pingThrows: true, due: [{ quiz_id: 'q1', quizzes: { slug: 'old-one', groups: null } }] });
    expect(await runReleaseLane(NOW, d)).toEqual({ released: 'new-one', announced: 0, reason: 'released' });
    expect(d.marked).toEqual([]);
  });

  it('one run stays inside its budget of fetches', () => {
    expect(ANNOUNCE_BATCH * 2 * FETCH_TIMEOUT_MS).toBeLessThanOrEqual(50_000);
  });

  it('reads the robots tag of a page', () => {
    expect(saysNoindex('<meta name="robots" content="noindex, follow"/>')).toBe(true);
    expect(saysNoindex('<meta name="robots" content="index, follow"/>')).toBe(false);
  });
});
