// CM-2 (D5): the 5 minute refresh of "I'm on duty" while the console page is open. The database counts a moderator as present for 15 minutes after the
// last sign, so three missed refreshes in a row still keep the state; closing the page lets it run out by itself. Plain functions: tests drive them with fake timers.

/** The page tells the database again this often. */
export const DUTY_REFRESH_MS = 5 * 60 * 1000;

/** Calls `tick` every `everyMs` until the returned function is called. The first call is the caller's own (the click), not made here. */
export function startDutyLoop(tick: () => void, everyMs: number = DUTY_REFRESH_MS): () => void {
  const id = setInterval(tick, everyMs);
  return () => clearInterval(id);
}
