// The SQL side of the contract (types.ts: MIN_ROLE, LIMITS, durations, SLA) compared cell by cell with lane D's TypeScript side
// (permissions.ts, limits.ts, notices): CONTRACT.md section 9 says a test does this, so the two cannot drift.

import { describe, expect, it } from 'vitest';

import { AUTO_SLOW_MODE, CHAT_RATE, COMMENT_RATE, DUPLICATE_WINDOW_SECONDS, EARNING, EDIT_COMMENT_RATE, EDIT_MESSAGE_RATE, EDIT_POST_RATE, EDIT_WINDOW_MINUTES, GIF, HEART_RATE, JOIN_RATE, LEAVE_RATE, MENTIONS_PER_MESSAGE, MODERATION, POSTS_PER_DAY, REACTIONS_PER_MINUTE, REPORTS_PER_DAY, SLOW_MODE_SECONDS } from './limits';
import { APPEAL_DECIDE_DAYS, CONTACT_FLAG_HITS, CONTACT_FLAG_WINDOW_S, LIMITS, LOCKDOWN_MAX_SECONDS, MIN_ROLE, SLA_SECONDS, SLOW_MODE_VALUES, UNDO_WINDOW_SECONDS } from './types';

import { can } from './permissions';

import type { Action, Role } from './permissions';
import type { RankedRole } from './types';

const LADDER: Array<[RankedRole, Role]> = [['probation', 'probation'], ['moderator', 'moderator'], ['space_admin', 'space_admin'], ['global_admin', 'global_admin'], ['owner', 'owner']];
/** The lowest staff rank for which `can()` says yes (a cell of code Y or L). */
const lowest = (action: Action): RankedRole | null => {
  for (const [rank, role] of LADDER) if (can(role, action, { targetIsContent: true, own: true }).allowed) return rank;
  return null;
};

// MIN_ROLE key -> the action of permissions.ts it must agree with. `delete`, `age_hold`, `report_dismiss`, `escalate` have no row in the
// plan's 6.2 matrix (CONTRACT.md decisions 11 and 12): they are checked against the closest row below, or listed as outside the matrix.
const MAP: Record<string, Action> = {
  hide: 'hide_restore', restore: 'hide_restore', approve: 'approve_held', warn: 'warn', unmute: 'mute_short', mute_short: 'mute_short', mute_long: 'mute_7d',
  ban_timed: 'ban_temp', ban_permanent: 'ban_permanent', unban: 'ban_temp', community_mute: 'community_sanction', community_ban: 'community_sanction', lift: 'community_sanction',
  lock: 'post_tools', unlock: 'post_tools', mark_spoiler: 'post_tools', flair: 'post_tools', move: 'move_post', pin: 'pin', unpin: 'pin', slow_mode: 'slow_temp', lockdown: 'lockdown',
  feature: 'feature_post', unfeature: 'feature_post', report_dismiss: 'see_queue', escalate: 'see_queue', gif_block: 'block_gif', gif_unblock: 'unblock_gif', gif_term: 'unblock_gif',
  channel_write: 'manage_rooms', space_write: 'edit_space_texts', role_moderator: 'appoint_moderators', role_space_admin: 'appoint_space_admins', role_global_admin: 'appoint_global_admins',
  appeal_decide: 'decide_appeal', space_lifecycle: 'manage_space', filter_edit: 'edit_filters', link_edit: 'edit_filters',
};
const OUTSIDE_MATRIX = ['delete', 'age_hold'];

describe('MIN_ROLE (SQL) equals the matrix (TypeScript)', () => {
  it('covers every key of MIN_ROLE', () => {
    expect(Object.keys(MIN_ROLE).sort()).toEqual([...Object.keys(MAP), ...OUTSIDE_MATRIX].sort());
  });
  for (const [key, action] of Object.entries(MAP)) {
    it(`${key} -> ${action}: lowest rank ${MIN_ROLE[key]}`, () => {
      // appointing a space admin: the plan says the owner appoints (the global admin only proposes): lowest rank with a yes is the owner.
      expect(lowest(action)).toBe(MIN_ROLE[key]);
    });
  }
  it('delete and age hold are moderator and above, never probation (the contract adds them to the matrix)', () => {
    expect(MIN_ROLE.delete).toBe('moderator');
    expect(MIN_ROLE.age_hold).toBe('moderator');
    expect(can('probation', 'ban_temp').allowed).toBe(false);
  });
});

describe('durations and windows', () => {
  it('lockdown caps: moderator 15 min, space admin 24 h (the matrix) and the SQL seconds', () => {
    expect(LOCKDOWN_MAX_SECONDS.moderator).toBe(15 * 60);
    expect(LOCKDOWN_MAX_SECONDS.space_admin).toBe(24 * 3600);
    expect(can('moderator', 'lockdown').max).toBe(15);
    expect(can('space_admin', 'lockdown').max).toBe(1440);
  });
  it('slow mode values, undo, appeal and SLA', () => {
    expect([...SLOW_MODE_VALUES]).toEqual([...SLOW_MODE_SECONDS]);
    expect(UNDO_WINDOW_SECONDS).toBe(MODERATION.hideUndoSeconds);
    expect(APPEAL_DECIDE_DAYS).toBe(MODERATION.appealDecideDays);
    expect(SLA_SECONDS.map((s) => s / 3600)).toEqual([MODERATION.slaHours.P0, MODERATION.slaHours.P1, MODERATION.slaHours.P2, MODERATION.slaHours.P3]);
    expect(CONTACT_FLAG_HITS).toBe(MODERATION.contactRepeatHits);
    expect(CONTACT_FLAG_WINDOW_S).toBe(MODERATION.contactRepeatHours * 3600);
  });
});

describe('LIMITS (SQL) equals limits.ts (TypeScript)', () => {
  const win = (xs: readonly { seconds: number; max: number }[]): Array<[number, number]> => xs.map((x) => [x.seconds, x.max]);
  const tiers = ['new', 'member', 'trusted', 'staff'] as const;
  it('chat, comments, GIFs per tier', () => {
    for (const t of tiers) {
      expect(win(LIMITS.chat[t]), `chat ${t}`).toEqual(win(CHAT_RATE[t]).map(([s, m]) => [s, m]).map((x) => x as [number, number]));
      expect(win(LIMITS.comment[t]), `comment ${t}`).toEqual(win(COMMENT_RATE[t] ?? []));
      expect(win(LIMITS.gif[t]), `gif ${t}`).toEqual(win(GIF.rate[t] ?? []));
    }
  });
  it('edits, hearts, joins and leaves (security review F13)', () => {
    for (const t of tiers) {
      expect(win(LIMITS.editMessage[t]), `editMessage ${t}`).toEqual(win(EDIT_MESSAGE_RATE[t]));
      expect(win(LIMITS.editPost[t]), `editPost ${t}`).toEqual(win(EDIT_POST_RATE[t]));
      expect(win(LIMITS.editComment[t]), `editComment ${t}`).toEqual(win(EDIT_COMMENT_RATE[t]));
      expect(win(LIMITS.heart[t]), `heart ${t}`).toEqual(win(HEART_RATE[t]));
    }
    expect(win(LIMITS.join)).toEqual(win(JOIN_RATE));
    expect(win(LIMITS.leave)).toEqual(win(LEAVE_RATE));
  });
  it('posts, reactions, reports, mentions', () => {
    for (const t of tiers) {
      expect(LIMITS.postsPerDay[t], `posts ${t}`).toBe(POSTS_PER_DAY[t]);
      expect(LIMITS.reactionsPerMinute[t], `reactions ${t}`).toBe(REACTIONS_PER_MINUTE[t]);
      expect(LIMITS.reportsPerDay[t], `reports ${t}`).toBe(REPORTS_PER_DAY[t]);
      expect(LIMITS.mentions[t], `mentions ${t}`).toBe(MENTIONS_PER_MESSAGE[t]);
    }
  });
  it('edit windows, duplicate window, new member and trusted rules, raid guard, auto-hide', () => {
    expect(LIMITS.editWindowChat).toBe(EDIT_WINDOW_MINUTES.chat * 60);
    expect(LIMITS.editWindowComment).toBe(EDIT_WINDOW_MINUTES.comment * 60);
    expect(LIMITS.duplicateWindow).toBe(DUPLICATE_WINDOW_SECONDS);
    expect(LIMITS.newMemberHours).toBe(EARNING.newMemberHours);
    expect(LIMITS.newMemberVisible).toBe(EARNING.newMemberVisibleItems);
    expect(LIMITS.holdAccountHours).toBe(EARNING.postHoldAccountHours);
    expect(LIMITS.accountAgeChat).toBe(EARNING.firstMessageAfterMinutes * 60);
    expect(LIMITS.trusted).toMatchObject({ memberDays: EARNING.trustedCommunityDays, activeDays: EARNING.trustedActiveDays, visibleItems: EARNING.trustedVisibleItems, visiblePosts: EARNING.trustedVisiblePosts, noSanctionDays: EARNING.trustedSanctionFreeDays });
    expect(LIMITS.voterAccountDays).toBe(EARNING.voteAccountDays);
    expect(LIMITS.applicantAccountDays).toBe(EARNING.applyAccountDays);
    expect(LIMITS.applicantNoSanctionDays).toBe(EARNING.applySanctionFreeDays);
    expect(LIMITS.probationDays).toBe(EARNING.probationDays);
    expect(LIMITS.raid).toMatchObject({ joins: AUTO_SLOW_MODE.joinsThreshold, joinWindow: AUTO_SLOW_MODE.joinsWindowMinutes * 60, messages: AUTO_SLOW_MODE.messagesThreshold, messageWindow: AUTO_SLOW_MODE.messagesWindowSeconds, slowSeconds: AUTO_SLOW_MODE.slowSeconds, slowFor: AUTO_SLOW_MODE.forMinutes * 60 });
    expect(LIMITS.autoHide).toMatchObject({ weight: MODERATION.autoHideReporters, windowHours: MODERATION.autoHideWindowHours, reporterAccountDays: MODERATION.autoHideAccountAgeDays, fastWeightTrusted: MODERATION.trustedReportWeight });
    expect(LIMITS.reportPauseAfter).toBe(MODERATION.reporterReliabilityLast);
    expect(LIMITS.reportPauseDays).toBe(MODERATION.reporterPauseDays);
  });
});
