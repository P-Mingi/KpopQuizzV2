import { describe, expect, it } from 'vitest';

import { realOnline } from './activity-ticker';

describe('ticker online count', () => {
  it('shows the real number, never a padded one', () => {
    expect(realOnline(3)).toBe(3);
    expect(realOnline(1)).toBe(1);
    expect(realOnline(212)).toBe(212);
  });
  it('shows nothing when there is no real count', () => {
    expect(realOnline(0)).toBeNull();
    expect(realOnline(null)).toBeNull();
    expect(realOnline(undefined)).toBeNull();
    expect(realOnline(Number.NaN)).toBeNull();
    expect(realOnline('12')).toBeNull();
  });
});

describe('ticker online line (SEO-2 A4-17)', () => {
  it('is singular for one fan and plural otherwise', async () => {
    const { onlineLine } = await import('./activity-ticker');
    expect(onlineLine(1)).toBe('1 fan playing now');
    expect(onlineLine(2)).toBe('2 fans playing now');
    expect(onlineLine(1212)).toBe(`${(1212).toLocaleString()} fans playing now`);
  });
});
