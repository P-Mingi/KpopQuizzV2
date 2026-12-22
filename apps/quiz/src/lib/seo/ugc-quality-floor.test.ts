import { describe, expect, it } from 'vitest';
import { UGC_FLOOR_MIN_QUESTIONS, UGC_FLOOR_SHORT_PLAYS_EXEMPT, belowUgcFloor, ugcFloorApplies } from './ugc-quality-floor';

// KQ-FIX-1 P4 (owner, 2026-12-13): a quiz under 5 questions is thin (rule a) unless fans played it 25 times or more.
const NOW = new Date('2026-12-13T12:00:00Z');
const base = { slug: 'short-fan-quiz', questionCount: 3, createdAt: '2026-01-01T00:00:00Z', completedPlays: 0, verifiedExplanation: false, team: false };
const ZERO = { clicks: 0, impressions: 0 };

describe('ugc quality floor, the exemption of a short quiz with 25 plays (KQ-FIX-1 P4)', () => {
  it('the numbers', () => {
    expect(UGC_FLOOR_MIN_QUESTIONS).toBe(5);
    expect(UGC_FLOOR_SHORT_PLAYS_EXEMPT).toBe(25);
  });
  it('a short quiz under 25 completed plays is still below the floor', () => {
    expect(belowUgcFloor({ ...base, completedPlays: 0 }, NOW, null)).toBe(true);
    expect(belowUgcFloor({ ...base, completedPlays: 24 }, NOW, null)).toBe(true);
    expect(belowUgcFloor({ ...base, questionCount: 4, completedPlays: 24 }, NOW, ZERO)).toBe(true);
  });
  it('from 25 completed plays a short quiz is not thin, with or without a search export', () => {
    expect(belowUgcFloor({ ...base, completedPlays: 25 }, NOW, null)).toBe(false);
    expect(belowUgcFloor({ ...base, completedPlays: 4210 }, NOW, null)).toBe(false);
    // rule (b) needs fewer than 25 plays too, so the exempt quiz never falls back under the floor through it
    expect(belowUgcFloor({ ...base, completedPlays: 25 }, NOW, ZERO)).toBe(false);
  });
  it('a quiz of 5 questions or more is untouched by the exemption', () => {
    expect(belowUgcFloor({ ...base, questionCount: 5, completedPlays: 0 }, NOW, null)).toBe(false);
    expect(belowUgcFloor({ ...base, questionCount: 10, completedPlays: 3 }, NOW, ZERO)).toBe(true);
  });
  it('the switch stays off: nothing applies while NET_UGC_FLOOR is not 1', () => {
    expect(process.env['NET_UGC_FLOOR']).not.toBe('1');
    expect(ugcFloorApplies({ ...base, completedPlays: 0 }, NOW)).toBe(false);
  });
});
