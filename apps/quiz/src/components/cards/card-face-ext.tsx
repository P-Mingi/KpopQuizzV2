// KpopCards CARDS-UPGRADE-1, seam for lane E (wave 2): the face of a card of a new type. card-art.tsx draws the face registered here for a card whose
// `variant` has an entry, and today's face otherwise. Lane D creates the empty registry and its type in wave 1; lane E (components/cards/types-*.tsx)
// fills it. Server-safe: no hook, no state.
import type { CardVariant } from '@/lib/kpopcards/upgrade-contract';
import type { SlimCard } from '@/lib/cards/ui-types';

import { TypesFace } from './types-face';

/** What a face receives: the card, the class names card-art.tsx puts on every face (edition, kind, rarity), and the collector options. */
export interface CardFaceProps {
  card: SlimCard;
  className: string;
  /** The "S1 · 042/1050" line when the collector flag gave one, else absent. */
  numberLine?: string | null | undefined;
  /** The card is one the player does not own (the one rule for missing cards). */
  missing?: boolean | undefined;
}

export type CardFace = (p: CardFaceProps) => React.ReactElement;

/** Lane E (wave 2): the four faces of the new types (types-face.tsx). A card without a variant never reaches this map. */
export const CARD_FACE_EXT: Partial<Record<CardVariant, CardFace>> = { birthday: TypesFace, debut: TypesFace, fact: TypesFace, quiz: TypesFace };

/** The face of a card's variant, or null when it has none or the variant has no entry (every card of today). */
export function faceOf(card: Pick<SlimCard, 'variant'>): CardFace | null {
  return card.variant ? (CARD_FACE_EXT[card.variant] ?? null) : null;
}
