// Lot BRAND-OG-1 (BRAND-OG.md 4.4 point 2): the og:image of every page family is 1200 x 630 and comes from the allowlist, nothing else. For each page module of the families of 4.3 (home-hub,
// home-anime, series, trivia, quizzes, the Terrier's pages, the daily games, KpopCards, an anime quiz, a series hub, which-character, name-all), `metadata` or `generateMetadata()` is read and
// its `openGraph.images[0]` must carry width 1200, height 630 and a URL that is one of our own static share images or our own routes. A cover, a logo or any remote picture fails here.
// The reads of the database are replaced by fixed rows (invented names only); the metadata functions themselves run for real.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.setConfig({ testTimeout: 60_000 });

import type { Metadata } from 'next';

const ALLOW = [/^\/brand\/(hub|anime)\/og-[a-z-]+\.png$/, /^\/api\/og\/(dle\?|group\/|[a-z0-9-]+$)/];

type Img = { url?: unknown; width?: unknown; height?: unknown };

/** The path of an image URL: our own origin and the base path of OtakuQuiz (/anime) are stripped, so an absolute URL of the site and a relative one are judged alike; any other host is kept whole and fails the allowlist. */
function ownPath(raw: string): string {
  const m = /^https:\/\/(?:www\.)?bunnyverse\.org(\/[^]*)?$/.exec(raw);
  const path = m ? (m[1] ?? '/') : raw;
  return path.replace(/^\/anime(?=\/)/, '');
}

function firstOgImage(meta: Metadata): { path: string; width: unknown; height: unknown } {
  const images = meta.openGraph?.images;
  const first = (Array.isArray(images) ? images[0] : images) as Img | string | URL | undefined;
  expect(first, 'openGraph.images[0] is set').toBeTruthy();
  const url = typeof first === 'string' ? first : first instanceof URL ? first.toString() : (first as Img).url;
  expect(typeof url === 'string' || url instanceof URL).toBe(true);
  const obj = typeof first === 'object' && !(first instanceof URL) ? (first as Img) : {};
  return { path: ownPath(String(url)), width: obj.width, height: obj.height };
}

function expectShareImage(meta: Metadata): void {
  const { path, width, height } = firstOgImage(meta);
  expect(width).toBe(1200);
  expect(height).toBe(630);
  expect(ALLOW.some((re) => re.test(path)), `${path} is not in the allowlist`).toBe(true);
}

// next/font/google only works inside the Next compiler: a face is a plain object here.
vi.mock('next/font/google', () => {
  const face = (): { className: string; variable: string; style: { fontFamily: string } } => ({ className: 'f', variable: 'v', style: { fontFamily: 'x' } });
  return { Archivo: face, Big_Shoulders: face, DM_Mono: face, DM_Sans: face, Martian_Mono: face, Unbounded: face };
});

const GROUP = { id: 'g1', name: 'Mingi Saga', slug: 'mingi-saga', display_color: '#C2410C', text_color: '#FFFFFF', logo_url: null, quiz_count: 12, total_plays: 3400, fandom_name: '', description: null };

function mockReads(): void {
  const hub = {
    group: GROUP,
    series: { title_en: 'Mingi Saga', type: 'anime' },
    quizzes: [{ slug: 'q-one', title: 'First quiz', question_count: 10 }],
    trivia: [],
    arcs: [],
  };
  vi.doMock('@/lib/anime/series', () => ({ getSeriesHub: async () => hub, getRelatedSeries: async () => [] }));
  vi.doMock('@/lib/db/queries/groups', () => ({ getGroupBySlug: async () => GROUP, getAllGroups: async () => [GROUP] }));
  vi.doMock('@/lib/personality/server', () => ({ getWmaPage: async () => ({ group: GROUP }) }));
  vi.doMock('@/lib/name-all/server', () => ({ getNameAllSet: async () => ({ group: GROUP, members: [{ name: 'a' }, { name: 'b' }] }), getNameAllStats: async () => null }));
  vi.doMock('@/lib/db/queries/quizzes', () => ({
    getQuizBySlug: async () => ({
      id: 'q1', slug: 'q-one', title: 'First quiz', difficulty: 'medium', questions: [{}, {}, {}], group_name: 'Mingi Saga', group_slug: 'mingi-saga', creator_username: 'mingi', play_count: 5, settings: {},
    }),
    getBrowseQuizzes: async () => ({ quizzes: [], total: 0 }),
    getLanguageCounts: async () => [],
  }));
  vi.doMock('@/lib/editorial/accounts', () => ({ isTeamQuizCreator: async () => false }));
  vi.doMock('@/lib/stats/site-stats', () => ({ getPublicStatsOrNull: async () => null, atLeast: () => null }));
  vi.doMock('@/lib/dle/read', () => ({
    getDleDay: async () => ({ game_no: 214 }),
    getDlePool: async () => ({ entities: [{ id: 'e1' }] }),
  }));
}

function anime(): void {
  vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'anime');
  vi.stubEnv('SITE_ID', '');
  vi.stubEnv('NEXT_PUBLIC_UX_V1', '1');
  vi.stubEnv('NEXT_PUBLIC_UX_V12', '1');
}
function hubSite(): void {
  vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'hub');
  vi.stubEnv('SITE_ID', '');
  vi.stubEnv('NEXT_PUBLIC_UX_V1', '1');
  vi.stubEnv('NEXT_PUBLIC_UX_V12', '1');
}

async function metaOf(mod: { metadata?: Metadata; generateMetadata?: (...a: never[]) => Promise<Metadata> | Metadata }, ...args: unknown[]): Promise<Metadata> {
  if (mod.generateMetadata) return await (mod.generateMetadata as (...a: unknown[]) => Promise<Metadata>)(...args);
  expect(mod.metadata, 'the module exports metadata').toBeTruthy();
  return mod.metadata as Metadata;
}

const P = (o: Record<string, string>): Promise<Record<string, string>> => Promise.resolve(o);
const SP = Promise.resolve({} as Record<string, string | string[] | undefined>);

describe('og:image of the anime families', () => {
  beforeEach(() => {
    vi.resetModules();
    anime();
    mockReads();
  });
  afterEach(() => {
    vi.doUnmock('@/lib/anime/series');
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  const cases: [string, () => Promise<Metadata>][] = [
    ['home-anime', async () => metaOf(await import('@/app/sites/[site]/home-anime'))],
    ['series', async () => metaOf(await import('@/app/sites/[site]/(anime)/series/page'))],
    ['trivia', async () => metaOf(await import('@/app/sites/[site]/(anime)/trivia/page'))],
    ['quizzes', async () => metaOf(await import('@/app/sites/[site]/(anime)/quizzes/page'), { searchParams: SP })],
    ['quiz q/[slug]', async () => metaOf(await import('@/app/sites/[site]/(anime)/q/[slug]/page'), { params: P({ slug: 'q-one' }) })],
    ['series hub [slug] (quiz)', async () => metaOf(await import('@/app/sites/[site]/(anime)/[slug]/page'), { params: P({ slug: 'mingi-saga-quiz' }) })],
    ['which-character', async () => metaOf(await import('@/app/sites/[site]/(anime)/which-character/[group]/page'), { params: P({ group: 'mingi-saga' }) })],
    ['name-all', async () => metaOf(await import('@/app/sites/[site]/(anime)/name-all/[group]/page'), { params: P({ group: 'mingi-saga' }), searchParams: SP })],
  ];

  it.each(cases)('%s: 1200 x 630 and an allowed URL', async (_name, load) => {
    expectShareImage(await load());
  });
});

describe('og:image of the hub families', () => {
  beforeEach(() => {
    vi.resetModules();
    hubSite();
    mockReads();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  const cases: [string, () => Promise<Metadata>][] = [
    ['home-hub', async () => metaOf(await import('@/app/sites/[site]/home-hub'))],
    ['otakudle', async () => metaOf(await import('@/app/sites/[site]/(hub)/otakudle/page'))],
    ['otakudle one-piece', async () => metaOf(await import('@/app/sites/[site]/(hub)/otakudle/one-piece/page'))],
    ['otakudle dragon-ball', async () => metaOf(await import('@/app/sites/[site]/(hub)/otakudle/dragon-ball/page'))],
    ['kpopdle', async () => metaOf(await import('@/app/sites/[site]/(hub)/kpopdle/page'))],
    ['burrow (daily)', async () => metaOf(await import('@/app/sites/[site]/(hub)/burrow/page'))],
    ['kpopcards layout', async () => metaOf(await import('@/app/sites/[site]/(hub)/kpopcards/layout'))],
  ];

  it.each(cases)('%s: 1200 x 630 and an allowed URL', async (_name, load) => {
    expectShareImage(await load());
  });

  it('the daily games use their own image, not the first game card', async () => {
    const { path } = firstOgImage(await metaOf(await import('@/app/sites/[site]/(hub)/burrow/page')));
    expect(path).toBe('/brand/hub/og-daily.png');
  });

  it('KpopCards uses its own image, in openGraph and in twitter', async () => {
    const meta = await metaOf(await import('@/app/sites/[site]/(hub)/kpopcards/layout'));
    expect(firstOgImage(meta).path).toBe('/brand/hub/og-kpopcards.png');
    const tw = meta.twitter?.images;
    expect(String(Array.isArray(tw) ? (typeof tw[0] === 'object' ? (tw[0] as { url: unknown }).url : tw[0]) : tw)).toContain('/brand/hub/og-kpopcards.png');
  });

  // cardsMetadata() of the three indexable pages replaces the layout's openGraph and twitter, so the pages themselves are read
  const cardsPages: [string, () => Promise<Parameters<typeof metaOf>[0]>][] = [
    ['landing', () => import('@/app/sites/[site]/(hub)/kpopcards/page')],
    ['odds', () => import('@/app/sites/[site]/(hub)/kpopcards/odds/page')],
    ['help', () => import('@/app/sites/[site]/(hub)/kpopcards/help/page')],
  ];
  it.each(cardsPages)('KpopCards %s: its own image in openGraph and twitter, not the hub default', async (_name, load) => {
    const meta = await metaOf(await load());
    expect(firstOgImage(meta).path).toBe('/brand/hub/og-kpopcards.png');
    const tw = meta.twitter?.images;
    expect(String(Array.isArray(tw) ? (typeof tw[0] === 'object' ? (tw[0] as { url: unknown }).url : tw[0]) : tw)).toContain('/brand/hub/og-kpopcards.png');
  });

  it('the hub home sets the twitter image too', async () => {
    const meta = await metaOf(await import('@/app/sites/[site]/home-hub'));
    expect(meta.twitter?.images, 'twitter.images').toBeTruthy();
  });
});

describe('the allowlist itself', () => {
  it.each(['/brand/hub/og-default.png', '/brand/anime/og-default.png', '/api/og/dle?game=otakudle&locale=en', '/api/og/group/one-piece', '/api/og/who-said-it'])('accepts %s', (u) => {
    expect(ALLOW.some((re) => re.test(u))).toBe(true);
  });
  it.each(['https://unverified.test/x.webp', '/og-default.png', '/brand/kpop/og-default.png', '/api/og/passport/x/y', 'https://evil.example/api/og/group/x'])('refuses %s', (u) => {
    expect(ALLOW.some((re) => re.test(ownPath(u)))).toBe(false);
  });
});
