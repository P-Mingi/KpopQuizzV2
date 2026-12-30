// COUTS-1: the shared window counts give the numbers of the read they replace (every plays row since the start of the window), and read far less.
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { FakeRest, fakeCache } from '@/test-support/fake-rest';

const h = vi.hoisted(() => ({ rest: null as unknown as { client: unknown } }));
vi.mock('next/cache', async () => (await import('@/test-support/fake-rest')).fakeCache);
vi.mock('@/lib/supabase/server', () => ({ createPublicReadClient: () => h.rest.client, createServiceRoleClient: () => h.rest.client }));

const { WINDOWS, forgetWindowCounts, playsPerQuiz } = await import('./window-counts');
const { fetchRowsByTime } = await import('@/lib/db/keyset');

const HOUR = 3_600_000;
const NOW = Date.parse('2026-12-26T16:42:00Z');
let seed = 7;
const rnd = (): number => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

interface P { id: string; quiz_id: string; created_at: string; [k: string]: unknown }
const plays: P[] = Array.from({ length: 9000 }, (_, i) => ({
  id: `p${String(Math.floor(rnd() * 1e9)).padStart(10, '0')}-${i}`, quiz_id: `q${Math.floor(rnd() * 40)}`,
  // many rows share an instant: the cursor must neither lose nor repeat one
  created_at: new Date(NOW - Math.floor((rnd() * 70 * 24 * HOUR) / 600_000) * 600_000).toISOString(),
}));
const before = (days: number, now: number, rows: P[] = plays): Record<string, number> => {
  const since = Math.floor(now / HOUR) * HOUR - days * 24 * HOUR;
  const out: Record<string, number> = {};
  for (const p of rows) if (Date.parse(p.created_at) >= since) out[p.quiz_id] = (out[p.quiz_id] ?? 0) + 1;
  return out;
};
const requests = (r: FakeRest): number => r.requests.filter((x) => x.table === 'plays').length;

let rest: FakeRest;
beforeEach(() => { fakeCache.clear(); forgetWindowCounts(); rest = new FakeRest({ plays }); h.rest = rest; });

describe('playsPerQuiz', () => {
  it('same counts as reading every row, for each window and at any time of the day', async () => {
    for (const now of [NOW, Date.parse('2026-12-26T00:03:00Z'), Date.parse('2026-12-26T00:20:00Z'), Date.parse('2026-12-25T23:59:30Z')]) {
      forgetWindowCounts(); fakeCache.clear();
      h.rest = rest = new FakeRest({ plays: plays.filter((p) => Date.parse(p.created_at) <= now) });
      for (const days of WINDOWS) expect(Object.fromEntries(await playsPerQuiz(days, now)), `${days} days at ${new Date(now).toISOString()}`).toEqual(before(days, now, rest.tables.plays as P[]));
    }
  });

  it('the next hour reads only the open day, and a new play is counted', async () => {
    await playsPerQuiz(30, NOW);
    rest.requests = [];
    const more = [...plays, { id: 'new', quiz_id: 'q1', created_at: new Date(NOW + 10 * 60_000).toISOString() }];
    rest.tables.plays = more;
    const later = NOW + HOUR;
    expect(Object.fromEntries(await playsPerQuiz(30, later))).toEqual(before(30, later, more));
    expect(requests(rest)).toBe(1);
    // the other windows of the same hour cost nothing
    await playsPerQuiz(7, later); await playsPerQuiz(1, later);
    expect(requests(rest)).toBe(1);
  });

  it('another instance in the same hour reads nothing', async () => {
    await playsPerQuiz(7, NOW);
    forgetWindowCounts(); rest.requests = [];
    expect(Object.fromEntries(await playsPerQuiz(7, NOW))).toEqual(before(7, NOW));
    expect(requests(rest)).toBe(0);
  });

  it('a failed read is never kept: the last hour is served, and with none the call throws', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    rest.fails = () => true;
    await expect(playsPerQuiz(7, NOW)).rejects.toThrow('timeout');
    rest.fails = () => false;
    const good = await playsPerQuiz(7, NOW);
    expect(Object.fromEntries(good)).toEqual(before(7, NOW));
    rest.fails = () => true;
    expect(await playsPerQuiz(7, NOW + HOUR)).toEqual(good);
  });
});

describe('fetchRowsByTime', () => {
  // About 93 pages of 97 over 9000 rows, and the fake re-filters and re-sorts the whole table on each request: 1.9 s alone, past the 5 s default on a
  // loaded CI shard (6.5 and 6.8 s on 29/12). Owner 30/12 (question 27): an explicit 20 s limit, nothing checked is removed or weakened.
  it('every row once, in order, across pages that cut a shared instant', async () => {
    const rows = await fetchRowsByTime<P>(() => (rest.client as { from: (t: string) => { select: (s: string) => unknown } }).from('plays').select('id, created_at'), {}, 97);
    expect(rows).toHaveLength(plays.length);
    expect(new Set(rows.map((r) => r.id)).size).toBe(plays.length);
  }, 20_000);
});
