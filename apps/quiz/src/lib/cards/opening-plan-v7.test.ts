// CARDS-UPGRADE-1 lane B: the pure plan of the v7 opening, scenario by scenario of the prototype (1 pack, 5 packs, golden, guarantee, Full Art guarantee, copies, wished, all copies).
import { describe, expect, it } from 'vitest';

import { UPGRADE_COPY } from '@/lib/kpopcards/upgrade-contract';

import {
  FULL_ART_GUARANTEED, TEAR_V7, TL, arrivalToast, autoTearMs, bestIndex, cardTags, chipText, gridGeom, gridOrder, hitAt, isFling, layoutV7, oddsChip, releaseFinishes, shownAt, stackPose,
  stripPose, summaryGeom, summaryOrder, summaryText, swipeMode, swipeProgress, takeoverScale, tapAlsoAdvances, triangles, warnOf, wishedToast,
} from './opening-plan-v7';

import type { Rarity } from '@/lib/cards/types';
import type { RowV7 } from './opening-plan-v7';

const row = (r: Rarity, o: Partial<RowV7> = {}): RowV7 => ({ r, isNew: true, copy: 1, converted: false, shards: 0, kept: false, wished: false, fullArtGuarantee: false, pity: false, pair: false, name: 'Vega', ...o });
const pack = (rs: Rarity[], o: Partial<RowV7> = {}): RowV7[] => rs.map((r) => row(r, o));

describe('the timeline of each edition (MOTION-SPEC section 4)', () => {
  it('the card is shown at 470, 550, 700, 1240, 2700 and 3700 ms (CARDS-DESIGN-2)', () => {
    expect((['C', 'U', 'R', 'SR', 'UR', 'L'] as Rarity[]).map((r) => shownAt(r, true))).toEqual([470, 550, 700, 1240, 2700, 3700]);
  });
  it('a copy is shown at the same time as a new card', () => { expect(shownAt('C', false)).toBe(470); expect(shownAt('UR', false)).toBe(2700); });
  it('the hit of Gold is at 950 + 700, of Full Art at 1150 + 522', () => { expect(hitAt('UR')).toBe(1650); expect(hitAt('L')).toBeCloseTo(1672, 5); });
  it('a tap only moves on below Era; from Era up it only finishes the moment', () => {
    expect((['C', 'U', 'R', 'SR', 'UR', 'L'] as Rarity[]).map(tapAlsoAdvances)).toEqual([true, true, true, false, false, false]);
  });
  it('the dwell of Gold is 650 and of Full Art 900', () => { expect(TL.UR.dwell).toBe(650); expect(TL.L.dwell).toBe(900); });
});

describe('the tear', () => {
  it('a swipe starts after 8 px along x, a vertical move of 14 px cancels it', () => {
    expect(swipeMode(9, 1)).toBe('swipe'); expect(swipeMode(7, 0)).toBeNull(); expect(swipeMode(2, 15)).toBe('cancel'); expect(swipeMode(10, 12)).toBeNull();
  });
  it('progress only grows to 1 and a release at p .5 with speed .25 finishes', () => {
    expect(swipeProgress(0, 1, 82, 100)).toBe(1); expect(swipeProgress(0.3, -1, 10, 100)).toBeLessThan(0.3);
    expect(releaseFinishes(0.5, 0.26, 1)).toBe(true); expect(releaseFinishes(0.49, 0.9, 1)).toBe(false); expect(releaseFinishes(0.9, -0.5, 1)).toBe(false);
  });
  it('the auto tear lasts max(160, (1 - p) * 520)', () => { expect(autoTearMs(0)).toBe(520); expect(autoTearMs(0.9)).toBe(160); });
  it('a strip is still until the tear reaches it, then it peels', () => {
    expect(stripPose(0, 0, 1, 400)).toBe(''); expect(stripPose(0.2, 0, 1, 400)).toContain('rotateX(');
    expect(stripPose(0.2, 15, 1, 400)).toBe(''); expect(TEAR_V7.strips).toBe(16);
  });
});

describe('the swipe away', () => {
  it('flings over .28 of the card or fast over 24 px', () => { expect(isFling(100, 0, 320)).toBe(true); expect(isFling(80, 0.1, 320)).toBe(false); expect(isFling(30, 0.5, 320)).toBe(true); expect(isFling(20, 0.9, 320)).toBe(false); });
  it('the pile offsets by depth', () => { expect(stackPose(0)).toBe('none'); expect(stackPose(2)).toContain('translate3d(5px,10px,0)'); });
});

describe('scenario: 1 pack, all common', () => {
  const rows = pack(['C', 'C', 'C', 'C', 'C']);
  it('no warn, no spotlight, summary in draw order', () => {
    expect(warnOf(rows.map((x) => x.r))).toBeNull(); expect(bestIndex(rows.map((x) => x.r))).toBe(-1); expect(summaryOrder(rows.map((x) => x.r))).toEqual({ order: [0, 1, 2, 3, 4], bestPos: -1 });
    expect(summaryText(rows, { multi: false, demo: false }).title).toBe('5 new cards for your collection');
  });
});
describe('scenario: golden pack and Gold', () => {
  const rars: Rarity[] = ['C', 'U', 'R', 'C', 'UR'];
  it('warns UR, the best card goes to the centre', () => {
    expect(warnOf(rars)).toBe('UR'); expect(bestIndex(rars)).toBe(4);
    expect(summaryOrder(rars)).toEqual({ order: [0, 1, 4, 2, 3], bestPos: 2 });
  });
  it('the Gold guarantee joins the tags', () => { expect(cardTags(row('UR', { pity: true }), false).map((t) => t.text)).toEqual(['Gold', 'Gold guarantee']); });
});
describe('scenario: Full Art and the Full Art guarantee', () => {
  it('warns L; the guarantee card says so and the odds chip is the same as today', () => {
    expect(warnOf(['C', 'U', 'SR', 'C', 'L'])).toBe('L');
    expect(cardTags(row('L', { fullArtGuarantee: true }), false).map((t) => t.text)).toContain(FULL_ART_GUARANTEED);
    expect(oddsChip(0.3)).toBe('0.3% of cards · 1 in 333'); expect(oddsChip(null)).toBeNull();
  });
  it('the takeover scale stays between .8 and 1.3', () => {
    for (const [w, h] of [[390, 844], [1440, 900], [320, 568]] as const) { const t = takeoverScale(layoutV7(w, h)); expect(t.s).toBeGreaterThanOrEqual(0.8); expect(t.s).toBeLessThanOrEqual(1.3); }
  });
});
describe('scenario: copies, all copies, wished', () => {
  const dups = [row('C', { isNew: false, copy: 2, converted: true, shards: 1 }), row('R', { isNew: false, copy: 3, converted: true, shards: 5 })];
  it('a converted duplicate says "Duplicate: +5 shards" with the words of the spec (UX-1 GLOSS2), and one shard in the singular', () => {
    expect(UPGRADE_COPY.copyShards).toBe('Duplicate: +{n} shards');
    expect(cardTags(dups[1]!, false)[1]!.text).toBe(UPGRADE_COPY.copyShards.replace('{n}', '5')); expect(chipText(dups[1]!)).toEqual({ cls: 'dup', text: '+5 shards' });
    expect(cardTags(dups[0]!, false)[1]!.text).toBe('Duplicate: +1 shard');
    expect([arrivalToast(1, true), arrivalToast(5, true)]).toEqual(['Duplicate: +1 shard', 'Duplicate: +5 shards']);
  });
  it('a duplicate that stays says duplicate, x and what it is worth, and so do its chip and its toast (UX-1 GLOSS2)', () => {
    const c = row('U', { isNew: false, copy: 2 });
    expect(cardTags(c, false)[1]!.text).toBe('Duplicate kept · x2 · worth 2 shards'); expect(chipText(c).text).toBe('x2 duplicate');
    expect(chipText(row('U', { isNew: false, copy: 0 })).text).toBe('duplicate');
    expect([arrivalToast(1, false), arrivalToast(2, false)]).toEqual(['Duplicate worth +1 shard', 'Duplicate worth +2 shards']);
  });
  it('all duplicates: "No new cards, +N shards" when converted, "Only duplicates this time" when not, and the totals say duplicates (UX-1 GLOSS2)', () => {
    const t = summaryText(dups, { multi: false, demo: false });
    expect(t.title).toBe('No new cards, +6 shards'); expect(t.dupValue).toBe(6); expect(t.totals[1]!.parts[1]!.t).toBe('duplicates, +6 shards');
    const kept = summaryText(pack(['C', 'C'], { isNew: false, copy: 2 }), { multi: false, demo: false });
    expect(kept.title).toBe('Only duplicates this time'); expect(kept.totals[1]!.parts[1]!.t).toBe('duplicates, worth 2 shards');
    expect(summaryText([row('C', { isNew: false, copy: 2 }), row('U')], { multi: false, demo: false }).totals[1]!.parts[1]!.t).toBe('duplicate, worth 1 shard');
  });
  it('wished toast uses the spec words', () => { expect(wishedToast('Vega', 'R')).toBe('Wishlist card: Vega, Holo. Off your list.'); });
  it('the demo summary has no count', () => { const t = summaryText(pack(['C', 'U']), { multi: false, demo: true }); expect(t.title).toBe('Your demo pack'); expect(t.totals).toHaveLength(1); });
});
describe('scenario: 5 packs', () => {
  const rars: Rarity[] = Array.from({ length: 25 }, (_, i) => (i === 18 ? 'UR' : i % 7 === 0 ? 'R' : 'C'));
  const rows = rars.map((r, i) => row(r, { isNew: i % 3 !== 0 }));
  it('the grid orders best first, then new, then draw order', () => {
    const o = gridOrder(rows); expect(o[0]!.c.r).toBe('UR'); expect(o).toHaveLength(25);
    for (let k = 1; k < o.length; k++) expect(['C', 'U', 'R', 'SR', 'UR', 'L'].indexOf(o[k - 1]!.c.r)).toBeGreaterThanOrEqual(['C', 'U', 'R', 'SR', 'UR', 'L'].indexOf(o[k]!.c.r));
  });
  it('the grid fits in 5 columns on a phone and 10 on a desktop, inside the screen', () => {
    for (const [w, h] of [[390, 844], [1440, 900]] as const) { const L = layoutV7(w, h); const g = gridGeom(L, 25); expect(g.cols).toBe(w >= 900 ? 10 : 5); expect(g.bottom).toBeLessThan(h); expect(g.pos[24]!.x + g.w).toBeLessThanOrEqual(w); }
  });
  it('the summary row fits the screen', () => {
    for (const [w, h] of [[390, 844], [1440, 900]] as const) { const L = layoutV7(w, h); const g = summaryGeom(L, 5, 2); expect(g.actY + 56).toBeLessThan(h); expect(g.pos[0]!.x - g.w / 2).toBeGreaterThanOrEqual(0); }
  });
});
describe('the shards mesh', () => {
  it('24 triangles', () => { let s = 7; const r = (a: number, b: number): number => { s = (s * 16807) % 2147483647; return a + (s / 2147483647) * (b - a); }; expect(triangles(r)).toHaveLength(24); });
});
