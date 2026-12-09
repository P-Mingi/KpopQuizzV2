// KpopCards CARDS-UPGRADE-1, seam for lane E (wave 2): how the binder and the detail page read a card that has a `variant` (a birthday, a debut
// anniversary, a quiz or a fact card). Lane D creates the empty registry and its type in wave 1; lane E fills it. While a card's variant has no entry,
// or the card has no variant (every card of today), nothing renders differently. Pure, no import with a side effect.
import type { CardVariant } from '@/lib/kpopcards/upgrade-contract';

import type { SlimCard } from './ui-types';

/** What the pages need to know about one variant. Every field is optional: an entry may say only what it changes. */
export interface VariantView {
  /** The short name printed in the binder foot and the detail tags ("Birthday"). */
  label?: string;
  /** A line under the detail title (the sourced fact, the debut year). Null hides it. */
  detailLine?: (card: SlimCard) => string | null;
  /** True: the card has no photo credit to print (a drawn fact card). */
  noCredit?: boolean;
  /** True: a missing card of this variant is not shown at all in the binder (a quiz card that is not unlocked yet). */
  hideWhenMissing?: boolean;
}

/** Lane E fills this map in wave 2. Empty in wave 1. */
export const VARIANT_VIEW: Partial<Record<CardVariant, VariantView>> = {};

/** The view of a card's variant, or null when it has none or the variant has no entry. */
export function variantView(card: Pick<SlimCard, 'variant'>): VariantView | null {
  return card.variant ? (VARIANT_VIEW[card.variant] ?? null) : null;
}
