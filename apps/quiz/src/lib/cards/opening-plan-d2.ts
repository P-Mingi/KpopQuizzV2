// KpopCards CARDS-DESIGN-2, lane OPEN: the pure part of the new opening (the pack opening of design/pack, ported). No DOM, no timer, no sound: the
// engine (components/cards/v7-engine.tsx) only runs what this file decides, so the tests drive all of it. Nothing here draws a card or decides a
// result: the server did, the client shows (the best card of a pack is read from the cards it was given).
//   - the step plan: the cards are shown by ASCENDING rarity (the best card is always last), at most 7 gestures for one pack;
//   - the truthful tells: a tell may turn out better than promised, never worse (a lower bound or an exact statement, no near miss);
//   - the timings per edition, escalating (each step at least 15 % longer than the one before);
//   - the rarity line ("Gold, 1 in 83 cards": computed from lib/cards/rules.ts ODDS, never typed), "Your first Gold" and the ladder line.
import { ODDS, PACK_SIZE, RARITIES, RARITY_LABEL } from '@/lib/cards/rules';

import type { Rarity } from '@/lib/cards/types';

export const rIdx = (r: Rarity): number => RARITIES.indexOf(r);
/** The one name per rarity a player reads (Standard, Stage, Holo, Era, Gold, Full Art). */
export const editionName = (r: Rarity): string => RARITY_LABEL[r];

/* ------------------------------------------------------------------ the step plan */

/**
 * The order the five cards are shown in: ascending rarity (a stable sort, the draw order is kept inside a rarity), so the best card of a pack is
 * always the last and every tell can be a promise that holds. Returns the indices of `rars` in show order.
 */
export function revealOrder(rars: readonly Rarity[]): number[] {
  return rars.map((r, i) => ({ k: rIdx(r), i })).sort((a, b) => a.k - b.k || a.i - b.i).map((x) => x.i);
}
/** The same, on any rows with a rarity `r` (the opening's rows). */
export function sortRows<T extends { r: Rarity }>(rows: readonly T[]): T[] {
  return revealOrder(rows.map((x) => x.r)).map((i) => rows[i]!);
}

/** Gestures a player makes for one pack: the tear, one swipe or tap per card, then Done or Open another. Reveal all replaces the tear and the cards. */
export const MAX_GESTURES = 7;
export function gestureCount(cards: number, opts: { revealAll?: boolean } = {}): number {
  return opts.revealAll ? 2 : 1 + cards + 1;
}
/** The gestures of Open 5 (the five packs and the 25 cards): one swipe or tap across the packs, then Done. */
export const MULTI_GESTURES = 2;

/**
 * A tap during the moment of a card: below Era it also moves on (after the dwell); from Era up it only finishes the moment, and a player who waits
 * needs no extra gesture, so it is not counted.
 */
export const tapAdvances = (r: Rarity): boolean => rIdx(r) < 3;
export const isEraOrBetter = (r: Rarity): boolean => rIdx(r) >= 3;

/* ------------------------------------------------------------------ timings per edition (design/pack/opening.js SPEC) */

/** ms from the moment a card becomes the top card. `hit` is the share of the flip at which the face is seen; `shown`: it can be swiped; `dwell`: the wait before a tap moves on. */
export interface Spec { charge: number; flip: number; hit: number; shown: number; dwell: number }
export const SPEC: Record<Rarity, Spec> = {
  C: { charge: 0, flip: 320, hit: 0.5, shown: 470, dwell: 120 },
  U: { charge: 0, flip: 360, hit: 0.5, shown: 550, dwell: 120 },
  R: { charge: 120, flip: 440, hit: 0.5, shown: 700, dwell: 150 },
  SR: { charge: 420, flip: 560, hit: 0.5, shown: 1240, dwell: 400 },
  UR: { charge: 950, flip: 1000, hit: 0.7, shown: 2700, dwell: 650 },
  L: { charge: 1150, flip: 900, hit: 0.58, shown: 3700, dwell: 900 },
};
/** ms from the card becoming the top card to the hit (the face is seen). */
export const hitMs = (r: Rarity): number => SPEC[r].charge + SPEC[r].flip * SPEC[r].hit;
/** ms from the card becoming the top card to "shown" (it can be swiped). */
export const shownMs = (r: Rarity): number => SPEC[r].shown;
export const dwellMs = (r: Rarity): number => SPEC[r].dwell;
/** The sweep of light over a face at its reveal (ms): Holo 760, Era 820, Gold 900, Full Art 1000. */
export const SWEEP: Partial<Record<Rarity, number>> = { R: 760, SR: 820, UR: 900, L: 1000 };
/** The Gold and Full Art flip: quick to 70 degrees, slow to 108 (the card's edge burns with light), then the face with an overshoot. Offsets of the two stops. */
export const FLIP_STOPS: Partial<Record<Rarity, readonly [number, number]>> = { UR: [0.22, 0.62], L: [0.2, 0.5] };
/** ms from the start of the flip to the light that flares from the edge (the middle of the slow pass, 90 ms early). */
export function edgeLightMs(r: Rarity): number | null {
  const k = FLIP_STOPS[r];
  return k ? Math.round(SPEC[r].charge + SPEC[r].flip * ((k[0] + k[1]) / 2) - 90) : null;
}
/** The extra time an edition costs over a Stage card (the everyday pack): the budget of round 1 is at most +3 s for a Gold and +5 s for a Full Art. */
export const extraMs = (r: Rarity): number => SPEC[r].shown - SPEC.U.shown;
export const EXTRA_BUDGET: Partial<Record<Rarity, number>> = { UR: 3000, L: 5000 };

/** The line and the NEW mark come after the hit (ms): New is tiered so the rarity is always louder (a chip below Holo, a stamp from Holo, always after the line). */
export interface AfterHit { line: number; mark: number; markKind: 'tick' | 'stamp' }
export const AFTER_HIT: Record<Rarity, AfterHit> = {
  C: { line: 80, mark: 120, markKind: 'tick' }, U: { line: 80, mark: 120, markKind: 'tick' },
  R: { line: 80, mark: 200, markKind: 'stamp' }, SR: { line: 80, mark: 200, markKind: 'stamp' },
  UR: { line: 420, mark: 900, markKind: 'stamp' }, L: { line: 1380, mark: 1880, markKind: 'stamp' },
};
/** Under reduced motion every change of state is a fade of this length, never zero, and the line and the mark show at once. */
export const FADE_MS = 200;
/** A still pause under reduced motion for the charge of Era and up (the hum still plays), never longer than the charge itself. */
export const rmCharge = (r: Rarity): number => SPEC[r].charge;

/* ------------------------------------------------------------------ the truthful tells */

/**
 * The tells of a pack. Rule: a tell may turn out better than promised, never worse. No tell is shown that the contents do not justify, and there is
 * no near miss. Every tell is an exact statement or a lower bound.
 *   leak   light leaks through the notches and the seam: the pack holds a Gold or a Full Art (lower bound "Gold or better").
 *   light  the colour of the mouth light: neutral up to Era, warm for Gold (and Full Art); a Golden pack's pearl is an identity, never a rarity tell.
 *   prism  the warm light turns prismatic, at this many ms after the tear, for a Full Art only.
 *   edges  one silver foil edge under the pile per card of Holo or better (a count, not which).
 */
export interface Tells { leak: boolean; light: 'neutral' | 'pearl' | 'warm'; prismAtMs: number | null; edges: number }
export const PRISM_AT_MS = 380;
export function tellsOf(rars: readonly Rarity[], golden = false): Tells {
  const best = rars.length ? Math.max(...rars.map(rIdx)) : 0;
  return {
    leak: best >= 4,
    light: best >= 4 ? 'warm' : golden ? 'pearl' : 'neutral',
    prismAtMs: best === 5 ? PRISM_AT_MS : null,
    edges: rars.filter((r) => rIdx(r) >= 2).length,
  };
}
/** The colour of the mouth light (rgb) per tell. */
export const MOUTH_LIGHT: Record<Tells['light'], string> = { neutral: '255,242,228', pearl: '255,248,236', warm: '255,206,118' };
/** The foil edges still under the pile once `shownCount` cards have gone (the cards left are rars[order[shownCount..]]). */
export function edgesLeft(rars: readonly Rarity[], shownCount: number): number {
  return revealOrder(rars).slice(shownCount).filter((i) => rIdx(rars[i]!) >= 2).length;
}
/** The back of a card charges in its own edition colour from Era: exact, and it opens the suspense. */
export const backTell = (r: Rarity): boolean => rIdx(r) >= 3;
/** The hint the leak shows. */
export const LEAK_HINT = 'Something shines inside';
/**
 * Whether a promise made at one moment holds: `promised` is the best edition a tell announces, `left` the rarities of the cards not yet shown (the
 * one on screen included). A promise never goes above the best card left.
 */
export function promiseHolds(promised: Rarity | null, left: readonly Rarity[]): boolean {
  if (promised === null) return true;
  return left.length > 0 && Math.max(...left.map(rIdx)) >= rIdx(promised);
}

/* ------------------------------------------------------------------ a copy: new, kept, or shattered */

export interface CopyRow { r: Rarity; isNew: boolean; /** The copy this is for the player (1 = new); 0 when the server did not say. */ copy?: number; /** The copy became shards at the reveal (NET_CARDS_AUTO_SHARDS effective). */ converted?: boolean }
/**
 * What happens to a card that is not new. 'shatter': the copy was turned into shards (Standard to Era), it breaks and its shards fly into the counter.
 * 'convert': a Gold or a Full Art copy was turned into shards, but it NEVER shatters: it leaves whole and the shards arrive. 'keep': the duplicate stays in
 * the binder (the server did not convert it), and the words say so. A copy is never said to become shards unless the server converted it.
 */
export type Fate = 'new' | 'keep' | 'convert' | 'shatter';
export function copyFate(x: CopyRow): Fate {
  if (x.isNew) return 'new';
  if (!x.converted) return 'keep';
  return rIdx(x.r) >= 4 ? 'convert' : 'shatter';
}

/* ------------------------------------------------------------------ the rarity line, the first line and the ladder */

/** "1 in N cards" for an edition, from the real odds in percent (rules.ts ODDS). `odds` overrides it with the catalog's own rate when known (a Full Art). */
export function oneIn(r: Rarity, odds?: number | null): number {
  // `odds` is the published Full Art odds (the server's table can move it): it never changes the line of another edition.
  const p = r === 'L' && odds && odds > 0 ? odds : ODDS[r];
  return Math.max(1, Math.round(100 / p));
}
/** The rarity line of Holo and up: "Gold, 1 in 83 cards". null below Holo (a Standard and a Stage card show their name only). */
export function rarityLine(r: Rarity, odds?: number | null): string | null {
  return rIdx(r) >= 2 ? `${editionName(r)}, 1 in ${oneIn(r, odds)} cards` : null;
}
/** "Your first Gold": the first NEW card of an edition (Holo and up) the player pulls, when the player owned none before this pack. null otherwise. */
export function firstLine(rows: readonly { r: Rarity; isNew: boolean }[], at: number, ownedBefore: Partial<Record<Rarity, number>>): string | null {
  const x = rows[at];
  if (!x || !x.isNew || rIdx(x.r) < 2) return null;
  if ((ownedBefore[x.r] ?? 0) > 0) return null;
  if (rows.findIndex((y) => y.isNew && y.r === x.r) !== at) return null;
  return `Your first ${editionName(x.r)}`;
}
/** How many cards of each edition the player owned BEFORE this pack: `has` over the whole catalog, minus the cards this pack gave. */
export function ownedBeforeByRarity(catalog: readonly { n: number; rarity: Rarity }[], has: (n: number) => boolean, fresh: ReadonlySet<number>): Partial<Record<Rarity, number>> {
  const out: Partial<Record<Rarity, number>> = {};
  for (const c of catalog) if (has(c.n) && !fresh.has(c.n)) out[c.rarity] = (out[c.rarity] ?? 0) + 1;
  return out;
}
/**
 * The ladder of the subject of a card at the moment it is shown: the editions the player owns (what was owned before the pack, plus the cards of this
 * pack already shown, this one included), and the editions that exist for the subject. A card of this pack that comes later is NOT counted: the ladder
 * never spoils what is still to come.
 */
export function ladderAt(subject: readonly { n: number; rarity: Rarity }[], has: (n: number) => boolean, fresh: ReadonlySet<number>, shown: ReadonlySet<number>): { owned: Rarity[]; exists: Rarity[] } {
  const owned = new Set<Rarity>();
  const exists = new Set<Rarity>();
  for (const c of subject) {
    exists.add(c.rarity);
    if (has(c.n) && (!fresh.has(c.n) || shown.has(c.n))) owned.add(c.rarity);
  }
  return { owned: RARITIES.filter((r) => owned.has(r)), exists: RARITIES.filter((r) => exists.has(r)) };
}
export interface ProgressChip { text: string; section: string }
/** The progress chips of one pack (U1 W1): "ITZY 4 of 31 (+2)" for the section of the best card, with the counts the binder prints, and from Holo up "Gold row 1 of 5 (+1)",
 *  the cards of that edition in the section. A second chip that would not fit beside the first on a phone is left out. */
export function progressChips(best: { n: number; rarity: Rarity }, sections: readonly { id: string; name: string; ns: readonly number[] }[], rarityOf: (n: number) => Rarity | undefined, has: (n: number) => boolean, fresh: ReadonlySet<number>): ProgressChip[] {
  const s = sections.find((x) => x.ns.includes(best.n));
  if (!s) return [];
  const line = (label: string, ns: readonly number[]): string => {
    const plus = ns.filter((n) => fresh.has(n)).length;
    return `${label} ${ns.filter((n) => has(n) || fresh.has(n)).length} of ${ns.length}${plus ? ` (+${plus})` : ''}`;
  };
  const out = [{ text: line(s.name, s.ns), section: s.id }];
  if (rIdx(best.rarity) >= 2) {
    const row = line(`${editionName(best.rarity)} row`, s.ns.filter((n) => rarityOf(n) === best.rarity));
    if (out[0]!.text.length + row.length <= 46) out.push({ text: row, section: s.id });
  }
  return out;
}
/** "Felix · 3 of 6 editions", from the editions the idol really has. */
export function ladderLine(name: string, owned: number, exists: number): string {
  return `${name} · ${owned} of ${exists} edition${exists === 1 ? '' : 's'}`;
}
/** The words said to a screen reader at each hit: "Gold, 5 of 6, Yeji, ITZY, new, Your first Gold" (a card already owned: "duplicate, you have 3"). */
export function announce(r: Rarity, name: string, group: string | null, o: { isNew: boolean; copy?: number; first?: string | null; demo?: boolean }): string {
  const parts = [editionName(r), `${rIdx(r) + 1} of 6`, group ? `${name}, ${group}` : name];
  if (!o.demo) parts.push(o.isNew ? 'new' : o.copy && o.copy > 1 ? `duplicate, you have ${o.copy}` : 'duplicate');
  if (o.first) parts.push(o.first);
  return parts.join(', ');
}

/* ------------------------------------------------------------------ the summary (U1 W1) */

export interface Headline {
  /** The edition chip, filled in its colour: Holo and up only. */
  chip: Rarity | null;
  /** Holo and up: the best card by name ("Yeji, ITZY"); below: the count ("4 new cards for your binder"). */
  title: string;
  /** Holo and up: "Your first Gold · 1 in 83 cards" (the parts that are true). Below: "Best this time: Stage". */
  sub: string;
}
/** The headline of a pack: it names the best card from Holo up, and gives counts below. `rows` are in show order (the best is the last). */
export function headline(rows: readonly { r: Rarity; isNew: boolean; name: string; group: string | null }[], o: { demo: boolean; first: string | null; odds?: number | null }): Headline {
  const best = rows[rows.length - 1];
  if (!best) return { chip: null, title: '', sub: '' };
  const newN = rows.filter((x) => x.isNew).length;
  if (rIdx(best.r) >= 2) {
    const sub = [!o.demo ? o.first : null, `1 in ${oneIn(best.r, o.odds)} cards`].filter((x): x is string => !!x).join(' · ');
    return { chip: best.r, title: best.group ? `${best.name}, ${best.group}` : best.name, sub };
  }
  const title = o.demo ? 'Your demo pack' : newN ? `${newN} new card${newN > 1 ? 's' : ''} for your binder` : 'Only duplicates this time';
  return { chip: null, title, sub: `Best this time: ${editionName(best.r)}` };
}
/** "(gem) Gold 5 of 6 · 3 new · 1 duplicate kept · +1 shard": the parts of the chips line that are true (a part with a zero count is left out). */
export function chipsLine(rows: readonly CopyRow[], o: { demo: boolean }): string[] {
  const out: string[] = [];
  if (o.demo) return out;
  const newN = rows.filter((x) => x.isNew).length;
  const kept = rows.filter((x) => copyFate(x) === 'keep').length;
  const gained = rows.reduce((s, x) => s + (copyFate(x) === 'shatter' || copyFate(x) === 'convert' ? SHARD_VALUE[x.r] : 0), 0);
  if (newN) out.push(`${newN} new`);
  if (kept) out.push(`${kept} duplicate${kept > 1 ? 's' : ''} kept`);
  if (gained) out.push(`+${gained} shard${gained > 1 ? 's' : ''}`);
  return out;
}
const SHARD_VALUE: Record<Rarity, number> = { C: 1, U: 2, R: 5, SR: 12, UR: 30, L: 80 };

/** The fan of the summary: cards are 104 px, the best one 137 px (+32 %), lifted 26 px. U1 asked for 124 and x1.22, which clips the outer cards at 390 px. */
export const FAN = { card: 104, best: 137, lift: 26, tilt: 4.5 } as const;

/** One pack, the cards the opening shows: always PACK_SIZE. */
export const CARDS_PER_PACK = PACK_SIZE;

/** What the opening calls the pack, top left: where it comes from when that says more than its theme (a visitor must read that theirs is a demo), else its title. */
export function openingTitle(o: { demo?: boolean; source?: string | undefined; title?: string | undefined }): string {
  if (o.demo) return 'DEMO PACK';
  if (o.source === 'daily') return 'PACK OF THE DAY';
  if (o.source === 'bonus') return 'BONUS PACK';
  return o.title ?? 'KpopCards';
}
