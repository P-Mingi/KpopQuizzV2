// ADSENSE-2 A1 and A3: the quiz page, the sitemap and the lists agree on a released and a pending quiz; a member's quiz is
// never concerned; a failed read changes nothing.

import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { recordingDb } from '@/lib/site/test-recorder';

import type { RecordedQuery } from '@/lib/site/test-recorder';
import type { RecordingDb } from '@/lib/site/test-recorder';

const state = vi.hoisted(() => ({ db: null as unknown, pending: [] as Array<{ quiz_id: string; slug: string; group_id: number }>, down: false }));
vi.mock('./source', () => ({ pendingRows: async () => { if (state.down) throw new Error('no table'); return state.pending; } }));
vi.mock('next/cache', () => ({ unstable_cache: <T extends (...a: never[]) => unknown>(fn: T) => fn }));
vi.mock('@/lib/supabase/server', () => ({ createPublicReadClient: () => state.db, createServiceRoleClient: () => state.db }));
vi.mock('@/lib/editorial/accounts', () => ({ isTeamQuizCreator: async () => false }));

/** death-note (a kept series): one released Team quiz and one pending. black-clover (not kept): three member quizzes. */
const QUIZZES = [
  ['q1', 'kept-quiz', 1], ['p1', 'pending-quiz', 1], ['m1', 'member-1', 2], ['m2', 'member-2', 2], ['m3', 'member-3', 2],
].map(([id, slug, group], i) => ({
  id: id as string, slug: slug as string, group_id: group as number, title: slug as string, status: 'published', quiz_type: 'multiple_choice',
  difficulty: 'easy', play_count: 0, like_count: 0, question_count: 10, created_at: `2026-10-0${i + 1}T00:00:00Z`,
  groups: { name: 'S', slug: 's' }, profiles: { username: 'u' }, questions: Array.from({ length: 10 }, () => ({})),
}));

/** Five sourced facts of black-clover: its trivia page clears the floor. */
const FACTS = Array.from({ length: 12 }, (_, i) => ({ group_id: 2, fact: `Black Clover fact number ${i + 1} about the story and its studio ${'x'.repeat(i)}`, updated_at: '2026-10-01T00:00:00Z' }));

function db(): RecordingDb {
  return recordingDb({
    series: [{ group_id: 1 }, { group_id: 2 }],
    groups: [{ id: 1, slug: 'death-note', name: 'Death Note' }, { id: 2, slug: 'black-clover', name: 'Black Clover' }],
    quizzes: (_: RecordedQuery) => QUIZZES,
    trivia: (_: RecordedQuery) => FACTS,
  });
}

async function onAnime(pending: boolean, down = false, rows?: Array<{ quiz_id: string; slug: string; group_id: number }>): Promise<{ sitemap: string[]; listed: string[]; directory: Array<[string, number, number]> }> {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'anime');
  state.down = down;
  state.pending = rows ?? (pending ? [{ quiz_id: 'p1', slug: 'pending-quiz', group_id: 1 }] : []);
  state.db = db();
  const { sitemapEntriesFor } = await import('@/lib/site/root-files');
  const { REGISTRY } = await import('@/lib/site/registry');
  const { getNewQuizzes } = await import('@/lib/db/queries/quizzes');
  const sitemap = (await sitemapEntriesFor(REGISTRY.anime, state.db as never)).map((e) => e.path);
  const { loadSeriesDirectory } = await import('@/lib/anime/directory');
  const directory = (await loadSeriesDirectory(state.db as never)).map((r): [string, number, number] => [r.group.slug, r.quizzes, r.published]);
  return { sitemap, listed: (await getNewQuizzes(0, 10)).map((q) => q.slug), directory };
}

afterEach(() => { vi.unstubAllEnvs(); vi.doUnmock('@/lib/db/queries/quizzes'); vi.restoreAllMocks(); state.down = false; });

describe('a released, a pending and a member quiz', () => {
  it('the sitemap and the lists leave the pending one out; the hubs follow the kept list', async () => {
    const { sitemap, listed } = await onAnime(true);
    expect(listed).toEqual(['kept-quiz', 'member-1', 'member-2', 'member-3']);
    expect(sitemap).toContain('/q/kept-quiz');
    expect(sitemap).toContain('/q/member-1');
    expect(sitemap).not.toContain('/q/pending-quiz');
    // The cut is on: death-note (a kept series, one released) is listed, black-clover (not kept, no guide) is not.
    expect(sitemap).toContain('/death-note-quiz');
    expect(sitemap).not.toContain('/black-clover-quiz');
  });

  it('a series with every quiz pending leaves the sitemap with its trivia page and /trivia; its row stays', async () => {
    const all = ['1', '2', '3'].map((n) => ({ quiz_id: `m${n}`, slug: `member-${n}`, group_id: 2 }));
    const { sitemap, directory } = await onAnime(true, false, all);
    expect(directory).toContainEqual(['black-clover', 0, 3]);
    expect(sitemap).not.toContain('/black-clover-trivia');
    expect(sitemap).not.toContain('/trivia');
    expect(sitemap).not.toContain('/black-clover-quiz');
    expect(sitemap).not.toContain('/q/member-1');
  });

  it('nothing pending, or a failed read: the rules of today', async () => {
    for (const [pending, down] of [[false, false], [true, true]] as const) {
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const { sitemap, listed } = await onAnime(pending, down);
      expect(listed).toHaveLength(5);
      expect(sitemap).toContain('/q/pending-quiz');
      expect(sitemap).toContain('/black-clover-quiz');
      expect(sitemap).not.toContain('/death-note-quiz');
    }
  });

  describe.each([false, true])('with CUT_SERIES_HUBS %s', (cut) => {
    const allPending = ['1', '2', '3'].map((n) => ({ quiz_id: `m${n}`, slug: `member-${n}`, group_id: 2 }));

    async function hubs(pending: typeof allPending, clicked: string[] = []): Promise<Record<string, [boolean, boolean]>> {
      vi.doMock('./pages', async (orig) => {
        const real = await orig<typeof import('./pages')>();
        // The default list of keptHub is read inside its module, so the entries are given to it here.
        return { ...real, CUT_SERIES_HUBS: cut, keptHub: (slug: string, released: number) => real.keptHub(slug, released, [], new Set(clicked)) };
      });
      const { sitemap } = await onAnime(true, false, pending);
      const { loadSeriesHub } = await import('@/lib/anime/series');
      const { seriesHubMetadata } = await import('@/lib/anime/series-model');
      const out: Record<string, [boolean, boolean]> = {};
      for (const slug of ['death-note', 'black-clover']) {
        const id = slug === 'death-note' ? 1 : 2;
        const fake = recordingDb({
          series: { group_id: id, published: true, type: 'manga', title_en: slug }, groups: { id, slug, name: slug },
          quizzes: (_: RecordedQuery) => QUIZZES.filter((q) => q.group_id === id),
        });
        const hub = await loadSeriesHub(fake, slug);
        expect(hub, slug).not.toBeNull();
        const robots = seriesHubMetadata(hub!, 'https://bunnyverse.org/anime', 'OtakuQuiz').robots;
        out[slug] = [robots === undefined, sitemap.includes(`/${slug}-quiz`)];
      }
      return out;
    }

    afterEach(() => { vi.doUnmock('./pages'); });

    it('the page and the sitemap agree on a hub with nothing released', async () => {
      const out = await hubs(allPending);
      expect(out['black-clover']).toEqual(cut ? [false, false] : [true, true]);
    });

    it('a kept series with a released quiz follows the switch too, page and sitemap alike', async () => {
      const out = await hubs([{ quiz_id: 'p1', slug: 'pending-quiz', group_id: 1 }]);
      // death-note has 2 published quizzes: under the floor of today, indexed only by the kept list of the cut.
      expect(out['death-note']).toEqual(cut ? [true, true] : [false, false]);
    });

    it('a hub with clicks stays', async () => {
      const out = await hubs(allPending, ['https://bunnyverse.org/anime/black-clover-quiz']);
      expect(out['black-clover']).toEqual([true, true]);
    });
  });

  it.each([[true, { index: false, follow: true }, false], [false, undefined, true]] as const)('/trivia with the trivia cut %s: its robots and the sitemap agree', async (cut, robots, listed) => {
    vi.doMock('@/lib/anime/release/pages', async (orig) => {
      const real = await orig<typeof import('./pages')>();
      return { ...real, keptTrivia: (slug: string) => real.keptTrivia(slug, cut), keptTriviaIndex: () => real.keptTriviaIndex(cut) };
    });
    const { sitemap } = await onAnime(false);
    const { metadata } = await import('@/app/sites/[site]/(anime)/trivia/page');
    vi.doUnmock('@/lib/anime/release/pages');
    expect(metadata.robots).toEqual(robots);
    expect(sitemap.includes('/trivia')).toBe(listed);
    expect(sitemap.includes('/black-clover-trivia')).toBe(listed);
  });

  it('the daily quiz is served as the quiz of the day while pending, and stays out of the lists', async () => {
    const { listed } = await onAnime(true);
    expect(listed).not.toContain('pending-quiz');
    state.db = recordingDb({ quizzes: (_: RecordedQuery) => QUIZZES.find((q) => q.slug === 'pending-quiz')! });
    const { getQuizOfTheDay } = await import('@/lib/db/queries/quizzes');
    expect((await getQuizOfTheDay('anime'))?.slug).toBe('pending-quiz');
  });

  it('a series with nothing released is not linked from the others, nor listed on /series', async () => {
    await onAnime(true, false, ['1', '2', '3'].map((n) => ({ quiz_id: `m${n}`, slug: `member-${n}`, group_id: 2 })));
    const { loadRelatedSeries } = await import('@/lib/anime/series');
    const fake = recordingDb({ series: [{ group_id: 1 }, { group_id: 2 }, { group_id: 3 }], groups: [{ id: 2, slug: 'black-clover', name: 'Black Clover', quiz_count: 3 }, { id: 3, slug: 'naruto', name: 'Naruto', quiz_count: 2 }] });
    expect((await loadRelatedSeries(fake, 1)).map((s) => [s.slug, s.quizzes])).toEqual([['naruto', 2]]);
    const row = (id: number, slug: string, quizzes: number) => ({ group: { id, slug, name: slug, total_plays: 0 }, quizzes, published: 3 });
    vi.doMock('@/lib/anime/directory', () => ({ getSeriesDirectory: async () => [row(1, 'death-note', 1), row(2, 'black-clover', 0)] }));
    const { default: SeriesPage } = await import('@/app/sites/[site]/(anime)/series/page');
    const html = renderToString(await SeriesPage());
    vi.doUnmock('@/lib/anime/directory');
    expect(html).toContain('/death-note-quiz');
    expect(html).not.toContain('/black-clover-quiz');
  });

  it.each([['pending-quiz', { index: false, follow: true }], ['kept-quiz', undefined], ['member-1', undefined]])('the page of %s', async (slug, robots) => {
    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'anime');
    vi.stubEnv('NET_INDEXING', '1');
    state.pending = [{ quiz_id: 'p1', slug: 'pending-quiz', group_id: 1 }];
    const row = QUIZZES.find((q) => q.slug === slug)!;
    vi.doMock('@/lib/db/queries/quizzes', () => ({ getQuizBySlug: async () => ({ ...row, group_name: 'S', group_slug: 's', creator_username: 'u' }) }));
    const { generateMetadata } = await import('@/app/sites/[site]/(anime)/q/[slug]/page');
    const meta = await generateMetadata({ params: Promise.resolve({ slug }) });
    expect(meta.robots).toEqual(robots);
  });

  it('the hubs under the other rules of A3', async () => {
    const { keptHub, keptTrivia } = await import('./pages');
    expect(keptHub('black-clover', 3, ['black-clover'])).toBe(true);
    expect(keptHub('black-clover', 2, ['black-clover'])).toBe(false);
    expect(keptHub('black-clover', 9)).toBe(false);
    expect(keptHub('black-clover', 0, [], new Set(['/black-clover-quiz']))).toBe(true);
    // Owner, 2026-12-25: both cuts are on.
    expect(keptTrivia('naruto')).toBe(false);
    expect(keptTrivia('naruto', false)).toBe(true);
    expect(keptTrivia('naruto', true, new Set())).toBe(false);
    expect(keptTrivia('naruto', true, new Set(['/naruto-trivia']))).toBe(true);
    const { keptTriviaIndex } = await import('./pages');
    expect(keptTriviaIndex()).toBe(false);
    expect(keptTriviaIndex(true, new Set(['https://bunnyverse.org/anime/naruto-trivia']))).toBe(true);
    expect(keptTriviaIndex(false)).toBe(true);
  });
});
