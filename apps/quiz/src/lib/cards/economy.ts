// Bunnyverse Cards, lots 3 and 4 (lane ECON): the pure rules the pages share for the economy: the timer cap (A13), the Gold guarantee (A11),
// crafting (A14), the wishlist (A17), the main button (B4). No I/O. Every rarity word a player reads is RARITY_LABEL.
import { AD_SHARDS, CRAFT_COST, PITY_UR, RARITIES, RARITY_LABEL, SHARD_PACK_COST, craftCost } from './rules';

import { FULL_ART_GUARANTEE_PACKS } from '../kpopcards/upgrade-contract';

import { adCopy } from './ads';

import type { Rarity, WalletState } from './types';

/** The wishlist holds at most this many cards (the SQL twin is cards_wish: 50 in 104, 100 from 138-collector.sql). */
export const WISHLIST_MAX = 100;

/** True when the day's timer refills are all used: the stack adds nothing until Paris midnight (the packs in it still open). */
export function timerResting(s: Pick<WalletState, 'timerLeft'>): boolean {
  return s.timerLeft !== undefined && s.timerLeft <= 0;
}

/** The line under the stack when the timer has added its share for the day, or null. `time` is the player's own clock time of the next
 *  reset ("01:00", worked out in the browser after the mount); without it the sentence stops before the time. */
export function restingLine(s: Pick<WalletState, 'timerLeft' | 'timerCap' | 'stock' | 'cap'>, time: string | null = null): string | null {
  if (!timerResting(s) || s.stock >= s.cap) return null;
  const cap = s.timerCap !== undefined ? ` (${s.timerCap} a day)` : '';
  return `The timer has added all its packs for today${cap}.${time ? ` Your stack fills up again at ${time}, your time.` : ''}`;
}

/** The note about the guarantee: "Gold within N packs", or null while no Gold card is in packs. */
export function pityLine(pityLeft: number | null | undefined): string | null {
  if (pityLeft === null || pityLeft === undefined) return null;
  return `${RARITY_LABEL.UR} within ${pityLeft} ${pityLeft === 1 ? 'pack' : 'packs'}`;
}

/** The share of the way to the guaranteed Gold card, 0 to 100, for the small progress bar. */
export function pityProgress(pityLeft: number | null | undefined): number {
  if (pityLeft === null || pityLeft === undefined) return 0;
  return Math.max(0, Math.min(100, ((PITY_UR - pityLeft) / (PITY_UR - 1)) * 100));
}

export interface CraftView {
  /** null for a rarity with no craft price (none today). */
  cost: number | null;
  /** null when the player can craft the card now, else the reason the button is disabled. */
  reason: string | null;
}

/** The "Craft for N shards" button of a MISSING card: its cost, and why it is disabled. */
/** `shardsKept`: the kept part of `shards` (from ads). Kept shards open packs only, so a craft is paid from the free ones (shards - shardsKept). */
export function craftView(rarity: Rarity, shards: number, owned: boolean, shardsKept = 0, keptUnknown = false): CraftView {
  const cost = craftCost(rarity);
  if (cost === null) return { cost, reason: `A ${RARITY_LABEL[rarity]} card can't be crafted. It only comes from packs.` };
  if (owned) return { cost, reason: 'You already have this card.' };
  if (keptUnknown) return { cost, reason: 'Your shards are still loading. Try again in a moment.' };
  const free = Math.max(0, shards - Math.max(0, shardsKept));
  if (free < cost) return { cost, reason: shardsKept > 0 ? `You need ${cost - free} more free shards (${cost} in all). Kept shards only open packs.` : `You need ${cost - free} more shards (${cost} in all).` };
  return { cost, reason: null };
}

export type MainButtonKind = 'open' | 'shards' | 'ad' | 'wait';

export interface MainButton {
  kind: MainButtonKind;
  label: string;
  /** True only for the waiting state: nothing to press. */
  disabled: boolean;
}

export interface MainButtonInput {
  stock: number;
  shards: number;
  adsLeft: number;
  /** False when the ad layer is off or cannot play an ad now. */
  adsAvailable: boolean;
  /** What an ad gives on this server (LobbyState.adReward). Default 'shards'. */
  adReward?: 'shards' | 'pack' | undefined;
  /** Milliseconds until the next timer refill, null when none is coming today. */
  nextMs: number | null;
}

const clock = (ms: number): string => {
  const s = Math.ceil(Math.max(0, ms) / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** Lot 4 B4: what the one big button says. A pack in the stack: open it. An empty stack: 50 shards, else a rewarded ad, else the timer. */
export function mainButton(i: MainButtonInput): MainButton {
  if (i.stock > 0) return { kind: 'open', label: 'Open a pack', disabled: false };
  if (i.shards >= SHARD_PACK_COST) return { kind: 'shards', label: `Open with ${SHARD_PACK_COST} shards`, disabled: false };
  if (i.adsAvailable && i.adsLeft > 0) return { kind: 'ad', label: adCopy(i.adReward).title, disabled: false };
  if (i.nextMs === null) return { kind: 'wait', label: 'More packs at midnight', disabled: true };
  return { kind: 'wait', label: `Next pack in ${clock(i.nextMs)}`, disabled: true };
}

/** The plain sentences of the odds page for the economy rules. `timerCap` is the server's CARDS_TIMER_PER_DAY or TIMER_PACKS_PER_DAY;
 *  `present` the rarities that have a card in packs (a rarity's craft cost is told only once such a card exists). */
export function economySentences(
  timerCap: number, present: readonly Rarity[] = RARITIES, adsPerDay = 3, adReward: 'shards' | 'pack' = 'shards',
): { pity: string; half: string; timer: string; craft: string; fullArt: string; ad: string } {
  const gold = RARITY_LABEL.UR;
  const craftable = RARITIES.filter((r) => present.includes(r) && CRAFT_COST[r] !== undefined);
  return {
    pity: `After ${PITY_UR - 1} packs in a row without a ${gold} or a ${RARITY_LABEL.L} card, the last card of the next pack is ${gold}.`,
    half: 'If you own one half of a group card, drawing that group edition gives you the other half.',
    timer: `The timer adds at most ${timerCap} packs a day. A pack already in your stack always opens.`,
    craft: `A card you are missing can be crafted with free shards: ${craftable.map((r) => `${RARITY_LABEL[r]} ${CRAFT_COST[r]}`).join(', ')}.`,
    fullArt: `Every ${FULL_ART_GUARANTEE_PACKS}th pack since your last ${RARITY_LABEL.L} card holds a ${RARITY_LABEL.L} card as its last card. Crafting one does not move the count.`,
    ad: adReward === 'pack'
      ? `A rewarded ad you choose to watch gives 1 pack, up to ${adsPerDay} a day. Packs and cards won this way cannot be traded or given.`
      : `A rewarded ad you choose to watch gives ${AD_SHARDS} shards, up to ${adsPerDay} a day. Shards from ads open packs only, and the cards in those packs can't be traded or sold.`,
  };
}

export interface WalletRow { kind: 'free' | 'kept'; title: string; text: string }
export interface WalletLine { a: string; b: string }
export interface WalletView {
  total: number;
  free: number;
  kept: number;
  rows: WalletRow[];
  /** The line under the header when there is no row to show, or no free shard (A03 states "Zero shards" and "Only kept shards"), else null. */
  message: string | null;
  comes: WalletLine[];
  goes: WalletLine[];
}

/**
 * ADS-READY-1, A03: what the shards wallet (the sheet opened from the shards pill) says. Free shards = shards - shardsKept: they open packs and craft cards.
 * Kept shards (from ads, and from recycling a copy that stays with the player) open packs only. Every number comes from a constant (AD_SHARDS, SHARD_PACK_COST,
 * CRAFT_COST); the Auction House lines of the board are left out until that feature exists (the board's "flags off" state).
 */
export function walletView(i: { shards: number; shardsKept: number; adsEnabled: boolean; adsCap: number }): WalletView {
  const total = Math.max(0, Math.floor(i.shards));
  const kept = Math.max(0, Math.min(total, Math.floor(i.shardsKept)));
  const free = total - kept;
  const rows: WalletRow[] = [];
  if (free > 0) rows.push({ kind: 'free', title: `Free shards ${free}`, text: ': open packs and craft cards.' });
  if (kept > 0) rows.push({ kind: 'kept', title: `Kept shards ${kept}`, text: ': open packs only. They come from ads and from recycling cards that stay with you.' });
  const craft = RARITIES.filter((r) => CRAFT_COST[r] !== undefined).map((r) => `${RARITY_LABEL[r]} ${CRAFT_COST[r]}`).join(', ');
  const message = total === 0
    ? (i.adsEnabled ? 'Recycle duplicates, finish missions or watch an ad to get shards.' : 'Recycle duplicates or finish missions to get shards.')
    : free === 0 ? 'Your kept shards open packs. Recycle duplicates or finish missions to get free shards.' : null;
  return {
    total, free, kept, rows, message,
    comes: [
      { a: 'Recycle duplicates', b: '' },
      { a: 'Missions and the week', b: '' },
      ...(i.adsEnabled ? [{ a: 'Ads', b: ` (${AD_SHARDS} each, up to ${i.adsCap} a day)` }] : []),
    ],
    goes: [
      { a: 'Open a pack', b: ` ${SHARD_PACK_COST} (kept shards are used first)` },
      { a: 'Craft a missing card', b: ` (${craft}; free shards only)` },
    ],
  };
}
