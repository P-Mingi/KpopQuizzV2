// UX-1 T1: the /search view (lib/search/search-view.ts) on the four screens of prototype C: "bangtan" (an alias, Best match),
// "blakpink" (a typo, Did you mean), "kara" (a group with no quiz), "zzqx" (nothing).
import { describe, expect, it } from 'vitest';

import { bestSubline, groupRowLine, groupsToRead, peopleLine, playsLabel, searchView, thumbLabel } from './search-view';
import { findGroups } from './group-match';

import type { SearchGroup } from './group-search';
import type { SearchQuiz } from './search-view';

const G = (id: number, slug: string, name: string, quizzes: number, extra: Partial<SearchGroup> = {}): SearchGroup => ({
  id, slug, name, quizzes, plays: quizzes * 100, photo: null, fandom: null, generation: null, color: '#F1EFE8', textColor: '#444441', logoUrl: null, aliases: [], ...extra,
});
const BTS = G(1, 'bts', 'BTS', 33, { fandom: 'ARMY', generation: '3rd gen', aliases: [{ alias: 'Bangtan', kind: 'romanization' }, { alias: '방탄소년단', kind: 'hangul' }, { alias: 'ARMY', kind: 'fandom' }] });
const BP = G(2, 'blackpink', 'BLACKPINK', 40, { fandom: 'BLINK', aliases: [{ alias: 'BLINK', kind: 'fandom' }] });
const SKZ = G(3, 'stray-kids', 'Stray Kids', 49, { aliases: [{ alias: 'SKZ', kind: 'abbr' }, { alias: 'STAY', kind: 'fandom' }] });
const STAYC = G(4, 'stayc', 'STAYC', 3);
const KARA = G(5, 'kara', 'KARA', 0);
const GROUPS = [BTS, BP, SKZ, STAYC, KARA];

const Q = (id: string, g: SearchGroup, title: string, playCount: number): SearchQuiz => ({ id, title, slug: id, playCount, groupSlug: g.slug, groupName: g.name, color: g.color, textColor: g.textColor });
const BTS_QUIZZES = [Q('b1', BTS, 'Ultimate BTS era quiz', 4074), Q('b2', BTS, 'BTS solo era quiz', 1768), Q('b3', BTS, 'BTS true or false', 1509), Q('b4', BTS, 'BTS lyrics', 900)];
const BP_QUIZZES = [Q('p1', BP, 'BLACKPINK ultimate fan challenge', 2815), Q('p2', BP, 'BLACKPINK true or false', 1081), Q('p3', BP, 'Guess the BLACKPINK song', 664), Q('p4', BP, 'BLACKPINK eras', 100)];

describe('searchView', () => {
  it('"bangtan": the Best match card (found by an alias), the top 3 BTS quizzes and "See all 33"', () => {
    const v = searchView(GROUPS, 'bangtan', BTS_QUIZZES, []);
    expect(v.best).toEqual({ group: BTS, aka: ['Bangtan', '방탄소년단'], viaAlias: true });
    expect(v.groups).toEqual([]);
    expect(v.quizzes.map((q) => q.id)).toEqual(['b1', 'b2', 'b3']);
    expect(v.seeAll).toEqual({ group: BTS, count: 33 });
    expect(v.noQuizYet).toBeNull();
    expect(v.match.didYouMean).toBeNull();
  });

  it('"bts": the card without the "Showing" hint; the title matches of BTS itself are left to "See all"', () => {
    const v = searchView(GROUPS, 'bts', BTS_QUIZZES, BTS_QUIZZES);
    expect(v.best?.viaAlias).toBe(false);
    expect(v.quizzes.map((q) => q.id)).toEqual(['b1', 'b2', 'b3']);
  });

  it('"blakpink": Did you mean BLACKPINK, its row in Groups, its top 3 quizzes, no card', () => {
    const v = searchView(GROUPS, 'blakpink', BP_QUIZZES, []);
    expect(v.best).toBeNull();
    expect(v.match.didYouMean?.slug).toBe('blackpink');
    expect(v.groups.map((g) => g.slug)).toEqual(['blackpink']);
    expect(v.quizzes.map((q) => q.id)).toEqual(['p1', 'p2', 'p3']);
    expect(v.seeAll).toBeNull();
  });

  it('"kara": the KARA row and "No KARA quiz yet"', () => {
    const v = searchView(GROUPS, 'kara', [], []);
    expect(v.best).toBeNull();
    expect(v.groups.map((g) => g.slug)).toEqual(['kara']);
    expect(v.noQuizYet?.slug).toBe('kara');
  });

  it('"kar": a prefix lists KARA without the empty card (the query does not name it)', () => {
    expect(searchView(GROUPS, 'kar', [], []).noQuizYet).toBeNull();
  });

  it('"zzqx": nothing at all', () => {
    const v = searchView(GROUPS, 'zzqx', [], []);
    expect([v.best, v.groups, v.quizzes, v.noQuizYet, v.match.didYouMean]).toEqual([null, [], [], null, null]);
  });

  it('"stay": Stray Kids is the card (its fandom), STAYC a row; only the card group\'s quizzes are read', () => {
    const v = searchView(GROUPS, 'stay', [], []);
    expect(v.best?.group.slug).toBe('stray-kids');
    expect(v.best?.aka).toEqual(['SKZ']);
    expect(v.groups.map((g) => g.slug)).toEqual(['stayc']);
    expect(groupsToRead(findGroups(GROUPS, 'stay')).map((g) => g.slug)).toEqual(['stray-kids']);
  });

  it('without a card, the quizzes of the first two groups with a quiz are read, then the title matches, 6 rows at most', () => {
    expect(groupsToRead(findGroups(GROUPS, 'blakpink')).map((g) => g.slug)).toEqual(['blackpink']);
    const v = searchView(GROUPS, 'blakpink', BP_QUIZZES, [...BTS_QUIZZES, BP_QUIZZES[0]!]);
    expect(v.quizzes.map((q) => q.id)).toEqual(['p1', 'p2', 'p3', 'b1', 'b2', 'b3']);
  });
});

describe('the words of the rows', () => {
  it('thumbLabel: a short name as it is, else a short abbreviation, else the initials', () => {
    expect(thumbLabel(BTS)).toBe('BTS');
    expect(thumbLabel(SKZ)).toBe('SKZ');
    expect(thumbLabel(BP)).toBe('BL');
    expect(thumbLabel({ name: 'Red Velvet' })).toBe('RV');
  });
  it('the second lines', () => {
    expect(bestSubline(BTS)).toBe('ARMY · 3rd gen · 33 quizzes');
    expect(bestSubline(STAYC)).toBe('3 quizzes');
    expect(groupRowLine(BP)).toBe('BLINK · Open the BLACKPINK quiz hub');
    expect(groupRowLine(KARA)).toBe('No quiz yet');
    expect(playsLabel(4074)).toBe('4,074 plays');
    expect(playsLabel(1)).toBe('1 play');
    expect(peopleLine(1, 'bangtan')).toBe('1 person matches "bangtan"');
    expect(peopleLine(3, 'mina')).toBe('3 people match "mina"');
  });
});
