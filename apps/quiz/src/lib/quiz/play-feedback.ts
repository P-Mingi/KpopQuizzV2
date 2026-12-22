// KQ1-05: what the player is told when the play route refuses a play with 429 (lib/quiz/play-guard.ts: 30 plays per player or 300 per
// address in 10 minutes). Nothing is recorded then, so the result screen must not look as if the play counted. Plain text, no dash, no emoji.
export const SLOW_DOWN_LINE = 'Slow down a little, your score was not saved';

/** True for the answer of a refused play. */
export function isSlowDown(status: number): boolean {
  return status === 429;
}
