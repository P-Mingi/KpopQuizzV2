// SEO-2 A7-06 (audit A7): the quality floor of the fan quizzes of kpopquiz.org (/q/{slug}). A quiz under the floor is noindex,follow and out of the
// sitemap; it stays playable and linked. It is written behind a switch that is OFF: nothing below is read while NET_UGC_FLOOR is not "1", so the
// pages and the sitemap are today's, byte for byte. The owner turns it on himself (docs/seo/OWNER-SEO-2.md), after he has read the list of the pages
// it would touch (docs/o1/reports/SEO2/low-demand-lists.md, src/lib/seo/ugc-floor-list.cli.ts). The thresholds are the audit's PROPOSALS: the owner
// changes a number here, in one reviewed edit, before the switch goes on. The anime site has its own, simpler floor (lib/seo/quiz-floor.ts, A7-12).
//
// A quiz is below the floor when (a) it has fewer than UGC_FLOOR_MIN_QUESTIONS questions and fewer than UGC_FLOOR_SHORT_PLAYS_EXEMPT completed
// plays (KQ-FIX-1 P4, owner 2026-12-13: a short quiz that fans really play is not thin), or (b) ALL of these hold:
//   - it was created more than UGC_FLOOR_MIN_AGE_DAYS days ago,
//   - the Search Console export of UGC_SEARCH_EXPORT shows 0 clicks and fewer than UGC_FLOOR_IMPRESSIONS_UNDER impressions for its URL over 90 days
//     (a URL absent from an export that is loaded has none),
//   - fewer than UGC_FLOOR_PLAYS_UNDER completed plays,
//   - no verified explanation,
//   - it is not a Team quiz.
// It leaves (b) as soon as it gets 1 click or UGC_FLOOR_PLAYS_UNDER completed plays. Without a loaded export (UGC_SEARCH_EXPORT null) rule (b) never
// applies: an unknown number of clicks is never read as zero. The same for a failed read of the explanations or of the Team accounts: unknown
// (null) is never read as 'no explanation' or 'not Team', on the page and in the sitemap alike.

import { UGC_SEARCH_90D, UGC_SEARCH_EXPORT } from './ugc-floor-search';

/** (a) fewer questions than this: thin. The publish floor of lib/quiz-validation.ts is 3. */
export const UGC_FLOOR_MIN_QUESTIONS = 5;
/** (b) older than this many days. */
export const UGC_FLOOR_MIN_AGE_DAYS = 90;
/** (b) clicks over 90 days must be at most this many (0). */
export const UGC_FLOOR_MAX_CLICKS = 0;
/** (b) impressions over 90 days must be under this many. */
export const UGC_FLOOR_IMPRESSIONS_UNDER = 10;
/** (b) completed plays must be under this many. */
export const UGC_FLOOR_PLAYS_UNDER = 25;
/** (a) a quiz under UGC_FLOOR_MIN_QUESTIONS questions with at least this many completed plays is exempt (KQ-FIX-1 P4). */
export const UGC_FLOOR_SHORT_PLAYS_EXEMPT = 25;

const DAY_MS = 86_400_000;

/** True only when the owner has set NET_UGC_FLOOR=1 on the kpop build. Off by default. */
export function ugcFloorOn(env: Readonly<Record<string, string | undefined>> = process.env): boolean {
  return env['NET_UGC_FLOOR'] === '1';
}

export interface UgcFloorInput {
  slug: string;
  /** Null when the row has no count: read as unknown, never as thin. */
  questionCount: number | null;
  createdAt: string;
  completedPlays: number;
  /** Null when the read failed or timed out: unknown is never read as 'none' (ISR fail-closed law), so rule (b) does not apply. */
  verifiedExplanation: boolean | null;
  /** Null when the Team accounts could not be read (a failed read, or an empty list): rule (b) does not apply. */
  team: boolean | null;
}

export interface SearchStats { clicks: number; impressions: number }

/** Search Console numbers of a quiz over 90 days, from the loaded export: null while none is loaded, zeros when the export lacks the URL. */
export function searchStatsOf(slug: string, exported: string | null = UGC_SEARCH_EXPORT, data: Readonly<Record<string, readonly [number, number]>> = UGC_SEARCH_90D): SearchStats | null {
  if (exported === null) return null;
  const row = data[slug];
  return row ? { clicks: row[0], impressions: row[1] } : { clicks: 0, impressions: 0 };
}

/** The floor itself. Pure: no switch read here, so a test (and the list script) can ask it directly. */
export function belowUgcFloor(q: UgcFloorInput, now: Date = new Date(), stats: SearchStats | null = searchStatsOf(q.slug)): boolean {
  if (q.questionCount !== null && q.questionCount < UGC_FLOOR_MIN_QUESTIONS && q.completedPlays < UGC_FLOOR_SHORT_PLAYS_EXEMPT) return true;
  if (stats === null) return false;
  // Rule (b) needs every input known: a failed read of the explanations or of the Team accounts never pushes a quiz below the floor.
  if (q.verifiedExplanation === null || q.team === null) return false;
  const created = Date.parse(q.createdAt);
  if (!Number.isFinite(created)) return false;
  const oldEnough = now.getTime() - created > UGC_FLOOR_MIN_AGE_DAYS * DAY_MS;
  return oldEnough
    && stats.clicks <= UGC_FLOOR_MAX_CLICKS
    && stats.impressions < UGC_FLOOR_IMPRESSIONS_UNDER
    && q.completedPlays < UGC_FLOOR_PLAYS_UNDER
    && !q.verifiedExplanation
    && !q.team;
}

/** What the page and the sitemap ask: the floor, only while the switch is on. */
export function ugcFloorApplies(q: UgcFloorInput, now: Date = new Date()): boolean {
  return ugcFloorOn() && belowUgcFloor(q, now);
}

/** The question count the floor reads, the same on the page and in the sitemap (defined in ./quiz-floor.ts, which the anime floor reads too: SEO-2 R1-G7). */
export { floorQuestionCount } from './quiz-floor';
