import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { summaryMountPlan } from './opening-plan-v7';

describe('summaryMountPlan: the summary mounts one piece per frame', () => {
  it('motion: cards in order, the words of the summary after the second card', () => {
    expect(summaryMountPlan(5, false)).toEqual([0, 1, 'announce', 2, 3, 4]);
  });
  it('reduced motion: everything at once, the words first', () => {
    expect(summaryMountPlan(5, true)).toEqual(['announce', 0, 1, 2, 3, 4]);
  });
  it('every card is mounted exactly once, in order, for any pack size', () => {
    for (const n of [0, 1, 2, 3, 5, 10]) for (const red of [false, true]) {
      const p = summaryMountPlan(n, red);
      expect(p.filter((x) => x === 'announce')).toHaveLength(1);
      expect(p.filter((x): x is number => x !== 'announce')).toEqual(Array.from({ length: n }, (_, k) => k));
    }
  });
});

describe('toSummary: reads before writes', () => {
  const src = readFileSync(join(__dirname, '../../components/cards/v7-engine.tsx'), 'utf8');
  const start = src.indexOf('private toSummary(): void {');
  const body = src.slice(start, src.indexOf('private heldDown(', start));
  it('reads every rect (readSummarySources) before the first style write, and never again in the body', () => {
    const read = body.indexOf('this.readSummarySources()');
    expect(read).toBeGreaterThan(0);
    for (const w of ['this.takeoverOut()', 'this.fade(', 'this.n.allBtn.hidden', 'this.bumpPill()', 'el(\'div\', \'sum\')']) expect(body.indexOf(w)).toBeGreaterThan(read);
    expect(body.match(/getBoundingClientRect\(\)/g) ?? []).toHaveLength(1); // only the one in the burst of the best card, run later
  });
  it('mounts the cards through mountCard, one frame each, not in a forEach of the click', () => {
    expect(body).toContain('this.runSumSteps(summaryMountPlan(');
    expect(body).not.toMatch(/order\.forEach\(/);
  });
});
