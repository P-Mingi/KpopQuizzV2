// P7a (database report of 2026-12-20): the exact count of the whole plays table is asked once per 10 minutes, not once per
// minute. The response keeps its three exact figures; `online` keeps its 60 s. A failed total is never kept as a figure,
// answers 0 for that figure only, and is not asked again for a minute.
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Kind = 'online' | 'today' | 'total';
const h = vi.hoisted(() => ({
  entries: new Map<string, { at: number; ttl: number; value: unknown }>(),
  made: [] as Array<{ key: string; revalidate?: number; tags?: string[] }>,
  pending: [] as Promise<unknown>[],
  swallowed: [] as string[],
  reads: [] as string[],
  counts: { online: 4, today: 120, total: 146000 } as Record<string, number>,
  fail: null as string | null,
  reject: null as string | null,
  blank: null as { kind: string; count: number | null } | null,
}));

// next/cache as the installed Next behaves (server/web/spec-extension/unstable-cache.js): one entry per key; a throw on a
// missing entry stores nothing; an entry older than `revalidate` is still SERVED, and read again behind the response,
// where a failure is swallowed and the older value stays.
vi.mock('next/cache', () => ({
  unstable_cache: (fn: () => Promise<unknown>, keyParts: string[], opts: { revalidate?: number; tags?: string[] }) => {
    const key = keyParts.join('|');
    h.made.push({ key, ...opts });
    const run = async (): Promise<unknown> => {
      const value = await fn();
      h.entries.set(key, { at: Date.now(), ttl: opts.revalidate ?? 0, value });
      return value;
    };
    return async () => {
      const hit = h.entries.get(key);
      if (!hit) return run();
      if ((Date.now() - hit.at) / 1000 > hit.ttl) h.pending.push(run().catch((err: unknown) => { h.swallowed.push(String(err)); }));
      return hit.value;
    };
  },
}));
vi.mock('@/lib/db/queries/profiles', () => ({ teamIdsToExclude: async () => null, pgList: (ids: string[]) => `(${ids.join(',')})` }));
vi.mock('@/lib/supabase/server', () => ({
  createPublicReadClient: () => ({
    from: (table: string) => {
      let since: string | null = null;
      const q: Record<string, unknown> = {};
      q.select = () => q; q.or = () => q;
      q.gte = (_c: string, v: string) => { since = v; return q; };
      q.then = (ok: (v: unknown) => unknown, ko?: (e: unknown) => unknown) => {
        const d = since === null ? null : new Date(since);
        const kind: Kind = d === null ? 'total' : d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0 && d.getUTCMilliseconds() === 0 ? 'today' : 'online';
        h.reads.push(`${table}:${kind}`);
        if (h.reject === kind) return Promise.reject(new Error('fetch failed')).then(ok, ko);
        if (h.blank?.kind === kind) return Promise.resolve({ count: h.blank.count, error: null }).then(ok, ko);
        return Promise.resolve(h.fail === kind ? { count: null, error: { message: 'canceling statement due to statement timeout' } } : { count: h.counts[kind], error: null }).then(ok, ko);
      };
      return q;
    },
  }),
}));

import { forgetLiveTotalFailures, LIVE_TOTALS_RETRY_MS, LIVE_TOTALS_REVALIDATE } from '@/lib/stats/live-totals';

import { GET } from './route';

const T0 = Date.parse('2026-12-20T12:00:00Z');
/** One request at T0 + ms. As Next does, what was started behind the response is awaited before the next request. */
const at = async (ms: number): Promise<unknown> => {
  vi.setSystemTime(T0 + ms);
  const body = await (await GET()).json();
  await Promise.all(h.pending.splice(0));
  return body;
};
const readsOf = (kind: Kind): number => h.reads.filter((r) => r === `plays:${kind}`).length;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  h.entries.clear(); h.reads = []; h.pending = []; h.swallowed = []; h.fail = null; h.reject = null; h.blank = null;
  h.counts = { online: 4, today: 120, total: 146000 };
  forgetLiveTotalFailures();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('/api/stats/live: what is read, and how often', () => {
  it('each total has its own entry kept 10 minutes, online 60 seconds, all under the plays tag', () => {
    expect([...h.made].sort((a, b) => a.key.localeCompare(b.key))).toEqual([
      { key: 'api:stats:live:online:v1', revalidate: 60, tags: ['plays'] },
      { key: 'api:stats:live:today:v1', revalidate: 600, tags: ['plays'] },
      { key: 'api:stats:live:total:v1', revalidate: 600, tags: ['plays'] },
    ]);
    expect([LIVE_TOTALS_REVALIDATE, LIVE_TOTALS_RETRY_MS]).toEqual([600, 60_000]);
  });

  it('the response is the three exact figures, as before', async () => {
    expect(await at(0)).toEqual({ online: 4, todayPlays: 120, totalPlays: 146000 });
    expect([...h.reads].sort()).toEqual(['plays:online', 'plays:today', 'plays:total']);
  });

  it('ten calls over nine minutes: online is counted every time, the whole table ONCE', async () => {
    for (let k = 0; k < 10; k++) await at(k * 61_000);
    expect([readsOf('online'), readsOf('today'), readsOf('total')]).toEqual([10, 1, 1]);
  });

  it('a new figure shows one call after its entry is old: online after a minute, the totals after 10', async () => {
    await at(0);
    h.counts = { online: 9, today: 130, total: 146010 };
    expect(await at(60_000)).toEqual({ online: 4, todayPlays: 120, totalPlays: 146000 });
    // The older figure is served once more while the new one is read behind the response.
    expect(await at(61_000)).toEqual({ online: 4, todayPlays: 120, totalPlays: 146000 });
    expect(await at(62_000)).toEqual({ online: 9, todayPlays: 120, totalPlays: 146000 });
    expect(await at(600_000)).toEqual({ online: 9, todayPlays: 120, totalPlays: 146000 });
    await at(601_000);
    expect(await at(602_000)).toMatchObject({ todayPlays: 130, totalPlays: 146010 });
  });

  it('nobody online still reads 1, as before', async () => {
    h.counts.online = 0;
    expect(await at(0)).toMatchObject({ online: 1 });
  });

  it('an online count that fails reads 1 and is kept 60 seconds, as before', async () => {
    h.fail = 'online';
    expect(await at(0)).toEqual({ online: 1, todayPlays: 120, totalPlays: 146000 });
    h.fail = null;
    expect(await at(30_000)).toMatchObject({ online: 1 });
    expect(readsOf('online')).toBe(1);
    await at(61_000);
    expect(await at(62_000)).toMatchObject({ online: 4 });
  });
});

describe('/api/stats/live: a total that fails', () => {
  it.each([['total', { online: 4, todayPlays: 120, totalPlays: 0 }], ['today', { online: 4, todayPlays: 0, totalPlays: 146000 }]] as const)(
    'only the %s figure answers 0, and nothing is kept for it', async (kind, body) => {
      h.fail = kind;
      expect(await at(0)).toEqual(body);
      expect([...h.entries.keys()].sort()).toEqual(['api:stats:live:online:v1', `api:stats:live:${kind === 'total' ? 'today' : 'total'}:v1`]);
    });

  it('with nothing kept, it is asked once a minute, not once per call, and the figure is back with the first good count', async () => {
    h.fail = 'total';
    for (const ms of [0, 1000, 2000, 30_000, 59_999]) expect(await at(ms)).toEqual({ online: 4, todayPlays: 120, totalPlays: 0 });
    expect(readsOf('total')).toBe(1);
    await at(60_000);
    expect(readsOf('total')).toBe(2);
    h.fail = null;
    expect(await at(119_999)).toMatchObject({ totalPlays: 0 });
    expect(readsOf('total')).toBe(2);
    expect(await at(120_000)).toEqual({ online: 4, todayPlays: 120, totalPlays: 146000 });
    expect(readsOf('total')).toBe(3);
  });

  it('with an older figure kept, it is asked once a minute too, and the older figure is never replaced by a failure', async () => {
    await at(0);
    h.fail = 'total';
    // The call that finds the entry old is served the older figure; the count behind it fails.
    expect(await at(601_000)).toEqual({ online: 4, todayPlays: 120, totalPlays: 146000 });
    expect(h.swallowed).toHaveLength(1);
    for (const ms of [602_000, 630_000, 660_999]) expect(await at(ms)).toMatchObject({ todayPlays: 120, totalPlays: 0 });
    expect(readsOf('total')).toBe(2);
    await at(661_000);
    expect(readsOf('total')).toBe(3);
    expect(h.entries.get('api:stats:live:total:v1')?.value).toBe(146000);
    h.fail = null;
    await at(721_000);
    expect(await at(722_000)).toMatchObject({ totalPlays: 146000 });
    expect(readsOf('total')).toBe(4);
  });

  // An answer with no error and no usable figure (no count header, or one that reads as NaN) kept as 0 would show 0 for 10 minutes.
  it.each([
    ['today', null], ['today', Number.NaN], ['total', null], ['total', Number.NaN],
  ] as const)('a %s count with no error and no figure (%s) is a failed read: 0, nothing kept, asked again a minute later', async (kind, count) => {
    h.blank = { kind, count };
    expect(await at(0)).toMatchObject(kind === 'today' ? { todayPlays: 0, totalPlays: 146000 } : { todayPlays: 120, totalPlays: 0 });
    expect(h.entries.has(`api:stats:live:${kind}:v1`)).toBe(false);
    h.blank = null;
    expect(await at(1000)).toMatchObject(kind === 'today' ? { todayPlays: 0 } : { totalPlays: 0 });
    expect(readsOf(kind)).toBe(1);
    expect(await at(60_000)).toEqual({ online: 4, todayPlays: 120, totalPlays: 146000 });
  });

  it('a count whose request breaks (no answer at all) is a failed read too', async () => {
    h.reject = 'total';
    expect(await at(0)).toEqual({ online: 4, todayPlays: 120, totalPlays: 0 });
    expect(await at(1000)).toMatchObject({ totalPlays: 0 });
    expect(readsOf('total')).toBe(1);
  });
});
