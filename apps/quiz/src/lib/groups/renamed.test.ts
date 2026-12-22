import { describe, expect, it } from 'vitest';
import { groupAliases, groupDisplayName, groupNameWithFormer, groupSlugsForQuery, withAliasRows } from './renamed';

describe('KQ-FIX-1 P3, renamed groups', () => {
  it('i-dle is shown, whatever the table still says', () => {
    expect(groupDisplayName('g-i-dle', '(G)I-DLE')).toBe('i-dle');
    expect(groupDisplayName('g-i-dle', 'i-dle')).toBe('i-dle');
    expect(groupDisplayName('bts', 'BTS')).toBe('BTS');
    expect(groupDisplayName(null, 'BTS')).toBe('BTS');
  });
  it('the hub title and intro name the former name too', () => {
    expect(groupNameWithFormer('g-i-dle', '(G)I-DLE')).toBe('i-dle (formerly (G)I-DLE)');
    expect(groupNameWithFormer('aespa', 'aespa')).toBe('aespa');
  });
  it('a search for the old name finds the group', () => {
    expect(groupAliases('g-i-dle')).toEqual(['(G)I-DLE', 'gidle', 'g-idle', 'gi-dle']);
    expect(groupAliases('bts')).toEqual([]);
    expect(groupSlugsForQuery('gidle')).toEqual(['g-i-dle']);
    expect(groupSlugsForQuery('(G)I-DLE')).toEqual(['g-i-dle']);
    expect(groupSlugsForQuery('g i dle quiz')).toEqual(['g-i-dle']);
    expect(groupSlugsForQuery('gi')).toEqual([]);
    expect(groupSlugsForQuery('twice')).toEqual([]);
    expect(groupSlugsForQuery('')).toEqual([]);
  });
  it('the rows a former spelling finds come first, each group once', () => {
    const a = { slug: 'g-i-dle', n: 1 };
    const b = { slug: 'bts', n: 2 };
    expect(withAliasRows([a], [b, { slug: 'g-i-dle', n: 3 }], 3)).toEqual([a, b]);
    expect(withAliasRows(null, [b], 3)).toEqual([b]);
    expect(withAliasRows([a], [b], 1)).toEqual([a]);
  });
  it('no dash other than the hyphen in the names', () => {
    expect(groupNameWithFormer('g-i-dle', 'x')).not.toMatch(/[\u2013\u2014]/);
  });
});
