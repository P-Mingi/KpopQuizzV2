// Limits by tier (plan 6.3, 6.4, 7.4, 8.x, 9.x) and the GIF caps (17.3, 17.4). Plain data: lane A
// mirrors every number in the RPC constants and a test compares the two. Names are frozen once
// committed; add, never rename.

import type { Tier } from './filters/types';

export type { Tier } from './filters/types';

/** `max` events in `seconds` (a sliding window counted on `(author_id, created_at desc)`). */
export interface RateRule {
  max: number;
  seconds: number;
}

const HOUR = 3600;
const DAY = 86400;

/** 6.3, chat messages. Staff: exempt from slow mode, soft cap 10 per 10 s. */
export const CHAT_RATE: Record<Tier, readonly RateRule[]> = {
  new: [{ max: 1, seconds: 15 }, { max: 20, seconds: HOUR }],
  member: [{ max: 5, seconds: 10 }, { max: 60, seconds: 600 }],
  trusted: [{ max: 8, seconds: 10 }],
  staff: [{ max: 10, seconds: 10 }],
};

/** 6.3, mentions per message. */
export const MENTIONS_PER_MESSAGE: Record<Tier, number> = { new: 1, member: 3, trusted: 5, staff: 10 };

/** 6.3, links. `none` = no link at all (new members); `allowlist` = domains of `cm_link_allow` only. */
export const LINKS: Record<Tier, 'none' | 'allowlist'> = { new: 'none', member: 'allowlist', trusted: 'allowlist', staff: 'allowlist' };

/** 6.3, reactions per minute. `null` = no cap of its own. */
export const REACTIONS_PER_MINUTE: Record<Tier, number | null> = { new: 30, member: 60, trusted: 60, staff: null };

/** 6.3 and 6.2, board posts per 24 h. New members: 1 a day, and held while the account is young (L3). */
export const POSTS_PER_DAY: Record<Tier, number | null> = { new: 1, member: 3, trusted: 6, staff: null };

/** 6.3, comments. */
export const COMMENT_RATE: Record<Tier, readonly RateRule[] | null> = {
  new: [{ max: 1, seconds: 30 }, { max: 20, seconds: DAY }],
  member: [{ max: 1, seconds: 10 }, { max: 200, seconds: DAY }],
  trusted: [{ max: 1, seconds: 5 }],
  staff: null,
};

/** 6.3, reports per day. */
export const REPORTS_PER_DAY: Record<Tier, number | null> = { new: 10, member: 20, trusted: 30, staff: null };

/** Edits and light actions (security review F13), by the tier of the author in the space; `[]` = no cap (staff, for posts and comments). Mirrored in SQL (`cm_rate_hits`). */
export const EDIT_MESSAGE_RATE: Record<Tier, readonly RateRule[]> = {
  new: [{ max: 2, seconds: 10 }, { max: 10, seconds: 600 }],
  member: [{ max: 5, seconds: 10 }, { max: 30, seconds: 600 }],
  trusted: [{ max: 8, seconds: 10 }, { max: 60, seconds: 600 }],
  staff: [{ max: 10, seconds: 10 }],
};
export const EDIT_POST_RATE: Record<Tier, readonly RateRule[]> = {
  new: [{ max: 2, seconds: 60 }, { max: 10, seconds: DAY }],
  member: [{ max: 5, seconds: 60 }, { max: 40, seconds: DAY }],
  trusted: [{ max: 10, seconds: 60 }, { max: 100, seconds: DAY }],
  staff: [],
};
export const EDIT_COMMENT_RATE: Record<Tier, readonly RateRule[]> = {
  new: [{ max: 2, seconds: 30 }, { max: 20, seconds: HOUR }],
  member: [{ max: 3, seconds: 10 }, { max: 60, seconds: HOUR }],
  trusted: [{ max: 6, seconds: 10 }, { max: 120, seconds: HOUR }],
  staff: [],
};
export const HEART_RATE: Record<Tier, readonly RateRule[]> = {
  new: [{ max: 10, seconds: 10 }, { max: 100, seconds: HOUR }],
  member: [{ max: 20, seconds: 10 }, { max: 300, seconds: HOUR }],
  trusted: [{ max: 30, seconds: 10 }, { max: 600, seconds: HOUR }],
  staff: [{ max: 60, seconds: 10 }],
};
/** Joins and leaves by one account over every space (the same for each tier). */
export const JOIN_RATE: readonly RateRule[] = [{ max: 5, seconds: 60 }, { max: 30, seconds: HOUR }];
export const LEAVE_RATE: readonly RateRule[] = [{ max: 5, seconds: 60 }, { max: 30, seconds: HOUR }];

/** 6.3, edits. Posts can be edited any time (history kept). */
export const EDIT_WINDOW_MINUTES = { chat: 15, comment: 60 } as const;

/** 6.3, duplicate text: the same normalised text in this many seconds, anywhere, is refused. */
export const DUPLICATE_WINDOW_SECONDS = 60;

/** 6.3, slow mode values (seconds; 0 = off). Temporary slow mode: up to 1 h. */
export const SLOW_MODE_SECONDS = [0, 5, 10, 30, 60, 300, 900] as const;
export const SLOW_MODE_TEMP_MAX_MINUTES = 60;

/** 6.3, raid guard: 10+ joins in 10 minutes or 30 messages in 30 s turns on slow mode for new members. */
export const AUTO_SLOW_MODE = {
  joinsThreshold: 10,
  joinsWindowMinutes: 10,
  messagesThreshold: 30,
  messagesWindowSeconds: 30,
  slowSeconds: 30,
  forMinutes: 30,
} as const;

/** 4.1 and 8.1 to 8.4, sizes. */
export const SIZES = {
  chatMaxChars: 1000,
  chatMaxLines: 12,
  commentMaxChars: 2000,
  postTitleMin: 8,
  postTitleMax: 120,
  postBodyMaxChars: 20000,
  blogMinWords: 150,
  replyQuoteChars: 80,
  historyPageSize: 50,
  pinsPerChatRoom: 5,
  pinsPerBoard: 3,
  /** 8.1: the counter shows from this many characters. */
  chatCounterFrom: 900,
} as const;

/** 8.4, polls. */
export const POLLS = { optionsMin: 2, optionsMax: 6, daysMin: 1, daysMax: 7, resultsFromVotes: 5, perDayTrusted: 1 } as const;

/** 9.3, 9.5, 9.6: reports, notices, appeals. */
export const MODERATION = {
  reportDetailsMaxChars: 500,
  reasonMaxChars: 500,
  appealMaxChars: 1000,
  appealWindowMonths: 6,
  appealDecideDays: 7,
  /** 9.3 auto-hide: distinct reporters whose accounts are this old, in this window. */
  autoHideReporters: 3,
  autoHideAccountAgeDays: 7,
  autoHideWindowHours: 24,
  /** A trusted reporter counts for 2. */
  trustedReportWeight: 2,
  /** "A minor may be at risk" and sasaeng: 1 trusted reporter or 2 members. */
  autoHideSevereMembers: 2,
  /** 9.3 reporter reliability: the last 10 reports all dismissed pauses reports for 7 days. */
  reporterReliabilityLast: 10,
  reporterPauseDays: 7,
  /** 9.3 public notice form: per hashed IP. */
  publicNoticePerHour: 5,
  /** 9.2 contact: this many hits in this window raise a P1 flag. */
  contactRepeatHits: 3,
  contactRepeatHours: 24,
  /** S26: the staff member who hid it may undo it for this many seconds. */
  hideUndoSeconds: 10,
  /** 9.4 priority targets, hours (08:00 to 24:00 CET). */
  slaHours: { P0: 1, P1: 12, P2: 24, P3: 72 },
  /** 6.5 and 9.6: a moderator above this reversal rate gets coaching. */
  reversalCoachingRate: 0.2,
  /** 6.2: owner can veto an appointment within this many days. */
  appointVetoDays: 7,
} as const;

/** 6.2 emergency lockdown caps by role, in minutes. */
export const LOCKDOWN_MINUTES = { moderator: 15, space_admin: 24 * 60, global_admin: 7 * 24 * 60, owner: 7 * 24 * 60 } as const;

/** 6.1 and 6.4: how the tiers and the staff ladder are earned. */
export const EARNING = {
  /** New member: the first 72 hours after onboarding and until 5 visible messages or comments. */
  newMemberHours: 72,
  newMemberVisibleItems: 5,
  /** Trusted member. */
  trustedCommunityDays: 30,
  trustedActiveDays: 14,
  trustedVisibleItems: 100,
  trustedVisiblePosts: 5,
  trustedSanctionFreeDays: 60,
  /** Moderator probation, and the moderator days before a space admin can be appointed. */
  probationDays: 30,
  spaceAdminAfterModDays: 30,
  /** 7.4: first chat message after this many minutes; a board post is held under 24 h or with no quiz play. */
  firstMessageAfterMinutes: 10,
  postHoldAccountHours: 24,
  /** 6.2 L5: vote for a new space. L6: apply to moderate. */
  voteAccountDays: 7,
  applyAccountDays: 30,
  applyMinAge: 18,
  applySanctionFreeDays: 90,
} as const;

/** CM-ST02: stickers, counted on top of CHAT_RATE (a sticker is also a message). Staff: no extra cap. */
export const STICKER_RATE: Record<Tier, readonly RateRule[]> = {
  new: [{ max: 1, seconds: 30 }, { max: 10, seconds: HOUR }],
  member: [{ max: 2, seconds: 30 }, { max: 30, seconds: HOUR }],
  trusted: [{ max: 3, seconds: 30 }, { max: 60, seconds: HOUR }],
  staff: [],
};

/** 17.3 and 17.4: GIFs. A GIF message counts as a message for CHAT_RATE and as a comment for COMMENT_RATE. */
export const GIF = {
  /** Per tier: a cap on GIF messages. `null` = new members cannot send GIFs. Staff: soft cap, exempt from slow mode. */
  rate: {
    new: null,
    member: [{ max: 1, seconds: 30 }, { max: 20, seconds: HOUR }],
    trusted: [{ max: 1, seconds: 15 }, { max: 40, seconds: HOUR }],
    staff: [{ max: 1, seconds: 10 }],
  } as Record<Tier, readonly RateRule[] | null>,
  perMessage: 1,
  perComment: 1,
  perPost: 3,
  altMaxChars: 100,
  mediaMaxBytes: 2 * 1024 * 1024,
  /** A `cm_gif_media` row older than this is re-read from the provider before a send. */
  mediaFreshHours: 24,
  searchQueryMin: 1,
  searchQueryMax: 50,
  perPage: 24,
  /** If fewer than this many items survive the filters and a next page exists, fetch it once. */
  minResultsBeforeNextPage: 8,
  resultTtlSeconds: { search: 600, trending: 900 },
  blocklistCacheSeconds: 60,
  /** `cm_rate_take` buckets: [bucket, window seconds, max]. */
  buckets: {
    search: { seconds: 60, max: 30 },
    searchDay: { seconds: DAY, max: 300 },
    trending: { seconds: 60, max: 20 },
  },
  /** The fixed category chips (17.4). */
  chips: ['Happy', 'Love', 'Hype', 'Wow', 'Sad', 'Thank you', 'Dance', 'LOL'],
  /** 17.8: a block lists at most this many topics to broadcast to. */
  blockPlacesMax: 50,
} as const;
