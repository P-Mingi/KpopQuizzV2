// COUTS-1: plays per quiz over the last 1, 7, 30 and 60 days, one read for every page that shows such a count (/trending,
// /this-week, /this-month, the thin group hubs).
//
// Before, each window read every plays row of its period again each hour (about 95 pages of 1,000 rows for the month), through a
// growing OFFSET, and each thin hub ran its own exact count over plays joined to quizzes. Now a day that is over is counted once,
// per quiz and hour, and kept; each hour only the rows of the day in progress are read. Same rows, same rule, same numbers:
// a window starts on the hour, as it already did (lib/db/queries/popular.ts), and ends at the read.
//
// Freshness: one read per hour, as before. A play DELETED from a closed day (an account that is erased, a cleanup) leaves the count when
// the day is read again, within CLOSED_TTL.

import { fetchRowsByTime } from '@/lib/db/keyset';
import { inTurn, kept, keptFrom, peekKept } from '@/lib/db/kept';
import { createPublicReadClient } from '@/lib/supabase/server';

import { DAY_MS, HOUR_MS, closedDays, dayFloor, dayKey, openFrom } from './days';

export const WINDOWS = [1, 7, 30, 60] as const;
export type WindowDays = (typeof WINDOWS)[number];

/** quiz id to its plays: hour of the day, count, hour, count... */
export type DayCounts = Record<string, number[]>;
/** quiz id to its plays in each window of WINDOWS, in that order. */
export type WindowCounts = Record<string, number[]>;

interface Row { id: string; quiz_id: string; created_at: string }

const TAGS = ['plays'];
const CLOSED = { revalidate: 7 * 86_400, tags: TAGS };
// Keyed by its hour, so it is never served past it; the period only lets old entries go.
const HOURLY = { revalidate: 86_400, tags: TAGS };
/** When the database does not answer, the count of one of these last hours is served rather than none. */
const FALLBACK_HOURS = 6;

/** Rows to counts per quiz and hour, for one day or for the rows since `base` (hours then go past 23). */
export function countByHour(rows: readonly Row[], base: number): DayCounts {
  const by = new Map<string, Map<number, number>>();
  for (const r of rows) {
    const h = Math.floor((Date.parse(r.created_at) - base) / HOUR_MS);
    let m = by.get(r.quiz_id);
    if (!m) { m = new Map(); by.set(r.quiz_id, m); }
    m.set(h, (m.get(h) ?? 0) + 1);
  }
  return Object.fromEntries([...by].map(([q, m]) => [q, [...m].flat()]));
}

/** Adds the counts of a period that starts at `base` to every window whose start (hourMs minus its days) is not after them. */
export function addToWindows(into: Map<string, number[]>, counts: DayCounts, base: number, hourMs: number): void {
  for (const [quiz, list] of Object.entries(counts)) {
    for (let i = 0; i < list.length; i += 2) {
      const at = base + list[i]! * HOUR_MS;
      WINDOWS.forEach((days, w) => {
        if (at < hourMs - days * DAY_MS) return;
        let row = into.get(quiz);
        if (!row) { row = WINDOWS.map(() => 0); into.set(quiz, row); }
        row[w]! += list[i + 1]!;
      });
    }
  }
}

const readRows = (from: number, before?: number): Promise<Row[]> => {
  const db = createPublicReadClient();
  return fetchRowsByTime<Row>(() => db.from('plays').select('id, quiz_id, created_at'), { from: new Date(from).toISOString(), before: before === undefined ? undefined : new Date(before).toISOString() });
};

/**
 * The plays per quiz and hour of one closed UTC day (its first instant), read once and kept CLOSED. Shared by the windows below and by the
 * nightly admin figures (lib/admin/cron-tasks.ts): the same entry, so a day the windows already counted costs the night nothing.
 */
export function closedDayCounts(dayMs: number): Promise<DayCounts> {
  return kept(['plays:day-by-hour:v1', dayKey(dayMs)], async () => countByHour(await readRows(dayMs, dayMs + DAY_MS), dayMs), CLOSED);
}

async function compute(hourMs: number, nowMs: number): Promise<WindowCounts> {
  const oldest = hourMs - Math.max(...WINDOWS) * DAY_MS;
  const days = closedDays(oldest, nowMs);
  const open = Math.max(openFrom(nowMs), dayFloor(oldest));
  const [closed, live] = await Promise.all([
    inTurn(days, 4, closedDayCounts),
    readRows(open),
  ]);
  const out = new Map<string, number[]>();
  closed.forEach((c, i) => addToWindows(out, c, days[i]!, hourMs));
  addToWindows(out, countByHour(live, open), open, hourMs);
  return Object.fromEntries(out);
}

const keyOf = (hourMs: number): string[] => ['plays:windows:v1', new Date(hourMs).toISOString()];

let inMemory: { hourMs: number; counts: Promise<WindowCounts> } | null = null;

async function load(hourMs: number, nowMs: number): Promise<WindowCounts> {
  try {
    return await keptFrom(keyOf(hourMs), () => compute(hourMs, nowMs), HOURLY);
  } catch (err) {
    console.error('[plays] window counts not read:', (err as Error)?.message ?? err);
    for (let h = 1; h <= FALLBACK_HOURS; h += 1) {
      const older = await peekKept<WindowCounts>(keyOf(hourMs - h * HOUR_MS), HOURLY);
      if (older) return older;
    }
    throw err;
  }
}

/** Plays per quiz id over the last `days` days. Throws when nothing could be read (never a partial count). */
export async function playsPerQuiz(days: WindowDays, nowMs: number = Date.now()): Promise<Map<string, number>> {
  const hourMs = Math.floor(nowMs / HOUR_MS) * HOUR_MS;
  if (inMemory?.hourMs !== hourMs) {
    const counts = load(hourMs, nowMs);
    const mine = { hourMs, counts };
    inMemory = mine;
    // A failure is forgotten at once: the next caller reads again.
    counts.catch(() => { if (inMemory === mine) inMemory = null; });
  }
  const w = WINDOWS.indexOf(days);
  return new Map(Object.entries(await inMemory!.counts).flatMap(([q, row]) => (row[w]! > 0 ? [[q, row[w]!] as [string, number]] : [])));
}

/** Tests only. */
export function forgetWindowCounts(): void {
  inMemory = null;
}
