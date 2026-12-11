// Lot CARDS-LADDER-6: the plan of a subject, on invented rows: the owner's rule of 119 with the fallback ranked last, the Full Art on a photo of its own, the
// days, the free slots, one fallback row per photo, a group Gold in its numbered parts.
import { describe, expect, it } from 'vitest';

import { planGroup, planIdol, type Cand, type IdolPlanIn } from './ladder6-plan';

const live = (id: number, o: Partial<IdolPlanIn['live'][number]> = {}): IdolPlanIn['live'][number] => ({ id, look: 4, stage: false, day: `2025-01-${String(10 + id).padStart(2, '0')}`, w: 1500, h: 2200, fx: 50, fy: 30, sha1: `s${id}`, ...o });
const file = (n: number, o: Partial<Cand> = {}): Cand => ({ ref: `n${n}`, kind: 'new', id: null, key: `k${n}`, look: 4, stage: false, day: `2025-03-${String(10 + n).padStart(2, '0')}`, w: 1500, h: 2200, fx: 50, fy: 30, zoom: null, px: 1295, parts: null, ...o });
const base = (o: Partial<IdolPlanIn> = {}): IdolPlanIn => ({ missing: ['U', 'R', 'SR', 'UR', 'L'], live: [live(1)], inPacks: new Set([1]), inPackDays: new Set(['2025-01-11']), files: [], freeSlots: 5, rowsOf: () => 1, ...o });

describe('planIdol', () => {
  it('fills every missing edition from reviewed files, the best look on the rarest', () => {
    const r = planIdol(base({ files: [file(1, { look: 3 }), file(2, { look: 5 }), file(3, { look: 4 }), file(4, { look: 3, stage: true }), file(5, { look: 3 })], twins: false }));
    expect(r.dropped).toEqual([]);
    expect(r.assign.L!.look).toBe(5);
    expect(r.assign.U!.stage).toBe(true);
  });
  it('the fallback fills the lowest editions only, and the Full Art keeps a photo of its own', () => {
    const r = planIdol(base({ missing: ['C', 'U', 'R', 'SR', 'UR'], live: [live(1), live(2)], inPacks: new Set(), inPackDays: new Set(), files: [file(1, { look: 5 })], rowsOf: () => 1 }));
    expect(r.dropped).toEqual([]);
    const kinds = Object.fromEntries(Object.entries(r.assign).map(([k, v]) => [k, v!.kind]));
    expect(kinds.R).not.toBe('twin');
    expect(Object.values(r.assign).filter((c) => c!.kind === 'twin').length).toBeGreaterThanOrEqual(1);
    const L = planIdol(base({ missing: ['L'], live: [live(1)], inPacks: new Set([1]), files: [], rowsOf: () => 1 }));
    expect(L.assign.L?.kind).toBe('twin');
  });
  it('never two real photos of one day, never the day of a card in the packs', () => {
    const r = planIdol(base({ missing: ['U', 'R'], files: [file(1, { day: '2025-01-11' }), file(2, { day: '2025-05-05', look: 3 }), file(3, { day: '2025-05-05', look: 5 })], twins: false }));
    const days = Object.values(r.assign).map((c) => c!.day);
    expect(new Set(days).size).toBe(days.length);
    expect(days).not.toContain('2025-01-11');
    expect(r.assign.U!.look).toBe(5);
    expect(r.dropped).toEqual(['R']);
  });
  it('never more new rows than free slots, and at most one twin per photo', () => {
    const r = planIdol(base({ missing: ['C', 'U', 'R', 'SR'], live: [live(1), live(2)], inPacks: new Set(), inPackDays: new Set(), freeSlots: 2, files: [file(1), file(2), file(3)] }));
    const fresh = Object.values(r.assign).filter((c) => c!.kind !== 'live');
    expect(fresh.length).toBeLessThanOrEqual(2);
    const twinSources = Object.values(r.assign).filter((c) => c!.kind === 'twin').map((c) => c!.src);
    expect(new Set(twinSources).size).toBe(twinSources.length);
    // a photo that already has two rows gives no twin
    const none = planIdol(base({ missing: ['C'], live: [live(1)], inPacks: new Set([1]), inPackDays: new Set(), rowsOf: () => 2 }));
    expect(none.dropped).toEqual(['C']);
  });
});

describe('planGroup', () => {
  const g = (parts: 2 | 3, look: number, n: number): Cand => ({ ref: `n${n}`, kind: 'new', id: null, key: `g${n}`, look, stage: false, day: `2025-02-${10 + n}`, w: 4000, h: 1700, fx: 50, fy: 50, zoom: null, px: 900, parts });
  const input = { fixedParts: null, live: [], inPacks: new Set<number>(), inPackDays: new Set<string>(), files: [g(2, 3, 1), g(3, 5, 2)], freeSlots: 3 };
  it('the best look gives the Gold and its parts', () => expect(planGroup(input).parts).toBe(3));
  it('numbered Gold cards fix the parts', () => expect(planGroup({ ...input, fixedParts: 2 }).pick?.key).toBe('g1'));
  it('no free slot and no photo give a reason', () => {
    expect(planGroup({ ...input, freeSlots: 0 }).why).toMatch(/no free slot/);
    expect(planGroup({ ...input, files: [] }).why).toMatch(/no group photo passes/);
  });
});
