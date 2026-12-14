// UX-1 Q8 (prototype A): the quizzes this browser finished lately, so "Next quiz" and Keep playing never offer one
// played in the last 24 hours (UT1: after a second game, Next quiz sent the player back to the quiz just played).
// localStorage, client only, at most 50 slugs with the time; no account id. A blocked or full storage keeps nothing
// and filters nothing.

const KEY = 'ux:played:v1';
const MAX = 50;
export const PLAYED_WINDOW_MS = 24 * 60 * 60 * 1000;

interface Played { slug: string; at: number }

function read(): Played[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const list = JSON.parse(raw) as Played[];
    return Array.isArray(list) ? list.filter((e) => e && typeof e.slug === 'string' && typeof e.at === 'number') : [];
  } catch {
    return [];
  }
}

/** The run of this quiz is over: newest first, one entry per slug, 50 at most. */
export function markPlayed(slug: string, now: number = Date.now()): void {
  if (typeof window === 'undefined' || !slug) return;
  const list = [{ slug, at: now }, ...read().filter((e) => e.slug !== slug)].slice(0, MAX);
  try { window.localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* storage full or blocked: nothing kept */ }
}

/** The slugs finished within the window (24 hours by default). Empty on the server. */
export function playedWithin(windowMs: number = PLAYED_WINDOW_MS, now: number = Date.now()): Set<string> {
  if (typeof window === 'undefined') return new Set();
  return new Set(read().filter((e) => now - e.at < windowMs).map((e) => e.slug));
}

/**
 * The next quiz and the Keep playing rows: the group's quizzes not played lately; when every one of them was, the first
 * "Fans also play" quiz not played lately, flagged so the screen says so.
 */
export function pickNext<T extends { slug: string }, A extends { slug: string }>(
  group: readonly T[],
  alsoPlay: readonly A[],
  played: ReadonlySet<string>,
): { first: T | A | null; rest: T[]; other: A | null } {
  const pool = group.filter((q) => !played.has(q.slug));
  if (pool.length > 0) return { first: pool[0]!, rest: pool.slice(1, 3), other: null };
  if (group.length === 0) return { first: null, rest: [], other: null };
  const other = alsoPlay.find((q) => !played.has(q.slug)) ?? null;
  return { first: other, rest: [], other };
}
