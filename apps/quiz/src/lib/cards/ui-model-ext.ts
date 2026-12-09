// KpopCards CARDS-UPGRADE-1, seam for lane E (wave 2): how the binder and the detail page read a card that has a `variant` (a birthday, a debut
// anniversary, a quiz or a fact card). Lane D creates the empty registry and its type in wave 1; lane E fills it. While a card's variant has no entry,
// or the card has no variant (every card of today), nothing renders differently. Pure, no import with a side effect.
import type { CardVariant } from '@/lib/kpopcards/upgrade-contract';

import { DAY_ONLY_LINE, VARIANT_LABEL, factFor, quizFor } from '@/lib/kpopcards/new-types-data';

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

/** Lane E (wave 2): what the binder and the detail page say about a card of a new type. A new type shows in the binder only for a player who owns it (hideWhenMissing). */
export const VARIANT_VIEW: Partial<Record<CardVariant, VariantView>> = {
  birthday: { label: VARIANT_LABEL.birthday, detailLine: () => `Birthday edition. ${DAY_ONLY_LINE}`, hideWhenMissing: true },
  debut: { label: VARIANT_LABEL.debut, detailLine: () => `Debut anniversary edition. ${DAY_ONLY_LINE}`, hideWhenMissing: true },
  fact: { label: VARIANT_LABEL.fact, detailLine: (c) => factFor(c.entity, c.rarity)?.text ?? null, noCredit: true, hideWhenMissing: true },
  quiz: { label: VARIANT_LABEL.quiz, detailLine: (c) => quizFor(c.entity, c.rarity)?.question ?? null, noCredit: true, hideWhenMissing: true },
};

/** The view of a card's variant, or null when it has none or the variant has no entry. */
export function variantView(card: Pick<SlimCard, 'variant'>): VariantView | null {
  return card.variant ? (VARIANT_VIEW[card.variant] ?? null) : null;
}

/** True when the binder must not draw a pocket for this card: the card has a variant that hides when missing and the player does not own it. A card with no variant is never hidden. */
export function hiddenInBinder(card: Pick<SlimCard, 'variant'>, owned: boolean): boolean {
  return !owned && variantView(card)?.hideWhenMissing === true;
}
