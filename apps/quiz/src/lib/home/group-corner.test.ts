// UX-2 D: what the group corner shows. The pure part only (buildCorner): the reads behind getGroupCorner are the hub's own, cached ones.
import { describe, expect, it } from 'vitest';

import { buildCorner, CORNER_BEST_MIN_PLAYS, CORNER_MIN_QUIZZES, playsShort } from './group-corner';

import type { QuizCardData } from '@/lib/db/types';
import type { WaysInput } from '@/lib/ux-v1/p3/growth';

const ways = (o: Partial<WaysInput> = {}): WaysInput => ({
  slug: 'illit', name: 'ILLIT', quizzes: 33, songs: 21, nameAll: null, whichMember: null, thisOrThat: { votes: 6871 }, live: true, ...o,
});
const quiz = (o: Partial<QuizCardData> = {}): QuizCardData => ({
  slug: 'top-quiz', title: 'Top quiz', quiz_type: 'classic', difficulty: 'easy', play_count: 5200, total_score_sum: 810, total_completions: 100, question_count: 10, cover_image_url: null, ...o,
} as QuizCardData);
const input = (o: { quizzes?: number; top?: QuizCardData | null; ways?: WaysInput } = {}) => ({
  group: { slug: 'illit', name: 'ILLIT', fandom: 'GLLIT', quizzes: o.quizzes ?? 33 }, songs: 21, top: o.top === undefined ? quiz() : o.top, ways: o.ways ?? ways(),
});

describe('buildCorner', () => {
  it('a group with fewer than three published quizzes has no corner', () => {
    expect(CORNER_MIN_QUIZZES).toBe(3);
    expect(buildCorner(input({ quizzes: 2 }), '/illit-quiz')).toBeNull();
    expect(buildCorner(input({ quizzes: 3 }), '/illit-quiz')).not.toBeNull();
  });

  it('the top quiz card needs 50 plays: under it only the tiles show', () => {
    expect(buildCorner(input({ top: quiz({ play_count: CORNER_BEST_MIN_PLAYS - 1 }) }), '/illit-quiz')?.best).toBeNull();
    const c = buildCorner(input(), '/illit-quiz');
    expect(c?.best).toMatchObject({ href: '/q/top-quiz', playsLabel: '5.2k plays', avgPct: 81, type: 'Classic', level: 'Easy' });
  });

  it('the average follows the site rule: a guess-from-clues quiz counts 3 points a question, under 3 runs there is none', () => {
    expect(buildCorner(input({ top: quiz({ quiz_type: 'guess_from_clues', total_score_sum: 1800, total_completions: 100, question_count: 10 }) }), '/illit-quiz')?.best?.avgPct).toBe(60);
    expect(buildCorner(input({ top: quiz({ total_completions: 2, total_score_sum: 16 }) }), '/illit-quiz')?.best?.avgPct).toBeNull();
  });

  it('tiles come from the hub ways: the hub anchors point at the hub page, an absent format has no tile', () => {
    const c = buildCorner(input(), '/illit-quiz');
    expect(c?.tiles.map((t) => [t.key, t.sub])).toEqual([['quizzes', '33'], ['blindtest', '21 songs'], ['this-or-that', '6,871 votes'], ['live', 'Big screen']]);
    expect(c?.tiles[0]?.href).toBe('/illit-quiz');
    expect(c?.tiles[2]?.href).toBe('/illit-quiz#fans-picked');
    expect(c?.tiles[3]?.href).toMatch(/^\//);
    const bare = buildCorner(input({ ways: ways({ thisOrThat: null, live: false }) }), '/illit-quiz');
    expect(bare?.tiles.map((t) => t.key)).toEqual(['quizzes', 'blindtest']);
  });

  it('under two tiles there is no tiles row', () => {
    expect(buildCorner(input({ ways: ways({ songs: 0, thisOrThat: null, live: false }) }), '/illit-quiz')?.tiles).toEqual([]);
  });

  it('prints no dash, ellipsis or typographic quote', () => {
    expect(JSON.stringify(buildCorner(input(), '/illit-quiz'))).not.toMatch(new RegExp('[\\u2013\\u2014\\u2026]'));
  });
});

describe('playsShort', () => {
  it('prints 350, 5.2k, 12k', () => {
    expect([playsShort(350), playsShort(5200), playsShort(12_400)]).toEqual(['350', '5.2k', '12k']);
  });
});
