// UX-1 W15 (prototype D): a limit message says when to try again, from the route's Retry-After header (seconds or an
// HTTP date), in whole minutes rounded up.

/** Whole minutes until the given Retry-After allows a new try (at least 1), or null when the header is absent or unreadable. */
export function retryAfterMinutes(header: string | null | undefined, now: number = Date.now()): number | null {
  if (!header) return null;
  const v = header.trim();
  const sec = /^\d+$/.test(v) ? Number(v) : (Date.parse(v) - now) / 1000;
  if (!Number.isFinite(sec)) return null;
  return Math.max(1, Math.ceil(sec / 60));
}

/** "Try again in 10 minutes." / "Try again in 1 minute." */
export function tryAgainIn(minutes: number): string {
  return `Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`;
}

/** The toast of a refused report (429): the route's delay, else its whole window (verse_flags: 20 an hour). */
export function reportLimitText(header: string | null | undefined, windowMinutes = 60): string {
  return `You sent many reports. ${tryAgainIn(retryAfterMinutes(header) ?? windowMinutes)}`;
}
