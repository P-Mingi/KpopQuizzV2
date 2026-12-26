import { describe, expect, it } from 'vitest';

import { playTotals, rankGroups, rankQuizzes } from './rankings';

import type { RankedPlay } from './rankings';

const plays = (quiz: string, group: string | null, n: number, status = 'published'): RankedPlay[] =>
  Array.from({ length: n }, () => ({ quiz_id: quiz, quizzes: { slug: quiz, title: `Title ${quiz} <b>`, status, groups: group ? { name: group.toUpperCase(), slug: group } : null } }));

const month = [...plays('a', 'illit', 5), ...plays('b', 'cortis', 4), ...plays('c', 'general-kpop', 50), ...plays('d', 'newbie', 3), ...plays('e', 'illit', 9, 'removed'), ...plays('f', 'zzz-test', 99)];
const previous = [...plays('b', 'cortis', 7), ...plays('a', 'illit', 9), ...plays('c', 'general-kpop', 100)];

describe('the Fandoms and Quizzes figures', () => {
  it('ranks groups without General K-pop or test groups, with the rank of the previous month', () => {
    expect(rankGroups(month, previous)).toEqual([
      { rank: 1, name: 'ILLIT', slug: 'illit', plays: 14, previousRank: 1 },
      { rank: 2, name: 'CORTIS', slug: 'cortis', plays: 4, previousRank: 2 },
      { rank: 3, name: 'NEWBIE', slug: 'newbie', plays: 3, previousRank: null },
    ]);
  });

  it('leaves a quiz that is not published out, and keeps the title as typed', () => {
    const top = rankQuizzes(month);
    expect(top.map((q) => q.slug)).toEqual(['c', 'a', 'b', 'd']);
    expect(top[1]).toEqual({ rank: 2, title: 'Title a <b>', slug: 'a', group: 'ILLIT', groupSlug: 'illit', plays: 5 });
  });

  it('keeps ten of each, and totals every play', () => {
    const many = Array.from({ length: 12 }, (_, i) => plays(`q${i}`, `g${i}`, 12 - i)).flat();
    expect(rankGroups(many, [])).toHaveLength(10);
    expect(rankQuizzes(many)).toHaveLength(10);
    expect(playTotals(month)).toEqual({ quizPlays: 170, groupPlays: 21 });
  });
});
