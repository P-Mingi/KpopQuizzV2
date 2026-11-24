import { describe, expect, it } from 'vitest';

import { coverSentence, coverState, progressReaches, readRevealed, spoilerChip, splitInlineSpoilers, writeRevealed } from './spoilers';

const mem = (): { getItem(k: string): string | null; setItem(k: string, v: string): void } => {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
};

describe('spoiler covers', () => {
  it('no line, no cover', () => {
    expect(coverState({ postArcOrd: null, readerArcOrd: null, signedIn: false, revealed: false })).toBe('none');
  });
  it('a guest and an unknown progress are covered', () => {
    expect(coverState({ postArcOrd: 7, readerArcOrd: 9, signedIn: false, revealed: false })).toBe('covered');
    expect(coverState({ postArcOrd: 7, readerArcOrd: null, signedIn: true, revealed: false })).toBe('covered');
  });
  it('behind the line is covered, at or past it is not', () => {
    expect(coverState({ postArcOrd: 7, readerArcOrd: 6, signedIn: true, revealed: false })).toBe('covered');
    expect(coverState({ postArcOrd: 7, readerArcOrd: 7, signedIn: true, revealed: false })).toBe('ahead');
    expect(coverState({ postArcOrd: 7, readerArcOrd: 8, signedIn: true, revealed: false })).toBe('ahead');
    expect(progressReaches(7, 7, true)).toBe(true);
  });
  it('Reveal uncovers once and is remembered per post', () => {
    expect(coverState({ postArcOrd: 7, readerArcOrd: 6, signedIn: true, revealed: true })).toBe('revealed');
    const s = mem();
    expect(readRevealed(s)).toEqual([]);
    writeRevealed(s, 4127);
    writeRevealed(s, 4127);
    writeRevealed(s, 5);
    expect(readRevealed(s)).toEqual([4127, 5]);
  });
  it('storage that throws never breaks the page', () => {
    const bad = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    expect(readRevealed(bad)).toEqual([]);
    expect(() => writeRevealed(bad, 1)).not.toThrow();
    expect(readRevealed(null)).toEqual([]);
  });
  it('words the chip and the cover', () => {
    expect(spoilerChip('Egghead')).toBe('Spoilers up to: Egghead');
    expect(spoilerChip(null)).toBe('No spoilers');
    expect(coverSentence('Egghead')).toBe('Spoilers up to Egghead.');
  });
  it('splits inline ||spoilers||', () => {
    expect(splitInlineSpoilers('Great read. The part about ||the last chapters|| made me rewatch.')).toEqual([
      { text: 'Great read. The part about ', spoiler: false }, { text: 'the last chapters', spoiler: true }, { text: ' made me rewatch.', spoiler: false },
    ]);
    expect(splitInlineSpoilers('no tags')).toEqual([{ text: 'no tags', spoiler: false }]);
  });
});
