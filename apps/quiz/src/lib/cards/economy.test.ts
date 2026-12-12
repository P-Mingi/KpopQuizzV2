// Bunnyverse Cards lots 3 and 4 (lane ECON): the pure rules of the economy: the Gold guarantee in the draw, the missing half,
// the timer cap in walletAt, the quiet hours, the craft costs, the main button, the sentences and the settings.
import { describe, expect, it } from 'vitest';

import { WISHLIST_MAX, craftView, economySentences, mainButton, pityLine, pityProgress, restingLine, timerResting } from './economy';
import { adsPerDay, timerPerDay } from './flags';
import {
  CRAFT_COST, PACK_SIZE, PERIOD_MS, PITY_UR, QUIET_HOURS, TIMER_PACKS_PER_DAY, craftCost, drawPack, indexPool, inQuietHours, walletAt,
} from './rules';

import type { PoolCard, Rarity } from './types';

const rngOf = (seed: number) => {
  let a = seed | 0;
  return (max: number): number => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * max);
  };
};

const card = (n: number, rarity: Rarity, entity: string, o: Partial<PoolCard> = {}): PoolCard => ({ n, kind: 'idol', rarity, entity, ...o });
// Group G (idols a and b, its own pair), group H (idol c); every rarity from C to Gold
const POOL: PoolCard[] = [
  card(1, 'C', 'idol:a'), card(2, 'U', 'idol:a'), card(3, 'UR', 'idol:a'), card(4, 'L', 'idol:a'),
  card(5, 'C', 'idol:b'), card(6, 'U', 'idol:b'),
  card(7, 'C', 'idol:c'), card(8, 'U', 'idol:c'), card(9, 'R', 'idol:c'),
  card(10, 'C', 'idol:d'), card(11, 'U', 'idol:d'), card(12, 'R', 'idol:d'), card(13, 'SR', 'idol:d'), card(14, 'UR', 'idol:d'),
];
const rarityOf = new Map(POOL.map((c) => [c.n, c.rarity]));

describe('A11, the Gold guarantee in the draw', () => {
  it('without the flag the 5th card is rolled; with it the 5th card of every pack is Gold', () => {
    const idx = indexPool(POOL);
    let plainGold = 0;
    for (let s = 1; s <= 300; s++) {
      if (rarityOf.get(drawPack(idx, rngOf(s))[4] as number) === 'UR') plainGold++;
      const cards = drawPack(idx, rngOf(s), { pity: true });
      expect(cards).toHaveLength(PACK_SIZE);
      expect(rarityOf.get(cards[4] as number)).toBe('UR');
    }
    expect(plainGold).toBeLessThan(300);
  });
  it('a Gold card in the first four cards does not change the 5th: it is Gold anyway (card 5 of pack 30)', () => {
    const idx = indexPool(POOL);
    for (let s = 1; s <= 200; s++) expect(rarityOf.get(drawPack(idx, rngOf(s), { pity: true })[4] as number)).toBe('UR');
  });
  it('holds only while the pool has a Gold card', () => {
    const idx = indexPool(POOL.filter((c) => c.rarity !== 'UR'));
    for (let s = 1; s <= 100; s++) {
      const cards = drawPack(idx, rngOf(s), { pity: true });
      expect(cards.every((n) => rarityOf.get(n) !== 'UR')).toBe(true);
    }
  });
  it('the 5th card is never Standard', () => {
    const idx = indexPool(POOL);
    for (let s = 1; s <= 300; s++) expect(rarityOf.get(drawPack(idx, rngOf(s), { pity: s % 2 === 0 })[4] as number)).not.toBe('C');
  });
  it('PITY_UR is the 30th pack', () => {
    expect(PITY_UR).toBe(30);
  });
});

describe('A12, the missing half in the draw', () => {
  const HALVES: PoolCard[] = [
    { n: 1, kind: 'group', rarity: 'C', entity: 'group:P' }, { n: 2, kind: 'group', rarity: 'C', entity: 'group:P' },
    { n: 3, kind: 'group', rarity: 'U', entity: 'group:P' }, { n: 4, kind: 'group', rarity: 'U', entity: 'group:P' },
  ];
  it('landing on a pair of which he owns one half gives the other', () => {
    const idx = indexPool(HALVES);
    for (let s = 1; s <= 200; s++) {
      const cards = drawPack(idx, rngOf(s), { owned: new Set([1]) });
      // card 1 is owned: whenever the Standard pair comes up first, it is half 2
      const firstC = cards.find((n) => n === 1 || n === 2);
      if (firstC !== undefined && !cards.slice(0, cards.indexOf(firstC)).includes(2)) expect(firstC).toBe(2);
    }
  });
  it('also inside one pack: after one half the next draw of the pair is the other', () => {
    const idx = indexPool(HALVES);
    for (let s = 1; s <= 200; s++) {
      const cards = drawPack(idx, rngOf(s), { owned: new Set<number>() });
      for (const pair of [[1, 2], [3, 4]]) {
        const at = cards.map((n, i) => (pair.includes(n) ? i : -1)).filter((i) => i >= 0);
        if (at.length >= 2) expect(cards[at[0] as number]).not.toBe(cards[at[1] as number]);
      }
    }
  });
});

describe('A13, the timer cap in walletAt (the twin of cards_roll)', () => {
  const day = (s: string): number => +new Date(s);
  const row = (o: { stock: number; anchor: string; parisDay: string; timerToday?: number }) => ({ stock: o.stock, anchor: day(o.anchor), parisDay: o.parisDay, adsToday: 0, bonusToday: 0, ...(o.timerToday === undefined ? {} : { timerToday: o.timerToday }) });
  it('counts the refills and stops at the cap', () => {
    const w = walletAt(row({ stock: 0, anchor: '2026-11-12T05:00:00Z', parisDay: '2026-11-12', timerToday: 38 }), day('2026-11-12T09:00:00Z'), 40);
    expect(w).toMatchObject({ stock: 2, timerToday: 40, nextAt: null });
  });
  it('is unchanged without a cap (the 002 behaviour) and counts anyway', () => {
    const w = walletAt(row({ stock: 1, anchor: '2026-11-12T09:00:00Z', parisDay: '2026-11-12' }), day('2026-11-12T09:25:00Z'));
    expect(w).toMatchObject({ stock: 3, timerToday: 2, nextAt: day('2026-11-12T09:30:00Z') });
  });
  it('Paris midnight: the count restarts and the top-up is not counted', () => {
    const w = walletAt(row({ stock: 0, anchor: '2026-11-12T22:00:00Z', parisDay: '2026-11-12', timerToday: 40 }), day('2026-11-12T23:00:00Z'), 40);
    expect(w).toMatchObject({ stock: 5, timerToday: 0, parisDay: '2026-11-13' });
  });
  it('a cap of 0 closes the timer, a full stack adds nothing', () => {
    expect(walletAt(row({ stock: 0, anchor: '2026-11-12T05:00:00Z', parisDay: '2026-11-12' }), day('2026-11-12T10:00:00Z'), 0)).toMatchObject({ stock: 0, timerToday: 0, nextAt: null });
    expect(walletAt(row({ stock: 5, anchor: '2026-11-12T05:00:00Z', parisDay: '2026-11-12', timerToday: 4 }), day('2026-11-12T10:00:00Z'), 40)).toMatchObject({ stock: 5, timerToday: 4 });
  });
  it('the default is 40 a day', () => {
    expect(TIMER_PACKS_PER_DAY).toBe(40);
    expect(timerPerDay({ env: {} })).toBe(40);
    expect(timerPerDay({ env: { CARDS_TIMER_PER_DAY: '12' } })).toBe(12);
    expect(timerPerDay({ env: { CARDS_TIMER_PER_DAY: '0' } })).toBe(0);
    expect(timerPerDay({ env: { CARDS_TIMER_PER_DAY: 'abc' } })).toBe(40);
    expect(timerPerDay({ env: { CARDS_TIMER_PER_DAY: '9999' } })).toBe(500);
  });
  it('the lines of the state', () => {
    expect(timerResting({ timerLeft: 0 })).toBe(true);
    expect(timerResting({ timerLeft: 3 })).toBe(false);
    expect(timerResting({})).toBe(false);
    expect(restingLine({ timerLeft: 0, timerCap: 40, stock: 0, cap: 5 }, '01:00')).toBe('The timer has added all its packs for today (40 a day). Your stack fills up again at 01:00, your time.');
    expect(restingLine({ timerLeft: 0, timerCap: 40, stock: 0, cap: 5 })).toBe('The timer has added all its packs for today (40 a day).');
    expect(restingLine({ timerLeft: 0, timerCap: 40, stock: 5, cap: 5 })).toBeNull();
    expect(restingLine({ timerLeft: 3, timerCap: 40, stock: 0, cap: 5 })).toBeNull();
  });
});

describe('A13, the quiet hours (no push from 22:00 to 08:00 Paris)', () => {
  it('the window', () => {
    expect(QUIET_HOURS).toEqual({ from: 22, to: 8 });
  });
  // Paris is UTC+1 on 12 November 2026 and UTC+2 on 12 July 2026
  it.each([
    ['2026-11-12T20:59:59Z', false], ['2026-11-12T21:00:00Z', true], ['2026-11-12T23:30:00Z', true], ['2026-11-13T05:00:00Z', true],
    ['2026-11-13T06:59:59Z', true], ['2026-11-13T07:00:00Z', false], ['2026-11-13T12:00:00Z', false],
    ['2026-07-12T19:59:59Z', false], ['2026-07-12T20:00:00Z', true], ['2026-07-13T05:59:59Z', true], ['2026-07-13T06:00:00Z', false],
  ])('%s -> %s', (t, quiet) => {
    expect(inQuietHours(new Date(t))).toBe(quiet);
    expect(inQuietHours(+new Date(t))).toBe(quiet);
  });
});

describe('A14, craft', () => {
  it('Standard 100, Stage 150, Holo 300, Era 600, Gold 1500, Full Art 6400 (CARDS-UPGRADE-1, decision 3, on purpose: it was 200 to 3200 and no Full Art)', () => {
    expect(CRAFT_COST).toEqual({ C: 100, U: 150, R: 300, SR: 600, UR: 1500, L: 6400 });
    expect(craftCost('L')).toBe(6400);
    expect(craftCost('UR')).toBe(1500);
  });
  it('the button: short of shards, owned, a Full Art, ready', () => {
    expect(craftView('R', 100, false)).toEqual({ cost: 300, reason: 'You need 200 more shards (300 in all).' });
    expect(craftView('R', 300, false)).toEqual({ cost: 300, reason: null });
    // ADS-READY-1: kept shards (from ads) open packs only, so a craft counts the free ones.
    expect(craftView('R', 300, false, 50)).toEqual({ cost: 300, reason: 'You need 50 more free shards (300 in all). Kept shards only open packs.' });
    expect(craftView('R', 350, false, 50)).toEqual({ cost: 300, reason: null });
    expect(craftView('R', 500, true).reason).toMatch(/already have/);
    // A failed read of the kept shards: no craft is offered (the server decides which shards pay it).
    expect(craftView('R', 5000, false, 0, true)).toEqual({ cost: 300, reason: 'Your shards are still loading. Try again in a moment.' });
    expect(craftView('L', 7000, false)).toEqual({ cost: 6400, reason: null });
    expect(craftView('L', 6000, false).reason).toBe('You need 400 more shards (6400 in all).');
  });
  it('the wishlist holds 100 (138-collector.sql; it was 50)', () => {
    expect(WISHLIST_MAX).toBe(100);
  });
});

describe('the Gold note', () => {
  it('"Gold within N packs" with a progress bar value', () => {
    expect(pityLine(30)).toBe('Gold within 30 packs');
    expect(pityLine(1)).toBe('Gold within 1 pack');
    expect(pityLine(null)).toBeNull();
    expect(pityLine(undefined)).toBeNull();
    expect(pityProgress(30)).toBe(0);
    expect(pityProgress(1)).toBe(100);
    expect(pityProgress(null)).toBe(0);
    expect(pityProgress(15.5)).toBeGreaterThan(40);
  });
});

describe('B4, the main button', () => {
  const base = { stock: 0, shards: 0, adsLeft: 10, adsAvailable: true, nextMs: 432_000 };
  it('a pack in the stack: Open a pack', () => {
    expect(mainButton({ ...base, stock: 2, shards: 500 })).toEqual({ kind: 'open', label: 'Open a pack', disabled: false });
  });
  it('empty stack and 50 shards: Open with 50 shards', () => {
    expect(mainButton({ ...base, shards: 50 })).toMatchObject({ kind: 'shards', label: 'Open with 50 shards', disabled: false });
    expect(mainButton({ ...base, shards: 49 }).kind).toBe('ad');
  });
  it('else an ad is left: Watch an ad, get 50 shards (ADS-READY-1: an ad gives kept shards, the same words as the screen before the ad)', () => {
    expect(mainButton(base)).toMatchObject({ kind: 'ad', label: 'Watch an ad, get 50 shards', disabled: false });
  });
  it('else the timer: Next pack in 7:12', () => {
    expect(mainButton({ ...base, adsLeft: 0 })).toEqual({ kind: 'wait', label: 'Next pack in 7:12', disabled: true });
    expect(mainButton({ ...base, adsAvailable: false })).toMatchObject({ kind: 'wait', label: 'Next pack in 7:12' });
    expect(mainButton({ ...base, adsLeft: 0, nextMs: 59_001 }).label).toBe('Next pack in 1:00');
  });
  it('no refill coming today: the timer line says midnight', () => {
    expect(mainButton({ ...base, adsLeft: 0, nextMs: null })).toEqual({ kind: 'wait', label: 'More packs at midnight', disabled: true });
  });
  it('an ad gives 50 shards, up to CARDS_AD_REWARDS_PER_DAY (else CARDS_AD_PACKS_PER_DAY) a day (default 3): the one cap, and the odds page says it', () => {
    expect(adsPerDay({ env: {} })).toBe(3);
    expect(adsPerDay({ env: { CARDS_AD_PACKS_PER_DAY: '5' } })).toBe(5);
    expect(economySentences(40, undefined, adsPerDay({ env: { CARDS_AD_PACKS_PER_DAY: '5' } })).ad).toContain('gives 50 shards, up to 5 a day');
    expect(economySentences(40).ad).toMatch(/50 shards/);
    expect(economySentences(40).ad).not.toMatch(/gives 1 pack/);
    expect(adsPerDay({ env: { CARDS_AD_REWARDS_PER_DAY: '7', CARDS_AD_PACKS_PER_DAY: '5' } })).toBe(7);
  });
  it('PERIOD_MS is the 10 minute timer the label counts down', () => {
    expect(PERIOD_MS).toBe(600_000);
  });
});

describe('the odds page sentences', () => {
  it('say Gold and Full Art, never Ultra Rare or Legendary, and contain no dash', () => {
    const s = economySentences(40);
    const all = Object.values(s).join(' ');
    expect(all).not.toMatch(/Ultra|Legendary|Common|Uncommon/);
    expect(all).not.toMatch(new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}]`));
    expect(s.pity).toBe('After 29 packs in a row without a Gold or a Full Art card, the last card of the next pack is Gold.');
    expect(s.half).toMatch(/other half/);
    expect(s.timer).toContain('40 packs a day');
    expect(s.craft).toContain('Gold 1500');
    expect(s.craft).toContain('Full Art 6400');
    expect(s.fullArt).toBe('Every 100th pack since your last Full Art card holds a Full Art card as its last card. Crafting one does not move the count.');
    expect(s.ad).toBe("A rewarded ad you choose to watch gives 50 shards, up to 3 a day. Shards from ads open packs only, and the cards in those packs can't be traded or sold.");
    expect(economySentences(12, ['C', 'U'], 40).timer).toContain('12 packs');
  });
});

describe('ADS-READY-1 review fix 1: the main button and the odds sentence follow the reward the server gives', () => {
  const base = { stock: 0, shards: 0, adsLeft: 2, adsAvailable: true, nextMs: null } as const;
  it('shards mode (default): "Watch an ad, get 50 shards"; pack mode: "Watch an ad, get 1 pack"', () => {
    expect(mainButton(base)).toMatchObject({ kind: 'ad', label: 'Watch an ad, get 50 shards' });
    expect(mainButton({ ...base, adReward: 'shards' }).label).toBe('Watch an ad, get 50 shards');
    expect(mainButton({ ...base, adReward: 'pack' })).toMatchObject({ kind: 'ad', label: 'Watch an ad, get 1 pack' });
  });
  it('the odds page sentence: 50 shards by default, one pack in pack mode (with the old no-trade line)', () => {
    expect(economySentences(40, undefined, 3).ad).toBe("A rewarded ad you choose to watch gives 50 shards, up to 3 a day. Shards from ads open packs only, and the cards in those packs can't be traded or sold.");
    expect(economySentences(40, undefined, 3, 'pack').ad).toBe('A rewarded ad you choose to watch gives 1 pack, up to 3 a day. Packs and cards won this way cannot be traded or given.');
  });
});
