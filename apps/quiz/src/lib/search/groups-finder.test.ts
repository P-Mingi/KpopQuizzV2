// UX-1 T5: the "Find a group" field and the generation chips of kpopquiz.org/groups (lib/search/groups-finder.ts).
import { describe, expect, it } from 'vitest';

import { directoryStats } from '@/lib/ux-v1/p3/model';

import { finderLine, finderView, genChips, groupsCount } from './groups-finder';

import type { FinderGroup } from './groups-finder';

const G = (slug: string, name: string, quizzes: number, generation: string | null, aliases?: FinderGroup['aliases']): FinderGroup => ({
  slug, name, quizzes, plays: quizzes * 10, photo: null, generation, ...(aliases ? { aliases } : {}),
});
const SVT = G('seventeen', 'SEVENTEEN', 15, '3rd Gen', [{ alias: 'SVT', kind: 'abbr' }, { alias: '세븐틴', kind: 'hangul' }, { alias: 'CARAT', kind: 'fandom' }]);
const BTS = G('bts', 'BTS', 33, '3rd Gen', [{ alias: 'Bangtan', kind: 'romanization' }]);
const SKZ = G('stray-kids', 'Stray Kids', 49, '4th Gen', [{ alias: 'SKZ', kind: 'abbr' }]);
const AESPA = G('aespa', 'aespa', 20, '4th Gen');
const BIGBANG = G('bigbang', 'BIGBANG', 4, '2nd Gen');
const KARA = G('kara', 'KARA', 0, '2nd Gen');
const IU = G('iu', 'IU', 3, null);
const ALL = [SVT, BTS, SKZ, AESPA, BIGBANG, KARA, IU];

describe('genChips', () => {
  it('one chip per generation the directory counts, in its order, written "3rd gen", with its counter', () => {
    const d = directoryStats(ALL.map((g) => ({ quizzes: g.quizzes, generation: g.generation ?? null })));
    expect(genChips(d)).toEqual([
      { gen: '2nd Gen', label: '2nd gen', n: 1 },
      { gen: '3rd Gen', label: '3rd gen', n: 2 },
      { gen: '4th Gen', label: '4th gen', n: 2 },
    ]);
  });

  it('every chip lists exactly as many groups as its counter (the directory counts groups with a quiz)', () => {
    const d = directoryStats(ALL.map((g) => ({ quizzes: g.quizzes, generation: g.generation ?? null })));
    for (const c of genChips(d)) expect(finderView(ALL, '', c.gen).rows).toHaveLength(c.n);
  });
});

describe('finderView', () => {
  it('nothing typed and All: not narrowed (Most played and the full A to Z show)', () => {
    expect(finderView(ALL, '', null)).toEqual({ narrowed: false, rows: [], count: '7 groups' });
    expect(finderView(ALL, '   ', null).narrowed).toBe(false);
  });

  it('"svt" finds SEVENTEEN through its alias: "1 group", "15 quizzes · Also known as SVT" (the prototype state)', () => {
    const v = finderView(ALL, 'svt', null);
    expect(v.count).toBe('1 group');
    expect(v.rows.map((r) => [r.group.slug, r.line])).toEqual([['seventeen', '15 quizzes · Also known as SVT']]);
  });

  it('Hangul and a fandom name find their group; a fandom is not "another name"', () => {
    expect(finderView(ALL, '세븐틴', null).rows.map((r) => r.line)).toEqual(['15 quizzes · Also known as 세븐틴']);
    expect(finderView(ALL, 'carat', null).rows.map((r) => [r.group.slug, r.line])).toEqual([['seventeen', '15 quizzes']]);
  });

  it('a name ranks as /search does: exact, prefix, contains, then the most quizzes', () => {
    expect(finderView(ALL, 'b', null).rows.map((r) => r.group.slug)).toEqual(['bts', 'bigbang']);
  });

  it('a group without a quiz says so; it is found by name, never by a generation chip', () => {
    expect(finderView(ALL, 'kara', null).rows.map((r) => r.line)).toEqual(['No quiz yet']);
    expect(finderView(ALL, '', '2nd Gen').rows.map((r) => r.group.slug)).toEqual(['bigbang']);
  });

  it('a chip lists its generation A to Z; groups with no recorded generation are only under All', () => {
    expect(finderView(ALL, '', '4th Gen').rows.map((r) => r.group.name)).toEqual(['aespa', 'Stray Kids']);
    expect(finderView(ALL, '', '4th Gen').count).toBe('2 groups');
    expect(finderView(ALL, 'iu', '3rd Gen').rows).toEqual([]);
    expect(finderView(ALL, 'iu', null).rows.map((r) => r.group.slug)).toEqual(['iu']);
  });

  it('the field and a chip narrow together', () => {
    expect(finderView(ALL, 'skz', '4th Gen').rows.map((r) => r.group.slug)).toEqual(['stray-kids']);
    expect(finderView(ALL, 'skz', '3rd Gen').rows).toEqual([]);
  });

  it('a typo falls back to the one closest name; nothing close gives no row', () => {
    expect(finderView(ALL, 'seventen', null).rows.map((r) => r.group.slug)).toEqual(['seventeen']);
    expect(finderView(ALL, 'zzqx', null)).toEqual({ narrowed: true, rows: [], count: '0 groups' });
  });

  it('works before the SQL file is applied: no alias, the names still match', () => {
    const bare = ALL.map(({ aliases: _a, ...g }) => g);
    expect(finderView(bare, 'svt', null).rows).toEqual([]);
    expect(finderView(bare, 'seventeen', null).rows.map((r) => r.line)).toEqual(['15 quizzes']);
  });
});

describe('the words', () => {
  it('counts and lines', () => {
    expect(groupsCount(1)).toBe('1 group');
    expect(groupsCount(1234)).toBe('1,234 groups');
    expect(finderLine(BIGBANG, null)).toBe('4 quizzes');
    expect(finderLine(G('x', 'X', 1, null), { alias: 'Ex', kind: 'romanization' })).toBe('1 quiz · Also known as Ex');
  });
});
