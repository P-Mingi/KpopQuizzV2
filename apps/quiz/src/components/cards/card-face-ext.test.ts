// CARDS-UPGRADE-1 lane D: the two seams for lane E are empty registries in wave 1, and a card with no variant renders as today.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { buildFixtureCatalog } from '@/lib/cards/ui-fixture';
import { VARIANT_VIEW, variantView } from '@/lib/cards/ui-model-ext';
import { buildSlim } from '@/lib/cards/ui-model';
import { CARD_VARIANTS } from '@/lib/kpopcards/upgrade-contract';

import { CardFront } from './card-art';
import { CARD_FACE_EXT, faceOf } from './card-face-ext';

const slim = buildSlim(buildFixtureCatalog());

describe('the seams for lane E', () => {
  // CARDS-UPGRADE-1 lane E (wave 2) fills both registries on purpose: the four new types (was: both empty in wave 1).
  it('lane E fills both registries with the four new types', () => {
    expect(Object.keys(CARD_FACE_EXT).sort()).toEqual([...CARD_VARIANTS].sort());
    expect(Object.keys(VARIANT_VIEW).sort()).toEqual([...CARD_VARIANTS].sort());
  });
  it('a card of today has no variant and no entry', () => {
    const c = slim.cards[0]!;
    expect('variant' in c).toBe(false);
    expect(faceOf(c)).toBeNull();
    expect(variantView(c)).toBeNull();
  });
  it('a variant with no entry draws today\'s face (each entry removed in turn)', () => {
    const c = slim.cards[0]!;
    const plain = renderToStaticMarkup(createElement(CardFront, { card: c }));
    for (const v of CARD_VARIANTS) {
      const saved = CARD_FACE_EXT[v];
      delete CARD_FACE_EXT[v];
      try {
        expect(renderToStaticMarkup(createElement(CardFront, { card: { ...c, variant: v } }))).toBe(plain);
      } finally {
        if (saved) CARD_FACE_EXT[v] = saved;
      }
    }
  });
  it('a registered face is the one drawn', () => {
    const c = { ...slim.cards[0]!, variant: 'fact' as const };
    const saved = CARD_FACE_EXT.fact;
    CARD_FACE_EXT.fact = (p) => createElement('div', { className: `fact-face ${p.className}` }, p.card.name);
    try {
      expect(renderToStaticMarkup(createElement(CardFront, { card: c, className: 'x' }))).toContain('fact-face x');
    } finally {
      if (saved) CARD_FACE_EXT.fact = saved;
      else delete CARD_FACE_EXT.fact;
    }
  });
});
