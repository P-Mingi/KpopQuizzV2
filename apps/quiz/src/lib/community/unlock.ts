// The unlock rule (plan 5.2): a fandom space is "Ready" in the owner's unlock queue when four gates hold. The owner clicks Open. Constants
// here, a unit test per threshold; changing one is an owner decision. SQL enforces only the Supply gate at opening (CONTRACT.md decision 16);
// the others are shown here and enforced by the owner's click. Real numbers only: the queue prints each gate with its number ("Votes: 18 of
// 30"), never a typed one. Lane D (CMD).

import type { SiteId } from './types';

export const UNLOCK = {
  kpop: { voters: 30, activeVoters: 10, plays: 1000 },
  anime: { voters: 20, activeVoters: 7, plays: 300 },
  /** Windows of the demand and traffic gates, in days. */
  votersWindowDays: 60,
  activeWindowDays: 14,
  playsWindowDays: 90,
  /** Approved moderators the owner is not counted in: a fandom space and the hub Lounge 2, a site Lounge 1. */
  moderatorsFandom: 2,
  moderatorsLounge: 1,
  /** Capacity: open fandom spaces of the site < base + floor(WAP / per). */
  capacityBase: 2,
  capacityPerWap: 25,
  /** Bunnyverse Lounge: both site Lounges at this WAP for 2 consecutive weeks, or hub votes with 2 moderators. */
  hubLoungeWap: 40,
  hubLoungeWeeks: 2,
  hubLoungeVotes: 50,
  hubLoungeModerators: 2,
  /** A rest proposal's reopen goal: this share of the vote threshold (5.3). */
  reopenShare: 0.6,
} as const;

export type GateId = 'D' | 'T' | 'S' | 'C';

export interface Gate {
  id: GateId;
  label: string;
  /** What the queue prints: "Votes: 18 of 30". */
  text: string;
  value: number;
  needed: number;
  /** Capacity compares with "less than"; the others with "at least". */
  ok: boolean;
}

export interface UnlockInput {
  /** The scale of the thresholds: kpop numbers for kpopquiz.org, anime numbers for OtakuQuiz. */
  site: Exclude<SiteId, 'hub'>;
  /** Distinct eligible voters in the last 60 days (`cm_request_board` votes, eligible only). */
  voters: number;
  /** Of those, active (played or posted) in the last 14 days. */
  activeVoters: number;
  /** Plays of the group in the last 90 days (the site's documented plays query, never typed). */
  plays90: number | null;
  /** Approved moderators of that space, the owner not counted. */
  moderators: number;
  /** Open fandom spaces of the site now. */
  openSpaces: number;
  /** Weekly active posters, mean of the last 2 weeks. */
  wap: number;
}

export const capacityLimit = (wap: number): number => UNLOCK.capacityBase + Math.floor(Math.max(0, wap) / UNLOCK.capacityPerWap);

export interface UnlockResult {
  gates: [Gate, Gate, Gate, Gate];
  ready: boolean;
}

export function unlockGates(i: UnlockInput): UnlockResult {
  const t = UNLOCK[i.site];
  const cap = capacityLimit(i.wap);
  const gates: [Gate, Gate, Gate, Gate] = [
    { id: 'D', label: 'Demand', value: i.voters, needed: t.voters, ok: i.voters >= t.voters && i.activeVoters >= t.activeVoters, text: `Votes: ${i.voters} of ${t.voters}, ${i.activeVoters} of ${t.activeVoters} active in 14 days` },
    { id: 'T', label: 'Traffic', value: i.plays90 ?? 0, needed: t.plays, ok: i.plays90 !== null && i.plays90 >= t.plays, text: i.plays90 === null ? 'Plays in 90 days: no group to count' : `Plays in 90 days: ${i.plays90} of ${t.plays}` },
    { id: 'S', label: 'Supply', value: i.moderators, needed: UNLOCK.moderatorsFandom, ok: i.moderators >= UNLOCK.moderatorsFandom, text: `Moderators: ${i.moderators} of ${UNLOCK.moderatorsFandom}` },
    { id: 'C', label: 'Capacity', value: i.openSpaces, needed: cap, ok: i.openSpaces < cap, text: `Open spaces: ${i.openSpaces}, room for ${cap}` },
  ];
  return { gates, ready: gates.every((g) => g.ok) };
}

export interface LoungeUnlockInput {
  /** WAP of each site Lounge for the last two weeks, most recent first: `[thisWeek, lastWeek]`. */
  kpopLoungeWap: readonly [number, number];
  animeLoungeWap: readonly [number, number];
  hubVotes: number;
  moderators: number;
}

/** The Bunnyverse Lounge: both site Lounges at WAP 40+ two weeks in a row, or 50+ hub votes with 2 moderators. */
export function hubLoungeReady(i: LoungeUnlockInput): { ready: boolean; by: 'activity' | 'votes' | null } {
  const strong = (w: readonly [number, number]): boolean => w.length >= UNLOCK.hubLoungeWeeks && w.every((x) => x >= UNLOCK.hubLoungeWap);
  if (strong(i.kpopLoungeWap) && strong(i.animeLoungeWap)) return { ready: true, by: 'activity' };
  if (i.hubVotes >= UNLOCK.hubLoungeVotes && i.moderators >= UNLOCK.hubLoungeModerators) return { ready: true, by: 'votes' };
  return { ready: false, by: null };
}

/** The reopen goal of a resting space: 60% of the vote threshold of the site. */
export const reopenGoal = (site: Exclude<SiteId, 'hub'>): number => Math.ceil(UNLOCK[site].voters * UNLOCK.reopenShare);
