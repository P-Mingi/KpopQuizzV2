// CARDS-UPGRADE-1 lane G: the economy simulation of KpopCards after the upgrade (CONTRACT section 9, lane G).
// A seeded Monte Carlo that opens packs through the REAL draw code (planKcPack, resolvePlan, applyDupBias of lib/kpopcards/draw.ts, drawOne of
// lib/cards/rules.ts) and takes every number the lot decided from the code that holds it (upgrade-contract.ts, rules.ts, contract.ts KC).
// Nothing here changes a rule, a price or a contract value: it only measures them. No I/O, no clock, no network: the same seed gives the same result.
//
// The runner is run.mts (`../../node_modules/.bin/tsx scripts/cards/upgrade-1-sim/run.mts`), the proofs are sim.test.ts.
import { PITY_UR } from '../../../src/lib/cards/rules';
import { KC } from '../../../src/lib/kpopcards/contract';
import { applyDupBias, indexPool, planKcPack, resolvePlan } from '../../../src/lib/kpopcards/draw';
import {
  COPY_SHARDS, CRAFT_PRICES, DUP_BIAS_RULE, FULL_ART_GUARANTEE_PACKS, INVITE, MY_GROUP, WAIT_GAME, WELCOME_GIFTS,
} from '../../../src/lib/kpopcards/upgrade-contract';

import type { PoolCard, Rarity, Rng } from '../../../src/lib/cards/types';
import type { PoolIndex } from '../../../src/lib/kpopcards/draw';

export const RARITY_ORDER: readonly Rarity[] = ['C', 'U', 'R', 'SR', 'UR', 'L'];

/* ------------------------------------------------------------------ the generator (mulberry32, the algorithm of seededRng in lib/kpopcards/mock-api.ts) */

/** The same algorithm as `seededRng` of mock-api.ts (sim.test.ts checks the two give the same numbers). Copied, not imported: mock-api.ts pulls in the whole mock. */
export function rngOf(seed: number): Rng {
  let s = seed >>> 0;
  return (max: number) => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * max);
  };
}

/** One 32-bit seed from a few integers (deterministic, no clock). */
export function mixSeed(...parts: number[]): number {
  let h = 0x9e3779b9;
  for (const p of parts) {
    h = Math.imul(h ^ (p >>> 0), 0x85ebca6b);
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35);
    h ^= h >>> 16;
  }
  return h >>> 0;
}

/* ------------------------------------------------------------------ the catalog shape */

/** The cards in packs per rarity: the live numbers of the brief of 2026-12-08, quoted by the C3 review (C 264, U 239, R 179, SR 149, UR 124, L 95 = 1,050,
 *  the total docs/o1/reports/CARDS/REFILL.md gives after 119 and 123). The catalog rows themselves live in the database, not in the repo: the per-rarity
 *  counts are the only real catalog data this simulation can quote, and the subject structure below is an ASSUMPTION built to match them exactly. */
export const CATALOG_COUNTS: Readonly<Record<Rarity, number>> = Object.freeze({ C: 264, U: 239, R: 179, SR: 149, UR: 124, L: 95 });

/** Assumed structure (named, because the repo has no group list): 36 groups whose own cards come in pairs of halves (2 cards an edition, like the real
 *  catalog), members per group, and 32 soloists. Three groups of 13 and ten of 5 are the reference groups of the report. */
export const SHAPE = Object.freeze({
  groups: 36,
  /** Members per group: 3 groups of 13, 10 of 5, 8 of 4, 9 of 3, 6 of 2 (160 members). Soloists make the idol count the per-rarity counts need (192). */
  memberSizes: [13, 13, 13, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 4, 4, 4, 4, 4, 4, 4, 4, 3, 3, 3, 3, 3, 3, 3, 3, 3, 2, 2, 2, 2, 2, 2] as readonly number[],
  /** The catalog is built once from this seed, so every run sees the same catalog. */
  seed: 2026,
});

export interface SimCard {
  n: number;
  rarity: Rarity;
  kind: 'idol' | 'group';
  entity: string;
  /** Index of the group the card belongs to (a group's own cards and its members'), null for a soloist. */
  group: number | null;
  /** The other half of a group edition. */
  pair: number | null;
}

export interface SimGroup {
  id: number;
  members: number;
  /** Every card of the group and its members. */
  cards: number[];
  /** The starter goal (CONTRACT 3.3, cards_my_group_get): the Standard of each member plus the group's own Standard (both halves). */
  starter: number[];
}

export interface Catalog {
  cards: SimCard[];
  /** Index by card number (1 to cards.length); index 0 is unused. */
  byN: SimCard[];
  groups: SimGroup[];
  all: PoolCard[];
  allIndex: PoolIndex;
  /** Per group: the pool of its cards (the pack of the day and the group pack). */
  groupPool: PoolCard[][];
  groupIndex: PoolIndex[];
  counts: Record<Rarity, number>;
}

function shuffle<T>(a: T[], rng: Rng): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = rng(i + 1);
    [a[i], a[j]] = [a[j] as T, a[i] as T];
  }
  return a;
}

/** How many subjects reach each rarity: groupsAt[r] groups (2 cards each) and idolsAt[r] idols, so that idols + 2 * groups = CATALOG_COUNTS[r] for every rarity. */
export function ladderCounts(): { groupsAt: number[]; idolsAt: number[] } {
  const c = RARITY_ORDER.map((r) => CATALOG_COUNTS[r]);
  const top = c[0] as number;
  const groupsAt = c.map((x) => Math.round((SHAPE.groups * x) / top));
  const idolsAt = c.map((x, i) => x - 2 * (groupsAt[i] as number));
  return { groupsAt, idolsAt };
}

/** Heights (number of editions from the Standard up, 1 to 6) for `total` subjects, given how many reach each rarity. */
function heightsFrom(at: number[]): number[] {
  const out: number[] = [];
  for (let h = 1; h <= at.length; h++) {
    const reach = at[h - 1] as number;
    const next = h < at.length ? (at[h] as number) : 0;
    for (let k = 0; k < reach - next; k++) out.push(h);
  }
  return out;
}

let cached: Catalog | null = null;

/** The catalog: 1,050 cards with the exact per-rarity counts, subjects and editions as the shape above says. Deterministic and cached. */
export function buildCatalog(): Catalog {
  if (cached) return cached;
  const rng = rngOf(SHAPE.seed);
  const { groupsAt, idolsAt } = ladderCounts();
  const groupHeights = shuffle(heightsFrom(groupsAt), rng);
  const idolHeights = shuffle(heightsFrom(idolsAt), rng);
  if (groupHeights.length !== SHAPE.groups) throw new Error('sim: the group ladder does not add up');
  const memberTotal = SHAPE.memberSizes.reduce((a, b) => a + b, 0);
  const solos = idolHeights.length - memberTotal;
  if (solos < 0) throw new Error('sim: more members than idols');
  const cards: SimCard[] = [];
  const byN: SimCard[] = [{ n: 0, rarity: 'C', kind: 'idol', entity: '', group: null, pair: null }];
  const groups: SimGroup[] = [];
  const push = (rarity: Rarity, kind: 'idol' | 'group', entity: string, group: number | null, pair: number | null): SimCard => {
    const c: SimCard = { n: cards.length + 1, rarity, kind, entity, group, pair };
    cards.push(c);
    byN.push(c);
    return c;
  };
  let idolAt = 0;
  for (let g = 0; g < SHAPE.groups; g++) {
    const h = groupHeights[g] as number;
    const sg: SimGroup = { id: g, members: SHAPE.memberSizes[g] as number, cards: [], starter: [] };
    for (let e = 0; e < h; e++) {
      const a = push(RARITY_ORDER[e] as Rarity, 'group', `group:${g}`, g, null);
      const b = push(RARITY_ORDER[e] as Rarity, 'group', `group:${g}`, g, a.n);
      a.pair = b.n;
      sg.cards.push(a.n, b.n);
      if (e === 0) sg.starter.push(a.n, b.n);
    }
    for (let m = 0; m < sg.members; m++) {
      const mh = idolHeights[idolAt++] as number;
      for (let e = 0; e < mh; e++) {
        const c = push(RARITY_ORDER[e] as Rarity, 'idol', `idol:${g}:${m}`, g, null);
        sg.cards.push(c.n);
        if (e === 0) sg.starter.push(c.n);
      }
    }
    groups.push(sg);
  }
  for (let s = 0; s < solos; s++) {
    const sh = idolHeights[idolAt++] as number;
    for (let e = 0; e < sh; e++) push(RARITY_ORDER[e] as Rarity, 'idol', `idol:solo:${s}`, null, null);
  }
  const counts = { C: 0, U: 0, R: 0, SR: 0, UR: 0, L: 0 } as Record<Rarity, number>;
  for (const c of cards) counts[c.rarity] += 1;
  for (const r of RARITY_ORDER) if (counts[r] !== CATALOG_COUNTS[r]) throw new Error(`sim: ${r} has ${counts[r]} cards, expected ${CATALOG_COUNTS[r]}`);
  const toPool = (c: SimCard): PoolCard => ({ n: c.n, kind: c.kind, rarity: c.rarity, entity: c.entity });
  const all = cards.map(toPool);
  const groupPool = groups.map((g) => g.cards.map((n) => toPool(byN[n] as SimCard)));
  cached = { cards, byN, groups, all, allIndex: indexPool(all), groupPool, groupIndex: groupPool.map((p) => indexPool(p)), counts };
  return cached;
}

/* ------------------------------------------------------------------ the behaviour assumptions: each one a named constant with its reason */

export type Level = 'low' | 'mid' | 'high';
export const LEVELS: readonly Level[] = ['low', 'mid', 'high'];

export interface Assumption {
  low: number;
  mid: number;
  high: number;
  /** What the number means, one line. */
  what: string;
  /** Why these three values. */
  why: string;
}

/** Every number a player's behaviour needs. The contract's own numbers (prices, bias, odds, gifts) are NOT here: they come from the code. */
export const ASSUMPTIONS = {
  sessionsPerDay: {
    low: 1, mid: 2, high: 4,
    what: 'visits a played day that each empty the stack (5 packs, 10 minutes a pack)',
    why: 'C3: the median player opened 6 packs in total, so one visit is the floor of a player who stays; 4 visits is a daily habit. Timer packs a day = min(40, visits x 5).',
  },
  adsPerDay: {
    low: 0, mid: 1, high: KC.ADS_PER_DAY,
    what: 'rewarded ads watched a played day (each gives AD_SHARDS kept shards, enough for one bound pack)',
    why: 'ads are off today and optional; the cap is KC.ADS_PER_DAY (3). A player who dislikes ads watches none.',
  },
  bonusPerDay: {
    low: 0, mid: 1, high: KC.BONUS_PER_DAY,
    what: 'Kpopdle bonus packs earned a played day',
    why: 'C3: the bridge gave 0 packs in the brief, so low is 0; the cap is KC.BONUS_PER_DAY (3), earned by one won Kpopdle play each.',
  },
  waitRoundsPerDay: {
    low: 0, mid: 2, high: WAIT_GAME.roundsPerLocalDay,
    what: 'Play while you wait rounds played a played day',
    why: 'the game allows WAIT_GAME.roundsPerLocalDay (3) a local day; a round is 10 seconds in the lobby, so a player may skip it.',
  },
  waitWinRate: {
    low: 0.25, mid: 0.5, high: 0.8,
    what: 'share of wait rounds answered right and in time',
    why: 'a blind guess among 4 options wins 25 percent; a fan who knows their own cards, 80 percent.',
  },
  invitesPerPlayer: {
    low: 0, mid: 1, high: 3,
    what: 'new players that accept the player\'s link and open a pack (one pack each for the inviter, at most INVITE.rewardCap)',
    why: 'C3: 0 friendships live today, so low is 0; three real new friends is a very social player.',
  },
  daysPerWeek: {
    low: 3, mid: 5, high: 7,
    what: 'days of the week the player plays (only played days give the daily pack, the group pack, a stack refill, a welcome gift)',
    why: 'the welcome week asks for no consecutive days; 3 is a casual fan, 7 a daily one. Only the calendar time changes, never the packs per played day.',
  },
} as const satisfies Record<string, Assumption>;

export type AssumptionKey = keyof typeof ASSUMPTIONS;
export const ASSUMPTION_KEYS = Object.keys(ASSUMPTIONS) as AssumptionKey[];

/** Behaviour that does not move between runs, because it is a rule of the game or a plain policy (each stated in the report). */
export const POLICY = Object.freeze({
  /** The game's own start: 5 packs in the stack on day 1 (125-cap-5.sql), part of the stack refill below. */
  startStack: KC.STACK_CAP,
  /** The player picks My group on day 1 (D5), so the daily group pack and the starter goal work from day 1. */
  myGroupFromDay: 1,
  /** Free shards craft the cheapest missing card of the player's group, then the cheapest missing card of the catalog. Kept shards only open packs. */
  craft: 'cheapest-first, group first',
  /** Invited players arrive uniformly in the first this many played days. */
  inviteSpreadDays: 60,
  /** Players stop after this many packs even if a goal is not done. */
  maxPacks: 2500,
});

export interface Behaviour {
  sessionsPerDay: number;
  adsPerDay: number;
  bonusPerDay: number;
  waitRoundsPerDay: number;
  waitWinRate: number;
  invitesPerPlayer: number;
  daysPerWeek: number;
}

export function behaviourAt(level: Level): Behaviour {
  const b = {} as Record<AssumptionKey, number>;
  for (const k of ASSUMPTION_KEYS) b[k] = ASSUMPTIONS[k][level];
  return b;
}

/** `base` with one assumption moved to `level`. */
export function behaviourWith(base: Behaviour, key: AssumptionKey, level: Level): Behaviour {
  return { ...base, [key]: ASSUMPTIONS[key][level] };
}

/* ------------------------------------------------------------------ one player */

export const CHECKPOINTS: readonly number[] = [6, 30, 100, 500];

export interface Snapshot {
  packs: number;
  /** Played days up to and including the one the pack was opened in. */
  day: number;
  /** Distinct cards owned: pulled plus crafted. */
  distinct: number;
  /** Distinct cards pulled from packs (not crafted). */
  pulled: number;
  /** Free shards earned so far (copies of free packs, wait game, welcome gifts), never spent. */
  freeEarned: number;
  /** Kept shards earned so far (ads, copies of bound packs). */
  keptEarned: number;
  freeHeld: number;
  keptHeld: number;
  crafted: number;
  craftSpent: number;
  /** Further crafts the free shards held now could pay, cheapest first, anywhere in the catalog. */
  affordable: number;
  /** Packs by source so far. */
  src: { stack: number; daily: number; group: number; bonus: number; bound: number };
  /** Share of the cards of the last 10 packs that were new (0 to 1). */
  newShareLast10: number;
}

export interface Finish {
  packs: number;
  day: number;
}

export interface PlayerResult {
  groupSize: number;
  groupId: number;
  groupCards: number;
  starterCards: number;
  snaps: Record<number, Snapshot>;
  starter: Finish | null;
  fullSet: Finish | null;
  /** Pack number and day of each of the first Full Art cards, natural or guaranteed. */
  fullArtGuarantees: number;
  naturalFullArt: number;
  /** New cards per pack, summed by RANGES. */
  newByRange: number[];
  packsByRange: number[];
  /** Packs until the first Full Art of the player, natural or guaranteed (null if none by maxPacks). */
  firstFullArt: number | null;
  /** Packs where the 5th card was the guaranteed Full Art card, and packs at which each fired. */
  guaranteePacks: number[];
  /** Every pack that held a Full Art card, natural or guaranteed. */
  fullArtPacks: number[];
  /** Totals at the end of the run. */
  totalPacks: number;
  totalDays: number;
}

/** Pack-number ranges of the new-card share: 1-6, 7-30, 31-100, 101-130 (just after the bias starts), 131-500, 501+. */
export const RANGES = [6, 30, 100, 130, 500, Infinity];
export const RANGE_LABELS = ['1-6', '7-30', '31-100', '101-130', '131-500', '501+'];
const rangeOf = (packNo: number): number => RANGES.findIndex((x) => packNo <= x);

/** Welcome gift of a played day (day 1 to 7), none after. */
function welcomeOf(day: number): { packs: number; shards: number } {
  const g = WELCOME_GIFTS[day - 1];
  return g ? { packs: g.packs, shards: g.shards } : { packs: 0, shards: 0 };
}

export interface PlayOpts {
  seed: number;
  behaviour: Behaviour;
  /** Members of the player's group (5 or 13): a group of that size is drawn uniformly. */
  groupSize: number;
  maxPacks?: number;
  /** false: the player never crafts (the control that shows what crafting adds). */
  craft?: boolean;
  /** Override the Full Art guarantee length (the tests use it; the game's value is FULL_ART_GUARANTEE_PACKS). */
  faEvery?: number;
  /** Override the packs of bias 0 (the game's value is DUP_BIAS_RULE.freeThroughPack; 0 is the rule before the upgrade). */
  biasFreeThrough?: number;
}

/** One player from day 1 until the full set of their group is done and 500 packs are open, or maxPacks. */
export function playPlayer(cat: Catalog, o: PlayOpts): PlayerResult {
  const rng = rngOf(o.seed);
  const b = o.behaviour;
  const maxPacks = o.maxPacks ?? POLICY.maxPacks;
  const doCraft = o.craft !== false;
  const faEvery = o.faEvery ?? FULL_ART_GUARANTEE_PACKS;
  const biasFree = o.biasFreeThrough ?? DUP_BIAS_RULE.freeThroughPack;
  const pickFrom = <T,>(l: readonly T[]): T => l[rng(l.length)] as T;
  const sized = cat.groups.filter((g) => g.members === o.groupSize);
  const grp = pickFrom(sized);
  const gCards = new Set(grp.cards);
  const owned = new Set<number>();
  const pulledSet = new Set<number>();
  const allL = cat.cards.filter((c) => c.rarity === 'L').map((c) => c.n);
  const groupMissingSorted = (): number[] => grp.cards.filter((n) => !owned.has(n)).sort((x, y) => CRAFT_PRICES[(cat.byN[x] as SimCard).rarity] - CRAFT_PRICES[(cat.byN[y] as SimCard).rarity] || x - y);

  let packNo = 0;
  let sinceGold = 0;
  let sinceFa = 0;
  let free = 0, kept = 0, freeEarned = 0, keptEarned = 0;
  let crafted = 0, craftSpent = 0, guarantees = 0, naturalL = 0;
  const guaranteePacks: number[] = [];
  const fullArtPacks: number[] = [];
  let firstFullArt: number | null = null;
  const src = { stack: 0, daily: 0, group: 0, bonus: 0, bound: 0 };
  const newByRange = RANGES.map(() => 0);
  const packsByRange = RANGES.map(() => 0);
  const last10: number[] = [];
  let starter: Finish | null = null;
  let fullSet: Finish | null = null;
  let starterPaid = false;
  let extraStack = 0;
  const snaps: Record<number, Snapshot> = {};
  let day = 0;

  // The invited players arrive on a played day and open a pack the same day; the inviter gets INVITE.rewardPacks each, at most INVITE.rewardCap.
  const invites = Math.min(INVITE.rewardCap, b.invitesPerPlayer);
  const inviteDays = new Set<number>();
  const inviteCount = new Map<number, number>();
  for (let i = 0; i < invites; i++) {
    const d = 1 + rng(POLICY.inviteSpreadDays);
    inviteCount.set(d, (inviteCount.get(d) ?? 0) + 1);
    inviteDays.add(d);
  }

  const snapshot = (at: number): Snapshot => {
    let money = free;
    let affordable = 0;
    const prices = cat.cards.filter((c) => !owned.has(c.n)).map((c) => CRAFT_PRICES[c.rarity]).sort((x, y) => x - y);
    for (const p of prices) {
      if (money < p) break;
      money -= p;
      affordable += 1;
    }
    const newShare = last10.length === 0 ? 0 : last10.reduce((a, c) => a + c, 0) / (last10.length * 5);
    return { packs: at, day, distinct: owned.size, pulled: pulledSet.size, freeEarned, keptEarned, freeHeld: free, keptHeld: kept, crafted, craftSpent, affordable, src: { ...src }, newShareLast10: newShare };
  };

  const check = (): void => {
    if (!starter && grp.starter.every((n) => owned.has(n))) starter = { packs: packNo, day };
    if (!fullSet && grp.cards.every((n) => owned.has(n))) fullSet = { packs: packNo, day };
  };

  // Spend free shards on crafts: the cheapest missing card of the group, else of the catalog, as long as one is affordable.
  const craftAll = (): void => {
    if (!doCraft) return;
    for (;;) {
      if (free < CRAFT_PRICES.C) return;
      let pick: number | null = null;
      for (const n of groupMissingSorted()) { if (CRAFT_PRICES[(cat.byN[n] as SimCard).rarity] <= free) { pick = n; } break; }
      if (pick === null && groupMissingSorted().length === 0) {
        let best = Infinity;
        for (const c of cat.cards) if (!owned.has(c.n) && CRAFT_PRICES[c.rarity] < best) { best = CRAFT_PRICES[c.rarity]; pick = c.n; }
        if (pick !== null && best > free) pick = null;
      }
      if (pick === null) return;
      const price = CRAFT_PRICES[(cat.byN[pick] as SimCard).rarity];
      free -= price;
      craftSpent += price;
      crafted += 1;
      owned.add(pick);
      check();
    }
  };

  const siblings = (n: number): readonly number[] => {
    const c = cat.byN[n] as SimCard;
    return c.pair ? [n, c.pair] : [];
  };
  const rarityOf = (n: number): Rarity => (cat.byN[n] as SimCard).rarity;

  /** One pack: draw (the server's plan, resolved for the pack number), the group's cards 2 and 4 for a group pack, the bias, the Full Art guarantee, the copies. */
  const openPack = (kind: 'stack' | 'daily' | 'group' | 'bonus' | 'bound'): void => {
    packNo += 1;
    src[kind] += 1;
    const golden = packNo % KC.GOLDEN_EVERY === 0;
    const pity = sinceGold >= PITY_UR - 1 && cat.counts.UR > 0;
    let themePool: PoolIndex = cat.allIndex;
    let biasPool: readonly PoolCard[] = cat.all;
    if (kind === 'daily') {
      const g = rng(cat.groups.length);
      themePool = cat.groupIndex[g] as PoolIndex;
      biasPool = cat.groupPool[g] as PoolCard[];
    }
    const plan = planKcPack(themePool, cat.allIndex, rng);
    const res = resolvePlan(plan, golden, pity);
    const cards = [...res.cards];
    if (kind === 'group') {
      // 110: cards 2 and 4 come from the group when it has a card of the rolled rarity.
      for (const k of [1, 3]) {
        const r = rarityOf(cards[k] as number);
        const ofRarity = (cat.groupPool[grp.id] as PoolCard[]).filter((c) => c.rarity === r);
        if (ofRarity.length > 0 && !gCards.has(cards[k] as number)) {
          const subjects = [...new Set(ofRarity.map((c) => c.entity))];
          const ent = subjects[rng(subjects.length)] as string;
          const ofSubject = ofRarity.filter((c) => c.entity === ent);
          cards[k] = (ofSubject[rng(ofSubject.length)] as PoolCard).n;
        }
      }
    }
    const bias = packNo <= biasFree ? 0 : DUP_BIAS_RULE.after;
    const biased = bias > 0
      ? applyDupBias(cards, { pool: kind === 'group' ? cat.all : biasPool, universe: cat.all, rarityOf, owned, siblings, bias, fifthExempt: res.golden || res.guarantee, rng })
      : cards;
    // The Full Art guarantee (decision 4): the 100th pack since the last pack that held a Full Art gives one as the 5th card.
    let fa = false;
    if (sinceFa + 1 >= faEvery && allL.length > 0) {
      const first4 = new Set(biased.slice(0, 4));
      const cand = (l: readonly number[]): number[] => l.filter((n) => !first4.has(n));
      const missingGroup = cand(allL.filter((n) => gCards.has(n) && !owned.has(n)));
      const missing = cand(allL.filter((n) => !owned.has(n)));
      const list = missingGroup.length > 0 ? missingGroup : missing.length > 0 ? missing : cand(allL);
      if (list.length > 0) {
        biased[4] = list[rng(list.length)] as number;
        fa = true;
        guarantees += 1;
        guaranteePacks.push(packNo);
      }
    }
    // Copies: a copy (the card is owned already) turns into COPY_SHARDS of its rarity at once; a pack paid with kept shards gives kept shards.
    let newCount = 0;
    for (const n of biased) {
      const r = rarityOf(n);
      if (owned.has(n)) {
        const s = COPY_SHARDS[r];
        if (kind === 'bound') { kept += s; keptEarned += s; } else { free += s; freeEarned += s; }
      } else {
        owned.add(n);
        pulledSet.add(n);
        newCount += 1;
      }
    }
    const hasL = biased.some((n) => rarityOf(n) === 'L');
    const hasGold = biased.some((n) => rarityOf(n) === 'UR' || rarityOf(n) === 'L');
    if (hasL && !fa) { naturalL += 1; }
    if (hasL) fullArtPacks.push(packNo);
    if (hasL && firstFullArt === null) firstFullArt = packNo;
    sinceFa = hasL ? 0 : sinceFa + 1;
    sinceGold = hasGold ? 0 : sinceGold + 1;
    const ri = rangeOf(packNo);
    newByRange[ri] = (newByRange[ri] as number) + newCount;
    packsByRange[ri] = (packsByRange[ri] as number) + 1;
    last10.push(newCount);
    if (last10.length > 10) last10.shift();
    check();
    if (!starterPaid && starter) { starterPaid = true; extraStack += MY_GROUP.starterRewardPacks; }
    craftAll();
    if ((CHECKPOINTS as readonly number[]).includes(packNo)) snaps[packNo] = snapshot(packNo);
  };

  while (packNo < maxPacks) {
    day += 1;
    // Played day: the gifts, then the packs in the order a player opens them.
    const w = welcomeOf(day);
    extraStack += w.packs;
    free += w.shards;
    freeEarned += w.shards;
    for (let r = 0; r < b.waitRoundsPerDay; r++) {
      if (rng(1000) < Math.round(b.waitWinRate * 1000)) { free += WAIT_GAME.rewardShards; freeEarned += WAIT_GAME.rewardShards; }
    }
    extraStack += (inviteCount.get(day) ?? 0) * INVITE.rewardPacks;
    kept += b.adsPerDay * KC.AD_SHARDS;
    keptEarned += b.adsPerDay * KC.AD_SHARDS;
    craftAll();
    const timer = Math.min(KC.TIMER_PER_DAY, b.sessionsPerDay * KC.STACK_CAP);
    const queue: Array<'stack' | 'daily' | 'group' | 'bonus' | 'bound'> = ['daily', 'group'];
    for (let i = 0; i < timer; i++) queue.push('stack');
    for (let i = 0; i < b.bonusPerDay; i++) queue.push('bonus');
    for (const k of queue) { if (packNo >= maxPacks) break; openPack(k); }
    // Extra stack packs (gifts, invite rewards, the starter goal) and bound packs from kept shards, until nothing is left.
    for (;;) {
      if (packNo >= maxPacks) break;
      if (extraStack > 0) { extraStack -= 1; openPack('stack'); continue; }
      if (kept >= KC.SHARD_PACK) { kept -= KC.SHARD_PACK; openPack('bound'); continue; }
      break;
    }
    if (packNo >= 500 && fullSet) break;
  }
  const result: PlayerResult = {
    groupSize: o.groupSize, groupId: grp.id, groupCards: grp.cards.length, starterCards: grp.starter.length, snaps, starter, fullSet,
    fullArtGuarantees: guarantees, naturalFullArt: naturalL, newByRange, packsByRange, firstFullArt, guaranteePacks, fullArtPacks, totalPacks: packNo, totalDays: day,
  };
  // A snapshot for a checkpoint the run never reached stays absent; the caller counts those players out.
  return result;
}

/* ------------------------------------------------------------------ statistics (deterministic, no randomness) */

export function sorted(xs: readonly number[]): number[] {
  return [...xs].sort((a, b) => a - b);
}

/** The q-quantile (0 to 1) with linear interpolation; NaN for an empty list. */
export function quantile(xs: readonly number[], q: number): number {
  if (xs.length === 0) return NaN;
  const s = sorted(xs);
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return (s[lo] as number) + ((s[hi] as number) - (s[lo] as number)) * (pos - lo);
}

export const median = (xs: readonly number[]): number => quantile(xs, 0.5);
export const mean = (xs: readonly number[]): number => (xs.length === 0 ? NaN : xs.reduce((a, b) => a + b, 0) / xs.length);

/** Calendar days of `played` played days at `daysPerWeek` days a week. */
export const calendarDays = (played: number, daysPerWeek: number): number => Math.ceil((played * 7) / daysPerWeek);

/* ------------------------------------------------------------------ a scenario: many players */

export interface ScenarioInput {
  name: string;
  behaviour: Behaviour;
  /** Players per group size (5 and 13). */
  players: number;
  seed: number;
  maxPacks?: number;
  craft?: boolean;
  faEvery?: number;
  biasFreeThrough?: number;
}

export interface Stat { p10: number; p50: number; p90: number; mean: number }

export interface FinishStat {
  /** Players that finished within the horizon, 0 to 1. */
  done: number;
  packs: Stat | null;
  playedDays: Stat | null;
  calendarDays: Stat | null;
}

export interface SnapStat {
  reached: number;
  distinct: Stat;
  pulled: Stat;
  freeEarned: Stat;
  keptEarned: Stat;
  freeHeld: Stat;
  crafted: Stat;
  affordable: Stat;
  days: Stat;
  calendar: Stat;
  adPackShare: number;
  newShareLast10: number;
}

export interface GroupStat {
  size: number;
  groupCards: Stat;
  starterCards: number;
  starter: FinishStat;
  fullSet: FinishStat;
}

export interface ScenarioResult {
  name: string;
  behaviour: Behaviour;
  players: number;
  checkpoints: Record<number, SnapStat>;
  groups: GroupStat[];
  /** Share of the cards that were new, by RANGES. */
  newShareByRange: number[];
  /** Share of players with a natural Full Art by pack 100, 500 and by the end; and how many guarantees fired per player. */
  fullArt: { firstBy100: number; naturalFirstBefore100: number; firstBy500: number; guaranteeFirePerPlayer: number; guaranteeShareOfFullArt: number; firstFullArtPacks: Stat | null };
  /** Packs and days the runs lasted (median). */
  runs: { packs: Stat; days: Stat };
}

const stat = (xs: readonly number[]): Stat => ({ p10: quantile(xs, 0.1), p50: quantile(xs, 0.5), p90: quantile(xs, 0.9), mean: mean(xs) });

function finishStat(rs: readonly PlayerResult[], pick: (r: PlayerResult) => Finish | null, dpw: number): FinishStat {
  const f = rs.map(pick).filter((x): x is Finish => x !== null);
  return {
    done: rs.length === 0 ? 0 : f.length / rs.length,
    packs: f.length > 0 ? stat(f.map((x) => x.packs)) : null,
    playedDays: f.length > 0 ? stat(f.map((x) => x.day)) : null,
    calendarDays: f.length > 0 ? stat(f.map((x) => calendarDays(x.day, dpw))) : null,
  };
}

export function runScenario(cat: Catalog, s: ScenarioInput): ScenarioResult {
  const all: PlayerResult[] = [];
  const bySize = new Map<number, PlayerResult[]>();
  for (const size of [5, 13]) {
    const l: PlayerResult[] = [];
    for (let i = 0; i < s.players; i++) {
      const opts: PlayOpts = { seed: mixSeed(s.seed, size, i), behaviour: s.behaviour, groupSize: size };
      if (s.maxPacks !== undefined) opts.maxPacks = s.maxPacks;
      if (s.craft !== undefined) opts.craft = s.craft;
      if (s.faEvery !== undefined) opts.faEvery = s.faEvery;
      if (s.biasFreeThrough !== undefined) opts.biasFreeThrough = s.biasFreeThrough;
      l.push(playPlayer(cat, opts));
    }
    bySize.set(size, l);
    all.push(...l);
  }
  const dpw = s.behaviour.daysPerWeek;
  const checkpoints: Record<number, SnapStat> = {};
  for (const cp of CHECKPOINTS) {
    const sn = all.map((r) => r.snaps[cp]).filter((x): x is Snapshot => x !== undefined);
    const packsAll = sn.reduce((a, x) => a + x.packs, 0);
    checkpoints[cp] = {
      reached: all.length === 0 ? 0 : sn.length / all.length,
      distinct: stat(sn.map((x) => x.distinct)),
      pulled: stat(sn.map((x) => x.pulled)),
      freeEarned: stat(sn.map((x) => x.freeEarned)),
      keptEarned: stat(sn.map((x) => x.keptEarned)),
      freeHeld: stat(sn.map((x) => x.freeHeld)),
      crafted: stat(sn.map((x) => x.crafted)),
      affordable: stat(sn.map((x) => x.affordable)),
      days: stat(sn.map((x) => x.day)),
      calendar: stat(sn.map((x) => calendarDays(x.day, dpw))),
      adPackShare: packsAll === 0 ? 0 : sn.reduce((a, x) => a + x.src.bound, 0) / packsAll,
      newShareLast10: mean(sn.map((x) => x.newShareLast10)),
    };
  }
  const groups: GroupStat[] = [];
  for (const [size, rs] of bySize) {
    groups.push({
      size,
      groupCards: stat(rs.map((r) => r.groupCards)),
      starterCards: (rs[0] as PlayerResult).starterCards,
      starter: finishStat(rs, (r) => r.starter, dpw),
      fullSet: finishStat(rs, (r) => r.fullSet, dpw),
    });
  }
  const newShareByRange = RANGES.map((_, i) => {
    const cardsN = all.reduce((a, r) => a + (r.packsByRange[i] as number) * 5, 0);
    const news = all.reduce((a, r) => a + (r.newByRange[i] as number), 0);
    return cardsN === 0 ? NaN : news / cardsN;
  });
  const first = all.map((r) => r.firstFullArt).filter((x): x is number => x !== null);
  const guaranteeTotal = all.reduce((a, r) => a + r.fullArtGuarantees, 0);
  const naturalTotal = all.reduce((a, r) => a + r.naturalFullArt, 0);
  return {
    name: s.name,
    behaviour: s.behaviour,
    players: all.length,
    checkpoints,
    groups,
    newShareByRange,
    fullArt: {
      firstBy100: all.filter((r) => r.firstFullArt !== null && r.firstFullArt <= 100).length / all.length,
      naturalFirstBefore100: all.filter((r) => r.firstFullArt !== null && r.firstFullArt < 100 && !r.guaranteePacks.includes(r.firstFullArt)).length / all.length,
      firstBy500: all.filter((r) => r.firstFullArt !== null && r.firstFullArt <= 500).length / all.length,
      guaranteeFirePerPlayer: guaranteeTotal / all.length,
      guaranteeShareOfFullArt: guaranteeTotal + naturalTotal === 0 ? 0 : guaranteeTotal / (guaranteeTotal + naturalTotal),
      firstFullArtPacks: first.length > 0 ? stat(first) : null,
    },
    runs: { packs: stat(all.map((r) => r.totalPacks)), days: stat(all.map((r) => r.totalDays)) },
  };
}
