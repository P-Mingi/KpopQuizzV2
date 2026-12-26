// COUTS-1: UTC days of the plays table, pure. A play is written once, with created_at = now(): a day that is over never gets
// another one, so its rows can be read once and their count kept. "Over" waits CLOSE_AFTER_MS past midnight, so a play that was
// being written at 23:59:59 is in the table before its day is read.

export const HOUR_MS = 3_600_000;
export const DAY_MS = 24 * HOUR_MS;
export const CLOSE_AFTER_MS = 15 * 60_000;

export const dayFloor = (ms: number): number => Math.floor(ms / DAY_MS) * DAY_MS;
export const dayKey = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** First instant that is not in a closed day: everything before it is final, everything after is read again. */
export const openFrom = (nowMs: number): number => dayFloor(nowMs - CLOSE_AFTER_MS);

/** The closed days from the day of `fromMs` on (their first instants, oldest first). */
export function closedDays(fromMs: number, nowMs: number): number[] {
  const out: number[] = [];
  for (let d = dayFloor(fromMs); d < openFrom(nowMs); d += DAY_MS) out.push(d);
  return out;
}
