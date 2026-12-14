import { describe, expect, it } from 'vitest';

import { isNewMember, isProbation, isTrusted, mayBecomeSpaceAdmin, mayChatYet, postNeedsHold, reportWeight, tierOf, tierOfRole } from './tiers';

import type { TierFacts } from './tiers';

const NOW = new Date('2026-12-01T12:00:00Z');
const ago = (days: number, hours = 0): Date => new Date(NOW.getTime() - (days * 24 + hours) * 3_600_000);

const base: TierFacts = {
  now: NOW,
  onboardedAt: ago(40),
  visibleMessages: 150,
  visiblePosts: 0,
  communityJoinedAt: ago(40),
  activeDaysInSpace: 20,
  lastSanctionAt: null,
  isStaff: false,
};

describe('new member (6.1)', () => {
  it('is new for 72 hours, and until 5 visible items, whichever lasts longer', () => {
    expect(isNewMember({ now: NOW, onboardedAt: ago(0, 71), visibleMessages: 50 })).toBe(true);
    expect(isNewMember({ now: NOW, onboardedAt: ago(0, 72), visibleMessages: 50 })).toBe(false);
    expect(isNewMember({ now: NOW, onboardedAt: ago(10), visibleMessages: 4 })).toBe(true);
    expect(isNewMember({ now: NOW, onboardedAt: ago(10), visibleMessages: 5 })).toBe(false);
    expect(isNewMember({ now: NOW, onboardedAt: null, visibleMessages: 0 })).toBe(true);
  });
});

describe('trusted member (6.1)', () => {
  it('needs every condition', () => {
    expect(isTrusted(base)).toBe(true);
    expect(isTrusted({ ...base, communityJoinedAt: ago(29) })).toBe(false);
    expect(isTrusted({ ...base, communityJoinedAt: ago(30) })).toBe(true);
    expect(isTrusted({ ...base, activeDaysInSpace: 13 })).toBe(false);
    expect(isTrusted({ ...base, visibleMessages: 99, visiblePosts: 4 })).toBe(false);
    expect(isTrusted({ ...base, visibleMessages: 99, visiblePosts: 5 })).toBe(true);
    expect(isTrusted({ ...base, lastSanctionAt: ago(59) })).toBe(false);
    expect(isTrusted({ ...base, lastSanctionAt: ago(60) })).toBe(true);
    expect(isTrusted({ ...base, communityJoinedAt: null })).toBe(false);
  });
});

describe('tierOf and friends', () => {
  it('staff, new, member, trusted', () => {
    expect(tierOf({ ...base, isStaff: true })).toBe('staff');
    expect(tierOf({ ...base, onboardedAt: ago(1) })).toBe('new');
    expect(tierOf({ ...base, activeDaysInSpace: 3 })).toBe('member');
    expect(tierOf(base)).toBe('trusted');
  });
  it('maps a role to its limit tier', () => {
    expect(tierOfRole('moderator')).toBe('staff');
    expect(tierOfRole('probation')).toBe('staff');
    expect(tierOfRole('trusted')).toBe('trusted');
    expect(tierOfRole('new_member')).toBe('new');
    expect(tierOfRole('muted')).toBeNull();
    expect(tierOfRole('team')).toBeNull();
  });
  it('report weight', () => {
    expect(reportWeight('trusted')).toBe(2);
    expect(reportWeight('member')).toBe(1);
  });
  it('a post is held under 24 h or with no quiz play', () => {
    expect(postNeedsHold({ accountCreatedAt: ago(0, 23), now: NOW, quizPlays: 5 })).toBe(true);
    expect(postNeedsHold({ accountCreatedAt: ago(2), now: NOW, quizPlays: 0 })).toBe(true);
    expect(postNeedsHold({ accountCreatedAt: ago(2), now: NOW, quizPlays: 1 })).toBe(false);
  });
  it('the first chat message waits 10 minutes', () => {
    expect(mayChatYet({ accountCreatedAt: new Date(NOW.getTime() - 9 * 60_000), now: NOW })).toBe(false);
    expect(mayChatYet({ accountCreatedAt: new Date(NOW.getTime() - 10 * 60_000), now: NOW })).toBe(true);
  });
  it('probation lasts 30 days; a space admin needs 30 days as moderator', () => {
    expect(isProbation(ago(29), NOW)).toBe(true);
    expect(isProbation(ago(30), NOW)).toBe(false);
    expect(mayBecomeSpaceAdmin(ago(29), NOW)).toBe(false);
    expect(mayBecomeSpaceAdmin(ago(30), NOW)).toBe(true);
  });
});
