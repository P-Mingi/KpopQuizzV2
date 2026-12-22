// Lane DLE2-A, then DLE4 (owner rule of 2026-11-27: live numbers from the 1st player): the live numbers of a game page. The floor of 1 player, the ordinals of both languages, a missing number (L40 not applied) hidden, the words, no dash.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { LIVE_FLOOR, LIVE_REFRESH_MS, liveCopy, ordinal, shownPlayers, shownRank } from './live';

describe('the floor of 1 player (owner rule of 2026-11-27)', () => {
  it('shows the count from the 1st player and hides it when it is 0, absent or not a number', () => {
    expect(LIVE_FLOOR).toBe(1);
    expect(shownPlayers(0)).toBeNull();
    expect(shownPlayers(1)).toBe(1);
    expect(shownPlayers(9)).toBe(9);
    expect(shownPlayers(10)).toBe(10);
    expect(shownPlayers(1234)).toBe(1234);
    for (const v of [undefined, null, 'x', NaN, Infinity, -3]) expect(shownPlayers(v)).toBeNull();
  });

  it('shows the rank only with a shown count and a rank between 1 and that count', () => {
    expect(shownRank(1, 0)).toBeNull();
    expect(shownRank(1, 1)).toBe(1);
    expect(shownRank(2, 1)).toBeNull();
    expect(shownRank(3, 9)).toBe(3);
    expect(shownRank(3, undefined)).toBeNull();
    expect(shownRank(undefined, 50)).toBeNull();
    expect(shownRank(null, 50)).toBeNull();
    expect(shownRank(0, 50)).toBeNull();
    expect(shownRank(51, 50)).toBeNull();
    expect(shownRank(1.5, 50)).toBeNull();
    expect(shownRank(3, 50)).toBe(3);
  });

  it('refreshes every 60 seconds', () => {
    expect(LIVE_REFRESH_MS).toBe(60_000);
  });
});

describe('the ordinals', () => {
  it('French: 1er, then 2e, 3e, 11e, 21e', () => {
    expect([1, 2, 3, 11, 21, 100].map((n) => ordinal(n, 'fr'))).toEqual(['1er', '2e', '3e', '11e', '21e', '100e']);
  });
  it('English: 1st 2nd 3rd 4th, 11th 12th 13th, 21st 22nd 23rd, 101st 111th', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111, 112].map((n) => ordinal(n, 'en'))).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '101st', '111th', '112th']);
  });
});

describe('the words', () => {
  it('French: the players who found it before you (K = rank - 1)', () => {
    const c = liveCopy('fr');
    expect(c.rankLine('Mikasa Ackerman', 1)).toBe('Tu es le premier à trouver Mikasa Ackerman aujourd\'hui');
    expect(c.rankLine('Mikasa Ackerman', 2)).toBe('1\u00a0joueur a trouvé Mikasa Ackerman avant toi aujourd\'hui');
    expect(c.rankLine('Mikasa Ackerman', 5)).toBe('4\u00a0joueurs ont trouvé Mikasa Ackerman avant toi aujourd\'hui');
    expect(c.rankLine('Mikasa Ackerman', 1235)).toMatch(/^1.234\u00a0joueurs ont trouvé Mikasa Ackerman avant toi aujourd'hui$/);
    expect(c.outOf(1234)).toMatch(/^sur\u00a01.234\u00a0joueurs$/);
    expect(c.outOf(1)).toBe('sur\u00a01\u00a0joueur');
    expect(c.playersToday(1)).toBe('1\u00a0joueur aujourd\'hui');
    expect(c.playersToday(3)).toBe('3\u00a0joueurs aujourd\'hui');
    expect(c.playersToday(12)).toBe('12\u00a0joueurs aujourd\'hui');
    expect(c.nextShort).toBe('prochain dans');
    expect(c.yesterdayShort).toBe('Hier : ');
  });
  it('English', () => {
    const c = liveCopy('en');
    expect(c.rankLine('Karina', 1)).toBe('You are the first to find Karina today');
    expect(c.rankLine('Karina', 2)).toBe('1\u00a0player found Karina before you today');
    expect(c.rankLine('Karina', 5)).toBe('4\u00a0players found Karina before you today');
    expect(c.rankLine('Karina', 1235)).toBe('1,234\u00a0players found Karina before you today');
    expect(c.outOf(1234)).toBe('out\u00a0of\u00a01,234\u00a0players');
    expect(c.outOf(1)).toBe('out\u00a0of\u00a01\u00a0player');
    expect(c.playersToday(1)).toBe('1\u00a0player today');
    expect(c.playersToday(3)).toBe('3\u00a0players today');
    expect(c.playersToday(12)).toBe('12\u00a0players today');
    expect(c.nextShort).toBe('next in');
  });
  it('has no dash', () => {
    const src = readFileSync(join(__dirname, 'live.ts'), 'utf8');
    expect(src).not.toMatch(new RegExp(`[${String.fromCharCode(0x2013, 0x2014, 0x2026)}]`));
  });
});
