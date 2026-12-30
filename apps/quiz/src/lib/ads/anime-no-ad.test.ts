// ADSENSE-2: no anime page loads an ad script or the AdSense tag. The pages are rendered with every ad variable switched on, so
// a page that started to carry one would show here. The written rule for the day ads come is next to sideServerOn.

import { createElement } from 'react';
import { PassThrough } from 'node:stream';
import { renderToPipeableStream } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { recordingDb } from '@/lib/site/test-recorder';

import type { RecordedQuery } from '@/lib/site/test-recorder';

vi.setConfig({ testTimeout: 60_000 });

const state = vi.hoisted(() => ({ db: null as unknown, pending: [] as Array<{ quiz_id: string; slug: string; group_id: number }> }));
vi.mock('next/cache', () => ({ unstable_cache: <T extends (...a: never[]) => unknown>(fn: T) => fn, revalidatePath: () => undefined }));
vi.mock('@/lib/supabase/server', () => ({ createPublicReadClient: () => state.db, createServiceRoleClient: () => state.db, createClient: async () => state.db, createServerSupabaseClient: async () => state.db }));
vi.mock('@/lib/anime/release/source', () => ({ pendingRows: async () => state.pending }));
vi.mock('next/image', () => ({ default: (p: Record<string, unknown>) => createElement('img', { src: p.src as string, alt: p.alt as string }) }));
vi.mock('next/font/google', () => {
  const face = (): { className: string; variable: string; style: { fontFamily: string } } => ({ className: 'f', variable: 'v', style: { fontFamily: 'x' } });
  return { Archivo: face, Big_Shoulders: face, DM_Mono: face, DM_Sans: face, Martian_Mono: face, Unbounded: face };
});
vi.mock('next/navigation', async (orig) => ({
  ...(await orig<object>()),
  useRouter: () => ({ push: () => undefined, replace: () => undefined, prefetch: () => undefined, refresh: () => undefined, back: () => undefined }),
  usePathname: () => '/', useSearchParams: () => new URLSearchParams(), useParams: () => ({}),
}));

const NO_AD = /pagead2|googlesyndication|adsbygoogle|google-adsense-account|ca-pub-/i;
const CLIENT = 'ca-pub-1234567890123456';

const QUESTIONS = Array.from({ length: 10 }, (_, i) => ({ question: `Question ${i + 1}?`, options: ['a', 'b', 'c', 'd'], correct: 0 }));
const QUIZ = {
  id: 'q1', slug: 'a-quiz', title: 'A quiz', description: '', status: 'published', quiz_type: 'multiple_choice', difficulty: 'easy', play_count: 3, like_count: 0, question_count: 10,
  questions: QUESTIONS, settings: {}, language: 'en', created_at: '2026-10-01T00:00:00Z', updated_at: '2026-10-01T00:00:00Z', creator_id: 'u1', group_id: 1,
  groups: { id: 1, name: 'Death Note', slug: 'death-note', fandom_name: '' }, profiles: { username: 'someone' },
};
const GROUP = { id: 1, slug: 'death-note', name: 'Death Note', quiz_count: 1, total_plays: 3, fandom_name: '', seo_intro: null };
const FACTS = Array.from({ length: 12 }, (_, i) => ({ group_id: 1, fact: `Death Note fact number ${i + 1} about the manga ${'x'.repeat(i)}`, category: 'fun', source: 'Wikipedia', source_url: null, updated_at: '2026-10-01T00:00:00Z' }));

beforeEach(() => {
  vi.resetModules();
  for (const [k, v] of Object.entries({
    NEXT_PUBLIC_SITE_ID: 'anime', NEXT_PUBLIC_UX_V1: '1', NET_INDEXING: '1', NEXT_PUBLIC_ADSENSE_PUB_ID: CLIENT, NET_ADS: '1', NEXT_PUBLIC_NET_ADS: '1',
    NET_QUIZ_SIDE_AD: '1', NEXT_PUBLIC_NET_QUIZ_SIDE_AD: '1', NEXT_PUBLIC_QUIZ_SIDE_AD_SLOT: '1234567890',
  })) vi.stubEnv(k, v);
  state.pending = [];
  state.db = recordingDb({
    series: (_: RecordedQuery) => [{ group_id: 1, published: true, type: 'manga', title_en: 'Death Note', aliases: [], sources: [] }],
    groups: [GROUP], quizzes: (_: RecordedQuery) => [QUIZ], trivia: (_: RecordedQuery) => FACTS,
  });
});
afterEach(() => { vi.unstubAllEnvs(); vi.doUnmock('@/lib/anime/series'); vi.doUnmock('@/lib/db/queries/quizzes'); });

function render(el: React.ReactElement): Promise<string> {
  return new Promise((resolve, reject) => {
    const out = new PassThrough();
    let text = '';
    out.on('data', (c: Buffer) => { text += c.toString('utf8'); });
    out.on('end', () => resolve(text));
    const stream = renderToPipeableStream(el, { onAllReady: () => stream.pipe(out), onError: reject, onShellError: reject });
  });
}

function mockHub(slug: string): void {
  vi.doMock('@/lib/anime/series', async (orig) => {
    const { hubFromFixture } = await import('@/lib/anime/test-support');
    const base = hubFromFixture('death-note', { trivia: 10 });
    const hub = { ...base, group: { ...base.group, slug }, quizzes: base.quizzes };
    return { ...(await orig<object>()), getSeriesHub: async () => hub, getRelatedSeries: async () => [] };
  });
}

const clean = (html: string): void => { expect(html.length).toBeGreaterThan(500); expect(html).not.toMatch(NO_AD); };

describe('no ad script and no AdSense tag on any anime page', () => {
  it('the home', async () => {
    const { default: Home, generateMetadata } = await import('@/app/sites/[site]/home-anime');
    clean(await render(createElement(Home)));
    expect(JSON.stringify(await generateMetadata())).not.toMatch(NO_AD);
  });

  it.each(['released', 'pending'])('a %s quiz page', async (kind) => {
    state.pending = kind === 'pending' ? [{ quiz_id: 'q1', slug: 'a-quiz', group_id: 1 }] : [];
    vi.doMock('@/lib/db/queries/quizzes', async (orig) => ({
      ...(await orig<object>()),
      getQuizBySlug: async () => ({ ...QUIZ, group_name: 'Death Note', group_slug: 'death-note', creator_username: 'someone' }),
    }));
    const { default: QuizPage, generateMetadata } = await import('@/app/sites/[site]/(anime)/q/[slug]/page');
    const params = Promise.resolve({ slug: 'a-quiz' });
    const meta = await generateMetadata({ params });
    expect(meta.robots === undefined).toBe(kind === 'released');
    expect(JSON.stringify(meta)).not.toMatch(NO_AD);
    clean(await render(await QuizPage({ params })));
  });

  it.each(['death-note', 'black-clover'])('the series hub of %s (kept, then cut)', async (slug) => {
    mockHub(slug);
    const { default: Page, generateMetadata } = await import('@/app/sites/[site]/(anime)/[slug]/page');
    const params = Promise.resolve({ slug: `${slug}-quiz` });
    expect(JSON.stringify(await generateMetadata({ params }))).not.toMatch(NO_AD);
    clean(await render(await Page({ params })));
  });

  it('the trivia page of a series', async () => {
    mockHub('death-note');
    const { default: Page, generateMetadata } = await import('@/app/sites/[site]/(anime)/[slug]/page');
    const params = Promise.resolve({ slug: 'death-note-trivia' });
    expect(JSON.stringify(await generateMetadata({ params }))).not.toMatch(NO_AD);
    clean(await render(await Page({ params })));
  });

  it('the faq and the trivia list', async () => {
    for (const path of ['faq', 'trivia']) {
      const mod = path === 'faq' ? await import('@/app/sites/[site]/(anime)/faq/page') : await import('@/app/sites/[site]/(anime)/trivia/page');
      clean(await render(createElement(mod.default as () => React.ReactElement)));
      expect(JSON.stringify(mod.metadata)).not.toMatch(NO_AD);
    }
  });

  it('the site layout and the root metadata carry no AdSense tag either', async () => {
    const layout = await import('@/app/sites/[site]/layout');
    expect(JSON.stringify(layout.metadata)).not.toMatch(NO_AD);
    const { siteRootMetadata } = await import('@/lib/site/metadata');
    const { REGISTRY } = await import('@/lib/site/registry');
    expect(JSON.stringify(siteRootMetadata({}, REGISTRY.anime))).not.toMatch(NO_AD);
    // The same call for kpopquiz.org does carry it: the check above can see one.
    expect(JSON.stringify(siteRootMetadata({}, REGISTRY.kpop))).toMatch(NO_AD);
  });

  it('the side ad of kpopquiz.org stays shut on the anime site, its flags on', async () => {
    const { sideServerOn, sideAdConfig, sideAdPublicEnv, clientMayAsk } = await import('./quiz-side-ad');
    expect(sideServerOn({ NET_QUIZ_SIDE_AD: '1', NEXT_PUBLIC_NET_QUIZ_SIDE_AD: '1' }, 'anime')).toBe(false);
    const cfg = sideAdConfig(sideAdPublicEnv());
    expect(cfg.active).toBe(true);
    expect(clientMayAsk(cfg, { site: 'anime', mode: 'classic', robot: false })).toBe(false);
  });
});
