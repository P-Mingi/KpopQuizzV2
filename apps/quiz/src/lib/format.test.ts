// UX-1 W14 (prototype D): numbers exact with a comma, "k" only in narrow tiles from 10,000; dates "Dec 13", the year only for another year.
import { describe, expect, it } from 'vitest';

import { formatCount as utilsCount } from '@/lib/utils';

import { formatCount, formatDay, formatTileCount } from './format';

const NOW = Date.UTC(2026, 11, 14, 12);

describe('number and date formats', () => {
  it('counts: the exact number with a comma for thousands', () => {
    expect(formatCount(1275)).toBe('1,275');
    expect(formatCount(5217)).toBe('5,217');
    expect(formatCount(312)).toBe('312');
    expect(formatCount(16497)).toBe('16,497');
  });

  it('narrow tiles: exact under 10,000, "k" and "M" from 10,000', () => {
    expect(formatTileCount(5217)).toBe('5,217');
    expect(formatTileCount(9999)).toBe('9,999');
    expect(formatTileCount(10_000)).toBe('10k');
    expect(formatTileCount(16_497)).toBe('16.5k');
    expect(formatTileCount(999_960)).toBe('1M');
    expect(formatTileCount(1_250_000)).toBe('1.3M');
    expect(utilsCount(5217)).toBe('5,217');
    expect(utilsCount(48)).toBe('48');
  });

  it('days: short month then day, the year only when it is not this year', () => {
    expect(formatDay('2026-12-13', { now: NOW })).toBe('Dec 13');
    expect(formatDay('2026-12-08T15:20:00Z', { now: NOW })).toBe('Dec 8');
    expect(formatDay('2024-02-23', { now: NOW })).toBe('Feb 23, 2024');
    expect(formatDay('not a date', { now: NOW })).toBe('');
  });

  it('the day is read in UTC unless a zone is given (KpopCards: Paris)', () => {
    expect(formatDay('2026-12-08T23:30:00Z', { now: NOW })).toBe('Dec 8');
    expect(formatDay('2026-12-08T23:30:00Z', { now: NOW, timeZone: 'Europe/Paris' })).toBe('Dec 9');
    expect(formatDay(new Date('2025-12-31T23:30:00Z'), { now: NOW, timeZone: 'Europe/Paris' })).toBe('Jan 1');
  });
});
