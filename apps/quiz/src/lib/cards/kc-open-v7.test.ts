// CARDS-UPGRADE-1 lane B (asked by lane C through ORCH): the open page takes ?packs=2 to 4 and /open/group only under NET_CARDS_RHYTHM; off, it answers as before the lot.
import { describe, expect, it } from 'vitest';

import { kcPath } from './kc-paths';
import { specOf } from './kc-open';

describe('rhythm on', () => {
  it('opens 2 to 4 packs and the group pack', () => {
    for (const n of ['2', '3', '4']) expect(specOf({ segments: ['all'], packs: n, rhythm: true })).toEqual({ kind: 'theme', theme: 'all', packs: Number(n) });
    expect(specOf({ segments: ['group'], rhythm: true })).toEqual({ kind: 'group' });
    expect(specOf({ segments: ['all'], packs: '5', rhythm: true })).toEqual({ kind: 'theme', theme: 'all', packs: 5 });
    expect(specOf({ segments: ['all'], packs: '9', rhythm: true })).toEqual({ kind: 'theme', theme: 'all', packs: 1 });
  });
  it('the address helper writes the same addresses', () => {
    expect(kcPath.open('group')).toBe('/kpopcards/open/group');
    expect(kcPath.open('all', 3)).toBe('/kpopcards/open/all?packs=3');
  });
});
describe('rhythm off (the default): today', () => {
  it('the group address is a 404 and 2 to 4 read as one pack', () => {
    expect(specOf({ segments: ['group'] })).toBeNull();
    expect(specOf({ segments: ['group'], rhythm: false })).toBeNull();
    for (const n of ['2', '3', '4']) expect(specOf({ segments: ['all'], packs: n })).toEqual({ kind: 'theme', theme: 'all', packs: 1 });
    expect(specOf({ segments: ['all'], packs: '5' })).toEqual({ kind: 'theme', theme: 'all', packs: 5 });
  });
});
