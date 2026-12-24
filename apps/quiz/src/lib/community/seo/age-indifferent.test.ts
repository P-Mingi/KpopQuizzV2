// Owner decision of 24/12: nothing a visitor or a crawler sees may tell an adult author from an author aged 15 to 17. At launch no fan post is indexed
// (NET_COMMUNITY_INDEXING stays off). With that flag off, a featured post by an adult and one by a 15-17 author, otherwise the same, must give the
// same robots tag, the same metadata, no JSON-LD, no sitemap row, and the same page markup. The only stored difference is the `indexable` column that
// cm_daily writes (true for an 18+ author who opted in, false otherwise): it must not reach anything a visitor sees while the flag is off.
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PostView } from '@/components/community/cm/post/post-view';

import { isPostIndexable, postJsonLd, postMetadata } from './meta';

import type { CmPostFull, CmSpaceView } from '../contract.types';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push() {}, refresh() {} }), usePathname: () => '/community/stray-kids', useSearchParams: () => new URLSearchParams() }));

const words = (n: number): string => Array.from({ length: n }, (_, i) => `word${i}`).join(' ');
const BASE = {
  id: 1842, space_id: 1, slug: 'why-oddinary', title: 'Why ODDINARY is the turning point', flair: 'Blog', author: { id: 'u1', handle: 'mira_reads', name: 'Mira', avatar: null, flair: null }, author_kind: 'fan',
  excerpt: '', cover: null, status: 'visible', held_for_viewer: false, locked: false, pinned: false, featured: true, heart_count: 48, comment_count: 23, spoiler_arc_ord: null,
  created_at: '2026-11-14T10:00:00Z', last_activity_at: '2026-11-20T10:00:00Z', hearted: false, body: null, summary: words(50), word_count: 320, edited_at: '2026-11-21T10:00:00Z', indexable: true, search_opt_in: true, poll: null, notice_id: null,
} as unknown as CmPostFull;
/** The author is 18+ (cm_daily wrote indexable = true) or 15 to 17 (it wrote false): the only difference between the two rows. */
const ADULT_AUTHOR: CmPostFull = { ...BASE, indexable: true };
const YOUNG_AUTHOR: CmPostFull = { ...BASE, indexable: false };
const SPACE = { slug: 'stray-kids', name: 'STAY space' };
const SPACE_VIEW = { id: 1, slug: 'stray-kids', name: 'STAY space', kind: 'fandom', fandom_name: 'STAY', color: '#ff3d8a', text_color: '#ffffff', site_id: 'kpop', rules_extra: null } as unknown as Pick<CmSpaceView, 'id' | 'slug' | 'name' | 'kind' | 'fandom_name' | 'color' | 'text_color' | 'site_id' | 'rules_extra'>;

afterEach(() => { delete process.env.NET_COMMUNITY; delete process.env.NET_COMMUNITY_INDEXING; vi.resetModules(); vi.doUnmock('@/lib/supabase/server'); });

const page = (post: CmPostFull): string => renderToStaticMarkup(h(PostView, { post, space: SPACE_VIEW, comments: null, commentsFailed: false, nowMs: Date.parse('2026-12-24T12:00:00Z'), series: null, readMinutes: 2, url: 'https://kpopquiz.org/community/stray-kids/p/1842-why-oddinary' }));

describe('flag off: a featured post by an adult and one by a 15-17 author are the same to every visitor and crawler', () => {
  for (const [label, env] of [['nothing set', {}], ['NET_COMMUNITY alone', { NET_COMMUNITY: '1' }]] as const) {
    it(`robots, metadata and JSON-LD (${label})`, () => {
      for (const [k, v] of Object.entries(env)) process.env[k] = v;
      expect(isPostIndexable(ADULT_AUTHOR)).toBe(false);
      expect(isPostIndexable(YOUNG_AUTHOR)).toBe(false);
      const a = postMetadata(ADULT_AUTHOR, SPACE);
      const y = postMetadata(YOUNG_AUTHOR, SPACE);
      expect(a.robots).toEqual({ index: false, follow: true });
      expect(y.robots).toEqual(a.robots);
      expect(y).toEqual(a);
      expect(postJsonLd(ADULT_AUTHOR, SPACE, 'https://kpopquiz.org')).toBeNull();
      expect(postJsonLd(YOUNG_AUTHOR, SPACE, 'https://kpopquiz.org')).toBeNull();
    });
  }

  it('the page markup is byte for byte the same', () => {
    const a = page(ADULT_AUTHOR);
    expect(a.length).toBeGreaterThan(200);
    expect(page(YOUNG_AUTHOR)).toBe(a);
    expect(a).not.toContain('application/ld+json');
  });

  it('the sitemap lists neither post, even when the database returns both rows', async () => {
    const rows = [
      { id: 1842, slug: 'why-oddinary', space_id: 1, status: 'visible', featured_at: '2026-11-15T10:00:00Z', locked_at: null, indexable: true, search_opt_in: true, author_kind: 'fan', updated_at: '2026-11-21T10:00:00Z', edited_at: null },
      { id: 1843, slug: 'why-oddinary-2', space_id: 1, status: 'visible', featured_at: '2026-11-15T10:00:00Z', locked_at: null, indexable: false, search_opt_in: true, author_kind: 'fan', updated_at: '2026-11-21T10:00:00Z', edited_at: null },
    ];
    vi.doMock('@/lib/supabase/server', () => {
      const chain = (data: unknown): unknown => new Proxy({}, { get: (_t, k) => (k === 'then' ? (res: (v: unknown) => void) => res({ data }) : () => chain(data)) });
      return { createPublicReadClient: () => ({ from: (t: string) => chain(t === 'cm_posts' ? rows : [{ id: 1, slug: 'stray-kids' }]) }) };
    });
    for (const env of [{}, { NET_COMMUNITY: '1' }, { NET_COMMUNITY_INDEXING: '1' }] as Array<Record<string, string>>) {
      for (const k of ['NET_COMMUNITY', 'NET_COMMUNITY_INDEXING']) delete process.env[k];
      for (const [k, v] of Object.entries(env)) process.env[k] = v;
      const { communitySitemapEntries } = await import('./sitemap');
      for (const site of ['kpop', 'anime', 'hub'] as const) expect(await communitySitemapEntries(site), JSON.stringify(env)).toEqual([]);
    }
  });
});
