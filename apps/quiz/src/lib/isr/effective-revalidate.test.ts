// COUTS-1: the REAL revalidate and tags of the ISR pages that cost the most writes. The number a page file exports is only a ceiling: one short cache
// read anywhere in the render brings the page down to it (the team accounts at 5 minutes did it to every hub, quiz page and passport), and one
// site-wide tag makes every new quiz regenerate the page. Each page is rendered here with its flags on, over a fake database (page-cache.harness.ts).
// A failure of this file names the entry that is too short: raise that entry, or give the page its own (CacheScope, lib/db/cache-policy.ts).
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(process.env, {
    NEXT_PUBLIC_UX_V1: '1', NEXT_PUBLIC_UX_V12: '1', NEXT_PUBLIC_SITE_ID: 'kpop', NET_KPOPDLE_GROUP: '1', NET_CARDS_BRIDGES: '1',
    NEXT_PUBLIC_SUPABASE_URL: 'http://db.test', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service',
  });
});
vi.mock('next/cache', async () => (await import('./page-cache.harness')).cacheMock);
// Each page loads its whole module graph on first import (about 2 s alone, more on a busy machine).
vi.setConfig({ testTimeout: 60_000 });

import { fakePostgrest, measure } from './page-cache.harness';

import type { Measured } from './page-cache.harness';

beforeAll(() => {
  vi.stubGlobal('fetch', fakePostgrest);
  // The client components of the tree complain about their hooks: they are not measured.
  for (const m of ['error', 'warn'] as const) vi.spyOn(console, m).mockImplementation(() => undefined);
});
afterEach(() => { vi.useRealTimers(); });

type Page = { default: (p: never) => unknown; revalidate?: number; generateMetadata?: (p: never) => Promise<unknown> };
async function pageOf(load: () => Promise<unknown>, params: Record<string, string> = {}): Promise<Measured> {
  const m = await load() as Page;
  const p = (): never => ({ params: Promise.resolve(params), searchParams: Promise.resolve({}) }) as never;
  // Noon: away from the end of the UTC day, which shortens the daily pages on purpose.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-20T12:00:00Z') });
  return measure(m.revalidate, async () => { await m.generateMetadata?.(p()); return m.default(p()); });
}

const PAGES: Array<{ name: string; load: () => Promise<unknown>; params?: Record<string, string>; revalidate: number; siteWide: string[] }> = [
  { name: '/bts-quiz (strengthened hub)', load: () => import('@/app/(site)/[slug]/page'), params: { slug: 'bts-quiz' }, revalidate: 10800, siteWide: [] },
  { name: '/twice-quiz', load: () => import('@/app/(site)/[slug]/page'), params: { slug: 'twice-quiz' }, revalidate: 10800, siteWide: [] },
  { name: '/u/[username]', load: () => import('@/app/(site)/u/[username]/page'), params: { username: 'fan' }, revalidate: 10800, siteWide: [] },
  { name: '/community', load: () => import('@/app/(site)/community/page'), revalidate: 600, siteWide: [] },
  { name: '/leaderboard', load: () => import('@/app/(site)/leaderboard/page'), revalidate: 900, siteWide: ['groups', 'quizzes'] },
  { name: '/personality/[group]', load: () => import('@/app/(site)/personality/[group]/page'), params: { group: 'bts' }, revalidate: 10800, siteWide: [] },
  { name: '/groups', load: () => import('@/app/(site)/groups/page'), revalidate: 10800, siteWide: ['groups', 'quizzes'] },
  { name: '/blindtest/group-bts', load: () => import('@/app/(site)/blindtest/[mode]/page'), params: { mode: 'group-bts' }, revalidate: 10800, siteWide: [] },
  { name: '/kpop-games', load: () => import('@/app/(site)/kpop-games/page'), revalidate: 10800, siteWide: ['groups', 'quizzes'] },
  { name: '/q/[slug]', load: () => import('@/app/(site)/q/[slug]/page'), params: { slug: 'x' }, revalidate: 3600, siteWide: ['groups', 'quizzes'] },
];

describe('the revalidate and the tags a page really gets', () => {
  for (const p of PAGES) {
    it(`${p.name}: ${p.revalidate} s, expired by [${p.siteWide.join(', ')}] site-wide`, async () => {
      const got = await pageOf(p.load, p.params);
      expect(got.reads.length).toBeGreaterThan(2); // the render went through: not a 404, not an empty page
      expect({ revalidate: got.revalidate, shortest: got.revalidate < p.revalidate ? got.shortest : [] }).toEqual({ revalidate: p.revalidate, shortest: [] });
      expect(got.tags.filter((t) => t === 'quizzes' || t === 'groups')).toEqual(p.siteWide);
    });
  }

  it('a passport carries the tag of each quiz it lists, so a removed quiz leaves it at once', async () => {
    const got = await pageOf(() => import('@/app/(site)/u/[username]/page'), { username: 'fan' });
    expect(got.tags).toContain('quiz:bts');
  });
});
