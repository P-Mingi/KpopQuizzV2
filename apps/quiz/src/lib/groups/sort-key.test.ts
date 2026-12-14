// UX-1 IA12 (prototype D): the A to Z without punctuation.
import { describe, expect, it } from 'vitest';

import { azBlocks } from '@/lib/ux-v1/p3/model';

import { compareGroupNames, groupLetter, groupSortKey } from './sort-key';

describe('group sort key', () => {
  it('letters and digits only, accents folded, upper case', () => {
    expect(groupSortKey('(G)I-DLE')).toBe('GIDLE');
    expect(groupSortKey('&TEAM')).toBe('TEAM');
    expect(groupSortKey("Girls' Generation")).toBe('GIRLSGENERATION');
    expect(groupSortKey('2NE1')).toBe('2NE1');
    expect(groupSortKey('f(x)')).toBe('FX');
    expect(groupSortKey('Beyoncé')).toBe('BEYONCE');
  });

  it('(G)I-DLE is a G, &TEAM a T, only a leading digit stays in "#"', () => {
    expect(groupLetter('(G)I-DLE')).toBe('G');
    expect(groupLetter('&TEAM')).toBe('T');
    expect(groupLetter('2NE1')).toBe('#');
    expect(groupLetter('2PM')).toBe('#');
    expect(groupLetter('iKON')).toBe('I');
    expect(groupLetter('...')).toBe('#');
  });

  it('the prototype order: GIDLE before GIRLSGENERATION, TEAM before TWICE', () => {
    const names = ['TXT', "Girls' Generation", '2PM', 'TWICE', '&TEAM', '(G)I-DLE', 'TWS', '2NE1'];
    const blocks = azBlocks(names.map((name) => ({ name })));
    expect(blocks.map((b) => [b.key, b.groups.map((g) => g.name)])).toEqual([
      ['#', ['2NE1', '2PM']],
      ['G', ['(G)I-DLE', "Girls' Generation"]],
      ['T', ['&TEAM', 'TWICE', 'TWS', 'TXT']],
    ]);
    expect([...names].sort(compareGroupNames).slice(0, 2)).toEqual(['2NE1', '2PM']);
  });
});
