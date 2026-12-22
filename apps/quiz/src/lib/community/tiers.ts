// Tiers (plan 6.1, 6.3, 7.4): how a fan moves between New member, Member and Trusted, and which
// limit tier a role uses. Pure functions of facts the caller read from the database; nothing here
// touches a store.

import { EARNING } from './limits';

import type { Role } from './permissions';
import type { Tier } from './filters/types';

export type { Tier } from './filters/types';

export const TIERS: readonly Tier[] = ['new', 'member', 'trusted', 'staff'];

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

export interface TierFacts {
  now: Date;
  /** When the fan finished onboarding (null = not onboarded). */
  onboardedAt: Date | null;
  /** Visible (not hidden, not deleted) chat messages and comments of the fan in this space. */
  visibleMessages: number;
  visiblePosts: number;
  /** When the fan joined the community (first onboarding). */
  communityJoinedAt: Date | null;
  /** Distinct days with a visible message, post or comment in this space. */
  activeDaysInSpace: number;
  /** Last sanction (hide, mute, ban) the fan received, any space. null = never. */
  lastSanctionAt: Date | null;
  isStaff: boolean;
}

/** New until BOTH 72 hours after onboarding and 5 visible messages or comments have passed. */
export function isNewMember(f: Pick<TierFacts, 'now' | 'onboardedAt' | 'visibleMessages'>): boolean {
  if (!f.onboardedAt) return true;
  const hours = (f.now.getTime() - f.onboardedAt.getTime()) / HOUR_MS;
  return hours < EARNING.newMemberHours || f.visibleMessages < EARNING.newMemberVisibleItems;
}

/** Trusted: 30+ days in the community, 14+ active days in the space, 100+ visible messages and
 *  comments or 5+ visible posts there, no sanction in 60 days. */
export function isTrusted(f: TierFacts): boolean {
  if (!f.communityJoinedAt) return false;
  const days = (f.now.getTime() - f.communityJoinedAt.getTime()) / DAY_MS;
  if (days < EARNING.trustedCommunityDays) return false;
  if (f.activeDaysInSpace < EARNING.trustedActiveDays) return false;
  if (f.visibleMessages < EARNING.trustedVisibleItems && f.visiblePosts < EARNING.trustedVisiblePosts) return false;
  if (f.lastSanctionAt && (f.now.getTime() - f.lastSanctionAt.getTime()) / DAY_MS < EARNING.trustedSanctionFreeDays) return false;
  return true;
}

/** The limit tier of a fan in a space. */
export function tierOf(f: TierFacts): Tier {
  if (f.isStaff) return 'staff';
  if (isNewMember(f)) return 'new';
  return isTrusted(f) ? 'trusted' : 'member';
}

/** The limit tier of a resolved role (see `resolveRole`). Roles that cannot write have no tier. */
export function tierOfRole(role: Role): Tier | null {
  switch (role) {
    case 'owner':
    case 'global_admin':
    case 'space_admin':
    case 'moderator':
    case 'probation':
      return 'staff';
    case 'trusted':
      return 'trusted';
    case 'member':
      return 'member';
    case 'new_member':
      return 'new';
    default:
      return null;
  }
}

/** A trusted reporter's report counts for this much (9.3). */
export function reportWeight(tier: Tier): number {
  return tier === 'trusted' || tier === 'staff' ? 2 : 1;
}

/** 7.4 and 6.2 L3: a board post is held for a moderator when the account is under 24 hours old or
 *  has never played a quiz. */
export function postNeedsHold(f: { accountCreatedAt: Date; now: Date; quizPlays: number }): boolean {
  return (f.now.getTime() - f.accountCreatedAt.getTime()) / HOUR_MS < EARNING.postHoldAccountHours || f.quizPlays <= 0;
}

/** 7.4: the first chat message waits this long after the account was created. */
export function mayChatYet(f: { accountCreatedAt: Date; now: Date }): boolean {
  return (f.now.getTime() - f.accountCreatedAt.getTime()) / 60_000 >= EARNING.firstMessageAfterMinutes;
}

/** 6.1: a probation moderator is a moderator in the first 30 days after appointment. */
export function isProbation(appointedAt: Date, now: Date): boolean {
  return (now.getTime() - appointedAt.getTime()) / DAY_MS < EARNING.probationDays;
}

/** 6.1: a space admin comes from moderators with 30+ days in the role. */
export function mayBecomeSpaceAdmin(moderatorSince: Date, now: Date): boolean {
  return (now.getTime() - moderatorSince.getTime()) / DAY_MS >= EARNING.spaceAdminAfterModDays;
}
