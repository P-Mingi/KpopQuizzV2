import { describe, expect, it } from 'vitest';
import { PERCENTILE_MIN_PLAYS, beatLine, beatText, isFirstPlay, percentileFloor } from './beat-line';

describe('KQ-FIX-1 P7, the percentile floor', () => {
  it('shows a percentile only from 30 plays', () => {
    expect(PERCENTILE_MIN_PLAYS).toBe(30);
    expect(percentileFloor(64, 29)).toBeNull();
    expect(percentileFloor(64, 30)).toBe(64);
    expect(percentileFloor(64, 4210)).toBe(64);
  });
  it('a missing or broken percentile or play count shows nothing (never a made-up 50)', () => {
    expect(percentileFloor(null, 500)).toBeNull();
    expect(percentileFloor(undefined, 500)).toBeNull();
    expect(percentileFloor(64, null)).toBeNull();
    expect(percentileFloor(64, undefined)).toBeNull();
    expect(percentileFloor(Number.NaN, 500)).toBeNull();
    expect(percentileFloor(101, 500)).toBeNull();
    expect(percentileFloor(-1, 500)).toBeNull();
    expect(percentileFloor('64', 500)).toBeNull();
  });
  it('the first play is the one that brings the play count to 1', () => {
    expect(isFirstPlay(1)).toBe(true);
    expect(isFirstPlay(2)).toBe(false);
    expect(isFirstPlay(0)).toBe(false);
    expect(isFirstPlay(null)).toBe(false);
    expect(isFirstPlay(undefined)).toBe(false);
  });
});

describe('KQ-FIX-1 P7, the line under the score', () => {
  it('a perfect score says Perfect score, even with a percentile or on a first play', () => {
    expect(beatLine({ score: 10, max: 10, percentile: 71, firstPlay: false })).toEqual({ kind: 'perfect' });
    expect(beatLine({ score: 10, max: 10, percentile: null, firstPlay: true })).toEqual({ kind: 'perfect' });
  });
  it('the first play of a quiz says so, not "You beat 0%"', () => {
    expect(beatLine({ score: 3, max: 10, percentile: null, firstPlay: true })).toEqual({ kind: 'first' });
  });
  it('otherwise the floored percentile, or nothing', () => {
    expect(beatLine({ score: 7, max: 10, percentile: 64, firstPlay: false })).toEqual({ kind: 'beat', pct: 64 });
    expect(beatLine({ score: 7, max: 10, percentile: null, firstPlay: false })).toBeNull();
  });
  it('a quiz with no maximum is never perfect', () => {
    expect(beatLine({ score: 0, max: 0, percentile: null, firstPlay: false })).toBeNull();
  });
  it('the text lines, plain words with no dash', () => {
    expect(beatText({ kind: 'perfect' })).toBe('Perfect score');
    expect(beatText({ kind: 'first' })).toBe('First play of this quiz');
    expect(beatText({ kind: 'beat', pct: 64 })).toBe('You beat 64% of players');
    expect(beatText(null)).toBeNull();
    for (const l of [{ kind: 'perfect' }, { kind: 'first' }, { kind: 'beat', pct: 5 }] as const) expect(beatText(l)).not.toMatch(/[\u2013\u2014\u2026]/);
  });
});
