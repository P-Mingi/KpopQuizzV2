import { createElement as h } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { animeHomeAnswer, kpopHomeAnswer } from './home-answer';

// SEO-2B, A4-15 and A6-07 (kpopquiz.org), B4-04 (OtakuQuiz): the answer block of the home is 40 to 60 words, names the site, gives the
// published quizzes through atLeast (the value of the head) and the rail's directory count with their month, says nothing typed, no dash.

const words = (s: string): number => s.split(/\s+/).filter(Boolean).length;
const DASHES = /[\u2013\u2014\u2026]/;

const rail = vi.hoisted(() => ({ value: { groups: [] as Array<{ name: string; quizzes: number }>, visibleGroups: 101 } as { groups: Array<{ name: string; quizzes: number }>; visibleGroups: number } | null }));
vi.mock('@/lib/ux-v1/p1/home-data', () => ({ getHomeGroups: async () => { if (!rail.value) throw new Error('read failed'); return rail.value; } }));
vi.mock('@/lib/stats/site-stats', async (orig) => ({
  ...(await orig<object>()),
  getPublicStatsOrNull: async () => ({ quizzes: 627, groupsWithQuizzes: 66, groupsListed: 101, songs: 0, songGroups: 0, plays: 0, asOf: '2026-12-04T10:00:00Z' }),
}));

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

describe('the kpopquiz.org home answer (A4-15, A6-07)', () => {
  it('names the site, the published quizzes through atLeast and the directory of groups, with the month, in 40 to 60 words', () => {
    const t = kpopHomeAnswer({ brand: 'KpopQuiz', quizzes: 627, topics: 101, asOf: '2026-12-04T10:00:00Z' });
    expect(t).toBe('KpopQuiz is a free K-pop quiz site where fans play quizzes about their groups, from BTS and SEVENTEEN to ILLIT and CORTIS, and write their own. '
      + 'As of December 2026 it has 620+ quizzes and a directory of 101 groups, plus a daily quiz, a daily blind test and a weekly fandom leaderboard. '
      + 'No account is needed to play.');
    expect(words(t)).toBeGreaterThanOrEqual(40);
    expect(words(t)).toBeLessThanOrEqual(60);
    expect(t).not.toMatch(DASHES);
  });

  it('without the stats: no number and no month, still 40 words or more', () => {
    const t = kpopHomeAnswer({ brand: 'KpopQuiz', quizzes: null, topics: null, asOf: null });
    expect(t).not.toMatch(/\d{3}|As of/);
    expect(t).toContain('It has hundreds of quizzes, plus a daily quiz');
    expect(words(t)).toBeGreaterThanOrEqual(40);
  });
});

describe('the OtakuQuiz home answer (B4-04)', () => {
  it('names two series that have a hub, the spoiler shield and the quiz of the day, in 40 to 60 words', () => {
    const t = animeHomeAnswer({ brand: 'OtakuQuiz', quizzes: 288, topics: 50, asOf: '2026-12-04T10:00:00Z', series: ['One Piece', 'Frieren'] });
    expect(t.startsWith('OtakuQuiz is a free anime quiz site where fans play quizzes about their series, from One Piece to Frieren, and write their own.')).toBe(true);
    expect(t).toContain('As of December 2026 it has 280+ quizzes and a directory of 50 series, a quiz of the day and a spoiler shield for what you have not watched or read.');
    expect(t).not.toMatch(/K-?pop/i);
    expect(words(t)).toBeGreaterThanOrEqual(40);
    expect(words(t)).toBeLessThanOrEqual(60);
  });

  it('long series names drop the closing sentence first, and the block stays within 60 words', () => {
    const t = animeHomeAnswer({ brand: 'OtakuQuiz', quizzes: 288, topics: 50, asOf: '2026-12-04T10:00:00Z', series: ['Demon Slayer: Kimetsu no Yaiba', 'Frieren: Beyond Journey\'s End'] });
    expect(words(t)).toBeLessThanOrEqual(60);
    expect(t).toContain('from Demon Slayer');
  });

  it('names no series when fewer than two have a hub', () => {
    expect(animeHomeAnswer({ brand: 'OtakuQuiz', quizzes: 288, topics: 50, asOf: null, series: ['One Piece'] })).not.toMatch(/from One Piece/);
  });
});

describe('the rendered block', () => {
  it('kpop: a question heading and the paragraph, with the rail count', async () => {
    rail.value = { groups: [], visibleGroups: 101 };
    const { HomeAnswer } = await import('@/components/home/ux-v1/home-answer');
    const html = renderToString(await HomeAnswer());
    expect(html).toContain('<h2 id="p1-answer-h" class="ux-h2">What is KpopQuiz?</h2>');
    expect(html).toContain('620+ quizzes and a directory of 101 groups');
  });

  it('anime: the first two series of the rail with an indexable hub; a failed rail read drops the directory count', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'anime');
    rail.value = { groups: [{ name: 'One Piece', quizzes: 12 }, { name: 'Tiny', quizzes: 1 }, { name: 'Frieren', quizzes: 5 }], visibleGroups: 50 };
    const { HomeAnswer } = await import('@/components/home/ux-v1/home-answer');
    const html = renderToString(await HomeAnswer());
    expect(html).toContain('What is OtakuQuiz?');
    expect(html).toContain('from One Piece to Frieren');
    rail.value = null;
    const failed = renderToString(await HomeAnswer());
    expect(failed).not.toContain('directory of');
    expect(h).toBeTypeOf('function');
  });
});
