// Audit 01 P0-3 / P1-5: the pure text of the daily result screens. No I/O.

/** Time left before the next quiz of the day (UTC midnight), as "9h 2m", or "42m" under an hour. */
export function timeToNextDaily(now: Date = new Date()): string {
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
  const mins = Math.max(0, Math.ceil((next.getTime() - now.getTime()) / 60_000));
  const h = Math.floor(mins / 60);
  return h > 0 ? `${h}h ${mins % 60}m` : `${mins}m`;
}

/** UX-1 T7 (prototype C): the countdown of the Today block, "5 h 12 min", or "42 min" under an hour. */
export function todayCountdown(now: Date = new Date()): string {
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  const mins = Math.max(1, Math.ceil((next - now.getTime()) / 60_000));
  const h = Math.floor(mins / 60);
  return h > 0 ? `${h} h ${mins % 60} min` : `${mins} min`;
}

/** UX-1 T7: "01:00", the next UTC midnight on the player's own clock (24-hour), for "Changes at midnight UTC, 01:00 your time.". */
export function nextDailyClock(now: Date = new Date(), timeZone?: string): string {
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
  const o: Record<string, string> = {};
  for (const p of new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', ...(timeZone ? { timeZone } : {}) }).formatToParts(next)) o[p.type] = p.value;
  return `${String(Number(o['hour']) % 24).padStart(2, '0')}:${o['minute']}`;
}

/** One mark per question: a full dot for a right answer, an empty one for the rest. Nothing of the question or its options. */
export function marksLine(marks: readonly ('ok' | 'no' | null)[]): string {
  return marks.map((m) => (m === 'ok' ? '●' : '○')).join('');
}

/**
 * The text a player shares after the daily quiz: "KpopQuiz Daily #142 · 8/10", the marks, the address of /daily. It is spoiler-free
 * by construction: it takes numbers and marks only, so no question, option or answer can reach it (the number is left out when
 * the first day of the daily is unknown, never invented).
 */
export function dailyShareText(f: { brand: string; number: number | null; score: number; max: number; marks: readonly ('ok' | 'no' | null)[]; url: string }): string {
  const head = `${f.brand} Daily${f.number ? ` #${f.number}` : ''} · ${f.score}/${f.max}`;
  return [head, marksLine(f.marks), f.url].join('\n');
}

/** "day 4" / "4-day streak" line of the daily ending. */
export function streakWords(days: number): string | null {
  if (!Number.isFinite(days) || days < 1) return null;
  return days === 1 ? 'Day 1 of your streak' : `${days}-day streak`;
}
