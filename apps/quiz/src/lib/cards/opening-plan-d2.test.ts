// CARDS-DESIGN-2 lane OPEN: the pure part of the new opening (step plan, truthful tells, timings, rarity line, ladder, summary head).
import { describe, expect, it } from 'vitest';

import { RARITIES } from '@/lib/cards/rules';

import {
  AFTER_HIT, EXTRA_BUDGET, MAX_GESTURES, SPEC, announce, chipsLine, copyFate, progressChips, dwellMs, edgeLightMs, edgesLeft, extraMs, firstLine, gestureCount, headline, hitMs, ladderAt, ladderLine,
  oneIn, ownedBeforeByRarity, promiseHolds, rarityLine, revealOrder, shownMs, tapAdvances, tellsOf,
} from './opening-plan-d2';

import type { Rarity } from '@/lib/cards/types';

const all5 = (): Rarity[][] => {
  const out: Rarity[][] = [];
  const rec = (acc: Rarity[]): void => { if (acc.length === 5) { out.push(acc); return; } for (const r of RARITIES) rec([...acc, r]); };
  rec([]);
  return out;
};

describe('the step plan', () => {
  it('shows the cards by ascending rarity, keeping the draw order inside a rarity', () => {
    expect(revealOrder(['R', 'C', 'UR', 'C', 'U'])).toEqual([1, 3, 4, 0, 2]);
    expect(revealOrder(['U', 'U', 'C', 'U', 'C'])).toEqual([2, 4, 0, 1, 3]);
  });
  it('the best card is last for every possible pack, and the order is a permutation', () => {
    for (const p of all5()) {
      const o = revealOrder(p);
      expect([...o].sort()).toEqual([0, 1, 2, 3, 4]);
      const ks = o.map((i) => RARITIES.indexOf(p[i]!));
      expect(ks).toEqual([...ks].sort((a, b) => a - b));
    }
  });
  it('one pack takes at most 7 gestures, Reveal all takes 2', () => {
    expect(gestureCount(5)).toBe(7);
    expect(gestureCount(5)).toBeLessThanOrEqual(MAX_GESTURES);
    expect(gestureCount(5, { revealAll: true })).toBe(2);
  });
  it('a tap moves on below Era only', () => {
    expect(RARITIES.map(tapAdvances)).toEqual([true, true, true, false, false, false]);
  });
});

describe('the timings per edition', () => {
  it('is the table of the design', () => {
    expect(RARITIES.map(shownMs)).toEqual([470, 550, 700, 1240, 2700, 3700]);
    expect(RARITIES.map(dwellMs)).toEqual([120, 120, 150, 400, 650, 900]);
  });
  it('escalates: each step is at least 15 percent longer than the one before, from Stage up', () => {
    for (let i = 1; i < RARITIES.length; i++) expect(shownMs(RARITIES[i]!)).toBeGreaterThanOrEqual(shownMs(RARITIES[i - 1]!) * 1.15);
  });
  it('the face is seen before the card can be swiped, and a charge is never longer than the whole moment', () => {
    for (const r of RARITIES) { expect(hitMs(r)).toBeLessThan(SPEC[r].shown); expect(SPEC[r].charge + SPEC[r].flip).toBeLessThan(SPEC[r].shown); }
  });
  it('stays inside the budget of the design (Gold +3 s, Full Art +5 s)', () => {
    for (const r of ['UR', 'L'] as Rarity[]) expect(extraMs(r)).toBeLessThanOrEqual(EXTRA_BUDGET[r]!);
  });
  it('the edge light flares inside the flip of Gold and Full Art only', () => {
    expect(edgeLightMs('C')).toBeNull();
    for (const r of ['UR', 'L'] as Rarity[]) { const t = edgeLightMs(r)!; expect(t).toBeGreaterThan(SPEC[r].charge); expect(t).toBeLessThan(SPEC[r].charge + SPEC[r].flip); }
  });
  it('NEW is quieter than the rarity: it comes after the line, a tick below Holo and a stamp from Holo', () => {
    for (const r of RARITIES) expect(AFTER_HIT[r].mark).toBeGreaterThan(AFTER_HIT[r].line - (RARITIES.indexOf(r) < 2 ? 40 : 0));
    expect(RARITIES.map((r) => AFTER_HIT[r].markKind)).toEqual(['tick', 'tick', 'stamp', 'stamp', 'stamp', 'stamp']);
  });
});

describe('the truthful tells', () => {
  it('no tell is higher than what the pack holds, in any of the 7776 packs', () => {
    for (const p of all5()) {
      const best = Math.max(...p.map((r) => RARITIES.indexOf(r)));
      const t = tellsOf(p, false);
      expect(t.leak).toBe(best >= 4);
      expect(t.light === 'warm').toBe(best >= 4);
      expect(t.prismAtMs !== null).toBe(best === 5);
      expect(t.edges).toBe(p.filter((r) => RARITIES.indexOf(r) >= 2).length);
      expect(promiseHolds(t.leak ? 'UR' : null, p)).toBe(true);
    }
  });
  it('the pearl of a Golden pack is an identity: warm only when a Gold is really inside', () => {
    expect(tellsOf(['C', 'U', 'C', 'U', 'R'], true).light).toBe('pearl');
    expect(tellsOf(['C', 'U', 'C', 'U', 'UR'], true).light).toBe('warm');
    expect(tellsOf(['C', 'U', 'C', 'U', 'R'], false).light).toBe('neutral');
  });
  it('the foil edges under the pile only count cards still to come', () => {
    const p: Rarity[] = ['C', 'R', 'U', 'SR', 'UR'];
    expect([0, 1, 2, 3, 4, 5].map((k) => edgesLeft(p, k))).toEqual([3, 3, 3, 2, 1, 0]);
  });
  it('a promise above the best card left is refused', () => {
    expect(promiseHolds('UR', ['C', 'R'])).toBe(false);
    expect(promiseHolds('UR', ['C', 'L'])).toBe(true);
    expect(promiseHolds(null, [])).toBe(true);
  });
});

describe('a copy', () => {
  it('shatters only when the server turned it into shards, and a Gold or Full Art copy never shatters', () => {
    expect(copyFate({ r: 'C', isNew: true })).toBe('new');
    expect(copyFate({ r: 'C', isNew: false, copy: 2 })).toBe('keep');
    expect(copyFate({ r: 'C', isNew: false, converted: true })).toBe('shatter');
    expect(copyFate({ r: 'SR', isNew: false, converted: true })).toBe('shatter');
    expect(copyFate({ r: 'UR', isNew: false, converted: true })).toBe('convert');
    expect(copyFate({ r: 'L', isNew: false, converted: true })).toBe('convert');
    for (const r of RARITIES) for (const converted of [true, false]) expect(['shatter']).not.toContain(RARITIES.indexOf(r) >= 4 ? copyFate({ r, isNew: false, converted }) : 'x');
  });
});

describe('the rarity line', () => {
  it('is computed from the real odds', () => {
    expect(oneIn('R')).toBe(10);
    expect(oneIn('SR')).toBe(22);
    expect(oneIn('UR')).toBe(83);
    expect(oneIn('L')).toBe(333);
    expect(rarityLine('UR')).toBe('Gold, 1 in 83 cards');
    expect(rarityLine('L')).toBe('Full Art, 1 in 333 cards');
    expect(rarityLine('L', 0.5)).toBe('Full Art, 1 in 200 cards');
    expect(rarityLine('U')).toBeNull();
  });
  it('says "Your first Gold" for the first new Gold only', () => {
    const rows = [{ r: 'C' as Rarity, isNew: true }, { r: 'UR' as Rarity, isNew: true }];
    expect(firstLine(rows, 1, {})).toBe('Your first Gold');
    expect(firstLine(rows, 1, { UR: 1 })).toBeNull();
    expect(firstLine(rows, 0, {})).toBeNull();
    expect(firstLine([{ r: 'UR', isNew: false }], 0, {})).toBeNull();
    expect(firstLine([{ r: 'R', isNew: true }, { r: 'R', isNew: true }], 1, {})).toBeNull();
  });
  it('counts what was owned before the pack', () => {
    const cat = [{ n: 1, rarity: 'C' as Rarity }, { n: 2, rarity: 'UR' as Rarity }, { n: 3, rarity: 'UR' as Rarity }];
    expect(ownedBeforeByRarity(cat, (n) => n !== 1, new Set([2]))).toEqual({ UR: 1 });
  });
  it('the ladder never spoils a card still to come', () => {
    const subj = [{ n: 1, rarity: 'C' as Rarity }, { n: 2, rarity: 'U' as Rarity }, { n: 3, rarity: 'UR' as Rarity }];
    const has = (): boolean => true;
    const fresh = new Set([2, 3]);
    expect(ladderAt(subj, has, fresh, new Set()).owned).toEqual(['C']);
    expect(ladderAt(subj, has, fresh, new Set([2])).owned).toEqual(['C', 'U']);
    expect(ladderAt(subj, has, fresh, new Set([2, 3])).exists).toEqual(['C', 'U', 'UR']);
    expect(ladderLine('Felix', 3, 6)).toBe('Felix · 3 of 6 editions');
    expect(ladderLine('Felix', 1, 1)).toBe('Felix · 1 of 1 edition');
  });
  it('announces a hit for a screen reader', () => {
    expect(announce('UR', 'Yeji', 'ITZY', { isNew: true, first: 'Your first Gold' })).toBe('Gold, 5 of 6, Yeji, ITZY, new, Your first Gold');
    expect(announce('C', 'Vega', null, { isNew: false, copy: 3 })).toBe('Standard, 1 of 6, Vega, duplicate, you have 3');
    expect(announce('C', 'Vega', null, { isNew: false })).toBe('Standard, 1 of 6, Vega, duplicate');
  });
});

describe('the summary', () => {
  it('names the best card from Holo up, and counts below', () => {
    const rows = [{ r: 'C' as Rarity, isNew: true, name: 'A', group: null }, { r: 'UR' as Rarity, isNew: true, name: 'Yeji', group: 'ITZY' }];
    expect(headline(rows, { demo: false, first: 'Your first Gold' })).toEqual({ chip: 'UR', title: 'Yeji, ITZY', sub: 'Your first Gold · 1 in 83 cards' });
    const low = [{ r: 'C' as Rarity, isNew: true, name: 'A', group: null }, { r: 'U' as Rarity, isNew: false, name: 'B', group: null }];
    expect(headline(low, { demo: false, first: null })).toEqual({ chip: null, title: '1 new card for your binder', sub: 'Best this time: Stage' });
  });
  it('leaves out the parts that are zero, and the guarantee reset line is gone', () => {
    expect(chipsLine([{ r: 'C', isNew: true }, { r: 'C', isNew: false, converted: true }, { r: 'R', isNew: false }], { demo: false })).toEqual(['1 new', '1 duplicate kept', '+1 shard']);
    expect(chipsLine([{ r: 'C', isNew: true }], { demo: true })).toEqual([]);
  });
});
describe('the progress chips of the summary (U1 W1)', () => {
  const sections = [{ id: 'itzy', name: 'ITZY', ns: [1, 2, 3, 4, 5, 6] }, { id: 'txt', name: 'TOMORROW X TOGETHER', ns: [10, 11] }];
  const rarity = (n: number): Rarity => (n === 10 ? 'L' : n >= 5 ? 'UR' : 'C');
  it('counts the section like the binder, with what this pack added, then the row of the edition', () => {
    const owned = new Set([1, 2, 5]);
    expect(progressChips({ n: 5, rarity: 'UR' }, sections, rarity, (n) => owned.has(n), new Set([2, 5]))).toEqual([{ text: 'ITZY 3 of 6 (+2)', section: 'itzy' }, { text: 'Gold row 1 of 2 (+1)', section: 'itzy' }]);
  });
  it('counts a card of this pack even before the binder has it, and writes no (+0)', () => {
    expect(progressChips({ n: 1, rarity: 'C' }, sections, rarity, () => false, new Set([1]))).toEqual([{ text: 'ITZY 1 of 6 (+1)', section: 'itzy' }]);
    expect(progressChips({ n: 1, rarity: 'C' }, sections, rarity, (n) => n === 1, new Set())).toEqual([{ text: 'ITZY 1 of 6', section: 'itzy' }]);
  });
  it('a second chip that would not fit beside the first is left out; a card with no section has no chip', () => {
    expect(progressChips({ n: 10, rarity: 'L' }, sections, rarity, () => true, new Set([10]))).toHaveLength(1);
    expect(progressChips({ n: 99, rarity: 'L' }, sections, rarity, () => true, new Set())).toEqual([]);
  });
});
