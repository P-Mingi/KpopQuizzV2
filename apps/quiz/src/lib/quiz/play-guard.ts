// KQ-FIX-1 P6: the brakes of POST /api/quiz/[id]/play.
//
// 1. Rate limit, with the limiter of the duel routes (lib/duel/rate-limit.ts, in memory, per server instance: it stops a
//    burst, not a patient farm; the counts that matter stay in the database):
//    - PLAYS_PER_PLAYER plays per PLAY_WINDOW_MS per player: the signed-in user id, else the browser's anon_id;
//    - PLAYS_PER_IP plays per PLAY_WINDOW_MS per address, keyed by the salted hash of lib/passport/ticket.ts (ipHash,
//      NET_IP_HASH_SALT), never by the raw address; without a salt the address cap is skipped, and in production that is said in
//      the server logs, once per instance (warnMissingIpSalt).
//    Why 300 for an address: one address often carries many people (a school, a household, a mobile carrier's shared
//    address, a K-pop fan event on one wifi). 300 is ten players at their own cap, each at one play every 20 seconds for
//    10 minutes. A real player rarely passes 10 plays in 10 minutes; a script making plays to inflate a quiz hits 300
//    from one address in minutes.
// 2. A time under MIN_SECONDS_PER_QUESTION per question is not a human run: the play still counts, its time is stored as
//    null, and it never feeds the time stats or the hall of fame.
// 3. The hall of fame keeps every play; a play without a plausible time is shown without it and ordered after the timed plays of
//    its score (hofTime, compareHofRows; lib/ux-v1/p4/queries.ts). Only the fastest perfect time is limited to plausible times.
// Pure parts unit tested (play-guard.test.ts).
import { isUuid } from '@/lib/anon-claim';
import { createRateLimiter, type RateLimiter } from '@/lib/duel/rate-limit';

export const PLAY_WINDOW_MS = 10 * 60_000;
export const PLAYS_PER_PLAYER = 30;
export const PLAYS_PER_IP = 300;
export const MIN_SECONDS_PER_QUESTION = 1;

export const playerPlayLimiter: RateLimiter = createRateLimiter({ limit: PLAYS_PER_PLAYER, windowMs: PLAY_WINDOW_MS, maxKeys: 20_000 });
export const ipPlayLimiter: RateLimiter = createRateLimiter({ limit: PLAYS_PER_IP, windowMs: PLAY_WINDOW_MS, maxKeys: 20_000 });

let ipSaltWarned = false;

/**
 * KQ1-06: without NET_IP_HASH_SALT, ipHash gives null and the per-address cap is skipped. In production that must not be silent:
 * one console.warn per server instance, naming the variable and the effect, never the salt or an address. Returns true when it warned.
 */
export function warnMissingIpSalt(
  env: { NODE_ENV?: string; NET_IP_HASH_SALT?: string } = process.env,
  warn: (msg: string) => void = (m) => console.warn(m),
): boolean {
  if (ipSaltWarned || env.NODE_ENV !== 'production' || (env.NET_IP_HASH_SALT?.trim() ?? '') !== '') return false;
  ipSaltWarned = true;
  warn('play-guard: NET_IP_HASH_SALT is not set in production, so the per-address play limit (300 per 10 minutes) is off; only the per-player limit runs');
  return true;
}

/** Test only: let the next warnMissingIpSalt warn again. */
export function resetIpSaltWarning(): void {
  ipSaltWarned = false;
}

/** The player key of the per-player limit: the user id when signed in, else a valid anon_id, else null (address cap only). */
export function playKey(playerId: string | null, anonId: unknown): string | null {
  if (playerId) return `u:${playerId}`;
  return isUuid(anonId) ? `a:${anonId as string}` : null;
}

/** True when this play may be recorded. Counts the play on both limiters it is keyed on. */
export function allowPlay(
  key: string | null,
  ipKey: string | null,
  limiters: { player: RateLimiter; ip: RateLimiter } = { player: playerPlayLimiter, ip: ipPlayLimiter },
): boolean {
  const playerOk = key ? limiters.player.hit(key) : true;
  const ipOk = ipKey ? limiters.ip.hit(ipKey) : true;
  return playerOk && ipOk;
}

/** The time the play stores: the sent seconds when they are a number of at least 1 per question, else null. */
export function plausibleTime(seconds: unknown, totalQuestions: unknown): number | null {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) return null;
  if (typeof totalQuestions !== 'number' || !Number.isFinite(totalQuestions) || totalQuestions < 1) return null;
  return seconds >= totalQuestions * MIN_SECONDS_PER_QUESTION ? seconds : null;
}

/**
 * KQ1-03: a score list (the hall of fame) keeps every play. A time that is null or implausible is not shown (null) and the row is ordered
 * after the timed plays of the same score; only the "fastest" figure (plays.ts) is limited to plausible times.
 */
export function hofTime(r: { time_taken_seconds: number | null; total_questions: number }): number | null {
  return plausibleTime(r.time_taken_seconds, r.total_questions);
}

/** Score desc, then the shown time asc, a row without a shown time after the timed ones. Stable for equal rows. */
export function compareHofRows(
  a: { score: number; time_taken_seconds: number | null; total_questions: number },
  b: { score: number; time_taken_seconds: number | null; total_questions: number },
): number {
  if (a.score !== b.score) return b.score - a.score;
  const ta = hofTime(a);
  const tb = hofTime(b);
  if (ta === tb) return 0;
  if (ta === null) return 1;
  if (tb === null) return -1;
  return ta - tb;
}

/** A hall of fame row with a plausible time (the "fastest" rule; the score lists do not filter on it any more). */
export function plausibleHofRow(r: { time_taken_seconds: number | null; total_questions: number }): boolean {
  return plausibleTime(r.time_taken_seconds, r.total_questions) !== null;
}
