// ADSENSE-2: the shared components this lot edits render on kpopquiz.org too, where their HTML must stay byte for byte what
// it was. kpop-markup.base.json is this test's own output on the base commit d68e3a34 (CAPTURE_MARKUP=1 writes it).
// renderToString, as the server does: renderToStaticMarkup drops the <!-- --> between text nodes and would not see a split one.

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import type { FunctionComponent } from 'react';

/** The state a client component only reaches in a browser (search results, an open hover panel), given to its first render. */
const seed = vi.hoisted(() => ({ states: null as null | unknown[] }));
vi.mock('react', async (orig) => {
  const react = await orig<typeof import('react')>();
  return { ...react, useState: (initial: unknown) => react.useState(seed.states?.length ? seed.states.shift() : initial) };
});
vi.mock('react-dom', async (orig) => ({ ...(await orig<typeof import('react-dom')>()), createPortal: (node: unknown) => node }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => undefined, refresh: () => undefined }), usePathname: () => '/' }));
vi.mock('@/components/quiz/ux-v1/islands', () => {
  const none = (): null => null;
  return {
    P4Run: ({ children }: { children: React.ReactNode }) => children,
    P4StartActions: none, P4StickyStart: none, P4HofMine: none, P4Follow: () => 'FOLLOW', P4ReportButton: none,
  };
});
vi.mock('@/components/quiz/quiz-owner-actions', () => ({ QuizOwnerActions: (): null => null }));
vi.mock('@/lib/db/queries/popular', () => ({
  getPopularQuizzes: async () => ({
    window: 'today', generatedAt: '2026-10-01T10:00:00Z', state: 'full', rowsScanned: 20, qualifyingCount: 2,
    rows: [{ card: card(3), windowPlays: 4 }, { card: card(12345), windowPlays: 900 }],
  }),
}));

const FIXTURE = path.join(__dirname, 'kpop-markup.base.json');
const capture = process.env.CAPTURE_MARKUP === '1';
const base: Record<string, string> = capture ? {} : (JSON.parse(readFileSync(FIXTURE, 'utf8')) as Record<string, string>);

/** A quiz row: one under ten plays and one far over, by a Team look-alike handle. */
function card(plays: number): Record<string, unknown> {
  return {
    id: `id${plays}`, slug: `quiz-${plays}`, title: `Quiz ${plays}`, quiz_type: 'multiple_choice', difficulty: 'easy', play_count: plays, like_count: 2,
    question_count: 10, total_score_sum: 200, total_completions: 40, created_at: '2026-09-01T00:00:00Z', creator_username: 'oq_creator_14', creator_xp: 500,
    creator_avatar_url: null, group_id: 1, group_name: 'Stray Kids', group_slug: 'stray-kids', display_color: '#eeedfe', text_color: '#3c3489',
    cover_image_url: null, first_question: 'Who?', language: 'en', creator_avatar_bg: '#eeedfe', creator_avatar_text: '#3c3489',
  };
}
const CARDS = [card(3), card(12345)];

function same(key: string, html: string): void {
  if (capture) { base[key] = html; return; }
  expect(html, key).toBe(base[key]);
}

const render = (component: unknown, props: unknown): string => renderToString(createElement(component as FunctionComponent<object>, props as object));

beforeAll(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-10-02T00:00:00Z')); vi.spyOn(Math, 'random').mockReturnValue(0.5); });
afterAll(() => { if (capture) writeFileSync(FIXTURE, `${JSON.stringify(base, null, 2)}\n`); vi.useRealTimers(); });
afterEach(() => { seed.states = null; vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe.each(['0', '1'])('the kpop markup of the shared components, UX_V1=%s', (ux) => {
  async function load<T>(file: () => Promise<T>): Promise<T> {
    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'kpop');
    vi.stubEnv('NEXT_PUBLIC_UX_V1', ux);
    vi.stubEnv('NEXT_PUBLIC_UX_V12', ux);
    return file();
  }

  it('fresh quizzes', async () => {
    const { FreshQuizzes } = await load(() => import('@/components/community/fresh-quizzes'));
    // Three quizzes of the last 30 days or the shelf is hidden.
    const html = render(FreshQuizzes, { quizzes: [...CARDS, card(10)], nowMs: Date.parse('2026-09-10T00:00:00Z') });
    expect(html).toContain('fq-meta');
    same(`fresh:${ux}`, html);
  });

  it('the quiz cards', async () => {
    const [{ QuizCard }, { QuizCard: ListCard }, { TrendingCard }, { UxQuizCard }, { TextCard }] = await load(() => Promise.all([
      import('@/components/quiz/quiz-card'), import('@/components/ui/quiz-card'), import('@/components/home/trending-card'),
      import('@/components/ux-v1/quiz-card'), import('@/components/ux-v1/text-card'),
    ]));
    for (const quiz of CARDS) {
      const n = `${ux}:${String(quiz['play_count'])}`;
      same(`card:${n}`, render(QuizCard, { quiz }));
      same(`list-card:${n}`, render(ListCard, { quiz }));
      same(`trending:${n}`, render(TrendingCard, { quiz }));
      same(`ux-card:${n}`, render(UxQuizCard, { quiz, rank: 1, groupTag: true }));
      const text = { href: '/q/x', title: 'T', quizType: 'multiple_choice', difficulty: 'easy', plays: quiz['play_count'], averagePct: 50 };
      same(`text-card:${n}`, render(TextCard, text) + render(TextCard, { ...text, note: 'Note' }));
    }
  });

  it('the search dropdown', async () => {
    const { SearchBar } = await load(() => import('@/components/home/search-bar'));
    seed.states = ['quiz', { quizzes: CARDS, groups: [], creators: [] }, true, false];
    const html = render(SearchBar, {});
    expect(html).toContain('Quiz 12345');
    same(`search:${ux}`, html);
  });

  it('the hover panel and the popular page', async () => {
    const [{ QuizCardHover }, { PopularPage }] = await load(() => Promise.all([import('@/components/quiz/quiz-card-hover'), import('@/components/quiz/popular-page')]));
    // The panel is a portal into the page body, mocked to render in place.
    vi.stubGlobal('document', { body: null });
    for (const playCount of [3, 12345]) {
      seed.states = [{ left: 1, top: 2 }];
      const html = render(QuizCardHover, { teaser: { firstQuestion: 'Who?', difficulty: 'easy', playCount, avgPct: 50, href: '/q/x' }, children: 'card' });
      expect(html).toContain('qch-panel');
      same(`hover:${ux}:${playCount}`, html);
    }
    same(`popular:${ux}`, renderToString(await PopularPage({ window: 'today' })));
  });

  it('the quiz page', async () => {
    const { P4QuizPage } = await load(() => import('@/components/quiz/ux-v1/quiz-page'));
    for (const [playCount, team] of [[3, false], [3, true], [12345, false], [12345, true]] as const) {
      same(`page:${ux}:${playCount}:${String(team)}`, render(P4QuizPage, {
        run: { timerOn: false, timerSeconds: 0 },
        quiz: {
          id: 'q1', slug: 'quiz-x', title: 'Quiz', quizType: 'multiple_choice', difficulty: 'easy', questionCount: 8, playCount,
          groupName: 'Stray Kids', groupSlug: 'stray-kids', creatorId: 'c1', creatorUsername: 'oq_creator_14', creatorXp: 14363, creatorAvatarUrl: null, cover: null,
        },
        crumbs: [{ label: 'Home', href: '/' }, { label: 'Quiz' }], breadcrumbJsonLd: {}, quizJsonLd: {}, intro: 'Intro.', creatorNote: null, introAvg: null,
        perQuestionScore: true, extra: { fastestTimeSeconds: null, perfectScoreCount: 0 }, passRate: null, counts: { likes: 0, reactions: 0, comments: 0 },
        inThisQuiz: null, prompts: [], review: [], dyk: null, triviaAvailable: false, fandomName: 'STAY', hof: [], related: [], groupQuizCount: null, articleLinks: [],
        creator: { username: 'oq_creator_14', avatarUrl: null, xp: 14363, quizzes: 2, playsReceived: playCount, team },
      }));
    }
  });

  it('the results', async () => {
    const { P4Results } = await load(() => import('@/components/quiz/ux-v1/results'));
    const noop = (): void => undefined;
    for (const plays of [3, 12345]) {
      const next = (slug: string): Record<string, unknown> => ({ slug, title: slug, quizType: 'multiple_choice', difficulty: 'easy', plays, photo: null });
      const html = render(P4Results, {
        quiz: {
          id: 'q1', slug: 'quiz-x', title: 'Quiz', quizType: 'multiple_choice', difficulty: 'easy', questionCount: 8, playCount: plays, likeCount: 1, groupName: 'Stray Kids',
          groupSlug: 'stray-kids', photo: null, groupPhoto: null, creatorUsername: 'oq_creator_14', averagePct: 50, timerOn: false, timerSeconds: 0, relaxedLive: false,
          commentCount: 0, keepPlaying: [next('one'), next('two'), next('three')], playlist: null,
        },
        result: { phase: 'result', quizType: 'multiple_choice', totalQuestions: 8, score: 6, answers: [], elapsedMs: 60000, timeSeconds: 60, mode: 'classic' },
        extras: { playId: null, xp: null, streak: null }, signedIn: false, claimed: false,
        onShare: noop, onPlayAgain: noop, onRank: noop, pendingComment: null,
      });
      expect(html).toContain('two');
      same(`results:${ux}:${plays}`, html);
    }
  });
});
