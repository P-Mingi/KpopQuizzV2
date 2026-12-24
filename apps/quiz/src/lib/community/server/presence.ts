// CM-2 (D5): who is on duty, as the filters need it. `unstaffedNow` is the engine's `night`: it follows `cm_coverage()` (a moderator clicked
// "I'm on duty" or opened the queue in the last 15 minutes), never the clock of Paris. It fails safe: a state that cannot be read is unstaffed.
// Only a test or local development with the fake store (no database, so no presence) keeps the old day window, and only there.
// `dutySet` is the "I'm on duty" button: the database function checks that the caller is staff, the route checks the rest.

import { isNight } from '../filters/night';
import { parseCoverage, unstaffed } from '../filters/coverage';

import { engineRpc } from './engine-rpc';
import { fakeCommunityIfWanted } from './rpc';

import type { Coverage } from '../filters/coverage';
import type { NightWindow } from '../filters/night';

/** The state is read at most this often: the database caches its own setting for a minute, and every message of a room asks. */
export const COVERAGE_TTL_MS = 30_000;
/** After a failed read the next try waits this long (unstaffed meanwhile), so a broken database is not asked at every message. */
export const COVERAGE_RETRY_MS = 10_000;

let cache: { at: number; ttl: number; value: Coverage | null } | null = null;
let reader: (() => Promise<unknown>) | null = null;

/** A test replaces the reader of `cm_coverage()` (null restores it) and forgets what was read. */
export function useCoverageReader(fn: (() => Promise<unknown>) | null): void { reader = fn; cache = null; }
export function resetCoverageCache(): void { cache = null; }

/** The state of the duty, or null when it cannot be read. Cached for 30 seconds; a failure is cached for 10. */
export async function readCoverage(clock: () => number = Date.now): Promise<Coverage | null> {
  const t = clock();
  if (cache && t - cache.at < cache.ttl) return cache.value;
  let value: Coverage | null = null;
  try {
    value = parseCoverage(await (reader ?? (() => engineRpc('cm_coverage')))());
  } catch {
    value = null;
  }
  cache = { at: t, ttl: value ? COVERAGE_TTL_MS : COVERAGE_RETRY_MS, value };
  return value;
}

/** The engine's `night`: true when no moderator is on duty (or the state is unreadable). `clockWindow` is used only with the fake store. */
export async function unstaffedNow(now: number, clockWindow?: NightWindow): Promise<boolean> {
  if (!reader && (await fakeCommunityIfWanted())) return isNight(now, clockWindow);
  return unstaffed(await readCoverage());
}

/** "I'm on duty" on or off for a staff member. Returns the state after the change. SQL refuses anyone who is not staff (`forbidden`). */
export async function dutySet(actor: string, on: boolean): Promise<Coverage> {
  const c = parseCoverage(await engineRpc('cm_duty_set', { p_actor: actor, p_on: on }));
  cache = null;
  return c ?? { staffed: false, mode: 'presence', last_seen_at: null };
}
