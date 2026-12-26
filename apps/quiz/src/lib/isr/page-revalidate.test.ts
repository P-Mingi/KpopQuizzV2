import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ calls: [] as Array<{ key: string[]; opts: { revalidate?: number | false; tags?: string[] } }> }));
vi.mock('next/cache', () => ({ unstable_cache: (fn: () => unknown, key: string[], opts: { revalidate?: number | false; tags?: string[] }) => () => { h.calls.push({ key, opts }); return fn(); } }));

import { carryTags, endAtUtcMidnight, secondsToUtcMidnight } from './page-revalidate';

beforeEach(() => { h.calls = []; });
const at = (iso: string): number => Date.parse(iso);

describe('a daily page ends with its UTC day', () => {
  it('only when midnight is nearer than the page revalidate', () => {
    expect(secondsToUtcMidnight(600, at('2026-12-26T12:00:00Z'))).toBeNull();
    expect(secondsToUtcMidnight(600, at('2026-12-26T23:50:00Z'))).toBeNull();
    expect(secondsToUtcMidnight(600, at('2026-12-26T23:55:00Z'))).toBe(300);
    expect(secondsToUtcMidnight(600, at('2026-12-26T23:59:59.500Z'))).toBe(5);
    expect(secondsToUtcMidnight(600, at('2026-12-27T00:00:00Z'))).toBeNull();
  });

  it('reads no cache entry the rest of the day', async () => {
    await endAtUtcMidnight(600, at('2026-12-26T12:00:00Z'));
    expect(h.calls).toEqual([]);
    await endAtUtcMidnight(600, at('2026-12-26T23:58:00Z'));
    expect(h.calls.map((c) => c.opts)).toEqual([{ revalidate: 120 }]);
  });
});

it('carrying tags never shortens the page', async () => {
  await carryTags(['quiz:a', 'quiz:b']);
  await carryTags([]);
  expect(h.calls.map((c) => c.opts)).toEqual([{ revalidate: false, tags: ['quiz:a', 'quiz:b'] }]);
});
