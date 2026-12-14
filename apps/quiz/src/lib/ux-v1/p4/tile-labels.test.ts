// UX-1 T10 (prototype A): photo tiles drop their caption when the captions do not tell them apart.
import { describe, expect, it } from 'vitest';

import { labelsTellApart } from './tile-labels';

describe('labelsTellApart', () => {
  it('are-u-a-real-gllit Q1: "is it her?" x3 and "..." do not (letters only)', () => {
    expect(labelsTellApart(['is it her?', 'is it her?', 'is it her?', '...'])).toBe(false);
  });
  it('four identical captions, or none at all, do not', () => {
    expect(labelsTellApart(['Who?', 'who? ', 'WHO?', 'who?'])).toBe(false);
    expect(labelsTellApart(['', '', null, undefined])).toBe(false);
    expect(labelsTellApart(['?', '...', '!!', ' '])).toBe(false);
  });
  it('names do: every caption stays', () => {
    expect(labelsTellApart(['Wonyoung', 'Yujin', 'Gaeul', 'Liz'])).toBe(true);
    expect(labelsTellApart(['her', 'her', 'her', 'him'])).toBe(true);
    expect(labelsTellApart(['원영', '유진', '...', '...'])).toBe(true);
    expect(labelsTellApart(['2019', '2020', '2021', '2022'])).toBe(true);
  });
});
