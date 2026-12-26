// ADSENSE-2 A4 and A5: the real quiz page of a Team quiz on OtakuQuiz: signed by its desk, no profile link, no Follow, and no
// count of quizzes or plays.

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { P4QuizPageProps } from '@/components/quiz/ux-v1/quiz-page';

vi.mock('@/components/quiz/ux-v1/islands', () => {
  const none = (): null => null;
  return {
    P4Run: ({ children }: { children: React.ReactNode }) => children,
    P4StartActions: none, P4StickyStart: none, P4HofMine: none, P4Follow: () => 'FOLLOW', P4ReportButton: none,
  };
});
vi.mock('@/components/quiz/quiz-owner-actions', () => ({ QuizOwnerActions: (): null => null }));

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

async function render(team = true, username = 'oq_creator_14'): Promise<string> {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'anime');
  vi.stubEnv('NEXT_PUBLIC_UX_V1', '1');
  vi.stubEnv('NEXT_PUBLIC_UX_V12', '1');
  const { P4QuizPage } = await import('@/components/quiz/ux-v1/quiz-page');
  const props = {
    run: { timerOn: false, timerSeconds: 0 },
    quiz: {
      id: 'q1', slug: 'bts-quiz-x', title: 'BTS quiz', quizType: 'multiple_choice', difficulty: 'easy', questionCount: 8, playCount: 3,
      groupName: 'BTS', groupSlug: 'frieren', creatorId: 'c1', creatorUsername: username, creatorXp: 14363, creatorAvatarUrl: null, cover: null,
    },
    crumbs: [{ label: 'Home', href: '/' }, { label: 'BTS quiz' }],
    breadcrumbJsonLd: {}, quizJsonLd: {}, intro: 'Intro.', creatorNote: null, introAvg: null, perQuestionScore: true,
    extra: { fastestTimeSeconds: null, perfectScoreCount: 0 }, passRate: null, counts: { likes: 0, reactions: 0, comments: 0 },
    inThisQuiz: null, prompts: [], review: [], dyk: null, triviaAvailable: false, fandomName: 'ARMY', hof: [], related: [],
    groupQuizCount: null, articleLinks: [],
    creator: { username, avatarUrl: 'https://example.com/a.png', xp: 14363, quizzes: 0, playsReceived: 0, team },
  } as unknown as P4QuizPageProps;
  return renderToStaticMarkup(createElement(P4QuizPage, props));
}

describe('a Team quiz page of OtakuQuiz', () => {
  it('is signed by its desk, with nobody to follow and no counts', async () => {
    const html = await render();
    expect(html).toContain('by OtakuQuiz Team, Fantasy and webtoon desk');
    expect(html).not.toContain('oq_creator_14');
    expect(html).not.toContain('FOLLOW');
    expect(html).not.toContain('0 plays');
    expect(html).not.toContain('0 quizzes');
    expect(html).not.toContain('3 plays');
  });
});

describe('a member under a look-alike name', () => {
  it('gets no Team byline', async () => {
    const html = await render(false, 'oq_creator_99');
    expect(html).not.toContain('OtakuQuiz Team');
    expect(html).toContain('oq_creator_99');
  });
});
