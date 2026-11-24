// COMMUNITY-1 S2 (11.15): the SQL mirror of the 6.2 matrix compared with lane D's permissions.ts cell by cell, and the SQL
// limits compared with limits.ts. A moderation action is allowed to a staff rank in SQL when rank >= cm_min_rank(key).

import { beforeAll, describe, expect, it, vi } from 'vitest';

import { ACTION_POWER, can, STAFF_POWER, STAFF_ROLES } from '../permissions';
import {
  AUTO_SLOW_MODE, CHAT_RATE, COMMENT_RATE, DUPLICATE_WINDOW_SECONDS, EARNING, EDIT_WINDOW_MINUTES, GIF, MENTIONS_PER_MESSAGE, MODERATION, POLLS, POSTS_PER_DAY,
  REACTIONS_PER_MINUTE, REPORTS_PER_DAY, SIZES as LSIZES,
} from '../limits';
import { MIN_ROLE, ROLE_RANK } from '../types';

import { apply, freshDb, one } from './harness';

import type { PGlite } from '@electric-sql/pglite';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });

/** SQL key of MIN_ROLE -> action of the matrix of permissions.ts. A key with no row in the plan's matrix is listed in UNMATRIXED. */
const KEY_TO_ACTION: Record<string, string> = {
  hide: 'hide_restore', restore: 'hide_restore', approve: 'approve_held', warn: 'warn', unmute: 'mute_short', mute_short: 'mute_short', mute_long: 'mute_7d',
  ban_timed: 'ban_temp', ban_permanent: 'ban_permanent', unban: 'ban_temp', community_mute: 'community_sanction', community_ban: 'community_sanction', lift: 'community_sanction',
  lock: 'post_tools', unlock: 'post_tools', mark_spoiler: 'post_tools', flair: 'post_tools', move: 'move_post', pin: 'pin', unpin: 'pin', slow_mode: 'slow_temp',
  lockdown: 'lockdown', feature: 'feature_post', unfeature: 'feature_post', channel_write: 'manage_rooms', space_write: 'edit_space_texts', role_moderator: 'appoint_moderators',
  role_space_admin: 'appoint_space_admins', role_global_admin: 'appoint_global_admins', space_lifecycle: 'manage_space', filter_edit: 'edit_filters', link_edit: 'edit_filters',
  gif_block: 'block_gif', gif_unblock: 'unblock_gif', gif_term: 'unblock_gif', appeal_decide: 'decide_appeal',
};
/** Keys the plan's matrix has no row for: decisions of CONTRACT.md section 11 (item 12) and the two always-offered actions. */
const UNMATRIXED = ['delete', 'age_hold', 'report_dismiss', 'escalate'];

describe('the SQL matrix against permissions.ts', () => {
  let db: PGlite;
  beforeAll(async () => {
    db = await freshDb();
    await apply(db, ['C01-core.sql']);
  });

  it('every key of MIN_ROLE is mapped or listed as unmatrixed, and SQL equals types.ts', async () => {
    for (const k of Object.keys(MIN_ROLE)) {
      expect(k in KEY_TO_ACTION || UNMATRIXED.includes(k), k).toBe(true);
      expect(await one<number>(db, 'select public.cm_min_rank($1)', [k]), k).toBe(ROLE_RANK[MIN_ROLE[k]!]);
    }
  });

  it('cell by cell: a staff rank is allowed in SQL exactly when the matrix says Y', async () => {
    for (const [key, action] of Object.entries(KEY_TO_ACTION)) {
      const min = await one<number>(db, 'select public.cm_min_rank($1)', [key]);
      for (const role of STAFF_ROLES) {
        const sqlAllowed = STAFF_POWER[role] >= min;
        // A global admin "proposes" filter edits for a space admin: only Y counts as allowed in both.
        expect(sqlAllowed, `${key} (${action}) as ${role}`).toBe(can(role, action as never).allowed);
      }
    }
  });

  it('appeal decision power: the SQL ranks of ACTION_POWER', async () => {
    const pairs: Array<[string, string]> = [['mute_short', 'mute_short'], ['mute_7d', 'mute_long'], ['ban_temp', 'ban_timed'], ['ban_permanent', 'ban_permanent'], ['community_sanction', 'community_ban']];
    for (const [power, key] of pairs) expect(ACTION_POWER[power], power).toBe(await one<number>(db, 'select public.cm_min_rank($1)', [key]));
  });
});

describe('the SQL limits against limits.ts', () => {
  let db: PGlite;
  beforeAll(async () => {
    db = await freshDb();
    await apply(db, ['C01-core.sql']);
  });
  const sqlWindows = async (kind: string, tier: string): Promise<Array<{ max: number; seconds: number }>> =>
    (await one<Array<{ max: number; seconds: number }>>(db, 'select public.cm_limit_windows($1, $2)', [kind, tier])) ?? [];
  const sortW = (w: ReadonlyArray<{ max: number; seconds: number }>): string[] => w.map((x) => `${x.max}/${x.seconds}`).sort();
  const num = async (kind: string, tier: string): Promise<number | null> => (await one<number | null>(db, 'select public.cm_limit_num($1, $2)', [kind, tier])) ?? null;
  const k = (name: string): Promise<number> => one<number>(db, 'select public.cm_const($1)', [name]);

  it('chat, comment and GIF windows per tier', async () => {
    for (const tier of ['new', 'member', 'trusted', 'staff'] as const) {
      expect(sortW(await sqlWindows('chat', tier)), `chat ${tier}`).toEqual(sortW(CHAT_RATE[tier]));
      expect(sortW(await sqlWindows('comment', tier)), `comment ${tier}`).toEqual(sortW(COMMENT_RATE[tier] ?? []));
      expect(sortW(await sqlWindows('gif', tier)), `gif ${tier}`).toEqual(sortW(GIF.rate[tier] ?? []));
    }
  });

  it('posts, reactions, reports and mentions per tier', async () => {
    for (const tier of ['new', 'member', 'trusted', 'staff'] as const) {
      expect(await num('postsPerDay', tier), `posts ${tier}`).toBe(POSTS_PER_DAY[tier]);
      expect(await num('reactionsPerMinute', tier), `reactions ${tier}`).toBe(REACTIONS_PER_MINUTE[tier]);
      expect(await num('reportsPerDay', tier), `reports ${tier}`).toBe(REPORTS_PER_DAY[tier]);
      expect(await num('mentions', tier), `mentions ${tier}`).toBe(MENTIONS_PER_MESSAGE[tier]);
    }
  });

  it('sizes, windows, earning and moderation constants', async () => {
    const pairs: Array<[string, number]> = [
      ['chatBody', LSIZES.chatMaxChars], ['chatLines', LSIZES.chatMaxLines], ['commentBody', LSIZES.commentMaxChars], ['titleMin', LSIZES.postTitleMin], ['titleMax', LSIZES.postTitleMax],
      ['postBodyChars', LSIZES.postBodyMaxChars], ['blogMinWords', LSIZES.blogMinWords], ['pins', LSIZES.pinsPerChatRoom], ['boardPins', LSIZES.pinsPerBoard], ['historyPage', LSIZES.historyPageSize],
      ['pollOptionMin', POLLS.optionsMin], ['pollOptionMax', POLLS.optionsMax], ['pollDaysMin', POLLS.daysMin], ['pollDaysMax', POLLS.daysMax],
      ['editWindowChat', EDIT_WINDOW_MINUTES.chat * 60], ['editWindowComment', EDIT_WINDOW_MINUTES.comment * 60], ['duplicateWindow', DUPLICATE_WINDOW_SECONDS],
      ['raid_joins', AUTO_SLOW_MODE.joinsThreshold], ['raid_joinWindow', AUTO_SLOW_MODE.joinsWindowMinutes * 60], ['raid_messages', AUTO_SLOW_MODE.messagesThreshold],
      ['raid_messageWindow', AUTO_SLOW_MODE.messagesWindowSeconds], ['raid_slowSeconds', AUTO_SLOW_MODE.slowSeconds], ['raid_slowFor', AUTO_SLOW_MODE.forMinutes * 60],
      ['details', MODERATION.reportDetailsMaxChars], ['reason', MODERATION.reasonMaxChars], ['appeal', MODERATION.appealMaxChars], ['autoHide_weight', MODERATION.autoHideReporters],
      ['autoHide_reporterAccountDays', MODERATION.autoHideAccountAgeDays], ['autoHide_windowHours', MODERATION.autoHideWindowHours], ['autoHide_fastWeightTrusted', MODERATION.trustedReportWeight],
      ['autoHide_fastWeightMembers', MODERATION.autoHideSevereMembers], ['reportPauseAfter', MODERATION.reporterReliabilityLast], ['reportPauseDays', MODERATION.reporterPauseDays],
      ['newMemberHours', EARNING.newMemberHours], ['newMemberVisible', EARNING.newMemberVisibleItems], ['trusted_memberDays', EARNING.trustedCommunityDays], ['trusted_activeDays', EARNING.trustedActiveDays],
      ['trusted_visibleItems', EARNING.trustedVisibleItems], ['trusted_visiblePosts', EARNING.trustedVisiblePosts], ['trusted_noSanctionDays', EARNING.trustedSanctionFreeDays],
      ['probationDays', EARNING.probationDays], ['accountAgeChat', EARNING.firstMessageAfterMinutes * 60], ['holdAccountHours', EARNING.postHoldAccountHours], ['voterAccountDays', EARNING.voteAccountDays],
      ['applicantAccountDays', EARNING.applyAccountDays], ['applicantNoSanctionDays', EARNING.applySanctionFreeDays], ['gifPerPost', GIF.perPost], ['alt', GIF.altMaxChars],
    ];
    for (const [name, v] of pairs) expect(await k(name), name).toBe(v);
  });
});
