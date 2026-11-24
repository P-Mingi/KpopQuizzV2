import { describe, expect, it } from 'vitest';

import { ageBand, birthYm, communityOpenFor, confirmLine, validBirthYm, wholeYears, yearOptions } from './age';

const NOW = Date.parse('2026-11-24T12:00:00Z');

describe('age bands (month boundaries)', () => {
  it('turns 13, 15 and 18 in the month of the birthday, not before', () => {
    // born 2013-11: 13 years from November 2026 (the birthday month counts whole)
    expect(ageBand('2013-11-01', NOW)).toBe('13_14');
    expect(ageBand('2013-12-01', NOW)).toBe('u13');
    expect(ageBand('2011-11-01', NOW)).toBe('15_17');
    expect(ageBand('2011-12-01', NOW)).toBe('13_14');
    expect(ageBand('2008-11-01', NOW)).toBe('18p');
    expect(ageBand('2008-12-01', NOW)).toBe('15_17');
  });
  it('1900 is the oldest accepted month', () => {
    expect(validBirthYm('1900-01-01', NOW)).toBe(true);
    expect(validBirthYm('1899-12-01', NOW)).toBe(false);
    expect(ageBand('1900-01-01', NOW)).toBe('18p');
    expect(wholeYears('1900-01-01', NOW)).toBe(126);
  });
  it('refuses a future month and a malformed one', () => {
    expect(validBirthYm('2026-12-01', NOW)).toBe(false);
    expect(validBirthYm('2026-11-01', NOW)).toBe(true);
    expect(validBirthYm('2020-05-15', NOW)).toBe(false);
    expect(validBirthYm('2020-13-01', NOW)).toBe(false);
    expect(validBirthYm('nope', NOW)).toBe(false);
    expect(birthYm(12, 2026, NOW)).toBeNull();
    expect(birthYm(0, 2000, NOW)).toBeNull();
    expect(birthYm(3, 2009, NOW)).toBe('2009-03-01');
  });
  it('the community opens from 15', () => {
    expect(communityOpenFor('u13')).toBe(false);
    expect(communityOpenFor('13_14')).toBe(false);
    expect(communityOpenFor('15_17')).toBe(true);
    expect(communityOpenFor('18p')).toBe(true);
  });
  it('lists every year from the current one down to 1900 and words the confirmation line', () => {
    const y = yearOptions(NOW);
    expect(y[0]).toBe(2026);
    expect(y.at(-1)).toBe(1900);
    expect(y).toHaveLength(127);
    expect(confirmLine(3, 2009)).toBe('You entered March 2009.');
  });
});
