// UX-2 A: the clock of the home header (home-clock.ts). The games rotate at 00:00 UTC.
import { describe, expect, it } from 'vitest';

import { countdownClock, msToNextUtcMidnight, todayLabel } from './home-clock';

const at = (iso: string): number => Date.parse(iso);

describe('home clock', () => {
  it('counts down to the next 00:00 UTC in hh:mm:ss', () => {
    expect(countdownClock(at('2026-12-14T18:58:42Z'))).toBe('05:01:18');
    expect(countdownClock(at('2026-12-14T00:00:00Z'))).toBe('24:00:00');
    expect(countdownClock(at('2026-12-14T23:59:59Z'))).toBe('00:00:01');
  });
  it('gives the whole day at midnight and none of it a millisecond before', () => {
    expect(msToNextUtcMidnight(at('2026-12-14T00:00:00Z'))).toBe(86_400_000);
    expect(msToNextUtcMidnight(at('2026-12-14T23:59:59.999Z'))).toBe(1);
  });
  it('names the local date as "Mon, Dec 14"', () => {
    expect(todayLabel(at('2026-12-14T12:00:00Z'))).toMatch(/^[A-Z][a-z]{2}, Dec \d{1,2}$/);
  });
});
