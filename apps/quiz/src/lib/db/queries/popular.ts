import { playsPerQuiz } from '@/lib/plays/window-counts';
import { getBrowseQuizzes, getQuizCardsByIds } from './quizzes';

import type { QuizCardData } from '@/lib/db/types';
import type { WindowDays } from '@/lib/plays/window-counts';

// S2 steal #3: the most-played quizzes in a rolling window, from REAL plays,
// honesty-gated. No per-quiz windowed RPC exists, so the plays are counted in JS
// (lib/plays/window-counts.ts). Anon-readable (RLS), so it stays ISR-cacheable.

export type PopularWindow = 'today' | 'week' | 'month';

const WINDOW_DAYS: Record<PopularWindow, WindowDays> = { today: 1, week: 7, month: 30 };
/** Window plays a quiz needs to qualify. */
export const POPULAR_MIN_PLAYS = 3;
/** At least this many qualifiers: the honest smaller list; fewer: the all-time fallback. */
export const POPULAR_MIN_QUIZZES = 3;
const FULL_MIN_QUIZZES = 6;    // >= this many -> the full window list
const DISPLAY_LIMIT = 24;      // max rows rendered
const CANDIDATE_FETCH = 50;    // top-N candidate ids resolved to cards

export interface PopularRow {
  card: QuizCardData;
  windowPlays: number; // 0 in the fallback state (no window claim)
}

export interface PopularResult {
  window: PopularWindow;
  generatedAt: string; // ISO, stamped on the page
  state: 'full' | 'partial' | 'fallback';
  rows: PopularRow[];
  rowsScanned: number; // plays aggregated over the window (query cost)
  qualifyingCount: number; // published quizzes with >= MIN_PLAYS this window
}

/** Plays per quiz over the window. COUTS-1: one shared count for every window and page, a closed day read once (lib/plays/window-counts.ts).
 *  A failed read used to pass for "no play" and was KEPT for the hour; now nothing is kept and this render alone shows the all-time list. */
async function aggregateWindow(window: PopularWindow, nowMs: number): Promise<{ counts: Map<string, number>; scanned: number }> {
  let counts: Map<string, number>;
  try {
    counts = await playsPerQuiz(WINDOW_DAYS[window], nowMs);
  } catch {
    counts = new Map();
  }
  return { counts, scanned: [...counts.values()].reduce((a, n) => a + n, 0) };
}

/**
 * States (honesty gates):
 *  - full:     >= FULL_MIN_QUIZZES quizzes cleared MIN_PLAYS -> real window top.
 *  - partial:  3-5 cleared -> the honest smaller list, never padded.
 *  - fallback: < 3 cleared -> labeled all-time favorites (window claim dropped).
 */
export async function getPopularQuizzes(window: PopularWindow, nowMs: number): Promise<PopularResult> {
  // The window starts on the hour (playsPerQuiz); generatedAt is only a display stamp.
  const generatedAt = new Date(nowMs).toISOString();

  const { counts, scanned } = await aggregateWindow(window, nowMs);
  const candidates = [...counts.entries()]
    .filter(([, n]) => n >= POPULAR_MIN_PLAYS)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])); // deterministic ties

  const topIds = candidates.slice(0, CANDIDATE_FETCH).map(([id]) => id);
  const cards = await getQuizCardsByIds(topIds);
  const byId = new Map(cards.map((c) => [c.id, c]));

  // Published qualifiers, preserving window-plays-desc order.
  const qualified: PopularRow[] = candidates
    .slice(0, CANDIDATE_FETCH)
    .map(([id, n]) => { const card = byId.get(id); return card ? { card, windowPlays: n } : null; })
    .filter((r): r is PopularRow => r !== null);

  const qualifyingCount = qualified.length;

  if (qualifyingCount >= FULL_MIN_QUIZZES) {
    return { window, generatedAt, state: 'full', rows: qualified.slice(0, DISPLAY_LIMIT), rowsScanned: scanned, qualifyingCount };
  }
  if (qualifyingCount >= POPULAR_MIN_QUIZZES) {
    return { window, generatedAt, state: 'partial', rows: qualified, rowsScanned: scanned, qualifyingCount };
  }
  // Not enough real window data: labeled all-time favorites instead of padding.
  const fallback = await getBrowseQuizzes({ sort: 'most_played', offset: 0, limit: DISPLAY_LIMIT });
  return {
    window,
    generatedAt,
    state: 'fallback',
    rows: fallback.map((card) => ({ card, windowPlays: 0 })),
    rowsScanned: scanned,
    qualifyingCount,
  };
}
