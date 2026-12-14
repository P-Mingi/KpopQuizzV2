// AUTOMOD-1b AM1-08: the time cap of filterText, tested with an injected clock (never wall time).
import { describe, expect, it } from 'vitest';

import { allOn, buildTermSet, compileNames, DEFAULT_FILTER_ROWS, filterText, FILTER_BUDGET_MS } from './index';
import { ruleDef } from './rules';

const TERMS = buildTermSet([{ term: 'kys', action: 'block' }], allOn(DEFAULT_FILTER_ROWS));
const NAMES = compileNames(['BTS', 'Jungkook']);
const ctx = (extra: Record<string, unknown> = {}) => ({ site: 'kpop', channel: 'chat', tier: 'member', terms: TERMS, names: NAMES, titles: [], ...extra }) as never;

/** A clock that moves `step` milliseconds at every read, and counts the reads. */
function stepClock(step: number): { now: () => number; reads: () => number } {
  let t = 0;
  let n = 0;
  return { now: () => { n++; t += step; return t; }, reads: () => n };
}
/** A clock that is on time for the first `fine` reads and far past the budget after. */
function lateClock(fine: number): { now: () => number; reads: () => number } {
  let n = 0;
  return { now: () => (++n <= fine ? 0 : 10_000), reads: () => n };
}

describe('AM1-08: the time cap', () => {
  it('is a registered rule that starts on, and the default budget is 50 ms', () => {
    expect(ruleDef('automod_budget')?.defaultMode).toBe('on');
    expect(FILTER_BUDGET_MS).toBe(50);
  });

  it('a text that is scanned in time is judged as before', () => {
    const c = stepClock(0);
    const r = filterText('i love this song so much', ctx({ now: c.now }));
    expect(r.verdict).toBe('pass');
    expect(c.reads()).toBeGreaterThan(5);
  });

  it('a clock past the budget at the first look holds the text with reason automod_budget (fail closed) and stops scanning', () => {
    const c = lateClock(1);
    const r = filterText('i love this song so much', ctx({ now: c.now }));
    expect(r.verdict).toBe('hold');
    expect(r.reason).toBe('automod_budget');
    expect(r.priority).toBe('P1');
    expect(r.hits.map((h) => h.reason)).toEqual(['automod_budget']);
    expect(c.reads()).toBe(2); // the start and the first look: nothing was scanned after it
  });

  it('what was found before the cap stays: a contact block is not softened to a hold', () => {
    const c = lateClock(3);
    const r = filterText('my number is 0612345678', ctx({ now: c.now }));
    expect(r.verdict).toBe('block');
    expect(r.hits.map((h) => h.reason)).toContain('automod_budget');
    expect(r.hits.some((h) => h.category === 'contact')).toBe(true);
  });

  it('the budget is a parameter: a step of 4 ms per look holds with a budget of 10 ms and not with 1000 ms', () => {
    expect(filterText('hello everyone', ctx({ now: stepClock(4).now, budgetMs: 10 })).reason).toBe('automod_budget');
    expect(filterText('hello everyone', ctx({ now: stepClock(4).now, budgetMs: 1000 })).verdict).toBe('pass');
  });

  it('with the rule off there is no cap, in shadow the engine stops but only records it', () => {
    expect(filterText('hello everyone', ctx({ now: lateClock(1).now, ruleModes: { automod_budget: 'off' } })).verdict).toBe('pass');
    const sh = filterText('hello everyone', ctx({ now: lateClock(1).now, ruleModes: { automod_budget: 'shadow' } }));
    expect(sh.verdict).toBe('pass');
    expect(sh.shadow?.map((h) => h.reason)).toEqual(['automod_budget']);
  });

  it('the default clock (performance.now) does not hold a normal text, even a 1000 character one', () => {
    const big = 'lol that was the best stage ever, did you see the dance break? '.repeat(16).slice(0, 1000);
    expect(filterText(big, ctx()).verdict).toBe('pass');
  });
});
