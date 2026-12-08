// Lot BRAND-OG-1 (BRAND-OG.md 4.4 point 3): the proof that no og:image uses an unverified picture.
//  - Every family spec draws exactly one `img` node, and its `src` is the rabbit (rabbitDataUri()); no background is a url().
//  - On an anime build whose rows carry `cover_image_url` and `logo_url` of a configured image host (proj.supabase.co), the quiz route and the series route never call `fetch`,
//    and the tree they hand to ImageResponse holds no URL of that host (fixes B and C of BRAND-OG.md 3.3).
//  - The Daily games route draws the same: the rabbit alone.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { bigMarkTree, treeFind } from './big-mark';
import { FAMILY_IDS, ogFamily } from './families';
import { rabbitDataUri } from './assets';

import type { FamilyData, FamilyId } from './families';

// On a configured image host (*.supabase.co), so that a kpop-style route WOULD prefetch it: the assertions below can fail when a fix is reverted.
const UNVERIFIED = 'https://proj.supabase.co/storage/v1/object/public/x.webp';

const DATA: Readonly<Record<FamilyId, FamilyData>> = {
  hub: {}, anime: {}, 'anime-series': { name: 'Mingi Saga', quizCount: 12 }, 'anime-quiz': { title: 'First quiz', questionCount: 10 },
  otakudle: { gameNo: 214 }, 'otakudle-series': { name: 'Mingi Saga', gameNo: 214 }, kpopdle: { gameNo: 214, counts: [3, 6, 9] }, daily: {}, kpopcards: {}, gamers: { accent: '#6D28D9' },
};

/** Every style value and prop of a tree, as one string: where a url( or an address of a picture would show. */
const dump = (tree: unknown): string => JSON.stringify(tree);

describe('every family tree draws one picture, the rabbit', () => {
  const rabbit = rabbitDataUri();

  it('the rabbit is a PNG data URI', () => {
    expect(rabbit).toMatch(/^data:image\/png;base64,.{100,}/);
  });

  it.each(FAMILY_IDS)('%s: exactly one img node, its src is the rabbit, no url() background', (id) => {
    const tree = bigMarkTree(ogFamily(id, DATA[id]), { rabbit });
    const imgs = treeFind(tree, 'img');
    expect(imgs).toHaveLength(1);
    expect(imgs[0]!.props.src).toBe(rabbit);
    expect(dump(tree)).not.toMatch(/url\(/);
    expect(dump(tree)).not.toMatch(/https?:\/\//);
  });

  it('the data of a page can not smuggle a picture in: a title that looks like an address is text, never an img', () => {
    const tree = bigMarkTree(ogFamily('anime-quiz', { title: UNVERIFIED, questionCount: 3 }), { rabbit });
    expect(treeFind(tree, 'img')).toHaveLength(1);
    expect(dump(tree)).not.toMatch(/url\(/);
  });
});

type Captured = { element: unknown; options: unknown };

const logoReads = { n: 0 };

describe('the routes on an anime build', () => {
  let fetchSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'anime');
    vi.stubEnv('SITE_ID', '');
    fetchSpy = vi.fn(async () => new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { 'content-type': 'image/webp' } }));
    vi.stubGlobal('fetch', fetchSpy);
    vi.doMock('next/og', () => ({
      ImageResponse: class {
        element: unknown;
        options: unknown;
        constructor(element: unknown, options: unknown) {
          this.element = element;
          this.options = options;
        }
      },
    }));
    // Every column the real rows could carry, the two pictures set to an unverified address: whatever a route selects, the rows hold them.
    vi.doMock('@/lib/supabase/server', () => {
      const rows: Record<string, unknown> = {
        groups: { name: 'Mingi Saga', slug: 'mingi-saga', quiz_count: 12, total_plays: 3400, logo_url: UNVERIFIED, display_color: '#C2410C', text_color: '#FFFFFF', fandom_name: 'x' },
        quizzes: {
          title: 'First quiz', question_count: 10, quiz_type: 'multiple_choice', cover_image_url: UNVERIFIED, share_card: null,
          groups: { name: 'Mingi Saga', display_color: '#C2410C', text_color: '#FFFFFF' }, profiles: { username: 'mingi' },
        },
      };
      const chain = (data: unknown): Record<string, unknown> => {
        const q: Record<string, unknown> = {};
        for (const m of ['select', 'eq']) q[m] = () => q;
        q.single = async () => ({ data });
        q.maybeSingle = async () => ({ data: null, error: null });
        return q;
      };
      return { createServerClient: async () => ({ from: (t: string) => chain(rows[t]) }) };
    });
    // Final review gap 2: the series route reads the cached series hub (the page's own read), no longer the groups table. The hub's group row carries the unverified logo_url, as the
    // real `select('*')` does, and counts its reads: the route must never touch it. groups.quiz_count (12, drafts included) differs from the 7 published quizzes on purpose.
    logoReads.n = 0;
    vi.doMock('next/cache', () => ({ unstable_cache: <T extends (...a: never[]) => unknown>(fn: T) => fn }));
    vi.doMock('@/lib/anime/series', async () => {
      const actual = await vi.importActual<typeof import('@/lib/anime/series')>('@/lib/anime/series');
      const group = { name: 'Mingi Saga', slug: 'mingi-saga', quiz_count: 12, get logo_url() { logoReads.n += 1; return UNVERIFIED; } };
      const hub = { group, quizzes: Array.from({ length: 7 }, (_, i) => ({ slug: `q${i}` })) };
      return { ...actual, getSeriesHub: async (slug: string) => (slug === 'mingi-saga' ? hub : null) };
    });
  });
  afterEach(() => {
    vi.doUnmock('next/og');
    vi.doUnmock('@/lib/supabase/server');
    vi.doUnmock('@/lib/anime/series');
    vi.doUnmock('next/cache');
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  const check = (res: Response): void => {
    const { element } = res as unknown as Captured;
    expect(res.status === undefined || res.status === 200).toBe(true);
    expect(treeFind(element, 'img')).toHaveLength(1);
    expect(treeFind(element, 'img')[0]!.props.src).toBe(rabbitDataUri());
    expect(dump(element)).not.toContain('proj.supabase.co');
    expect(dump(element)).not.toMatch(/url\(/);
    expect(fetchSpy).not.toHaveBeenCalled();
  };

  it('GET /api/og/<slug> (a quiz with a cover_image_url): no fetch, no unverified address in the tree', async () => {
    const { GET } = await import('@/app/api/og/[slug]/route');
    check((await GET(new Request('https://bunnyverse.org/anime/api/og/first-quiz') as never, { params: Promise.resolve({ slug: 'first-quiz' }) })) as Response);
  });

  it('GET /api/og/group/<slug> (a series with a logo_url): no fetch, no unverified address in the tree', async () => {
    const { GET } = await import('@/app/api/og/group/[slug]/route');
    check((await GET({} as never, { params: Promise.resolve({ slug: 'mingi-saga' }) })) as Response);
    expect(logoReads.n).toBe(0);
  });

  it('GET /api/og/verse/<slug> (a series with a logo_url): 404 on an anime or hub build, no select of a logo, no fetch', async () => {
    const { GET } = await import('@/app/api/og/verse/[slug]/route');
    const res = (await GET({} as never, { params: Promise.resolve({ slug: 'mingi-saga' }) })) as Response;
    expect(res.status).toBe(404);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('the quiz route does not even select the cover, and the series route does not select the logo', async () => {
    const selects: string[] = [];
    vi.doMock('@/lib/supabase/server', () => ({
      createServerClient: async () => ({
        from: () => {
          const q: Record<string, unknown> = {};
          q.select = (cols: string) => { selects.push(cols); return q; };
          q.eq = () => q;
          q.single = async () => ({ data: { name: 'Mingi Saga', quiz_count: 1, title: 'First quiz', question_count: 1 } });
          return q;
        },
      }),
    }));
    const quiz = await import('@/app/api/og/[slug]/route');
    await quiz.GET(new Request('https://bunnyverse.org/anime/api/og/first-quiz') as never, { params: Promise.resolve({ slug: 'first-quiz' }) });
    expect(selects.length).toBeGreaterThan(0);
    expect(selects.join(' ')).not.toMatch(/cover_image_url|logo_url/);
    // the series route selects nothing itself (it reads the cached hub) and never reads the logo of the row it is given
    const before = selects.length;
    const group = await import('@/app/api/og/group/[slug]/route');
    await group.GET({} as never, { params: Promise.resolve({ slug: 'mingi-saga' }) });
    expect(selects.length).toBe(before);
    expect(logoReads.n).toBe(0);
  });

  it('the quiz route reads a quiz of its own site only: a kpop quiz of the same slug is never drawn on the anime card (check-site-scope)', async () => {
    const eqs: [string, unknown][] = [];
    vi.doMock('@/lib/supabase/server', () => ({
      createServerClient: async () => ({
        from: () => {
          const q: Record<string, unknown> = {};
          q.select = () => q;
          q.eq = (col: string, val: unknown) => { eqs.push([col, val]); return q; };
          q.single = async () => ({ data: eqs.some(([c, v]) => c === 'site_id' && v === 'anime') ? { title: 'First quiz', question_count: 1 } : null });
          return q;
        },
      }),
    }));
    const quiz = await import('@/app/api/og/[slug]/route');
    const res = await quiz.GET(new Request('https://bunnyverse.org/anime/api/og/first-quiz') as never, { params: Promise.resolve({ slug: 'first-quiz' }) });
    expect(eqs).toContainEqual(['site_id', 'anime']);
    expect((res as unknown as { status?: number }).status ?? 200).toBe(200);
  });
});

describe('the Daily games route on the hub', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'hub');
    vi.stubEnv('SITE_ID', '');
    vi.stubGlobal('fetch', vi.fn());
    vi.doMock('next/og', () => ({ ImageResponse: class { constructor(public element: unknown, public options: unknown) {} } }));
    vi.doMock('@/lib/dle/read', () => ({ getDleDay: async () => ({ game_no: 214 }) }));
  });
  afterEach(() => {
    vi.doUnmock('next/og');
    vi.doUnmock('@/lib/dle/read');
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('draws the rabbit alone, with and without a shared result, and never calls fetch', async () => {
    const { GET } = await import('@/app/api/og/dle/route');
    for (const q of ['game=otakudle&locale=en', 'game=kpopdle-idol&locale=fr&r=2-5-8']) {
      const res = (await GET(new Request(`https://bunnyverse.org/api/og/dle?${q}`) as never)) as unknown as Captured;
      expect(treeFind(res.element, 'img')).toHaveLength(1);
      expect(treeFind(res.element, 'img')[0]!.props.src).toBe(rabbitDataUri());
      expect(dump(res.element)).not.toMatch(/url\(/);
    }
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
});
