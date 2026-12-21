// P4 (outage of 2026-12-20): the exact counts of the themed and named blind test pools are kept in the cache under the 'songs'
// tag for CACHE_TTL.catalog. A read that fails is never kept: the playlist hides for that render and the count is asked again.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  entries: new Map<string, unknown>(),
  made: [] as { keyParts: string[]; revalidate?: number; tags?: string[] }[],
  count: 0 as number | null,
  /** When set, the count of a read: by how many reads came before it, so two pools never share a figure by chance. */
  countOf: null as ((nth: number) => number) | null,
  error: null as unknown,
  reads: 0,
}));

// The contract of next/cache: one entry per (key parts, arguments); a rejected read stores nothing.
vi.mock('next/cache', () => ({
  unstable_cache: (fn: (...a: unknown[]) => Promise<unknown>, keyParts: string[], opts: { revalidate?: number; tags?: string[] }) => {
    state.made.push({ keyParts, ...opts });
    return async (...args: unknown[]) => {
      const key = JSON.stringify([keyParts, args]);
      if (state.entries.has(key)) return state.entries.get(key);
      const value = await fn(...args);
      state.entries.set(key, value);
      return value;
    };
  },
}));
vi.mock('@/lib/supabase/server', () => ({
  createPublicReadClient: () => ({
    from: () => {
      const proxy: unknown = new Proxy({}, {
        get(_t, prop: string) {
          if (prop === 'then') return (resolve: (v: unknown) => void) => { const nth = state.reads++; resolve({ data: null, error: state.error, count: state.countOf ? state.countOf(nth) : state.count }); };
          return () => proxy;
        },
      });
      return proxy;
    },
  }),
}));

async function load() {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_UX_V1', '1');
  vi.stubEnv('NEXT_PUBLIC_UX_V12', '1');
  return import('./blind-test-playlists');
}

beforeEach(() => { state.entries.clear(); state.made.length = 0; state.count = 40; state.countOf = null; state.error = null; state.reads = 0; vi.stubEnv('SONGS_IS_CURATED', 'true'); });
afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

describe('the cached counts of the blind test pools', () => {
  it('both caches last CACHE_TTL.catalog under the songs tag, and their key holds the site', async () => {
    await load();
    const { CACHE_TTL } = await import('@/lib/db/cache-policy');
    const { SITE_ID } = await import('@/lib/site/registry');
    expect(state.made.filter((m) => (m.keyParts[0] ?? '').startsWith('bt:'))).toEqual([
      { keyParts: ['bt:themed-count:v1', SITE_ID], revalidate: CACHE_TTL.catalog, tags: ['songs'] },
      { keyParts: ['bt:named-pool-count:v1', SITE_ID], revalidate: CACHE_TTL.catalog, tags: ['songs'] },
    ]);
  });

  it('the themed counts are read once, then served from the cache', async () => {
    const { THEMED_MODE_IDS } = await import('@/lib/blind-test-modes');
    const first = await (await load()).getThemedAvailability();
    const readsOfOne = state.reads;
    expect(readsOfOne).toBeGreaterThan(0);
    expect(readsOfOne).toBeLessThanOrEqual(THEMED_MODE_IDS.length);
    state.count = 3; // the table moves: the cached figure stays until the tag or the TTL
    const second = await (await load()).getThemedAvailability();
    expect(state.reads).toBe(readsOfOne);
    expect(second).toEqual(first);
  });

  it('a named pool is read once per mode, then served from the cache', async () => {
    expect(await (await load()).isNamedModePlayable('kpop-legends')).toBe(true);
    expect(await (await load()).isNamedModePlayable('kpop-legends')).toBe(true);
    expect(state.reads).toBe(1);
    expect(await (await load()).isNamedModePlayable('title-tracks')).toBe(true);
    expect(state.reads).toBe(2);
  });

  it('the curated switch is part of the key: turning it reads again', async () => {
    await (await load()).isNamedModePlayable('title-tracks');
    vi.stubEnv('SONGS_IS_CURATED', 'false');
    await (await load()).isNamedModePlayable('title-tracks');
    expect(state.reads).toBe(2);
  });

  it('a failed read hides the playlists and is NOT kept: the next render reads again and shows them', async () => {
    state.error = { message: 'statement timeout' };
    const failed = await (await load()).getThemedAvailability();
    expect(Object.values(failed).every((n) => n === 0)).toBe(true);
    expect(await (await load()).isNamedModePlayable('kpop-legends')).toBe(false);
    expect(state.entries.size).toBe(0);
    state.error = null;
    const healed = await (await load()).getThemedAvailability();
    expect(Object.values(healed).some((n) => n > 0)).toBe(true);
    expect(await (await load()).isNamedModePlayable('kpop-legends')).toBe(true);
  });

  it('each themed pool has its own entry: one pool never reads the figure of another', async () => {
    state.countOf = (nth) => 20 + nth; // every read answers a different figure
    const first = await (await load()).getThemedAvailability();
    const figures = Object.values(first).filter((n) => n > 0);
    expect(figures.length).toBeGreaterThan(1);
    expect(new Set(figures).size).toBe(figures.length);
    expect(state.entries.size).toBe(state.reads);
    expect(await (await load()).getThemedAvailability()).toEqual(first);
  });

  it('the curated switch is part of the themed key too: turning it reads the themed pools again', async () => {
    await (await load()).getThemedAvailability();
    const readsOfOne = state.reads;
    vi.stubEnv('SONGS_IS_CURATED', 'false');
    await (await load()).getThemedAvailability();
    expect(state.reads).toBe(readsOfOne * 2);
  });

  // A count header that cannot be read ("*/*") reaches the code as NaN, which is still of type number.
  it.each([null, Number.NaN])('an answer with no error and no usable count (%s) is a failed read: nothing is kept, the next render reads again', async (count) => {
    state.count = count;
    const blank = await (await load()).getThemedAvailability();
    expect(Object.values(blank).every((n) => n === 0)).toBe(true);
    expect(await (await load()).isNamedModePlayable('kpop-legends')).toBe(false);
    expect(state.entries.size).toBe(0);
    state.count = 40;
    expect(Object.values(await (await load()).getThemedAvailability()).some((n) => n > 0)).toBe(true);
    expect(await (await load()).isNamedModePlayable('kpop-legends')).toBe(true);
  });

  it('a mode that is not a named pool asks nothing', async () => {
    expect(await (await load()).isNamedModePlayable('classic')).toBe(false);
    expect(state.reads).toBe(0);
  });
});
