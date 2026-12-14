// KpopCards CARDS-DESIGN-2: what the opening is given and what it says back (one place for the types of PackOpeningV7 and its mount). The
// server drew the cards before this screen shows; nothing in the opening decides a result.
import type { PackLook } from '@/lib/cards/kc-themes';
import type { OpenedCard, PackSource } from '@/lib/cards/types';
import type { SlimCard } from '@/lib/cards/ui-types';

export type { PackLook };
export type OpeningSource = PackSource | 'daily';
/** What comes next when the player leaves: nothing, one more pack, or five more. */
export type OpeningNext = 'none' | 'stock' | 'stock5';

export interface OpeningCard extends OpenedCard {
  /** The server's Gold guarantee fired for this card ("Gold guarantee"). */
  pity?: boolean;
}
export interface OpeningProps {
  /** 5 cards, or 25 when `packs` is 5, in draw order. */
  cards: OpeningCard[];
  source: OpeningSource;
  look?: PackLook;
  packs?: 1 | 5;
  /** The pack's own golden flag from the server's answer (OpenedPack.golden). It wins over look.golden: the lobby state read AFTER the open already counts the next pack. */
  golden?: boolean;
  /** Packs of the run that were golden (Open 5 says "2 golden packs"). */
  goldenPacks?: number;
  /** Sets this opening finished: shown as "You finished X. +1 pack in Missions". */
  finished?: readonly { id: string; name: string; packs?: number }[];
  /** The server's headline for the summary and what the copies are worth in shards; computed here when absent. */
  headline?: string;
  copiesShards?: number;
  /** ADS-READY-1: the pack used kept shards (OpenedPack.bound): the summary says the cards stay with the player. */
  kept?: boolean;
  /** The Full Art odds in percent (the rarity line says "1 in 333 cards"). null or absent: the table of the rules. */
  fullArtOdds?: number | null;
  /** Called when the player leaves the screen; `then` says what comes next. */
  onClose: (then: OpeningNext) => void;
  /** The demo pack of a signed-out visitor, drawn and signed by the server: no New badge, no count; it ends on a sign in. */
  demo?: { onSignIn: () => void };
  /** The page of a card (the summary links to it). */
  cardHref?: (card: SlimCard) => string;
}
