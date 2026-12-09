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
  it('both registries are empty in wave 1', () => {
    expect(Object.keys(CARD_FACE_EXT)).toEqual([]);
    expect(Object.keys(VARIANT_VIEW)).toEqual([]);
  });
  it('a card of today has no variant and no entry', () => {
    const c = slim.cards[0]!;
    expect('variant' in c).toBe(false);
    expect(faceOf(c)).toBeNull();
    expect(variantView(c)).toBeNull();
  });
  it('a variant with no entry draws today\'s face', () => {
    const c = slim.cards[0]!;
    const plain = renderToStaticMarkup(createElement(CardFront, { card: c }));
    for (const v of CARD_VARIANTS) expect(renderToStaticMarkup(createElement(CardFront, { card: { ...c, variant: v } }))).toBe(plain);
  });
  it('a registered face is the one drawn', () => {
    const c = { ...slim.cards[0]!, variant: 'fact' as const };
    CARD_FACE_EXT.fact = (p) => createElement('div', { className: `fact-face ${p.className}` }, p.card.name);
    try {
      expect(renderToStaticMarkup(createElement(CardFront, { card: c, className: 'x' }))).toContain('fact-face x');
    } finally {
      delete CARD_FACE_EXT.fact;
    }
  });
});
