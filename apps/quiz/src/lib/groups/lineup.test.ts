import { describe, expect, it } from 'vitest';
import { activeLineup } from './lineup';

describe('KQ-FIX-1 P3, activeLineup', () => {
  const m = (name: string) => ({ name, photoUrl: null });
  const idol = (name: string, name_romanized: string | null = null) => ({ name, name_romanized });
  it('keeps the members of the copy that are active idols, in the copy order', () => {
    const copy = ['Taeyong', 'Taeil', 'Johnny', 'Mark'].map(m);
    expect(activeLineup(copy, [idol('Mark'), idol('Taeyong'), idol('Johnny')]).map((x) => x.name)).toEqual(['Taeyong', 'Johnny', 'Mark']);
  });
  it('matches without case or punctuation, and on the romanized name', () => {
    expect(activeLineup([m('Ni-ki'), m('JB')], [idol('NI-KI'), idol('Jay B', 'JB')]).map((x) => x.name)).toEqual(['Ni-ki', 'JB']);
  });
  it('leaves a group with no idol row as it is', () => {
    const copy = ['Ruka', 'Asa'].map(m);
    expect(activeLineup(copy, [])).toEqual(copy);
  });
});
