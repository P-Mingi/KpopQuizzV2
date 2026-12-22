import { describe, expect, it } from 'vitest';
import { withoutFormerMembers } from './rosters';

// KQ-FIX-1 P3: the group hub's member tiles never show a member the sourced roster lists as former.
describe('withoutFormerMembers', () => {
  const m = (name: string) => ({ name, photoUrl: null });
  it('drops ENHYPEN\'s former member and keeps the six others', () => {
    const tiles = ['Heeseung', 'Jay', 'Jake', 'Sunghoon', 'Sunoo', 'Jungwon', 'Ni-ki'].map(m);
    expect(withoutFormerMembers('enhypen', tiles).map((t) => t.name)).toEqual(['Jay', 'Jake', 'Sunghoon', 'Sunoo', 'Jungwon', 'Ni-ki']);
  });
  it('drops NewJeans\' former member, whatever the case or spacing', () => {
    expect(withoutFormerMembers('newjeans', ['Minji', 'Hanni', 'DANIELLE', 'Haerin', 'Hyein'].map(m)).map((t) => t.name)).toEqual(['Minji', 'Hanni', 'Haerin', 'Hyein']);
  });
  it('leaves a group the file does not cover as it is (absence is not evidence)', () => {
    const tiles = ['Taeyong', 'Taeil', 'Mark'].map(m);
    expect(withoutFormerMembers('nct-127', tiles)).toEqual(tiles);
    expect(withoutFormerMembers('bts', [m('RM'), m('Jin')]).map((t) => t.name)).toEqual(['RM', 'Jin']);
  });
});
