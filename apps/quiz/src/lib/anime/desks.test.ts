// ADSENSE-2 A4: the byline of the Team quizzes of the anime site, on the cards, in the JSON-LD and in the description.
import { afterEach, describe, expect, it, vi } from 'vitest';

async function load(site: string): Promise<typeof import('./desks')> {
  vi.stubEnv('NEXT_PUBLIC_SITE_ID', site);
  vi.resetModules();
  return import('./desks');
}
afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

describe('desk bylines', () => {
  it('signs a Team account by the desk of the series, with the mix desk as the fallback', async () => {
    const { deskByline } = await load('anime');
    expect(deskByline('oq_creator_14', 'frieren')).toBe('OtakuQuiz Team, Fantasy and webtoon desk');
    expect(deskByline('oq_creator_01', 'naruto')).toBe('OtakuQuiz Team, Shonen action desk');
    expect(deskByline('oq_creator_01', 'a-new-series')).toBe('OtakuQuiz Team, Anime mix desk');
    expect(deskByline('mina', 'naruto')).toBeNull();
    expect(deskByline('oq_creator_fan', 'naruto')).toBeNull();
    // The account of the daily quiz: the desk of the series too, the mix desk without one.
    expect(deskByline('otakuquiz_team', 'naruto')).toBe('OtakuQuiz Team, Shonen action desk');
    expect(deskByline('otakuquiz_team', 'anime-mix')).toBe('OtakuQuiz Team, Anime mix desk');
    expect(deskByline('otakuquiz_team', null)).toBe('OtakuQuiz Team, Anime mix desk');
    expect(deskByline('otakuquiz_team_fan', 'naruto')).toBeNull();
  });

  it('names OtakuQuiz on the hub build and says nothing on kpop', async () => {
    expect((await load('hub')).deskByline('oq_creator_01', 'naruto')).toBe('OtakuQuiz Team, Shonen action desk');
    expect((await load('kpop')).deskByline('oq_creator_01', 'naruto')).toBeNull();
    expect((await load('kpop')).deskByline('otakuquiz_team', 'naruto')).toBeNull();
  });

  it('is what the JSON-LD author and the description print', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'anime');
    vi.resetModules();
    const { quizAuthorJsonLd, quizDescription } = await import('@/lib/seo/quiz-meta');
    const by = 'OtakuQuiz Team, Sports desk';
    expect(quizAuthorJsonLd('oq_creator_02', true, by)).toMatchObject({ '@type': 'Organization', name: by });
    expect(quizDescription({ title: 'Court test', difficulty: 'easy', questionCount: 10, groupName: 'Haikyu', creator: 'oq_creator_02', creatorIsTeam: true, teamByline: by, plays: 3, creatorNote: null }))
      .toContain(`by ${by}.`);
  });
});
