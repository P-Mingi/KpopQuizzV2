// UX-1 T1: the shared group matcher (lib/search/group-match.ts) on synthetic groups and on the real group list of 2026-12-14.
import { describe, expect, it } from 'vitest';

import fixture from './__fixtures__/groups-2026-12-14.json';
import { aliasKey, alsoKnownAs, bestMatch, findGroups, similarity, trigrams } from './group-match';

import type { GroupAlias, MatchableGroup } from './group-match';

const G = (slug: string, name: string, quizzes: number, aliases: GroupAlias[] = []): MatchableGroup => ({ slug, name, quizzes, aliases });
const BTS = G('bts', 'BTS', 33, [
  { alias: 'Bangtan', kind: 'romanization' }, { alias: 'Bangtan Boys', kind: 'romanization' },
  { alias: '방탄소년단', kind: 'hangul' }, { alias: 'ARMY', kind: 'fandom' },
]);
const SVT = G('seventeen', 'SEVENTEEN', 15, [{ alias: 'SVT', kind: 'abbr' }, { alias: '세븐틴', kind: 'hangul' }, { alias: 'CARAT', kind: 'fandom' }]);
const BP = G('blackpink', 'BLACKPINK', 40, [{ alias: '블랙핑크', kind: 'hangul' }, { alias: 'BLINK', kind: 'fandom' }]);
const SKZ = G('stray-kids', 'Stray Kids', 49, [{ alias: 'SKZ', kind: 'abbr' }, { alias: 'STAY', kind: 'fandom' }]);
const STAYC = G('stayc', 'STAYC', 3);
const FX = G('fx', 'f(x)', 1);
const KARA = G('kara', 'KARA', 0);
const IDLE = G('g-i-dle', '(G)I-DLE', 12);
const ALL = [BTS, SVT, BP, SKZ, STAYC, FX, KARA, IDLE];
const slugs = (q: string, groups = ALL): string[] => findGroups(groups, q).hits.map((h) => h.group.slug);

describe('aliasKey', () => {
  it('drops spaces, apostrophes, parentheses, hyphens, dots and "&", NFKC and lower case', () => {
    expect(aliasKey('f(x)')).toBe('fx');
    expect(aliasKey("Girls' Generation")).toBe('girlsgeneration');
    expect(aliasKey('Girls\u2019 Generation')).toBe('girlsgeneration');
    expect(aliasKey('(G)I-DLE')).toBe('gidle');
    expect(aliasKey('&TEAM')).toBe('team');
    expect(aliasKey('스트레이 키즈')).toBe('스트레이키즈');
    expect(aliasKey('ＢＴＳ')).toBe('bts');
    expect(aliasKey('Mr. Chu')).toBe('mrchu');
  });
});

describe('similarity (the pg_trgm formula)', () => {
  it('gives the values PGlite pg_trgm gives (read on PGlite 0.5.10, 2026-12-14)', () => {
    expect(similarity('blakpink', 'BLACKPINK')).toBeCloseTo(0.5833333, 5);
    expect(similarity('seventen', 'SEVENTEEN')).toBeCloseTo(0.72727275, 5);
    expect(similarity('stray kid', 'Stray Kids')).toBeCloseTo(0.75, 5);
  });
  it('pads each word with two spaces before and one after', () => {
    expect([...trigrams('cat')].sort()).toEqual(['  c', ' ca', 'at ', 'cat']);
  });
});

describe('findGroups', () => {
  it('finds a group by its nickname, its Korean name and its fandom (exact)', () => {
    expect(slugs('bangtan')).toEqual(['bts']);
    expect(slugs('Bangtan Boys')).toEqual(['bts']);
    expect(slugs('방탄소년단')).toEqual(['bts']);
    expect(slugs('army')).toEqual(['bts']);
    expect(slugs('svt')).toEqual(['seventeen']);
    expect(slugs('세븐틴')).toEqual(['seventeen']);
  });
  it('two Hangul syllables are enough for a prefix: "방탄" finds BTS without an alias of its own', () => {
    expect(slugs('방탄')).toEqual(['bts']);
  });
  it('a short alias only answers the same spelling', () => {
    expect(slugs('sv')).toEqual([]); // SVT is short: no prefix
    expect(slugs('SVT')).toEqual(['seventeen']);
    expect(slugs('svtt')).toEqual([]);
  });
  it('an exact alias ranks above a name prefix: "stay" is Stray Kids first, STAYC second', () => {
    expect(slugs('stay')).toEqual(['stray-kids', 'stayc']);
  });
  it('the punctuation-free name answers: "f(x)" and "fx" find f(x), "gidle" finds (G)I-DLE', () => {
    expect(slugs('f(x)')).toEqual(['fx']);
    expect(slugs('fx')).toEqual(['fx']);
    expect(slugs('gidle')).toEqual(['g-i-dle']);
    expect(slugs('i-dle')).toEqual(['g-i-dle']);
  });
  it('a typo of 4 characters or more gets one "Did you mean" by trigrams (0.4 or more), never when something matched', () => {
    const m = findGroups(ALL, 'blakpink');
    expect(m.didYouMean?.slug).toBe('blackpink');
    expect(m.hits.map((h) => [h.group.slug, h.kind])).toEqual([['blackpink', 'fuzzy']]);
    expect(findGroups(ALL, 'zzqx')).toEqual({ hits: [], didYouMean: null });
    expect(findGroups(ALL, 'bts').didYouMean).toBeNull();
    expect(findGroups(ALL, 'blk').didYouMean).toBeNull(); // 3 characters: no trigrams
  });
  it('without any alias (the table not applied) a name search finds what the ILIKE on the name found', () => {
    const bare = ALL.map((g) => ({ ...g, aliases: [] }));
    expect(slugs('bangtan', bare)).toEqual([]);
    expect(slugs('black', bare)).toEqual(['blackpink']);
    expect(slugs('kids', bare)).toEqual(['stray-kids']);
    expect(slugs('ka', bare)).toEqual(['kara']);
  });
  it('orders by the kind of hit, then by quizzes, then A to Z', () => {
    const groups = [G('a', 'Twice Over', 1), G('b', 'TWICE', 30), G('c', 'Over Twice', 50)];
    expect(slugs('twice', groups)).toEqual(['b', 'c', 'a']);
  });
});

describe('bestMatch and alsoKnownAs', () => {
  it('the card is an exact name or alias (or an alias prefix) of a group with a quiz', () => {
    expect(bestMatch(findGroups(ALL, 'bangtan'))?.group.slug).toBe('bts');
    expect(bestMatch(findGroups(ALL, 'bts'))?.group.slug).toBe('bts');
    expect(bestMatch(findGroups(ALL, 'kara'))).toBeNull(); // no quiz yet
    expect(bestMatch(findGroups(ALL, 'blakpink'))).toBeNull(); // a guess, not a match
    expect(bestMatch(findGroups(ALL, 'black'))).toBeNull(); // a name prefix lists the group, no card
  });
  it('"Also known as": the alias that answered, then the first Korean name, never a fandom', () => {
    const m = findGroups(ALL, 'bangtan');
    expect(alsoKnownAs(BTS, m.hits[0]!.alias)).toEqual(['Bangtan', '방탄소년단']);
    expect(alsoKnownAs(BTS, findGroups(ALL, 'army').hits[0]!.alias)).toEqual(['방탄소년단']);
    expect(alsoKnownAs(SVT, null)).toEqual(['세븐틴']);
    expect(alsoKnownAs(KARA, null)).toEqual([]);
  });
});

describe('the real group list of 2026-12-14', () => {
  const groups = (fixture as { groups: MatchableGroup[] }).groups;
  it('holds the groups the prototype names', () => {
    for (const s of ['bts', 'seventeen', 'blackpink', 'kara', 'girls-generation', 'stray-kids', 'fx']) expect(groups.some((g) => g.slug === s), s).toBe(true);
  });
  it('typos find the right group by trigrams alone (no alias needed)', () => {
    const top = (q: string): string | undefined => findGroups(groups, q).hits[0]?.group.slug;
    expect(top('blakpink')).toBe('blackpink');
    expect(top('seventen')).toBe('seventeen');
    expect(top('lesserafim')).toBe('le-sserafim');
    expect(top('babymonstr')).toBe('babymonster');
    expect(top('girls generation')).toBe('girls-generation');
    expect(top('f(x)')).toBe('fx');
  });
});
