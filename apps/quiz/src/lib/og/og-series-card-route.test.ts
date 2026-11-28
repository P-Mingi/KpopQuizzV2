// Lot BRAND-OG-1 final review, gap 2 follow-up: the series card route on the anime build for the slugs that are not a published series. /anime-mix-quiz (the catalog hub) emits
// /api/og/group/anime-mix, and the which-character and name-all pages emit this card for any anime group; none of them has a published `series` row, so the card must not answer 404 for
// them. It reads the page's own source (getGroupBySlug, whose quiz_count is the published count) and prints that number; a slug with no group at all still answers 404.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { treeText } from './big-mark';
import { mixHubMetadata } from '@/lib/anime/series-model';

type Captured = { element: unknown };

describe('GET /api/og/group/<slug> on the anime build, a slug that is not a published series', () => {
  const seriesReads: string[] = [];
  const groupReads: string[] = [];
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'anime');
    vi.stubEnv('SITE_ID', '');
    seriesReads.length = 0;
    groupReads.length = 0;
    vi.stubGlobal('fetch', vi.fn());
    vi.doMock('next/og', () => ({ ImageResponse: class { constructor(public element: unknown, public options: unknown) {} } }));
    vi.doMock('next/cache', () => ({ unstable_cache: <T extends (...a: never[]) => unknown>(fn: T) => fn }));
    // getGroupBySlug already carries the published count (not the stored counter, which counts drafts): 7 here, the stored counter being 12.
    vi.doMock('@/lib/db/queries/groups', () => ({
      getGroupBySlug: async (slug: string) => {
        groupReads.push(slug);
        if (slug === 'anime-mix' || slug === 'lone-group') return { slug, name: slug === 'anime-mix' ? 'Anime Mix' : 'Lone Group', quiz_count: 7, total_plays: 9 };
        return null;
      },
    }));
    vi.doMock('@/lib/anime/series', async () => {
      const actual = await vi.importActual<typeof import('@/lib/anime/series')>('@/lib/anime/series');
      return { ...actual, getSeriesHub: async (slug: string) => { seriesReads.push(slug); return null; } };
    });
  });
  afterEach(() => {
    vi.doUnmock('next/og');
    vi.doUnmock('next/cache');
    vi.doUnmock('@/lib/db/queries/groups');
    vi.doUnmock('@/lib/anime/series');
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  const text = (res: Response): string => treeText((res as unknown as Captured).element as never).join(' | ');

  it('the catalog hub anime-mix answers a card, from the group read the page uses, with the page count', async () => {
    const { GET } = await import('@/app/api/og/group/[slug]/route');
    const res = (await GET({} as never, { params: Promise.resolve({ slug: 'anime-mix' }) })) as Response;
    expect(res.status === undefined || res.status === 200).toBe(true);
    expect(text(res)).toContain('Anime Mix');
    expect(text(res)).toContain('7 quizzes');
    expect(seriesReads).toEqual([]);
    expect(groupReads).toEqual(['anime-mix']);
    // the page of the same data prints the same number
    const meta = mixHubMetadata({ slug: 'anime-mix', name: 'Anime Mix', quiz_count: 7 }, 'https://otakuquiz.example', 'OtakuQuiz');
    expect(String(meta.title)).toContain('7 Fan-Made');
  });

  it('a group with no published series (a which-character or name-all card) still gets its card', async () => {
    const { GET } = await import('@/app/api/og/group/[slug]/route');
    const res = (await GET({} as never, { params: Promise.resolve({ slug: 'lone-group' }) })) as Response;
    expect(res.status === undefined || res.status === 200).toBe(true);
    expect(text(res)).toContain('Lone Group');
    expect(text(res)).toContain('7 quizzes');
    expect(seriesReads).toEqual(['lone-group']);
  });

  it('a slug with no group at all answers 404', async () => {
    const { GET } = await import('@/app/api/og/group/[slug]/route');
    const res = (await GET({} as never, { params: Promise.resolve({ slug: 'nothing-here' }) })) as Response;
    expect(res.status).toBe(404);
  });
});
