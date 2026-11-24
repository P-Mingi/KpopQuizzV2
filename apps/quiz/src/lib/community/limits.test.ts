import { describe, expect, it } from 'vitest';

import {
  AUTO_SLOW_MODE, CHAT_RATE, COMMENT_RATE, DUPLICATE_WINDOW_SECONDS, EDIT_WINDOW_MINUTES, GIF, LINKS, MENTIONS_PER_MESSAGE, MODERATION,
  POSTS_PER_DAY, REACTIONS_PER_MINUTE, REPORTS_PER_DAY, SIZES, SLOW_MODE_SECONDS,
} from './limits';
import { MATRIX } from './permissions';

// Plan 6.3 and 17.3, written out here as numbers. Lane A mirrors the same numbers in SQL.

describe('6.3 limits by tier', () => {
  it('chat messages', () => {
    expect(CHAT_RATE.new).toEqual([{ max: 1, seconds: 15 }, { max: 20, seconds: 3600 }]);
    expect(CHAT_RATE.member).toEqual([{ max: 5, seconds: 10 }, { max: 60, seconds: 600 }]);
    expect(CHAT_RATE.trusted).toEqual([{ max: 8, seconds: 10 }]);
    expect(CHAT_RATE.staff).toEqual([{ max: 10, seconds: 10 }]);
  });
  it('mentions agree with the matrix', () => {
    expect(MENTIONS_PER_MESSAGE).toEqual({ new: 1, member: 3, trusted: 5, staff: 10 });
    expect(MATRIX.mention.new_member.max).toBe(MENTIONS_PER_MESSAGE.new);
    expect(MATRIX.mention.member.max).toBe(MENTIONS_PER_MESSAGE.member);
    expect(MATRIX.mention.trusted.max).toBe(MENTIONS_PER_MESSAGE.trusted);
    expect(MATRIX.mention.moderator.max).toBe(MENTIONS_PER_MESSAGE.staff);
  });
  it('links, reactions, posts, comments, reports', () => {
    expect(LINKS).toEqual({ new: 'none', member: 'allowlist', trusted: 'allowlist', staff: 'allowlist' });
    expect(REACTIONS_PER_MINUTE).toEqual({ new: 30, member: 60, trusted: 60, staff: null });
    expect(POSTS_PER_DAY).toEqual({ new: 1, member: 3, trusted: 6, staff: null });
    expect(POSTS_PER_DAY.member).toBe(MATRIX.write_post.member.max);
    expect(POSTS_PER_DAY.trusted).toBe(MATRIX.write_post.trusted.max);
    expect(COMMENT_RATE.new).toEqual([{ max: 1, seconds: 30 }, { max: 20, seconds: 86400 }]);
    expect(COMMENT_RATE.member).toEqual([{ max: 1, seconds: 10 }, { max: 200, seconds: 86400 }]);
    expect(COMMENT_RATE.trusted).toEqual([{ max: 1, seconds: 5 }]);
    expect(REPORTS_PER_DAY).toEqual({ new: 10, member: 20, trusted: 30, staff: null });
  });
  it('edits, duplicates, slow mode', () => {
    expect(EDIT_WINDOW_MINUTES).toEqual({ chat: 15, comment: 60 });
    expect(DUPLICATE_WINDOW_SECONDS).toBe(60);
    expect(SLOW_MODE_SECONDS).toEqual([0, 5, 10, 30, 60, 300, 900]);
    expect(AUTO_SLOW_MODE).toMatchObject({ joinsThreshold: 10, joinsWindowMinutes: 10, messagesThreshold: 30, messagesWindowSeconds: 30, slowSeconds: 30, forMinutes: 30 });
  });
  it('sizes and moderation numbers of the plan', () => {
    expect(SIZES).toMatchObject({ chatMaxChars: 1000, chatMaxLines: 12, commentMaxChars: 2000, postBodyMaxChars: 20000, postTitleMin: 8, postTitleMax: 120, pinsPerChatRoom: 5, pinsPerBoard: 3 });
    expect(MODERATION).toMatchObject({ reportDetailsMaxChars: 500, appealMaxChars: 1000, appealDecideDays: 7, publicNoticePerHour: 5, autoHideReporters: 3, trustedReportWeight: 2 });
    expect(MODERATION.slaHours).toEqual({ P0: 1, P1: 12, P2: 24, P3: 72 });
  });
});

describe('17.3 and 17.4 GIF caps', () => {
  it('rates per tier', () => {
    expect(GIF.rate.new).toBeNull();
    expect(GIF.rate.member).toEqual([{ max: 1, seconds: 30 }, { max: 20, seconds: 3600 }]);
    expect(GIF.rate.trusted).toEqual([{ max: 1, seconds: 15 }, { max: 40, seconds: 3600 }]);
    expect(GIF.rate.staff).toEqual([{ max: 1, seconds: 10 }]);
  });
  it('per item, search buckets and caches', () => {
    expect(GIF).toMatchObject({ perMessage: 1, perComment: 1, perPost: 3, altMaxChars: 100, perPage: 24, minResultsBeforeNextPage: 8, mediaFreshHours: 24 });
    expect(GIF.mediaMaxBytes).toBe(2 * 1024 * 1024);
    expect(GIF.resultTtlSeconds).toEqual({ search: 600, trending: 900 });
    expect(GIF.buckets).toEqual({ search: { seconds: 60, max: 30 }, searchDay: { seconds: 86400, max: 300 }, trending: { seconds: 60, max: 20 } });
    expect(GIF.blocklistCacheSeconds).toBe(60);
    expect(GIF.chips).toEqual(['Happy', 'Love', 'Hype', 'Wow', 'Sad', 'Thank you', 'Dance', 'LOL']);
  });
  it('a GIF never allows more than the plain message limit', () => {
    for (const t of ['member', 'trusted', 'staff'] as const) {
      const g = GIF.rate[t]!;
      expect(g[0]!.max).toBe(1);
    }
  });
});
