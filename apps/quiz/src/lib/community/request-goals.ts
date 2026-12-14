// COMMUNITY-1, lane C (CMC). The vote goals the request screens show (plan 5.2, CONTRACT.md "Unlock rule"): kpop 30 voters, anime 20,
// the Bunnyverse Lounge 50 hub votes. A resting space shows its reopen goal: 60 % of the threshold (18 of 30).
import type { SiteId } from './types';

export const REQUEST_GOAL: Readonly<Record<SiteId, number>> = { kpop: 30, anime: 20, hub: 50 };
export const REOPEN_SHARE = 0.6;
export const reopenGoal = (site: SiteId): number => Math.ceil(REQUEST_GOAL[site] * REOPEN_SHARE);
/** Active voters needed in the last 14 days (kpop 10, anime 7), and the votes a fan has (3 per site). */
export const ACTIVE_GOAL: Readonly<Record<SiteId, number>> = { kpop: 10, anime: 7, hub: 10 };
export const MODS_GOAL = 2;
export const VOTES_PER_FAN = 3;
