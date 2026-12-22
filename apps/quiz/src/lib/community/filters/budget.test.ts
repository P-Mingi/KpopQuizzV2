// AUTOMOD-1b AM1-08: the time cap of filterText, tested with an injected clock (never wall time).
import { describe, expect, it } from 'vitest';

import { allOn, buildTermSet, compileNames, DEFAULT_FILTER_ROWS, filterBudgetMs, filterText, FILTER_BUDGET_MS, FILTER_BUDGET_MS_PER_1000_CHARS, resetColdRuns } from './index';
import { ruleDef } from './rules';

const TERMS = buildTermSet([{ term: 'kys', action: 'block' }], allOn(DEFAULT_FILTER_ROWS));
const NAMES = compileNames(['BTS', 'Jungkook']);
// The engine has no cap of its own: the call site passes it. These tests pass the chat cap the way chat-http does.
const ctx = (extra: Record<string, unknown> = {}) => ({ site: 'kpop', channel: 'chat', tier: 'member', terms: TERMS, names: NAMES, titles: [], budgetMs: FILTER_BUDGET_MS, ...extra }) as never;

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
  it('is a registered rule that starts on, and the chat budget is 10 ms', () => {
    expect(ruleDef('automod_budget')?.defaultMode).toBe('on');
    expect(FILTER_BUDGET_MS).toBe(10);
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

  it('a link off the list is refused even when the budget is spent at the first look: the link rule runs before the clock', () => {
    for (const channel of ['chat', 'board', 'comment'] as const) {
      const r = filterText('see https://not-listed.example/page', ctx({ channel, now: lateClock(1).now }));
      expect(r.verdict).toBe('block');
      expect(r.category).toBe('link');
      expect(r.reason).toBe('link_not_listed');
      expect(r.hits.map((h) => h.reason)).toContain('automod_budget');
    }
    expect(filterText('see https://not-listed.example/page', ctx({ tier: 'new', now: lateClock(1).now })).reason).toBe('link_new_member');
  });

  it('a link, a digit or an at sign make a new kind of text with its own first runs (their regexes compile then)', () => {
    resetColdRuns();
    const slowFirst = (): { now: () => number } => { let t = 0; return { now: () => (t += 50) }; };
    for (const t of ['plain text one', 'plain text two']) expect(filterText(t, ctx({ now: slowFirst().now, coldPause: true })).reason).not.toBe('automod_budget');
    expect(filterText('plain text three', ctx({ now: slowFirst().now, coldPause: true })).reason).toBe('automod_budget');
    expect(filterText('plain text with 4 words', ctx({ now: slowFirst().now, coldPause: true })).reason).not.toBe('automod_budget');
    expect(filterText('plain text for @someone', ctx({ now: slowFirst().now, coldPause: true })).reason).not.toBe('automod_budget');
    expect(filterText('plain text www.youtube.com/watch', ctx({ now: slowFirst().now, coldPause: true })).reason).not.toBe('automod_budget');
    resetColdRuns();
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

  it('with no budgetMs the engine has no cap: a clock far past any budget does not hold the text', () => {
    const c = lateClock(1);
    const r = filterText('i love this song so much', { site: 'kpop', channel: 'chat', tier: 'member', terms: TERMS, names: NAMES, titles: [], now: c.now } as never);
    expect(r.verdict).toBe('pass');
    expect(r.reason).not.toBe('automod_budget');
  });

  it('the first runs of a stage are paused: a clock that is slow only in the first call does not hold it, a later slow call does', () => {
    resetColdRuns();
    const slowFirst = (): { now: () => number } => { let t = 0; return { now: () => (t += 50) }; };
    // With coldPause the 50 ms per look of the first two runs of every stage is not counted against 10 ms.
    expect(filterText('cold text one', ctx({ now: slowFirst().now, coldPause: true })).reason).not.toBe('automod_budget');
    expect(filterText('cold text two', ctx({ now: slowFirst().now, coldPause: true })).reason).not.toBe('automod_budget');
    // The third run of the same stages is counted.
    expect(filterText('cold text three', ctx({ now: slowFirst().now, coldPause: true })).reason).toBe('automod_budget');
    // A new kind of text (another script) has its own first runs.
    expect(filterText('\u043f\u0440\u0438\u0432\u0435\u0442 \u0432\u0441\u0435\u043c', ctx({ now: slowFirst().now, coldPause: true })).reason).not.toBe('automod_budget');
    // An injected clock without coldPause stays a plain clock.
    resetColdRuns();
    expect(filterText('cold text four', ctx({ now: slowFirst().now })).reason).toBe('automod_budget');
  });

  it('the chat keeps 10 ms whatever the length; a post, a comment and the rest scale with the length, never under 10 ms', () => {
    expect(FILTER_BUDGET_MS_PER_1000_CHARS).toBe(10);
    for (const c of ['chat', 'event'] as const) {
      expect(filterBudgetMs(c, 5)).toBe(10);
      expect(filterBudgetMs(c, 20000)).toBe(10);
    }
    for (const c of ['board', 'comment', 'mod', 'gif_alt'] as const) {
      expect(filterBudgetMs(c, 0)).toBe(10);
      expect(filterBudgetMs(c, 1000)).toBe(10);
      expect(filterBudgetMs(c, 1001)).toBe(20);
      expect(filterBudgetMs(c, 2000)).toBe(20);
    }
    expect(filterBudgetMs('board', 20000)).toBe(200);
    expect(filterBudgetMs('board', 19999)).toBe(200);
  });

  it('the board budget for 20000 characters is the scaled value: a clock of 4 ms per look holds a chat text and not a 20000 character post', () => {
    const post = 'i love this song so much, the choreography is so clean. '.repeat(400).slice(0, 20000);
    expect(post.length).toBe(20000);
    // The same clock and the same text: the chat holds it (10 ms), the board does not (200 ms).
    expect(filterText(post, ctx({ channel: 'chat', now: stepClock(4).now, budgetMs: filterBudgetMs('chat', post.length) })).reason).toBe('automod_budget');
    expect(filterText(post, ctx({ channel: 'board', now: stepClock(4).now, budgetMs: filterBudgetMs('board', post.length) })).reason).not.toBe('automod_budget');
    // And the scaled value is the edge: a clock that is past 200 ms at the first look holds the post.
    expect(filterText(post, ctx({ channel: 'board', now: lateClock(1).now, budgetMs: filterBudgetMs('board', post.length) })).reason).toBe('automod_budget');
    const edge = (limit: number): { now: () => number } => { let n = 0; return { now: () => (++n <= 1 ? 0 : limit) }; };
    expect(filterText(post, ctx({ channel: 'board', now: edge(200).now, budgetMs: filterBudgetMs('board', post.length) })).reason).not.toBe('automod_budget');
    expect(filterText(post, ctx({ channel: 'board', now: edge(201).now, budgetMs: filterBudgetMs('board', post.length) })).reason).toBe('automod_budget');
    expect(filterText(post, ctx({ channel: 'comment', now: edge(201).now, budgetMs: filterBudgetMs('comment', post.length) })).reason).toBe('automod_budget');
  });
});
