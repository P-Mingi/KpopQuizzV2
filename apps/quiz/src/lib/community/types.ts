// COMMUNITY-1 contract, shared enums and constants (docs/community/CONTRACT.md sections 1 and 9).
// Lane A (CMA) owns this file. These values are the SQL side of the contract: C01 to C07 mirror them
// (CHECK constraints, function constants) and lane D's permissions.ts, tiers.ts and limits.ts are
// compared to them cell by cell by a test in S2. Nothing here reads the environment or the database.

import type { SiteId } from '@/lib/site/types';

export type { SiteId };

// ---------------------------------------------------------------------------------------------
// Closed lists

export const SPACE_KINDS = ['fandom', 'lounge'] as const;
export type SpaceKind = (typeof SPACE_KINDS)[number];

export const SPACE_STATUSES = ['planned', 'open', 'resting', 'closed'] as const;
export type SpaceStatus = (typeof SPACE_STATUSES)[number];

export const SPACE_ACCESS = ['invite', 'open'] as const;
export type SpaceAccess = (typeof SPACE_ACCESS)[number];

export const CHANNEL_KINDS = ['board', 'chat', 'event', 'mod'] as const;
export type ChannelKind = (typeof CHANNEL_KINDS)[number];

export const CHANNEL_STATUSES = ['open', 'locked', 'archived'] as const;
export type ChannelStatus = (typeof CHANNEL_STATUSES)[number];

export const READ_ROLES = ['public', 'member', 'staff'] as const;
export type ReadRole = (typeof READ_ROLES)[number];

export const MIN_WRITE_ROLES = ['member', 'trusted', 'moderator'] as const;
export type MinWriteRole = (typeof MIN_WRITE_ROLES)[number];

export const SLOW_MODE_VALUES = [0, 5, 10, 30, 60, 300, 900] as const;

/** `cm_members.role`. */
export const MEMBER_ROLES = ['member', 'moderator', 'space_admin'] as const;
export type MemberRole = (typeof MEMBER_ROLES)[number];

/** `cm_staff.role`. */
export const STAFF_ROLES = ['owner', 'global_admin'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

/** `cm_mod_actions.actor_role` and the result of `cm_role_in` for staff. */
export const ACTOR_ROLES = ['owner', 'global_admin', 'space_admin', 'moderator', 'probation', 'system'] as const;
export type ActorRole = (typeof ACTOR_ROLES)[number];

/** Staff power, low to high. `system` is outside the ladder (automated). */
export const ROLE_RANK: Readonly<Record<Exclude<ActorRole, 'system'> | 'member', number>> = {
  member: 0, probation: 1, moderator: 2, space_admin: 3, global_admin: 4, owner: 5,
};
export type RankedRole = keyof typeof ROLE_RANK;

export const TIERS = ['new', 'member', 'trusted', 'staff'] as const;
export type Tier = (typeof TIERS)[number];

export const AGE_BANDS = ['u13', '13_14', '15_17', '18p'] as const;
export type AgeBand = (typeof AGE_BANDS)[number];

export const MESSAGE_KINDS = ['text', 'quiz_card', 'result_card', 'system', 'sticker'] as const;
export type MessageKind = (typeof MESSAGE_KINDS)[number];

export const CONTENT_STATUSES = ['visible', 'held', 'hidden', 'deleted'] as const;
export type ContentStatus = (typeof CONTENT_STATUSES)[number];

/** The 6 drawn icons (D-17, O-5), in display order. */
export const REACTIONS = ['love', 'haha', 'shook', 'crying', 'fire', 'cheer'] as const;
export type Reaction = (typeof REACTIONS)[number];

export const EVENT_KINDS = ['office_hours', 'quiz_night', 'comeback', 'episode', 'other'] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

export const EVENT_STATUSES = ['scheduled', 'cancelled', 'done'] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

export const AUTHOR_KINDS = ['fan', 'system'] as const;
export type AuthorKind = (typeof AUTHOR_KINDS)[number];

export const NOTIF_MODES = ['mentions', 'none'] as const;
export type NotifMode = (typeof NOTIF_MODES)[number];

export const JOINED_VIA = ['join', 'invite', 'owner', 'import'] as const;
export type JoinedVia = (typeof JOINED_VIA)[number];

export const SANCTION_KINDS = ['mute', 'ban', 'age_hold'] as const;
export type SanctionKind = (typeof SANCTION_KINDS)[number];

export const SANCTION_SCOPES = ['space', 'community'] as const;
export type SanctionScope = (typeof SANCTION_SCOPES)[number];

export const BLOCK_KINDS = ['mute', 'block'] as const;
export type BlockKind = (typeof BLOCK_KINDS)[number];

export const HEART_TARGETS = ['post', 'comment'] as const;
export type HeartTarget = (typeof HEART_TARGETS)[number];

export const SORTS = ['new', 'hot', 'top'] as const;
export type PostSort = (typeof SORTS)[number];
export const TOP_WINDOWS = ['week', 'month', 'all'] as const;
export type TopWindow = (typeof TOP_WINDOWS)[number];
export const COMMENT_SORTS = ['top', 'new'] as const;
export type CommentSort = (typeof COMMENT_SORTS)[number];

// ---------------------------------------------------------------------------------------------
// Rules (9.1). Version 1. A new version is an owner decision: it asks every fan again at the next write.

export const RULES_VERSION = 1;
export const RULE_CODES = ['R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8', 'R9', 'R10', 'S1', 'S2', 'S3', 'LAW'] as const;
export type RuleCode = (typeof RULE_CODES)[number];

// ---------------------------------------------------------------------------------------------
// Reports (9.3, 9.4). Priority 0 is the most urgent. The numbers are the ones of flow-moderation.dc.html.

export const REPORT_REASONS = [
  'insult', 'hate', 'sexual', 'minor_risk', 'private_life', 'sasaeng', 'spam', 'spoiler', 'lyrics', 'self_harm',
  'illegal', 'impersonation', 'other',
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export const REPORT_REASON_TEXT: Readonly<Record<ReportReason, string>> = {
  insult: 'Insult or harassment',
  hate: 'Hate',
  sexual: 'Sexual content',
  minor_risk: 'Someone may be in danger',
  private_life: 'Private life or rumours about an idol',
  sasaeng: 'Location, schedule or private info (sasaeng)',
  spam: 'Spam',
  spoiler: 'Untagged spoiler',
  lyrics: 'Lyrics or copied content',
  self_harm: 'Someone may hurt themselves',
  illegal: 'Illegal content',
  impersonation: 'Pretending to be someone',
  other: 'Something else',
};

/** A line under a reason when the label alone is not enough (only the "in danger" choice has one). */
export const REPORT_REASON_HINT: Readonly<Partial<Record<ReportReason, string>>> = {
  minor_risk: 'Someone at risk, self-harm, a threat',
};

export const REPORT_PRIORITY: Readonly<Record<ReportReason, 0 | 1 | 2 | 3>> = {
  insult: 1, hate: 1, sexual: 1, minor_risk: 0, private_life: 2, sasaeng: 0, spam: 2, spoiler: 2, lyrics: 3,
  self_harm: 0, illegal: 1, impersonation: 2, other: 3,
};

/** SLA target by priority, in seconds (9.4: 1 h, 12 h, 24 h, 72 h). */
export const SLA_SECONDS: readonly [number, number, number, number] = [3600, 43200, 86400, 259200];

/** The rule a system auto-hide quotes, per reason. A reason with no entry never auto-hides (self_harm, other). */
export const AUTOHIDE_RULE: Readonly<Partial<Record<ReportReason, RuleCode>>> = {
  insult: 'R1', hate: 'R1', sexual: 'R4', minor_risk: 'R4', private_life: 'R2', sasaeng: 'R3', spam: 'R9',
  spoiler: 'R8', lyrics: 'R7', illegal: 'LAW', impersonation: 'R1',
};

/** Reasons where 1 trusted reporter or 2 members are enough to auto-hide (9.3). */
export const FAST_HIDE_REASONS: readonly ReportReason[] = ['minor_risk', 'sasaeng'];

export const REPORT_SOURCES = ['fan', 'notice', 'filter'] as const;
export type ReportSource = (typeof REPORT_SOURCES)[number];
export const REPORT_STATUSES = ['open', 'actioned', 'dismissed', 'escalated'] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];
export const REPORT_TARGET_TYPES = ['message', 'post', 'comment', 'member', 'space', 'url'] as const;
export type ReportTargetType = (typeof REPORT_TARGET_TYPES)[number];

/** Filter categories (9.2), plus the four of AUTOMOD-1 (AM01 widens the SQL checks). Since AUTOMOD-1 every category can reach SQL as a
 *  hold or a flag (MOD11). */
export const FILTER_CATEGORIES = ['abuse', 'sexual_idol', 'private_life', 'sasaeng', 'contact', 'self_harm', 'lyrics', 'spam', 'grooming', 'doxxing', 'scam', 'rumour'] as const;
export type FilterCategory = (typeof FILTER_CATEGORIES)[number];
/** What `cm_filter_hits.category` takes: the categories above plus the two the engine files under a block (`link`, `gif_term`). */
export const HIT_CATEGORIES = [...FILTER_CATEGORIES, 'link', 'gif_term'] as const;
export type HitCategory = (typeof HIT_CATEGORIES)[number];
/** `cm_filter_hits.channel_kind` and the surface of a filtered text (lane D's FilterChannelKind). */
export const HIT_CHANNELS = ['chat', 'event', 'board', 'comment', 'mod', 'gif_alt', 'gif_search', 'gif_meta'] as const;
export type HitChannel = (typeof HIT_CHANNELS)[number];
export const FILTER_ACTIONS = ['block', 'hold', 'flag', 'care'] as const;
export type FilterAction = (typeof FILTER_ACTIONS)[number];

/** A hold or flag category as the route hands it to a write RPC, and the report row it makes (reason, priority). */
export const FILTER_TO_REPORT: Readonly<Partial<Record<FilterCategory, { reason: ReportReason; priority: 0 | 1 | 2 | 3 }>>> = {
  private_life: { reason: 'private_life', priority: 2 },
  sasaeng: { reason: 'sasaeng', priority: 0 },
  contact: { reason: 'other', priority: 1 },
  self_harm: { reason: 'self_harm', priority: 0 },
  lyrics: { reason: 'lyrics', priority: 3 },
  spam: { reason: 'spam', priority: 2 },
};
export const HOLD_CATEGORIES: readonly FilterCategory[] = ['private_life', 'sasaeng', 'spam'];
export const FLAG_CATEGORIES: readonly FilterCategory[] = ['contact', 'self_harm', 'lyrics', 'spam'];

/** 3 contact hits in 24 h make a P1 flag for staff (9.2). */
export const CONTACT_FLAG_HITS = 3;
export const CONTACT_FLAG_WINDOW_S = 86400;

// ---------------------------------------------------------------------------------------------
// Moderation actions (11.4 + 17.5)

export const ACTIONS = [
  'hide', 'restore', 'approve', 'delete', 'warn', 'mute', 'unmute', 'ban', 'unban', 'community_mute', 'community_ban',
  'lift', 'lock', 'unlock', 'pin', 'unpin', 'feature', 'unfeature', 'move', 'mark_spoiler', 'flair', 'slow_mode',
  'lockdown', 'age_hold', 'channel_create', 'channel_update', 'channel_archive', 'role_grant', 'role_revoke',
  'space_create', 'space_open', 'space_rest', 'space_reopen', 'space_close', 'rules_update', 'filter_update',
  'link_update', 'report_dismiss', 'appeal_decide', 'escalate', 'gif_block', 'gif_unblock', 'reveal',
] as const;
export type ModAction = (typeof ACTIONS)[number];

/** `cm_mod_actions.target_type`. */
export const AUDIT_TARGET_TYPES = ['message', 'post', 'comment', 'member', 'channel', 'space', 'gif', 'report', 'appeal', 'filter', 'link'] as const;
export type AuditTargetType = (typeof AUDIT_TARGET_TYPES)[number];

/** The actions `cm_mod_act` accepts in one decision (the others have their own RPC and write their own audit row). */
export const MOD_ACT_ACTIONS = [
  'hide', 'restore', 'approve', 'delete', 'warn', 'mute', 'unmute', 'ban', 'unban', 'community_mute', 'community_ban',
  'lift', 'lock', 'unlock', 'feature', 'unfeature', 'move', 'mark_spoiler', 'flair', 'slow_mode', 'lockdown',
  'age_hold', 'report_dismiss', 'escalate',
] as const satisfies readonly ModAction[];
export type ModActAction = (typeof MOD_ACT_ACTIONS)[number];

/** Actions that restrict a fan or remove content: they create a notice (statement of reasons, 9.5) and need a rule and a reason. */
export const RESTRICTING_ACTIONS: readonly ModAction[] = ['hide', 'delete', 'warn', 'mute', 'ban', 'community_mute', 'community_ban', 'age_hold', 'gif_block'];

/** Mute durations a decision may use, seconds (1 h, 24 h, 7 d). Ban: 7 d, 30 d or null (permanent). */
export const MUTE_SECONDS = [3600, 86400, 604800] as const;
export const BAN_SECONDS = [604800, 2592000] as const;
/** Community-wide mute and ban accept the same durations; ban may also be permanent (null). */

/** Lock a room down: moderator 15 min, space admin 24 h, global admin and owner up to 7 days. */
export const LOCKDOWN_MAX_SECONDS: Readonly<Record<'moderator' | 'space_admin' | 'global_admin' | 'owner', number>> = {
  moderator: 900, space_admin: 86400, global_admin: 604800, owner: 604800,
};
/** Temporary slow mode through `cm_mod_act` (up to 1 h, any staff incl. probation). */
export const SLOW_TEMP_MAX_SECONDS = 3600;

/**
 * The 6.2 matrix, moderation part, as the SQL side enforces it: the lowest role that may do each thing.
 * `mute` and `ban` depend on the duration (see `minRoleFor`). lane D's permissions.ts is compared to this in S2.
 */
export const MIN_ROLE: Readonly<Record<string, RankedRole>> = {
  hide: 'probation', restore: 'probation', approve: 'probation', warn: 'probation', unmute: 'probation',
  mute_short: 'probation', mute_long: 'moderator', ban_timed: 'moderator', ban_permanent: 'space_admin', unban: 'moderator',
  community_mute: 'global_admin', community_ban: 'global_admin', lift: 'global_admin',
  lock: 'probation', unlock: 'probation', mark_spoiler: 'probation', flair: 'probation', move: 'moderator',
  pin: 'moderator', unpin: 'moderator', slow_mode: 'probation', lockdown: 'moderator',
  feature: 'space_admin', unfeature: 'space_admin', delete: 'moderator', age_hold: 'moderator',
  report_dismiss: 'probation', escalate: 'probation',
  gif_block: 'moderator', gif_unblock: 'global_admin', gif_term: 'global_admin',
  channel_write: 'space_admin', space_write: 'space_admin', role_moderator: 'space_admin', role_space_admin: 'owner',
  role_global_admin: 'owner', appeal_decide: 'moderator',
  space_lifecycle: 'owner', filter_edit: 'global_admin', link_edit: 'global_admin',
};

// ---------------------------------------------------------------------------------------------
// Appeals (correction 3, 9.6)

export const APPEAL_STATUSES = ['open', 'upheld', 'reversed'] as const;
export type AppealStatus = (typeof APPEAL_STATUSES)[number];
export const APPEAL_WINDOW_DAYS = 183; // 6 months
export const APPEAL_DECIDE_DAYS = 7;
export const UNDO_WINDOW_SECONDS = 10;

// ---------------------------------------------------------------------------------------------
// Notifications (8.9). The rows live in creator_notifications (C06).

export const CM_NOTIFICATION_TYPES = ['cm_mention', 'cm_reply', 'cm_comment', 'cm_space', 'cm_role', 'cm_mod', 'cm_appeal'] as const;
export type CmNotificationType = (typeof CM_NOTIFICATION_TYPES)[number];
/** The first four map to the `community` category and can be turned off; the last three are service notices. */
export const CM_NOTIFICATION_CATEGORY: Readonly<Record<CmNotificationType, 'community' | 'service'>> = {
  cm_mention: 'community', cm_reply: 'community', cm_comment: 'community', cm_space: 'community',
  cm_role: 'service', cm_mod: 'service', cm_appeal: 'service',
};

// ---------------------------------------------------------------------------------------------
// Limits (6.3, 17.3). Windows are [seconds, max] pairs counted on the author's recent rows. lane D's limits.ts mirrors these.

export interface LimitWindow { readonly seconds: number; readonly max: number }
export type TierLimits<T> = Readonly<Record<Tier, T>>;

export const LIMITS = {
  /** Chat messages by the author, any room (the 6.3 table; staff is the soft cap). */
  chat: {
    new: [{ seconds: 15, max: 1 }, { seconds: 3600, max: 20 }],
    member: [{ seconds: 10, max: 5 }, { seconds: 600, max: 60 }],
    trusted: [{ seconds: 10, max: 8 }],
    staff: [{ seconds: 10, max: 10 }],
  } as TierLimits<readonly LimitWindow[]>,
  /** Comments by the author. Staff: no cap (the plan's table leaves the cell empty). */
  comment: {
    new: [{ seconds: 30, max: 1 }, { seconds: 86400, max: 20 }],
    member: [{ seconds: 10, max: 1 }, { seconds: 86400, max: 200 }],
    trusted: [{ seconds: 5, max: 1 }],
    staff: [],
  } as TierLimits<readonly LimitWindow[]>,
  /** Edits and light actions (security review F13), by the tier of the author in the space. Kept in `cm_rate_hits`; join and leave use the member row. */
  editMessage: {
    new: [{ seconds: 10, max: 2 }, { seconds: 600, max: 10 }], member: [{ seconds: 10, max: 5 }, { seconds: 600, max: 30 }],
    trusted: [{ seconds: 10, max: 8 }, { seconds: 600, max: 60 }], staff: [{ seconds: 10, max: 10 }],
  } as TierLimits<readonly LimitWindow[]>,
  editPost: {
    new: [{ seconds: 60, max: 2 }, { seconds: 86400, max: 10 }], member: [{ seconds: 60, max: 5 }, { seconds: 86400, max: 40 }],
    trusted: [{ seconds: 60, max: 10 }, { seconds: 86400, max: 100 }], staff: [],
  } as TierLimits<readonly LimitWindow[]>,
  editComment: {
    new: [{ seconds: 30, max: 2 }, { seconds: 3600, max: 20 }], member: [{ seconds: 10, max: 3 }, { seconds: 3600, max: 60 }],
    trusted: [{ seconds: 10, max: 6 }, { seconds: 3600, max: 120 }], staff: [],
  } as TierLimits<readonly LimitWindow[]>,
  heart: {
    new: [{ seconds: 10, max: 10 }, { seconds: 3600, max: 100 }], member: [{ seconds: 10, max: 20 }, { seconds: 3600, max: 300 }],
    trusted: [{ seconds: 10, max: 30 }, { seconds: 3600, max: 600 }], staff: [{ seconds: 10, max: 60 }],
  } as TierLimits<readonly LimitWindow[]>,
  /** Joins and leaves by one account, over every space (the same for each tier). */
  join: [{ seconds: 60, max: 5 }, { seconds: 3600, max: 30 }] as readonly LimitWindow[],
  leave: [{ seconds: 60, max: 5 }, { seconds: 3600, max: 30 }] as readonly LimitWindow[],
  /** Messages and comments that carry a GIF (17.3). */
  gif: {
    new: [],
    member: [{ seconds: 30, max: 1 }, { seconds: 3600, max: 20 }],
    trusted: [{ seconds: 15, max: 1 }, { seconds: 3600, max: 40 }],
    staff: [{ seconds: 10, max: 1 }],
  } as TierLimits<readonly LimitWindow[]>,
  /** Board posts per 24 h. Staff: no cap (null). */
  postsPerDay: { new: 1, member: 3, trusted: 6, staff: null } as TierLimits<number | null>,
  /** Reactions per minute. Staff: no cap. */
  reactionsPerMinute: { new: 30, member: 60, trusted: 60, staff: null } as TierLimits<number | null>,
  /** Reports per day. Staff: no cap. */
  reportsPerDay: { new: 10, member: 20, trusted: 30, staff: null } as TierLimits<number | null>,
  /** Mentions per message or comment. */
  mentions: { new: 1, member: 3, trusted: 5, staff: 10 } as TierLimits<number>,
  /** Edit windows, seconds. Posts: any time. */
  editWindowChat: 900,
  editWindowComment: 3600,
  /** The same normalised text, or the same GIF id, by the same author within this window is refused. */
  duplicateWindow: 60,
  /** Account age before the first chat message. */
  accountAgeChat: 600,
  /** A new member: the first 72 hours after onboarding and until 5 visible messages or comments. */
  newMemberHours: 72,
  newMemberVisible: 5,
  /** A post by an account under 24 h old, or with zero quiz plays, is held (7.4). */
  holdAccountHours: 24,
  /** Trusted (6.1), recomputed by cm_daily. */
  trusted: { memberDays: 30, activeDays: 14, visibleItems: 100, visiblePosts: 5, noSanctionDays: 60 },
  /** Eligible voter and applicant (5.2, 6.2 L5 and L6, 6.4). */
  voterAccountDays: 7,
  applicantAccountDays: 30,
  applicantNoSanctionDays: 90,
  /** Quiz plays an applicant has played (6.4: "20+ quiz plays"). */
  applicantPlays: 20,
  maxActiveVotes: 3,
  maxModeratorSpaces: 2,
  probationDays: 30,
  /** Raid guard (6.3): 10 joins in 10 minutes or 30 messages in 30 s: slow mode 30 s for new members for 30 minutes. */
  raid: { joins: 10, joinWindow: 600, messages: 30, messageWindow: 30, slowSeconds: 30, slowFor: 1800 },
  /** Report reliability: 10 dismissed in a row pauses reporting 7 days. */
  reportPauseAfter: 10,
  reportPauseDays: 7,
  /** Auto-hide (9.3): distinct reporters, accounts 7+ days old, within 24 h, trusted weight 2. */
  autoHide: { weight: 3, windowHours: 24, reporterAccountDays: 7, fastWeightTrusted: 2, fastWeightMembers: 2 },
} as const;

/** Field sizes (11.2, 8.x, 17.3). */
export const SIZES = {
  chatBody: 1000, chatLines: 12, commentBody: 2000, postBodyChars: 20000, titleMin: 8, titleMax: 120, summary: 600,
  blogMinWords: 150, details: 500, reason: 500, appeal: 1000, note: 500, alt: 100, pollOptionMin: 2, pollOptionMax: 6,
  pollLabel: 80, pollDaysMin: 1, pollDaysMax: 7, nameMax: 60, fandomName: 40, tagline: 120, welcome: 280,
  channelName: 32, channelTopic: 160, eventTitle: 80, eventBody: 500, eventCancelNote: 140, applicationWhy: 300, pins: 5, boardPins: 3,
  gifPerPost: 3, historyMax: 100, aroundRadiusMax: 50, memberSearchRows: 8, reactorRows: 20, commentChildrenInline: 3,
  commentTopLevelPage: 50, boardPage: 20, historyPage: 50, eventRoomMaxDays: 7, extraRoomMessagesPerDay: 200,
  extraRoomPostersPerDay: 25, extraRoomWindowDays: 14, rulesExtraMax: 3,
} as const;

/** Presentation floors of 13.3. The RPCs return exact numbers, except poll results (privacy: no result under the floor). */
export const FLOORS = {
  memberCount: 10, postedToday: 3, liveNowWriters: 2, liveNowWindowMinutes: 10, pollVotes: 5, requestVotes: 5,
  eventReminders: 5,
} as const;

/** Join notice line (correction 7): one per day, from 3 joins, at most 3 handles then "and N more". */
export const JOIN_LINE = { minJoins: 3, maxHandles: 3 } as const;

/** Unlock rule constants (5.2). `unlock.ts` of lane D is the reader; the SQL facts RPC returns the data. */
export const UNLOCK = {
  kpop: { demandVoters: 30, activeVoters: 10, plays: 1000 },
  anime: { demandVoters: 20, activeVoters: 7, plays: 300 },
  demandWindowDays: 60, activeWindowDays: 14, playsWindowDays: 90, capacityBase: 2, capacityPerPosters: 25,
  mods: 2, loungeMods: 1,
} as const;

// ---------------------------------------------------------------------------------------------
// Slugs (3.2) and flairs (4.2)

export const RESERVED_SLUGS = [
  'lounge', 'requests', 'rules', 'welcome', 'notices', 'apply', 'report', 'thread', 'blog', 'debate', 'challenge', 'write',
  'mod', 'settings', 'search', 'new', 'p', 'chat', 'posts', 'about', 'admin', 'api',
] as const;
export const SPACE_SLUG_RE = /^[a-z0-9-]{2,60}$/;
export const CHANNEL_SLUG_RE = /^[a-z0-9-]{2,32}$/;
export const POST_SLUG_RE = /^[a-z0-9-]{1,80}$/;

export type SpaceType = 'kpop_fandom' | 'anime_series' | 'kpop_lounge' | 'anime_lounge' | 'hub_lounge';
export const FLAIRS: Readonly<Record<SpaceType, readonly string[]>> = {
  kpop_fandom: ['Discussion', 'Blog', 'Analysis', 'Question', 'Quiz talk', 'Comeback', 'Fan project', 'Meta'],
  anime_series: ['Discussion', 'Blog', 'Theory', 'Question', 'Quiz talk', 'Episode', 'Manga', 'Meta'],
  kpop_lounge: ['Discussion', 'Blog', 'Recommendation', 'Question', 'Quiz talk', 'Daily thread', 'Meta'],
  anime_lounge: ['Discussion', 'Blog', 'Recommendation', 'Question', 'Quiz talk', 'Daily thread', 'Meta'],
  hub_lounge: ['Discussion', 'Recommendation', 'Crossover', 'Question', 'Meta'],
};
/** Flairs only staff may use (Meta) or only the system may use (Daily thread). */
export const STAFF_FLAIRS: readonly string[] = ['Meta'];
export const SYSTEM_FLAIRS: readonly string[] = ['Daily thread'];

export function spaceTypeOf(site: SiteId, kind: SpaceKind): SpaceType {
  if (site === 'hub') return 'hub_lounge';
  if (kind === 'lounge') return site === 'kpop' ? 'kpop_lounge' : 'anime_lounge';
  return site === 'kpop' ? 'kpop_fandom' : 'anime_series';
}

// ---------------------------------------------------------------------------------------------
// GIFs (17)

export const GIF_PROVIDERS = ['klipy', 'fixture'] as const;
export type GifProvider = (typeof GIF_PROVIDERS)[number];
/** The hosts a media URL of each provider may have (security review F15; the adapters keep the same lists, a test compares them). */
export const GIF_MEDIA_HOSTS: Readonly<Record<GifProvider, readonly string[]>> = {
  klipy: ['static.klipy.com', 'media.klipy.com', 'cdn.klipy.com', 'static.klipy.co', 'media.klipy.co'],
  fixture: ['media.fixture.test'],
};
export const GIF_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
/** `export` is the limiter of `GET /api/community/me/export` (R-C-7); `sticker_sync` is the one of `POST /api/community/stickers/sync` (CM-ST04). */
export const GIF_BUCKETS = ['gif_search', 'gif_search_day', 'gif_trending', 'export', 'sticker_sync'] as const;
export type GifBucket = (typeof GIF_BUCKETS)[number];
/** Route buckets of 17.4: `[window seconds, max]`. */
export const GIF_BUCKET_LIMITS: Readonly<Record<GifBucket, LimitWindow>> = {
  gif_search: { seconds: 60, max: 30 },
  gif_search_day: { seconds: 86400, max: 300 },
  gif_trending: { seconds: 60, max: 20 },
  export: { seconds: 3600, max: 3 },
  sticker_sync: { seconds: 60, max: 6 },
};
export const GIF_GATE_REASONS = ['new_member', 'not_member', 'muted', 'banned', 'not_onboarded', 'mod_room'] as const;
export type GifGateReason = (typeof GIF_GATE_REASONS)[number];
export const GIF_MEDIA_BATCH = 50;
export const GIF_RESOLVE_TTL_HOURS = 24;

// ---------------------------------------------------------------------------------------------
// Error codes (CONTRACT.md section 5). `cm:<code>` is the message SQL raises; the route answers the JSON.

export interface CmErrorSpec {
  readonly status: number;
  /** Extra JSON fields the answer may carry besides `error`. */
  readonly fields: readonly CmErrorField[];
}
export type CmErrorField = 'retry_after' | 'until' | 'rule' | 'reason' | 'care' | 'notice' | 'current' | 'missing' | 'limit';

const E = (status: number, ...fields: CmErrorField[]): CmErrorSpec => ({ status, fields });

export const CM_ERRORS = {
  // preamble and access
  unauthorized: E(401),
  team_account: E(403),
  platform_banned: E(403),
  forbidden: E(403, 'reason'),
  permission_denied: E(403),
  not_found: E(404),
  not_live: E(503),
  internal: E(500),
  // onboarding and rules
  not_onboarded: E(403),
  age_locked: E(409),
  age_invalid: E(422),
  under_age: E(403),
  rules_stale: E(409, 'current'),
  // joining
  space_not_found: E(404),
  space_not_open: E(409),
  space_resting: E(409),
  invite_required: E(403),
  invite_invalid: E(403),
  no_stamp: E(409),
  community_banned: E(403, 'until', 'notice'),
  space_banned: E(403, 'until', 'notice'),
  muted: E(403, 'until', 'rule', 'notice'),
  not_member: E(403),
  last_admin: E(409),
  // chat
  channel_not_found: E(404),
  channel_closed: E(409, 'reason'),
  channel_not_chat: E(409),
  role_required: E(403),
  account_too_new: E(403, 'retry_after'),
  slow_mode: E(429, 'retry_after'),
  rate_limited: E(429, 'retry_after', 'limit'),
  mention_limit: E(422, 'limit'),
  reply_invalid: E(422),
  duplicate: E(409),
  body_invalid: E(422),
  too_long: E(422, 'limit'),
  edit_window: E(403),
  edit_held: E(422),
  not_author: E(403),
  blocked: E(403),
  // posts and comments
  flair_invalid: E(422),
  title_invalid: E(422),
  blog_too_short: E(422, 'limit'),
  poll_locked: E(403),
  poll_invalid: E(422),
  poll_closed: E(409),
  already_voted: E(409),
  option_invalid: E(422),
  post_locked: E(409),
  spoiler_invalid: E(422),
  cover_invalid: E(422),
  // safety
  reason_invalid: E(422),
  already_reported: E(409),
  report_paused: E(429, 'until'),
  cannot_report_self: E(422),
  cannot_block_self: E(422),
  target_protected: E(403),
  reason_required: E(422),
  rule_required: E(422),
  action_invalid: E(422),
  duration_invalid: E(422),
  appeal_expired: E(409),
  appeal_exists: E(409),
  appeal_closed: E(409),
  not_your_notice: E(404),
  note_required: E(422),
  undo_expired: E(409),
  aal2_required: E(403),
  // growth and admin
  not_eligible: E(403, 'reason'),
  vote_limit: E(409, 'limit'),
  has_open_space: E(409),
  target_unknown: E(404),
  application_open: E(409),
  slug_invalid: E(422),
  slug_reserved: E(422),
  slug_taken: E(409),
  group_taken: E(409),
  limit_reached: E(409, 'limit'),
  unlock_incomplete: E(409, 'missing'),
  rules_extra_invalid: E(422),
  // route level (never raised by SQL, listed so the union is closed)
  flag_off: E(404),
  bad_origin: E(403),
  bad_shape: E(400),
  unauthenticated: E(401),
  blocked_term: E(422, 'care'),
  link_blocked: E(422),
  contact_blocked: E(422),
  // GIFs (17.13)
  gif_off: E(404),
  gif_locked: E(403, 'reason'),
  gif_not_here: E(403),
  gif_invalid: E(422),
  gif_blocked: E(422),
  gif_rate: E(429, 'retry_after'),
  gif_limit: E(422),
  term_blocked: E(422, 'care'),
  provider_error: E(502),
} as const satisfies Record<string, CmErrorSpec>;

/**
 * CM-6: the codes the direct message functions raise (CM-DM01 and CM-DM02, private SQL files). Kept apart from CM_ERRORS, which mirrors CONTRACT.md
 * section 5 (the repository's SQL files): a refusal of the gate is one neutral code (cannot_message) whatever the reason, never an age.
 */
export const DM_ERRORS = {
  cannot_message: E(403),
  request_pending: E(409),
  cannot_add: E(403),
} as const satisfies Record<string, CmErrorSpec>;

export type CmErrorCode = keyof typeof CM_ERRORS | keyof typeof DM_ERRORS;
export const CM_ERROR_CODES = Object.keys(CM_ERRORS) as CmErrorCode[];
/** The spec of every code a route may answer: the contract's and the direct messages'. */
export const ERROR_SPECS: Readonly<Record<CmErrorCode, CmErrorSpec>> = { ...CM_ERRORS, ...DM_ERRORS };
/** Codes only a route raises: SQL never uses them. */
export const ROUTE_ONLY_ERRORS: readonly CmErrorCode[] = [
  'flag_off', 'bad_origin', 'bad_shape', 'unauthenticated', 'blocked_term', 'link_blocked', 'contact_blocked', 'gif_off',
  'term_blocked', 'provider_error', 'aal2_required', 'internal', 'not_live', 'permission_denied',
];

export function isCmErrorCode(code: string): code is CmErrorCode {
  return Object.prototype.hasOwnProperty.call(ERROR_SPECS, code);
}

/** The error every RPC and every fake call throws. `message` is `cm:<code>`, as SQL raises it. */
export class CmError extends Error {
  readonly code: CmErrorCode;
  readonly fields: Readonly<Partial<Record<CmErrorField, unknown>>>;
  constructor(code: CmErrorCode, fields: Partial<Record<CmErrorField, unknown>> = {}) {
    super(`cm:${code}`);
    this.name = 'CmError';
    this.code = code;
    this.fields = fields;
  }
  get status(): number { return ERROR_SPECS[this.code].status; }
}

// ---------------------------------------------------------------------------------------------
// Realtime (11.5, 17.8)

export const RT_CHANNEL_EVENTS = ['m', 'e', 'd', 'r', 'p', 's', 'gif_removed'] as const;
export const RT_USER_EVENTS = ['n', 'k'] as const;
export type RtChannelEvent = (typeof RT_CHANNEL_EVENTS)[number];
export type RtUserEvent = (typeof RT_USER_EVENTS)[number];
/** CM-6: the events of a direct message, a request or a friend, on the same personal topic (ids only, never a text). */
export const DM_RT_EVENTS = ['dm', 'dm_seen', 'dm_react', 'dm_gone', 'dm_typing', 'dm_request', 'friend'] as const;
export type DmRtEvent = (typeof DM_RT_EVENTS)[number];
export const RT_PAYLOAD_MAX_BYTES = 4096;
export const topicChannel = (id: number): string => `cm:c:${id}`;
export const topicUser = (id: string): string => `cm:u:${id}`;
export const TOPIC_RE = /^(cm:c:[0-9]{1,18}|cm:u:[0-9a-f-]{36})$/;
