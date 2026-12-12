// SEO-3 (RELEASE-1): a demoted group blind test (lib/seo/demand-gate.ts, DEMAND_DEMOTED['bt-group']) is noindex,follow on BOTH metadata
// paths of /blindtest/group-<slug>: the V12 page when the playable list is read, and the fallback the page keeps when that read fails.
// The page is ISR (revalidate 3600), so a fallback without the robots line would cache a demoted page as indexable for an hour.
// The real generateMetadata runs; only the reads are replaced (the playable list fails, the group name is read).
import { beforeEach, describe, expect, it, vi } from 'vitest';

const reads = vi.hoisted(() => ({ list: null as null | Array<{ slug: string }> }));

vi.mock('@/lib/ux-v12', () => ({ isUxV12: () => true }));
vi.mock('@/lib/blind-test/mode-page', () => ({
  playableGroup: async () => ({ group: null, list: reads.list }),
  hiddenTheme: async () => false,
}));
vi.mock('@/lib/db/queries/groups', () => ({ getGroupBySlug: async (slug: string) => ({ name: slug.toUpperCase() }) }));

import { DEMAND_DEMOTED } from '@/lib/seo/demand-gate';

import { generateMetadata } from './page';

const meta = (mode: string) => generateMetadata({ params: Promise.resolve({ mode }) });

describe('a demoted group blind test stays noindex,follow when the playable list cannot be read', () => {
  beforeEach(() => {
    reads.list = null; // the read failed: the page takes its fallback
  });

  it('a demoted group (aespa, SEO-3) gets noindex,follow on the fallback, with its fallback title and canonical', async () => {
    expect(DEMAND_DEMOTED['bt-group']).toContain('aespa');
    const m = await meta('group-aespa');
    expect(m.robots).toEqual({ index: false, follow: true });
    expect(m.title).toBe('AESPA Blind Test - K-pop Blind Test');
    expect(m.alternates).toEqual({ canonical: '/blindtest/group-aespa' });
  });

  it('every demoted group gets it, not only the ones SEO-3 added', async () => {
    const slugs = DEMAND_DEMOTED['bt-group'];
    expect(slugs).toEqual(expect.arrayContaining(['bts', 'aespa', 'illit', 'zerobaseone'])); // SEO-2 (bts) and SEO-3 (the other three)
    for (const slug of slugs) {
      expect((await meta(`group-${slug}`)).robots, slug).toEqual({ index: false, follow: true });
    }
  });

  it('a kept group (babymonster, nct-wish, newjeans) has no robots line: its head is today\'s', async () => {
    for (const slug of ['babymonster', 'nct-wish', 'newjeans']) {
      expect(DEMAND_DEMOTED['bt-group']).not.toContain(slug);
      expect((await meta(`group-${slug}`)).robots, slug).toBeUndefined();
    }
  });
});
