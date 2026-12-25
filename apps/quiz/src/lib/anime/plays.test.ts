// ADSENSE-2 A5: no play count under 10 on OtakuQuiz; the other sites keep their numbers.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

async function on(site: string): Promise<void> {
  vi.stubEnv('NEXT_PUBLIC_SITE_ID', site);
  vi.resetModules();
}
afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

const meta = { title: 'Court test', difficulty: 'easy', questionCount: 10, groupName: 'Haikyu', creator: 'mina', creatorNote: null };

describe('play counts under 10', () => {
  it('are hidden on OtakuQuiz only', async () => {
    await on('anime');
    const anime = await import('./plays');
    expect([anime.showPlays(0), anime.showPlays(9), anime.showPlays(10), anime.newBelow(7)]).toEqual([false, false, true, 10]);
    await on('kpop');
    const kpop = await import('./plays');
    expect([kpop.showPlays(0), kpop.showPlays(9), kpop.newBelow(7)]).toEqual([true, true, 7]);
  });

  it.each(['anime', 'kpop'])('the text card and the description of a quiz with 3 plays (%s)', async (site) => {
    await on(site);
    const { TextCard } = await import('@/components/ux-v1/text-card');
    const { quizDescription } = await import('@/lib/seo/quiz-meta');
    const card = renderToStaticMarkup(createElement(TextCard, { href: '/q/x', title: 'X', quizType: 'multiple_choice', difficulty: 'easy', plays: 3 }));
    expect(card.includes('3 plays')).toBe(site === 'kpop');
    expect(quizDescription({ ...meta, plays: 0 }).includes('be one of the first')).toBe(site === 'kpop');
  });
});
