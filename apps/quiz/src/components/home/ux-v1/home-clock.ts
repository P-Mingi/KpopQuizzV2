// Pure helpers of the home header clock (home-status.tsx). The games rotate at 00:00 UTC (lib/daily-played.ts, utcDay).

const DAY_MS = 86_400_000;

/** Milliseconds to the next 00:00 UTC. */
export function msToNextUtcMidnight(now: number): number {
  return DAY_MS - (now % DAY_MS);
}

const two = (n: number): string => String(n).padStart(2, '0');

/** "06:01:18": hours, minutes, seconds to the next games. */
export function countdownClock(now: number): string {
  const s = Math.floor(msToNextUtcMidnight(now) / 1000);
  return `${two(Math.floor(s / 3600))}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}`;
}

/** "1:00 AM": the fan's local clock time of the next 00:00 UTC. */
export function localResetLabel(now: number): string {
  return new Date(now + msToNextUtcMidnight(now)).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

/** "Mon, Dec 14": the fan's local date. */
export function todayLabel(now: number): string {
  return new Date(now).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}
