import { describe, expect, it } from 'vitest';

import { publicUntilMidnight } from './until-midnight';

const at = (iso: string): string => publicUntilMidnight(300, new Date(iso))['Cache-Control'];

describe('publicUntilMidnight', () => {
  it('is the asked time far from midnight', () => { expect(at('2026-12-26T12:00:00Z')).toBe('public, s-maxage=300'); });
  it('is cut at the UTC midnight', () => { expect(at('2026-12-26T23:58:00Z')).toBe('public, s-maxage=120'); });
  it('is not stored in the last second of the day', () => { expect(at('2026-12-26T23:59:59.500Z')).toBe('no-store'); });
  it('starts again after midnight', () => { expect(at('2026-12-27T00:00:00Z')).toBe('public, s-maxage=300'); });
});
