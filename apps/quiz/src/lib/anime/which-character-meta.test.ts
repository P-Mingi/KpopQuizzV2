import { describe, expect, it } from 'vitest';

import { whichCharacterDescription } from './which-character-meta';

describe('the meta description of a which-character page (rulebook 2.3)', () => {
  it('stays at 160 characters or fewer, and 120 or more, for the two long names of 30/12 and a short one', () => {
    for (const name of ['The Apothecary Diaries', 'Kaguya-sama: Love Is War', 'Naruto']) {
      const d = whichCharacterDescription(name);
      expect(d.length, name).toBeLessThanOrEqual(160);
      expect(d.length, name).toBeGreaterThanOrEqual(120);
      expect(d).toContain(`${name} character`);
    }
  });
  it('keeps the first wording when it fits', () => {
    expect(whichCharacterDescription('Naruto')).toBe('Eight questions about you, no right answers, no timer. Find out which Naruto character matches how you move through life, then see how other fans came out.');
  });
});
