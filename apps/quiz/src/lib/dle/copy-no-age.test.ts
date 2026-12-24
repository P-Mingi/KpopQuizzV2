// Owner decision of 24/12 (no screen speaks of adults, minors or age bands): the Kpopdle how-to says "Only idols of major groups",
// in English and in its French twin. The photo rule itself is unchanged (lib/cards/age-rule.ts); only the sentence stops naming an age.
import { describe, expect, it } from 'vitest';

import { dleCopy } from './copy';

describe('Kpopdle how-to names no age', () => {
  it('English and French say only idols of major groups, with no adult or minor wording', () => {
    expect(dleCopy('en').how2.startsWith('Only idols of major groups are in the game.')).toBe(true);
    expect(dleCopy('fr').how2.startsWith('Seules les idols des groupes majeurs entrent dans le jeu.')).toBe(true);
    for (const t of [dleCopy('en').how2, dleCopy('fr').how2]) expect(t).not.toMatch(/adult|minor|mineur|18/i);
  });
});
