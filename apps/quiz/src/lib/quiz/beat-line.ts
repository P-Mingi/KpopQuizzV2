// KQ-FIX-1 P7: the line under the score on the results photocard.
//
// record_play() returns a percentile over every finished play of the quiz, this one included. On a new quiz that number
// says little ("You beat 0% of players" on the very first play), and the play route used to fill a missing value with
// 50. Now the route sends null when it has no percentile, plus the quiz's play count after this play, and this module
// decides the line:
//   1. a perfect score says "Perfect score" (a percentile of a perfect score only measures ties);
//   2. the first play of a quiz says "First play of this quiz";
//   3. "You beat N% of players" only from PERCENTILE_MIN_PLAYS plays (owner, 2026-12-13);
//   4. otherwise no line.
// A quiz with result levels keeps its own, higher floor on top (lib/quiz/result-levels.ts, percentileShown).
// Pure and unit tested (beat-line.test.ts).

/** Plays of the quiz, this one included, before "You beat N% of players" shows. */
export const PERCENTILE_MIN_PLAYS = 30;

export type BeatLine = { kind: 'perfect' } | { kind: 'first' } | { kind: 'beat'; pct: number };

const count = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : null);

/** The percentile the results may show: null when missing, out of range, or under PERCENTILE_MIN_PLAYS plays. */
export function percentileFloor(percentile: unknown, plays: unknown): number | null {
  const n = count(plays);
  if (typeof percentile !== 'number' || !Number.isFinite(percentile) || percentile < 0 || percentile > 100) return null;
  return n !== null && n >= PERCENTILE_MIN_PLAYS ? Math.round(percentile) : null;
}

/** True when the route says this play is the quiz's first (its play count after this play is 1). */
export function isFirstPlay(plays: unknown): boolean {
  return count(plays) === 1;
}

export function beatLine(input: { score: number; max: number; percentile: number | null; firstPlay: boolean }): BeatLine | null {
  if (input.max > 0 && input.score >= input.max) return { kind: 'perfect' };
  if (input.firstPlay) return { kind: 'first' };
  if (input.percentile !== null) return { kind: 'beat', pct: input.percentile };
  return null;
}

/** The same line as plain text, for the share card, the share preview and the screen reader announce. */
export function beatText(line: BeatLine | null): string | null {
  if (!line) return null;
  if (line.kind === 'perfect') return 'Perfect score';
  if (line.kind === 'first') return 'First play of this quiz';
  return `You beat ${line.pct}% of players`;
}
