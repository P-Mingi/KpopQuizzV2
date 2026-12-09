// KpopCards (agent C): what the opening shows, taken from the server's answer (POST /api/cards/open, lib/kpopcards/contract.ts). Pure.
// The server drew everything: this only flattens its packs into the cards the screen deals, in the server's order, and carries its words
// (the headline, the finished sets, the golden packs) to the screen as they are.
import { RARITIES } from '@/lib/cards/rules';

import type { OpenedPack, OpenResponse, FinishedSetV } from '@/lib/kpopcards/contract';
import type { Edition, Rarity } from '@/lib/cards/types';

export interface OpeningCardIn { n: number; isNew: boolean; completesPair: boolean; pity: boolean; edition: Edition; /** Lot 7: the pano_no this card gave (it completed its photo's set). */ pano?: number;
  /** CARDS-UPGRADE-1 (all absent while the lot's flags are off): the copy it is for the player, the conversion into shards at the reveal, the wishlist and the Full Art guarantee. */
  copy?: number; converted?: boolean; shards?: number; kept?: boolean; wished?: boolean; fullArtGuarantee?: boolean }
export interface OpeningInput {
  cards: OpeningCardIn[];
  packs: 1 | 5;
  /** The pack was golden (one pack only: Open 5 counts them in goldenPacks). */
  golden: boolean;
  goldenPacks: number;
  source: OpenedPack['source'];
  /** 'all', 'girls', 'daily' for the address and the face of the pack. */
  theme: OpenedPack['theme'];
  group: OpenedPack['group'];
  finished: FinishedSetV[];
  headline: string;
  copiesShards: number;
  levelUp: OpenResponse['summary']['levelUp'];
  /** ADS-READY-1: true when a pack of this opening used kept shards (OpenedPack.bound): the summary says its cards stay with the player. */
  kept?: boolean;
  /** CARDS-UPGRADE-1: the bonus packs still waiting after this opening (OpenResponse.bonus.left), 0 when none or absent. */
  bonusLeft?: number;
}

const RARITY_OF: Record<Edition, Rarity> = { std: 'C', stage: 'U', holo: 'R', era: 'SR', gold: 'UR', full: 'L' };
export const rarityOfEdition = (e: Edition): Rarity => RARITY_OF[e];
/** True when the edition is Gold or Full Art: the pack glows in a colour (warnLevel). No sentence announces it any more (CARDS-WEEK1, owner decision); only the coloured light stays. */
export const isBigEdition = (e: Edition): boolean => RARITIES.indexOf(RARITY_OF[e]) >= 4;

export function openingInput(res: OpenResponse): OpeningInput {
  const first = res.packs[0];
  if (!first) throw new Error('openingInput: an open answer with no pack');
  const cards = res.packs.flatMap((p) => p.cards.map((c) => ({ n: c.n, isNew: c.isNew, completesPair: c.completesPair, pity: c.guarantee, edition: c.edition, ...(c.pano ? { pano: c.pano.p } : {}),
    ...(c.copy !== undefined ? { copy: c.copy } : {}), ...(c.converted ? { converted: true, shards: c.shards ?? 0 } : {}), ...(c.kept ? { kept: true } : {}), ...(c.wished ? { wished: true } : {}), ...(c.fullArtGuarantee ? { fullArtGuarantee: true } : {}) })));
  const five = res.packs.length >= 5;
  return {
    cards, packs: five ? 5 : 1, golden: !five && first.golden, goldenPacks: res.summary.goldenPacks, source: first.source, theme: first.theme, group: first.group,
    finished: res.summary.finished, headline: res.summary.headline, copiesShards: res.summary.copiesShards, levelUp: res.summary.levelUp,
    ...(res.packs.some((p) => p.bound === true) ? { kept: true } : {}),
    ...(res.bonus && res.bonus.left > 0 ? { bonusLeft: res.bonus.left } : {}),
  };
}
