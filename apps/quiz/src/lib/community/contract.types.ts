// COMMUNITY-1 contract types (docs/community/CONTRACT.md). Lane A (CMA) owns this file.
//
// Section 1: the rows of the tables (what C01 to C07 create).
// Section 2: the redacted shapes clients and routes receive.
// Section 3: the RPC map (`CmRpcMap`): exact argument names of the SQL functions, their results, their grant.
// Section 4: route bodies and the route table.
// Section 5: Realtime payloads.
// The fake store, the typed caller and the shared contract cases are written against these types only.

import type {
  ActorRole, AgeBand, AppealStatus, AuditTargetType, AuthorKind, BlockKind, ChannelKind, ChannelStatus, CmErrorCode, DmRtEvent,
  CmNotificationType, CommentSort, ContentStatus, EventKind, EventStatus, FilterAction, FilterCategory, GifBucket,
  GifGateReason, GifProvider, HeartTarget, HitCategory, HitChannel, JoinedVia, MemberRole, MessageKind, MinWriteRole, ModAction, ModActAction, NotifMode,
  PostSort, ReadRole, Reaction, ReportReason, ReportSource, ReportStatus, ReportTargetType, RuleCode, SanctionKind,
  SanctionScope, SiteId, SpaceAccess, SpaceKind, SpaceStatus, StaffRole, Tier, TopWindow,
} from './types';

export type Uuid = string;
/** ISO 8601 timestamp (timestamptz). */
export type Iso = string;
/** bigint identity key. */
export type Id = number;
export type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
export type JsonObject = { [k: string]: Json };

// ---------------------------------------------------------------------------------------------
// 1. GIF shapes (17.3, 17.5)

/** What a client sends with a message, comment or post block. Any other key is `bad_shape` (route) and a URL can never be stored. */
export interface GifInput { p: GifProvider; id: string; alt?: string; spoiler?: boolean }
/** What is stored in `cm_messages.gif` and `cm_comments.gif` (constraint `*_gif_shape`). w and h come from `cm_gif_media`. */
export interface GifRef { p: GifProvider; id: string; w: number; h: number; alt?: string; spoiler?: boolean }
/** The tombstone after "Block this GIF everywhere" (no other key). */
export interface GifTomb { removed: true; p: GifProvider; id: string }
export type GifStored = GifRef | GifTomb;

// ---------------------------------------------------------------------------------------------
// 2. Rows (11.2 + 17.5 + the corrections). Every table has RLS on; see CONTRACT.md section 2 for the policies.

export interface CmStaffRow { id: Id; user_id: Uuid; role: StaffRole; granted_by: Uuid | null; granted_at: Iso; note: string | null }

export interface CmSpaceRow {
  id: Id; site_id: SiteId; kind: SpaceKind; group_id: number | null; slug: string; name: string; fandom_name: string | null;
  tagline: string | null; welcome: string | null; color: string | null; text_color: string | null; status: SpaceStatus;
  access: SpaceAccess; rules_extra: string[]; rules_extra_pending: string[] | null;
  settings: { join_notices: boolean; default_tab: 'posts' | 'chat' }; member_count: number; last_activity_at: Iso | null;
  opened_at: Iso | null; rested_at: Iso | null; created_by: Uuid | null; created_at: Iso; updated_at: Iso;
}

export interface CmChannelRow {
  id: Id; space_id: Id; kind: ChannelKind; slug: string; name: string; topic: string | null; sort: number; status: ChannelStatus;
  read_role: ReadRole; min_write_role: MinWriteRole; slow_mode_s: number; slow_temp_s: number | null;
  slow_temp_until: Iso | null; slow_temp_new_only: boolean; /** Lockdown (6.2): the room is locked until then, lazily unlocked. */ locked_until: Iso | null; spoiler_room: boolean; starts_at: Iso | null; ends_at: Iso | null;
  last_seq: number; last_message_at: Iso | null; created_by: Uuid | null; created_at: Iso; updated_at: Iso;
}

export interface CmMemberRow {
  id: Id; space_id: Id; user_id: Uuid; role: MemberRole; probation_until: Iso | null; status: 'active' | 'left';
  trusted_at: Iso | null; notif: NotifMode; joined_via: JoinedVia; joined_at: Iso; left_at: Iso | null; last_seen_at: Iso | null;
  last_staff_action_at: Iso | null;
  /** Visible messages AND comments (the 6.1 rule counts both). */
  visible_messages: number; visible_posts: number; active_days: number;
}

export interface CmProfileRow {
  user_id: Uuid; rules_version: number | null; rules_accepted_at: Iso | null; age_band: AgeBand; onboarded_at: Iso | null;
  digest_weekly: boolean; /** Correction 5: "Mentions and replies in the bell". */ bell_mentions: boolean;
  gif_autoplay: boolean; reports_paused_until: Iso | null; created_at: Iso; updated_at: Iso;
}

export interface CmAgeRow { user_id: Uuid; birth_ym: string; declared_at: Iso; source: 'self' | 'support'; corrected_by: Uuid | null; corrected_at: Iso | null }

export interface CmModActionRow {
  id: Id; at: Iso; site_id: SiteId; space_id: Id | null; actor_id: Uuid | null; actor_role: ActorRole; action: ModAction;
  target_type: AuditTargetType; target_id: string | null; target_user: Uuid | null; rule: RuleCode | null; reason: string | null;
  automated: boolean; duration_s: number | null; report_id: Id | null; appeal_id: Id | null;
  /** Correction 2: one decision, several rows, one notice (the notice id is the bundle id). */
  bundle_id: Id; detail: JsonObject; notice_sent_at: Iso | null;
}

export interface CmSanctionRow {
  id: Id; site_id: SiteId; scope: SanctionScope; space_id: Id | null; user_id: Uuid; kind: SanctionKind; starts_at: Iso;
  ends_at: Iso | null; action_id: Id; lifted_at: Iso | null; lifted_by: Uuid | null; lift_action_id: Id | null;
}

export interface CmEntities {
  mentions: Array<{ user_id: Uuid; handle: string; start: number; end: number }>;
  spoilers: Array<{ start: number; end: number }>;
  links: Array<{ start: number; end: number; url: string }>;
}
export type CmEmbed =
  | { kind: 'quiz'; site: SiteId; quiz_id: string }
  | { kind: 'result'; site: SiteId; play_id: string; quiz_id: string; score: number; total: number }
  /** CM-ST02: a sticker message carries the id of the closed list and nothing else (no text, no GIF, no mention). */
  | { kind: 'sticker'; id: string };

export interface CmMessageRow {
  id: Id; channel_id: Id; space_id: Id; site_id: SiteId; seq: number; author_id: Uuid | null; kind: MessageKind; body: string | null;
  entities: CmEntities | null; embed: CmEmbed | null; gif: GifStored | null; reply_to_id: Id | null; client_nonce: Uuid | null;
  status: ContentStatus; moderation: { action_id: Id | null; rule: RuleCode | null; automated: boolean; bundle_id: Id | null } | null;
  reaction_counts: Partial<Record<Reaction, number>>; edited_at: Iso | null; created_at: Iso; legal_hold: boolean;
  /** Wipe after the appeal window for staff-hidden text. */ wipe_at: Iso | null;
}
export interface CmMessageEditRow { id: Id; message_id: Id; old_body: string | null; edited_at: Iso }
export interface CmReactionRow { id: Id; message_id: Id; user_id: Uuid; reaction: Reaction; created_at: Iso }
export interface CmPinRow { id: Id; channel_id: Id; message_id: Id; pinned_by: Uuid; pinned_at: Iso }
export interface CmReadRow { id: Id; user_id: Uuid; channel_id: Id; last_read_seq: number; updated_at: Iso }
export interface CmEventRow {
  id: Id; space_id: Id; channel_id: Id | null; kind: EventKind; title: string; body: string | null; starts_at: Iso; ends_at: Iso;
  live_room_code: string | null; status: EventStatus; created_by: Uuid; created_at: Iso;
  /** The spoiler option of the room the event opens (`cm_channels.spoiler_room`); false for an event held in #general. Optional in the type, always present in an answer. */ spoiler_room?: boolean;
  /** Who cancelled the event, as a HANDLE read through the profile (the table keeps a user id that no public output carries); null when not cancelled. Optional in the type, always present in an answer. */ cancelled_by?: string | null;
  /** The note the canceller left (140 characters at most), null when none. Optional in the type, always present in an answer. */ cancel_note?: string | null;
}
export interface CmEventReminderRow { id: Id; event_id: Id; user_id: Uuid; created_at: Iso }

/** TipTap restricted document (lib/community/doc-schema.ts): `{ type: 'doc', content: [...] }`, gif nodes `attrs: GifRef`. */
export interface CmDoc { type: 'doc'; content: Array<{ type: string; attrs?: JsonObject; content?: Json[]; text?: string }> }

export interface CmPostRow {
  id: Id; space_id: Id; channel_id: Id; site_id: SiteId; author_id: Uuid | null; author_kind: AuthorKind; title: string; slug: string;
  body: CmDoc | null; body_text: string | null; word_count: number; summary: string | null; flair: string;
  cover: { kind: 'library'; photo_id: number } | { kind: 'generated'; review?: 'pending' | 'refused' | 'expired' } | { kind: 'upload'; upload_id: number; path?: string } | null; spoiler_arc_ord: number | null;
  /** The series a Lounge post talks about (R-C-1): required with a spoiler arc in the anime Lounge, null elsewhere. Optional in the type, always present in an answer. */ series_group_id?: number | null; status: ContentStatus;
  locked_at: Iso | null; pinned_at: Iso | null; featured_at: Iso | null; featured_by: Uuid | null; search_opt_in: boolean; indexable: boolean;
  heart_count: number; comment_count: number; hot_score: number; last_activity_at: Iso; edited_at: Iso | null; created_at: Iso;
  updated_at: Iso; legacy_ref: string | null; legal_hold: boolean;
  moderation: { action_id: Id | null; rule: RuleCode | null; automated: boolean; bundle_id: Id | null } | null;
}
export interface CmPostEditRow { id: Id; post_id: Id; old_title: string; old_body: CmDoc | null; edited_at: Iso }
export interface CmCommentRow {
  id: Id; post_id: Id; space_id: Id; site_id: SiteId; author_id: Uuid | null; parent_id: Id | null; depth: 0 | 1 | 2; reply_to_user: Uuid | null;
  body: string | null; entities: CmEntities | null; gif: GifStored | null; status: ContentStatus; heart_count: number; created_at: Iso;
  edited_at: Iso | null; legal_hold: boolean;
  moderation: { action_id: Id | null; rule: RuleCode | null; automated: boolean; bundle_id: Id | null } | null;
}
export interface CmHeartRow { id: Id; target_type: HeartTarget; target_id: Id; user_id: Uuid; created_at: Iso }
export interface CmPollRow { id: Id; post_id: Id; options: Array<{ id: number; label: string }>; closes_at: Iso; created_at: Iso }
export interface CmPollVoteRow { id: Id; poll_id: Id; user_id: Uuid; option_id: number; created_at: Iso }

export interface CmReportRow {
  id: Id; site_id: SiteId; space_id: Id | null; target_type: ReportTargetType; target_id: string; target_author: Uuid | null;
  snapshot: JsonObject; reporter_id: Uuid | null; notifier: { name?: string; email?: string; explanation: string; good_faith: true } | null;
  reason: ReportReason; details: string | null; priority: 0 | 1 | 2 | 3; status: ReportStatus; is_notice: boolean;
  /** `fan` (a report), `notice` (public form), `filter` (a held or flagged item). */
  source: ReportSource; filter_category: FilterCategory | null; ip_hash: string | null;
  /** Correction: staff who opened it ("Lucie is looking at this"). */ assigned_to: Uuid | null;
  resolved_by: Uuid | null; resolved_at: Iso | null; action_id: Id | null; legal_hold: boolean; created_at: Iso;
}
export interface CmAppealRow {
  id: Id; /** Correction 2: unique on the bundle, not on the action. */ bundle_id: Id; action_id: Id; user_id: Uuid; body: string;
  status: AppealStatus; /** Correction 3. */ assigned_to: Uuid | null; due_at: Iso; decided_by: Uuid | null; decided_at: Iso | null;
  decision_note: string | null; created_at: Iso; /** CM-1b MOD3: the decision under appeal was the site owner's. */ owner_decision?: boolean;
}
export interface CmBlockRow { id: Id; user_id: Uuid; other_id: Uuid; kind: BlockKind; created_at: Iso }
export interface CmFilterTermRow {
  id: Id; term: string; lang: 'en' | 'fr' | 'es' | 'id' | 'pt' | 'ko'; category: FilterCategory; action: FilterAction; near_name: boolean;
  note: string | null; created_by: Uuid | null; created_at: Iso;
}
/** A staff proposal for the Filters tab: a term or a link, waiting for global staff. */
export interface CmFilterProposalRow {
  id: Id; kind: 'term' | 'link'; by_user: Uuid | null; term: string | null; lang: CmFilterTermRow['lang'] | null; category: FilterCategory | null; action: FilterAction | null; near_name: boolean;
  domain: string | null; site_id: SiteId | null; note: string | null; status: 'pending' | 'approved' | 'rejected'; decided_by: Uuid | null; decided_at: Iso | null; created_at: Iso;
}
export interface CmFilterProposalView { id: Id; kind: 'term' | 'link'; by: string; term?: string; lang?: CmFilterTermRow['lang']; category?: FilterCategory; action?: FilterAction; near_name?: boolean; domain?: string; site?: SiteId; note?: string; status: CmFilterProposalRow['status']; at: Iso }
/** The owner hid the "rest this space" proposal until `until` (the next quiet window). */
export interface CmRestDismissalRow { space_id: Id; until: Iso; by_user: Uuid | null; created_at: Iso }
/** The KPIs of plan 13.3 that `cm_daily` derives from rows it already has (whole-site rows only). */
export interface CmDayKpi {
  /** Posts of the day with a reply by another fan: median seconds to the first reply, and how many posts it covers. */ first_reply_s: number | null; first_reply_n: number;
  /** Fans whose first item on the site was 7 days before the day: how many, and how many posted again 2 to 7 days after it. */ d7_joiners: number; d7_again: number;
  /** Posters of the 7 days ending the day, and how many of them played a quiz of the site in the same 7 days. */ wap_7d: number; wap_players_7d: number;
  /** Reports resolved that day (actioned or dismissed), the P0 ones, and the P0 ones resolved within an hour. */ reports_closed: number; p0_closed: number; p0_fast: number;
}
export interface CmFilterHitRow { id: Id; user_id: Uuid; category: HitCategory; channel_kind: HitChannel; at: Iso }
export interface CmLinkAllowRow { id: Id; domain: string; site_id: SiteId | null; note: string | null; added_by: Uuid | null; added_at: Iso }
export interface CmSpaceRequestRow { id: Id; site_id: SiteId; target: string; group_id: number | null; user_id: Uuid; would_moderate: boolean; created_at: Iso; withdrawn_at: Iso | null }
export interface CmModApplicationRow {
  id: Id; user_id: Uuid; site_id: SiteId; target: string; answers: JsonObject; adult_confirmed: boolean; code_accepted_at: Iso;
  status: 'submitted' | 'interview' | 'accepted' | 'declined' | 'withdrawn'; reviewed_by: Uuid | null; reviewed_at: Iso | null;
  note: string | null; created_at: Iso;
}
export interface CmInviteRow { id: Id; space_id: Id; code_hash: string; max_uses: number; uses: number; expires_at: Iso | null; created_by: Uuid; created_at: Iso }
export interface CmStatsDailyRow {
  id: Id; site_id: SiteId; space_id: Id | null; day: string; messages: number; posts: number; comments: number; posters: number;
  new_members: number; reports: number;
  /** A per-space row: the count of each action. A whole-site row (`space_id` null, one per site and day): `removed` (a map per rule code R1 to R10, S1 to S3, LAW), `mutes`, `space_bans`, `community_bans`, `appeals`, `reversed`. */
  actions: Record<string, number | Record<string, number>>; /** Whole-site rows only. */ kpi?: CmDayKpi | null; /** Whole-site rows: median seconds from report to resolution of the reports resolved that day, null when none. */ median_review_s: number | null;
}
export interface CmDigestSendRow { id: Id; user_id: Uuid; week: string; sent_at: Iso }
/** New in the contract (plan 6.5 names "notes" without a table). */
export interface CmMemberNoteRow { id: Id; space_id: Id; user_id: Uuid; author_id: Uuid; body: string; created_at: Iso }
export interface CmGifMediaRow {
  id: Id; provider: GifProvider; gif_id: string; title: string | null; tags: string[]; rating: string | null; w: number; h: number;
  thumb_url: string; thumb_loop_url: string; still_url: string; loop_url: string; webm_url: string | null; resolved_at: Iso;
  sent_count: number; last_sent_at: Iso | null; blocked: boolean; gone_at: Iso | null;
}
export interface CmGifBlockRow {
  id: Id; kind: 'gif' | 'term'; provider: GifProvider | null; gif_id: string | null; term: string | null; rule: RuleCode | null; reason: string | null;
  places_removed: number; action_id: Id | null; created_by: Uuid; created_at: Iso; lifted_at: Iso | null; lifted_by: Uuid | null;
}
export interface CmRateBucketRow { id: Id; user_id: Uuid; bucket: GifBucket; window_start: Iso; hits: number }

/** The stand-in of a `creator_notifications` row (C06). `sources` lists the actors of a grouped row, oldest first. */
export interface CmNotificationRow {
  id: Id; user_id: Uuid; type: CmNotificationType; site_id: SiteId; group_key: string; sources: Array<{ actor: Uuid | null; ref: string; at: Iso }>;
  payload: { space_id?: Id; channel_id?: Id; message_id?: Id; post_id?: Id; comment_id?: Id; bundle_id?: Id; appeal_id?: Id; role?: string; space_status?: string; /** `away`: the owner's reminder to a moderator who has not been seen for 30 days. */ reminder?: 'away' };
  is_read: boolean; created_at: Iso;
  /** The words of the bell (plan 8.9, `notificationTitle`), never the type code; the type stays in `type`. Always present in an answer. */ title?: string;
}

// ---------------------------------------------------------------------------------------------
// 3. Redacted shapes (what RPCs return, routes send, Realtime broadcasts)

export type StaffFlair = 'Owner' | 'Admin' | 'Mod';
export interface CmAuthor { id: Uuid; handle: string; name: string; avatar: string | null; flair: StaffFlair | null }

/** Payload of the Realtime event `m` and an item of `cm_history`. Never an email, never an age. Under 4 KB. */
export interface CmMessageOut {
  id: Id; channel_id: Id; seq: number; kind: MessageKind;
  /** Null on a tombstone (deleted or hidden) and on a system line. */ author: CmAuthor | null;
  body: string | null; entities: CmEntities | null; embed: CmEmbed | null; gif: GifStored | null;
  reply: { id: Id; handle: string | null; snippet: string; gif: boolean } | null;
  /** visible; held (only its author gets it back); hidden ("Removed by a moderator"); deleted ("Message deleted"). */
  status: ContentStatus; reaction_counts: Partial<Record<Reaction, number>>; edited_at: Iso | null; at: Iso;
}
/** An item of history for one viewer. */
export interface CmMessageView extends CmMessageOut {
  mine_reactions: Reaction[];
  /** The author of a hidden message gets the notice id and the rule. */ notice_id: Id | null; rule: RuleCode | null;
  pinned: boolean;
}
/** Correction 7: a synthetic line, never stored. One per space and UTC day, in the first chat room of the space. */
export interface CmJoinLine {
  kind: 'join_line'; id: string; day: string; at: Iso; /** Sort position: it follows the message with this seq (0 = before the first). */ after_seq: number;
  handles: string[]; more: number; count: number;
}
export type CmHistoryItem = CmMessageView | CmJoinLine;

export interface CmHistory {
  items: CmHistoryItem[]; has_more_before: boolean; has_more_after: boolean; last_seq: number;
  pins: Id[]; channel: Pick<CmChannelRow, 'id' | 'status' | 'slow_mode_s' | 'slow_temp_s' | 'slow_temp_until' | 'last_seq' | 'last_message_at'>;
}

export interface CmCommentOut {
  id: Id; post_id: Id; parent_id: Id | null; depth: 0 | 1 | 2; author: CmAuthor | null; reply_to: { id: Uuid; handle: string } | null;
  body: string | null; entities: CmEntities | null; gif: GifStored | null; status: ContentStatus; heart_count: number;
  hearted: boolean; at: Iso; edited_at: Iso | null; notice_id: Id | null; children: CmCommentOut[]; more_children: number;
}
export interface CmCommentPage { comments: CmCommentOut[]; next_cursor: string | null; total: number }

export interface CmPostCard {
  id: Id; space_id: Id; slug: string; title: string; flair: string; author: CmAuthor | null; author_kind: AuthorKind;
  excerpt: string; cover: CmPostRow['cover']; status: ContentStatus; held_for_viewer: boolean; locked: boolean; pinned: boolean; featured: boolean;
  heart_count: number; comment_count: number; spoiler_arc_ord: number | null; /** See `CmPostRow.series_group_id`. */ series_group_id?: number | null; created_at: Iso; last_activity_at: Iso; hearted: boolean;
}
export interface CmPostFull extends CmPostCard {
  body: CmDoc | null; summary: string | null; word_count: number; edited_at: Iso | null; indexable: boolean; search_opt_in: boolean;
  poll: CmPollOut | null; notice_id: Id | null;
}
export interface CmPollOut {
  id: Id; options: Array<{ id: number; label: string }>; closes_at: Iso; closed: boolean; voted: boolean; my_option: number | null;
  /** Null under the floor of 5 votes, and for a viewer who has not voted while the poll is open. */
  results: Array<{ id: number; votes: number; percent: number }> | null; total_votes: number | null;
}
export interface CmBoardPage { posts: CmPostCard[]; next_cursor: string | null }

export interface CmSpaceView extends CmSpaceRow {
  /** Exact counts the page applies floors to. */
  posted_today: number; last_message_at: Iso | null; board_channel_id: Id | null; chat_channel_id: Id | null;
  open_event_room: Id | null; staff: Array<{ author: CmAuthor; role: StaffFlair }>;
  /** Distinct authors of visible messages in the last 10 minutes ("Live now" needs 2). Always present in an answer. */ recent_writers_10m?: number;
  /** Space and site rules for the screens. */ rules_extra: string[];
}
export interface CmEventOut extends CmEventRow { reminder_count: number; reminded: boolean; live: boolean }

export interface CmSanctionView { scope: SanctionScope; space_id: Id | null; kind: SanctionKind; ends_at: Iso | null; notice_id: Id | null; rule: RuleCode | null }
export interface CmViewerSpace {
  space_id: Id; slug: string; name: string; site_id: SiteId; role: MemberRole; probation: boolean; tier: Tier; unread_dot: boolean;
  notif: NotifMode; gif_can: boolean; chat_channel_id: Id | null;
}
export interface CmViewerState {
  onboarded: boolean;
  /** Only the viewer ever sees this: `under_13` also starts the deletion, `under_15` is 13 and 14. */
  age_lock: 'none' | 'under_13' | 'under_15';
  rules: { version: number; accepted_version: number | null; current: boolean };
  /** When the viewer accepted the rules (`cm_profiles.rules_accepted_at`), null before onboarding. Optional in the type, always present in an answer. */ rules_accepted_at?: Iso | null;
  /** When the viewer declared their age (`cm_age.declared_at`), null before onboarding. Optional in the type, always present in an answer. */ age_declared_at?: Iso | null;
  sanctions: CmSanctionView[];
  prefs: { bell_mentions: boolean; digest_weekly: boolean; gif_autoplay: boolean };
  spaces: CmViewerSpace[];
  unread_notifications: number;
  staff_role: StaffRole | null;
  /** Staff of at least one space: the route adds `aal2` from the session. */ is_staff: boolean;
}

export interface CmNotice {
  id: Id; at: Iso; site_id: SiteId; space: { id: Id; slug: string; name: string; /** The label fans read ("STAY space"): `cm_spaces.fandom_name`, null when none was set. Always present in an answer. */ fandom_name?: string | null } | null; channel: { id: Id; slug: string } | null;
  /** "What we did": the actions of the bundle, with the end of each restriction. */
  what: Array<{ action: ModAction; duration_s: number | null; ends_at: Iso | null }>;
  rule: RuleCode | null; /** "The facts": the reason the moderator wrote (or the automatic text). */ reason: string;
  how: 'moderator' | 'filter_then_moderator' | 'auto_reports';
  /** "Your message", visible to its author only. */ content: { kind: 'message' | 'post' | 'comment' | 'gif'; text: string | null; gif: GifStored | null; title?: string } | null;
  appeal: {
    state: 'open' | 'sent' | 'upheld' | 'reversed' | 'expired'; can_appeal: boolean; until: Iso; appeal_id: Id | null; sent_at: Iso | null;
    decided_at: Iso | null; note: string | null;
    /** True when the site owner took the decision under appeal: the owner reviews it again and the notice says so (CM-1b MOD3). Always present in an answer. */
    owner_decision?: boolean;
  };
  /** Set while a restriction is active. */ active_until: Iso | null; lifted: boolean; automated: boolean;
}

export interface CmRequestRow {
  target: string; group_id: number | null; name: string; status: 'none' | SpaceStatus; votes: number; active_voters: number; eligible_voters: number;
  moderators_ready: number; would_moderate: number; viewer_voted: boolean; viewer_votes_left: number | null; reopen_goal: number | null;
  /** Plays of the group in the last 90 days (gate T), null for a row without a group (the Bunnyverse Lounge). */ plays90?: number | null;
}

/** The public card of a member (S18). `bio` is always null (CM-PC01: the same card at every age; the key stays so the shape is unchanged); a banned, Team or unknown account is no card (null). */
export interface CmProfileCard {
  author: CmAuthor; /** The XP of the member on the site of the space asked for (kpop: `profiles.xp`, another site: `world_memberships.xp`); the screen turns it into the level and title with `getLevelInfo(xp, site_id)`. Null without a space or without a row. */ level: { xp: number; site_id: SiteId } | null;
  /** When the member joined the space asked for, else null. */ since: Iso | null; bias: string | null; /** Up to three badges: the pinned one (`profiles.pinned_badge_id`) first, then the newest earned. */ badges: Array<{ id: string; name: string }>; bio: string | null;
}
export interface CmUserSpace { slug: string; name: string; role: StaffFlair | null }
/** The fan's own export (`GET /api/community/me/export`). Each list holds at most 2000 rows, newest first; `truncated` says one was cut. */
export interface CmMyExport {
  generated_at: Iso; truncated: boolean;
  posts: Array<{ id: Id; space_slug: string; title: string; flair: string; body_text: string | null; status: ContentStatus; created_at: Iso }>;
  comments: Array<{ id: Id; post_id: Id; body: string | null; status: ContentStatus; created_at: Iso }>;
  messages: Array<{ id: Id; channel_id: Id; space_slug: string; body: string | null; status: ContentStatus; created_at: Iso }>;
}
/** One active GIF block or search word (the console's list). `title` and `still_url` come from `cm_gif_media`, null for a word or a GIF the provider no longer knows. */
export interface CmGifBlockView {
  id: Id; kind: 'gif' | 'term'; provider: GifProvider | null; gif_id: string | null; term: string | null; title: string | null; still_url: string | null;
  rule: RuleCode | null; reason: string | null; places_removed: number; created_by: { id: Uuid; handle: string } | null; created_at: Iso;
}
/** The fan's own view of the moderator application (`/community/apply`). */
export interface CmApplyStatus {
  application: {
    id: Id; target: string; space_label: string; status: CmModApplicationRow['status']; created_at: Iso;
    /** Submitted and interview: created_at + 7 days; null once decided. */ answer_by: Iso | null; /** Declined: decision + 90 days; null otherwise. */ reapply_from: Iso | null;
  } | null;
  eligibility: {
    ok: boolean; reason?: 'age' | 'account_age' | 'sanction' | 'reapply' | 'plays' | 'max_spaces' | 'not_onboarded';
    /** The day the reason ends (`account_age`, `sanction`, `reapply`). */ from?: Iso; /** `plays`: the plays so far. */ played?: number; /** `sanction`: the notice of the sanction. */ notice?: Id;
  };
}
/** One active staff member of a site, for "Who moderates" (never probation, never away). `where` is the space name, or "All spaces" for global staff. */
export interface CmPublicStaff { handle: string; flair: StaffFlair; where: string }

export interface CmReportSummary { total: number; led_to_action: number; month: string; items: Array<{ id: Id; reason: ReportReason; status: ReportStatus; at: Iso }> }
export interface CmBlockView { user: CmAuthor; kind: BlockKind; at: Iso }

/** CM-ST01: one row of `cm_sticker_list`, as the viewer sees it. */
export interface CmStickerRow {
  id: string; name: string; alt: string; free: boolean; unlocked: boolean; unlocked_at: Iso | null; is_new: boolean; label: string; threshold: number | null;
}
export interface CmStickerList { stickers: CmStickerRow[] }
/** CM-ST01: `cm_sticker_sync`: the ids earned just now, and `{ have, need }` for each rule not yet earned. */
export interface CmStickerSync { unlocked: string[]; progress: Record<string, { have: number; need: number }> }

// Staff views (service role behind the staff check)
export interface CmQueueItem {
  key: string; source: 'reports' | 'held' | 'flags' | 'appeals' | 'escalations'; priority: 0 | 1 | 2 | 3; created_at: Iso; sla_due_at: Iso;
  space_id: Id | null; channel_id: Id | null; target: { type: ReportTargetType | 'appeal'; id: string };
  title: string; reasons: ReportReason[]; report_ids: Id[]; report_count: number; appeal_id: Id | null;
  hidden: boolean; assigned_to: { id: Uuid; handle: string; /** Display name, for "Lucie is looking at this". */ name?: string } | null; author: { id: Uuid; handle: string } | null; excerpt: string | null;
}
export interface CmQueuePage { items: CmQueueItem[]; next_cursor: string | null }
export interface CmStaffMessage { id: Id; seq: number; author: CmAuthor | null; body: string | null; gif: GifStored | null; status: ContentStatus; at: Iso; reported: boolean }
export interface CmQueueDetail {
  item: CmQueueItem; snapshot: JsonObject;
  context: { before: CmStaffMessage[]; target: CmStaffMessage | null; after: CmStaffMessage[]; post_title?: string | null; parent?: string | null };
  author: { id: Uuid; handle: string; account_age_days: number; is_new_member: boolean; sanctions_here: number; prior_upheld_reports: number; /** Quiz plays of the account (always present in an answer). */ plays?: number } | null;
  reporters: Array<{ id: Uuid | null; handle: string | null; /** Tier in the space of the item ("trusted, counts twice"), null for a public notice or an item without a space (always present in an answer). */ tier?: Tier | null; reliability: 'reliable' | 'new' | 'unreliable'; led_to_action: number; of: number; reason: ReportReason; at: Iso }>;
  appeal: (CmAppealRow & { action_rows: CmModActionRow[] }) | null;
}
export interface CmAuditRow {
  id: Id; at: Iso; bundle_id: Id; actor: { id: Uuid; handle: string } | null; actor_role: ActorRole; action: ModAction; target_type: AuditTargetType;
  target_id: string | null; target_user: { id: Uuid; handle: string } | null; rule: RuleCode | null; reason: string | null; automated: boolean;
  duration_s: number | null; report_id: Id | null; appeal_id: Id | null;
  /** True when an undo row of this bundle exists (always present in an answer). */ undone?: boolean;
}
export interface CmAuditPage { rows: CmAuditRow[]; next_cursor: string | null }

// Effects: what a write RPC tells the route to do after the database write (never a database write itself).
export interface CmEffects {
  /** Realtime `d` on the channel topic. */ removed?: Array<{ channel_id: Id; id: Id; status: ContentStatus }>;
  /** Realtime `k` on the personal topic. */ kicks?: Array<{ user_id: Uuid; space_id: Id | null; kind: SanctionKind | 'lift' }>;
  /** Held or hidden items that came back: the route sends `m` again. */ restored?: Array<{ channel_id: Id; id: Id }>;
  /** Realtime `n` ping on the personal topic. */ pings?: Array<{ user_id: Uuid; type: CmNotificationType }>;
  /** Realtime `s` on the channel topic. */ room_state?: Array<{ channel_id: Id }>;
  /** Realtime `gif_removed` on each channel topic (at most 50). */ gif_channels?: Id[];
  /** Staff alert (raid guard, P0, escalation): the route notifies the owner and on-call staff. */ alerts?: Array<{ kind: 'raid' | 'p0' | 'escalation' | 'lockdown' | 'brigade'; space_id: Id | null; ref: string }>;
  /** CM-DM01: one Realtime event per entry on the personal topic cm:u:{user_id} of the person it names (the route sends it, never the browser). */ dm?: CmDmEffect[];
}

// ---------------------------------------------------------------------------------------------
// 4. RPC arguments and results. Argument names are the SQL parameter names.

export interface ArgActor { p_actor: Uuid }

export interface OnboardResult { band: AgeBand; /** under_13 and 13_14 are locked. */ locked: boolean; start_deletion: boolean }
export interface JoinResult { space_id: Id; joined: boolean; role: MemberRole; raid_guard: boolean; effects: CmEffects }
export interface SendResult { message: CmMessageOut; created: boolean; held: boolean; effects: CmEffects }
export interface ReactResult { message_id: Id; channel_id: Id; counts: Partial<Record<Reaction, number>>; mine: Reaction[] }
export interface PostResult { post: CmPostFull; held: boolean; effects: CmEffects }
export interface CommentResult { comment: CmCommentOut; held: boolean; post_comment_count: number; effects: CmEffects }
export interface HeartResult { target_type: HeartTarget; target_id: Id; count: number; hearted: boolean }
export interface PollVoteResult { poll: CmPollOut }
export interface ReportResult { report_id: Id; /** The reference of the public notice form: `N-YYMM-NNNN` (year and month of the report, its id padded to 4). */ reference: string; hidden: boolean; bundle_id: Id | null; effects: CmEffects }
export interface ModActItem { action: ModActAction; duration_s?: number | null; detail?: JsonObject }
export interface ModActResult {
  bundle_id: Id; action_ids: Id[]; /** Null when no action restricts anything. */ notice_id: Id | null;
  /** True for a mute of 24 h or more, any ban and any removal of a post (8.9): the route sends the email after the 10 s undo window. */
  notify_email: boolean; target_user: Uuid | null; effects: CmEffects;
}
export interface AppealResult { appeal_id: Id; assigned_to: Uuid; due_at: Iso }
export interface AppealDecideResult { appeal_id: Id; status: Exclude<AppealStatus, 'open'>; restored: ModAction[]; bundle_id: Id; target_user: Uuid; effects: CmEffects }
export interface GifBlockResult { block_id: Id; places: number; channels: Id[]; authors: number; bundle_id: Id; effects: CmEffects }
export interface DailyResult {
  day: string; stats_rows: number; trusted_set: number; trusted_cleared: number; bands_changed: number; quiet_spaces: Array<{ space_id: Id; windows: 1 | 2 }>;
  away_staff: number; seats_reopened: number; events_archived: number; indexable_changed: Id[];
  purged: { messages: number; hidden_text: number; edits: number; reports: number; actions: number; sanctions: number; appeals: number; filter_hits: number; gif_media: number; rate_buckets: number; requests: number; applications: number };
}
export interface DigestUser { user_id: Uuid; site_ids: SiteId[]; top_posts: Array<{ space_id: Id; post_id: Id; title: string }>; missed_replies: number; events: Array<{ id: Id; title: string; starts_at: Iso }> }

/** Admin reads. */
export interface CmAdminSpace { /** The label fans read ("STAY space"): `cm_spaces.fandom_name`. Always present in an answer. */ fandom_name?: string | null; /** The owner hid the rest proposal until then (always present in an answer). */ rest_dismissed_until?: Iso | null; id: Id; site_id: SiteId; slug: string; name: string; kind: SpaceKind; status: SpaceStatus; access: SpaceAccess; members: number; wap: number; quiet_windows: 0 | 1 | 2; staff: number }
export interface CmSiteFacts { site_id: SiteId; open_fandom_spaces: number; wap_mean_2w: number; wap_last_week: number; lounge_wap: Array<{ space_id: Id; wap_w1: number; wap_w2: number }> }
export interface CmStaffRowView { user: CmAuthor; role: ActorRole; space_id: Id | null; probation_until: Iso | null; actions_30d: number;
  /** `appeals_reversed / appeals_against`, null when `appeals_against` is 0. */ reversal_rate: number | null;
  /** The appeals this staff member decided (as the judge): another set than the two counts below. */ appeals_decided: number;
  /** R-D-31: the decided appeals (status not open) against a decision this staff member took, undo rows left out (always present in an answer). */ appeals_against?: number;
  /** R-D-31: how many of `appeals_against` were reversed (always present in an answer). */ appeals_reversed?: number;
  last_staff_action_at: Iso | null; away: boolean;
  /** A verified `auth.mfa_factors` row exists (server side, never sent to the browser as a factor); null when the auth schema has no factor table (never in production; always present in an answer). */ two_step?: boolean | null;
  /** The one 30 day probation extension has been used (always present in an answer). */ probation_extended?: boolean }
export interface CmApplicationView extends CmModApplicationRow { applicant: CmAuthor; account_age_days: number; /** Quiz plays of the applicant. */ plays?: number; /** No sanction in the last 90 days. */ clean_90d?: boolean }
export interface CmStatsRow {
  site_id: SiteId; space_id: Id | null; day: string; messages: number; posts: number; comments: number; posters: number; new_members: number; reports: number;
  /** As `CmStatsDailyRow.actions`, `.kpi` and `.median_review_s` (always present in an answer; whole-site rows have `space_id` null). */ actions?: CmStatsDailyRow['actions']; kpi?: CmStatsDailyRow['kpi']; median_review_s?: number | null;
}

type Svc<T> = T & ArgActor;

// AUTOMOD-1: the journal of the automatic decisions (`cm_automod_decisions`, append only, never any text), the escalation of a refused
// text and the console's rule switch. Rule ids are the `reason` codes of `filters/rules.ts`.
export type AutomodMode = 'on' | 'shadow' | 'off';
/** The surfaces a decision is logged for (`cm_automod_decisions.surface`). */
export type AutomodSurface = 'chat' | 'event' | 'mod' | 'board' | 'comment' | 'gif_alt' | 'profile' | 'dm';
export interface AutomodRuleRef { id: string; version: number; mode: 'on' | 'shadow'; category: string }
/** One row of `cm_automod_log(p_rows)`. No text, ever: the spans are offsets. */
export interface AutomodDecisionIn {
  site_id: SiteId; space_id: Id | null; surface: AutomodSurface; target_type: 'message' | 'post' | 'comment' | 'profile' | null; target_id: string | null; author_id: Uuid;
  verdict: 'pass' | 'block' | 'hold' | 'flag' | 'care'; effect: 'blocked' | 'held' | 'flagged' | 'care' | 'shadow' | 'none';
  rules: AutomodRuleRef[]; engine_version: string; night: boolean; spans: Array<{ start: number; end: number; role: string }>; legal_hold: boolean;
}
export interface AutomodOverview {
  rules: Array<{ id: string; mode: AutomodMode; note: string | null; updated_at: Iso }>;
  counts: Array<{ rule_id: string; mode: 'on' | 'shadow'; n_7d: number }>;
}

export interface CmRpcMap {
  // ---- identity, rules, preferences
  cm_onboard: { args: Svc<{ p_birth_ym: string; p_rules_version: number; p_bell_mentions?: boolean | null; p_digest_weekly?: boolean | null }>; result: OnboardResult };
  cm_accept_rules: { args: Svc<{ p_version: number }>; result: { rules_version: number } };
  cm_set_prefs: { args: Svc<{ p_bell_mentions?: boolean | null; p_digest_weekly?: boolean | null; p_gif_autoplay?: boolean | null; p_space?: Id | null; p_space_notif?: NotifMode | null }>; result: CmViewerState['prefs'] };
  // ---- membership
  cm_join: { args: Svc<{ p_space: Id }>; result: JoinResult };
  cm_leave: { args: Svc<{ p_space: Id }>; result: { left: true } };
  cm_invite_create: { args: Svc<{ p_space: Id; p_code_hash: string; p_max_uses: number; p_expires_at?: Iso | null }>; result: { invite_id: Id } };
  cm_redeem_invite: { args: Svc<{ p_code_hash: string }>; result: JoinResult };
  // ---- chat
  cm_send: {
    args: Svc<{
      p_channel: Id; p_kind: MessageKind; p_body?: string | null; p_entities?: CmEntities | null; p_embed?: CmEmbed | null; p_reply_to?: Id | null;
      p_nonce: Uuid; p_hold?: FilterCategory | null; p_flag?: FilterCategory | null; p_gif?: GifInput | null;
    }>;
    result: SendResult;
  };
  // ---- stickers (CM-ST01): the catalogue as the viewer sees it, the unlocks earned, the unlock seen
  cm_sticker_list: { args: Record<string, never>; result: CmStickerList };
  cm_sticker_sync: { args: ArgActor; result: CmStickerSync };
  cm_sticker_seen: { args: Svc<{ p_sticker: string }>; result: { ok: true } };
  cm_edit_message: { args: Svc<{ p_message: Id; p_body: string; p_entities?: CmEntities | null; p_remove_gif?: boolean }>; result: { message: CmMessageOut; effects: CmEffects } };
  cm_delete_message: { args: Svc<{ p_message: Id }>; result: { id: Id; channel_id: Id; effects: CmEffects } };
  cm_react: { args: Svc<{ p_message: Id; p_reaction: Reaction; p_on: boolean }>; result: ReactResult };
  cm_pin: { args: Svc<{ p_message: Id; p_on: boolean }>; result: { channel_id: Id; pins: Id[]; effects: CmEffects } };
  cm_mark_read: { args: { p_channel: Id; p_seq: number }; result: { last_read_seq: number } };
  // ---- reads the routes need (lane B requests R1 and R2; service role only)
  /** The room and space of a message, so a route filters with the room's own names and tier. */
  cm_message_ctx: { args: { p_message: Id }; result: { channel_id: Id; space_id: Id } };
  /** The redacted row of a visible message (author flair, reply summary), null when it is not visible: the payload of `m` for `effects.restored`. */
  cm_message_out: { args: { p_message: Id }; result: CmMessageOut | null };
  /** The state of a room: the payload of `s` for `effects.room_state`. */
  cm_room_state: { args: { p_channel: Id }; result: RtRoomState };
  // ---- posts and comments
  cm_post_create: {
    args: Svc<{
      p_space: Id; p_flair: string; p_title: string; p_slug: string; p_body: CmDoc; p_body_text: string; p_summary?: string | null;
      p_cover?: CmPostRow['cover']; p_spoiler_arc_ord?: number | null; p_series_group_id?: number | null; p_search_opt_in?: boolean; p_poll?: { options: string[]; closes_at: Iso } | null;
      p_hold?: FilterCategory | null; p_flag?: FilterCategory | null;
    }>;
    result: PostResult;
  };
  cm_post_edit: {
    args: Svc<{ p_post: Id; p_title: string; p_body: CmDoc; p_body_text: string; p_summary?: string | null; p_cover?: CmPostRow['cover']; p_spoiler_arc_ord?: number | null; p_search_opt_in?: boolean; p_hold?: FilterCategory | null; p_flag?: FilterCategory | null }>;
    result: PostResult;
  };
  cm_post_delete: { args: Svc<{ p_post: Id }>; result: { id: Id } };
  cm_post_pin: { args: Svc<{ p_post: Id; p_on: boolean }>; result: { pinned: Id[] } };
  cm_comment: {
    args: Svc<{ p_post: Id; p_parent?: Id | null; p_body?: string | null; p_entities?: CmEntities | null; p_gif?: GifInput | null; p_hold?: FilterCategory | null; p_flag?: FilterCategory | null }>;
    result: CommentResult;
  };
  cm_comment_edit: { args: Svc<{ p_comment: Id; p_body: string; p_entities?: CmEntities | null; p_remove_gif?: boolean; p_hold?: FilterCategory | null; p_flag?: FilterCategory | null }>; result: { comment: CmCommentOut; effects?: CmEffects } };
  cm_comment_delete: { args: Svc<{ p_comment: Id }>; result: { id: Id; post_id: Id } };
  cm_heart: { args: Svc<{ p_target_type: HeartTarget; p_target_id: Id; p_on: boolean }>; result: HeartResult };
  cm_poll_vote: { args: Svc<{ p_poll: Id; p_option_id: number }>; result: PollVoteResult };
  // ---- safety
  cm_report: {
    args: {
      /** Null for the public notice form. */ p_actor: Uuid | null; p_site: SiteId; p_space?: Id | null; p_target_type: ReportTargetType; p_target_id: string;
      p_reason: ReportReason; p_details?: string | null; p_notifier?: CmReportRow['notifier']; p_ip_hash?: string | null;
    };
    result: ReportResult;
  };
  cm_filter_hit: { args: Svc<{ p_category: HitCategory; p_channel_kind: HitChannel; p_space?: Id | null; /** AM04: the room of a chat refusal, counted for the raid level. */ p_channel?: Id | null }>; result: { hits_24h: number; flagged: boolean; /** AM04: a raid alert, an automatic lock or a mute. */ muted_s?: number | null; effects?: CmEffects } };
  cm_block: { args: Svc<{ p_other: Uuid; p_kind: BlockKind; p_on: boolean }>; result: { ok: true } };
  cm_mod_act: {
    args: Svc<{ p_space?: Id | null; p_site?: SiteId | null; p_target_type: AuditTargetType; p_target_id: string; p_actions: ModActItem[]; p_rule?: RuleCode | null; p_reason?: string | null; p_report?: Id | null }>;
    result: ModActResult;
  };
  cm_mod_undo: { args: Svc<{ p_bundle: Id }>; result: { bundle_id: Id; effects: CmEffects } };
  cm_queue_claim: { args: Svc<{ p_space?: Id | null; p_report_ids: Id[] }>; result: { assigned: Id[]; taken_by: Array<{ report_id: Id; handle: string }> } };
  cm_appeal: { args: Svc<{ p_bundle: Id; p_body: string }>; result: AppealResult };
  cm_appeal_decide: { args: Svc<{ p_appeal: Id; p_outcome: 'upheld' | 'reversed'; p_note: string }>; result: AppealDecideResult };
  cm_member_note: { args: Svc<{ p_space: Id; p_user: Uuid; p_body: string }>; result: { note_id: Id } };
  // ---- space administration
  cm_channel_create: {
    args: Svc<{ p_space: Id; p_kind: Exclude<ChannelKind, 'board' | 'mod'>; p_slug: string; p_name: string; p_topic?: string | null; p_min_write_role?: MinWriteRole; p_spoiler_room?: boolean; p_starts_at?: Iso | null; p_ends_at?: Iso | null }>;
    result: { channel: CmChannelRow };
  };
  cm_channel_update: {
    args: Svc<{ p_channel: Id; p_patch: Partial<Pick<CmChannelRow, 'name' | 'topic' | 'sort' | 'status' | 'min_write_role' | 'slow_mode_s' | 'spoiler_room' | 'starts_at' | 'ends_at'>> }>;
    result: { channel: CmChannelRow; effects: CmEffects };
  };
  cm_space_update: { args: Svc<{ p_space: Id; p_patch: { tagline?: string | null; welcome?: string | null; join_notices?: boolean; default_tab?: 'posts' | 'chat'; rules_extra?: string[] } }>; result: { space: CmSpaceRow } };
  cm_grant_role: { args: Svc<{ p_space: Id; p_target: Uuid; p_role: Exclude<MemberRole, 'member'> }>; result: { member: CmMemberRow; effects: CmEffects } };
  cm_revoke_role: { args: Svc<{ p_space: Id; p_target: Uuid }>; result: { member: CmMemberRow; effects: CmEffects } };
  cm_event_upsert: {
    args: Svc<{ p_space: Id; p_event?: Id | null; p_kind: EventKind; p_title: string; p_body?: string | null; p_starts_at: Iso; p_ends_at: Iso; p_channel?: Id | null; p_live_room_code?: string | null; p_status?: EventStatus; p_spoiler_room?: boolean | null; p_cancel_note?: string | null }>;
    result: { event: CmEventRow };
  };
  cm_event_remind: { args: Svc<{ p_event: Id; p_on: boolean }>; result: { reminder_count: number; reminded: boolean } };
  cm_vote_request: { args: Svc<{ p_site: SiteId; p_target: string; p_on: boolean; p_would_mod?: boolean }>; result: { votes_left: number; row: CmRequestRow } };
  cm_apply: { args: Svc<{ p_space_target: string; p_site: SiteId; p_answers: JsonObject; p_adult: boolean; p_code_accepted: boolean }>; result: { application_id: Id } };
  cm_apply_withdraw: { args: Svc<{ p_application: Id }>; result: { ok: true } };
  cm_apply_status: { args: Svc<{ p_site: SiteId }>; result: CmApplyStatus };
  cm_my_export: { args: ArgActor; result: CmMyExport };
  cm_probation_review: { args: Svc<{ p_space: Id; p_user: Uuid; p_action: 'confirm' | 'extend' | 'remind' }>; result: { member: CmMemberRow; effects: CmEffects } };
  cm_queue_reveal: { args: Svc<{ p_key: string }>; result: { ok: true } };
  // ---- owner only (called by /api/admin/community/* after requireAdmin('api'))
  cm_space_create: {
    args: Svc<{ p_site: SiteId; p_kind: SpaceKind; p_group_id?: number | null; p_slug: string; p_name: string; p_fandom_name?: string | null; p_tagline?: string | null; p_welcome?: string | null; p_color?: string | null; p_text_color?: string | null; p_access?: SpaceAccess }>;
    result: { space: CmSpaceRow; channels: CmChannelRow[] };
  };
  cm_space_set_status: { args: Svc<{ p_space: Id; p_status: SpaceStatus; p_access?: SpaceAccess | null }>; result: { space: CmSpaceRow; effects: CmEffects } };
  cm_staff_set: { args: Svc<{ p_user: Uuid; p_role: StaffRole | null; p_note?: string | null }>; result: { ok: true } };
  cm_user_by_handle: { args: Svc<{ p_handle: string }>; result: { user: CmAuthor } };
  cm_filter_upsert: { args: Svc<{ p_term: string; p_lang: CmFilterTermRow['lang']; p_category: FilterCategory; p_action: FilterAction; p_near_name?: boolean; p_note?: string | null; p_on: boolean }>; result: { ok: true } };
  cm_link_upsert: { args: Svc<{ p_domain: string; p_site?: SiteId | null; p_note?: string | null; p_on: boolean }>; result: { ok: true } };
  cm_rules_extra_approve: { args: Svc<{ p_space: Id; p_approve: boolean }>; result: { space: CmSpaceRow } };
  cm_application_decide: { args: Svc<{ p_application: Id; p_status: 'interview' | 'accepted' | 'declined'; p_note?: string | null }>; result: { application: CmModApplicationRow } };
  // ---- GIFs (17.5)
  cm_gif_gate: { args: Svc<{ p_space: Id; p_channel?: Id | null }>; result: { gate: 'ok' | GifGateReason } };
  cm_gif_media_upsert: { args: { p_rows: Array<Omit<CmGifMediaRow, 'id' | 'sent_count' | 'last_sent_at' | 'blocked' | 'gone_at'>> }; result: { upserted: number } };
  cm_gif_block: { args: Svc<{ p_provider: GifProvider; p_gif_id: string; p_rule: RuleCode; p_reason: string; p_report?: Id | null }>; result: GifBlockResult };
  cm_gif_unblock: { args: Svc<{ p_block: Id }>; result: { ok: true } };
  cm_gif_term_upsert: { args: Svc<{ p_term: string; p_on: boolean }>; result: { ok: true } };
  cm_gif_blocklist: { args: Record<string, never>; result: { ids: string[]; terms: string[] } };
  cm_gif_block_list: { args: ArgActor; result: { blocks: CmGifBlockView[] } };
  cm_rate_take: { args: Svc<{ p_bucket: GifBucket; p_window_s: number; p_max: number }>; result: { retry_after: number } };
  // ---- cron
  cm_daily: { args: { p_day: string }; result: DailyResult };
  cm_daily_thread: { args: { p_site: SiteId; p_quiz: string; p_day: string }; result: { post_id: Id | null; created: boolean } };
  cm_digest_batch: { args: { p_week: string; p_limit: number }; result: { users: DigestUser[] } };
  cm_digest_mark: { args: { p_user: Uuid; p_week: string }; result: { ok: true } };
  // ---- staff reads (service role behind the staff check)
  cm_queue: { args: Svc<{ p_space?: Id | null; p_site?: SiteId | null; p_filter?: CmQueueItem['source'] | 'all'; p_cursor?: string | null; p_limit?: number }>; result: CmQueuePage };
  cm_queue_item: { args: Svc<{ p_key: string; p_radius?: number }>; result: CmQueueDetail };
  cm_report_notifier: { args: Svc<{ p_report: Id }>; result: { email: string | null; reference: string } };
  cm_notice_take: { args: { p_key: string; p_window_s: number; p_max: number }; result: { retry_after: number } };
  cm_notice_of: { args: Svc<{ p_user: Uuid; p_id: Id }>; result: CmNotice };
  cm_audit: { args: Svc<{ p_space?: Id | null; p_site?: SiteId | null; p_staff?: Uuid | null; p_action?: ModAction | null; p_from?: Iso | null; p_cursor?: string | null; p_limit?: number }>; result: CmAuditPage };
  cm_member_list: { args: Svc<{ p_space: Id; p_q?: string | null; p_cursor?: string | null; p_limit?: number }>; result: { members: Array<{ user: CmAuthor; role: MemberRole; probation_until: Iso | null; joined_at: Iso; tier: Tier; sanctions: Array<{ kind: SanctionKind; ends_at: Iso | null; rule: RuleCode | null }>; notes: Array<{ id: Id; body: string; at: Iso }> }>; next_cursor: string | null } };
  cm_staff_list: { args: Svc<{ p_space?: Id | null }>; result: { staff: CmStaffRowView[] } };
  cm_application_list: { args: Svc<{ p_status?: CmModApplicationRow['status'] | null }>; result: { applications: CmApplicationView[] } };
  cm_admin_spaces: { args: ArgActor; result: { spaces: CmAdminSpace[] } };
  cm_site_facts: { args: Svc<{ p_site: SiteId }>; result: CmSiteFacts };
  cm_stats: { args: Svc<{ p_site: SiteId; p_space?: Id | null; p_from: string; p_to: string }>; result: { rows: CmStatsRow[] } };
  cm_sanction_list: { args: Svc<{ p_space?: Id | null; p_active?: boolean }>; result: { sanctions: Array<CmSanctionRow & { user: CmAuthor }> } };
  cm_filter_propose: { args: Svc<{ p_kind: 'term' | 'link'; p_term?: string | null; p_lang?: CmFilterTermRow['lang'] | null; p_category?: FilterCategory | null; p_action?: FilterAction | null; p_near_name?: boolean; p_domain?: string | null; p_site?: SiteId | null; p_note?: string | null }>; result: { proposal: CmFilterProposalView } };
  cm_filter_proposals: { args: Svc<{ p_status?: CmFilterProposalRow['status'] }>; result: { proposals: CmFilterProposalView[] } };
  cm_filter_decide: { args: Svc<{ p_id: Id; p_approve: boolean }>; result: { proposal: CmFilterProposalView } };
  cm_rest_dismiss: { args: Svc<{ p_space: Id; p_on?: boolean }>; result: { until: Iso | null } };
  cm_filter_list: { args: ArgActor; result: { terms: CmFilterTermRow[]; links: CmLinkAllowRow[] } };
  // ---- AUTOMOD-1 (piece 1 the journal, piece 4 the escalation, the console switch and its read)
  cm_automod_log: { args: { p_rows: AutomodDecisionIn[] }; result: number };
  cm_automod_escalate: { args: { p_site: SiteId; p_space?: Id | null; p_author: Uuid; p_category: FilterCategory; p_reason: ReportReason; p_surface: AutomodSurface; p_snapshot: JsonObject }; result: { report_id: Id; effects: CmEffects } };
  cm_automod_rule_set: { args: Svc<{ p_id: string; p_mode: AutomodMode; p_note?: string | null }>; result: { ok: true; rule: { id: string; mode: AutomodMode; note: string | null; updated_at: Iso } } };
  cm_automod_overview: { args: ArgActor; result: AutomodOverview };
  cm_automod_purge: { args: Record<string, never>; result: { deleted: number; kept_legal_hold: number } };
  // ---- reads for signed-in viewers (auth.uid(); the first argument of the typed caller is the viewer)
  cm_viewer_state: { args: { p_site: SiteId }; result: CmViewerState };
  /** The Realtime policy function (`cm_topic_ok`): a topic a user may join. */
  cm_topic_ok: { args: { p_topic: string }; result: boolean };
  cm_history: { args: { p_channel: Id; p_before_seq?: number | null; p_after_seq?: number | null; p_limit?: number }; result: CmHistory };
  cm_around: { args: { p_channel: Id; p_seq: number; p_radius?: number }; result: CmHistory };
  cm_member_search: { args: { p_space: Id; p_prefix: string }; result: { members: CmAuthor[] } };
  cm_reactors: { args: { p_message: Id; p_reaction: Reaction }; result: { users: CmAuthor[]; total: number } };
  cm_my_notice: { args: { p_id: Id }; result: CmNotice };
  cm_my_reports: { args: Record<string, never>; result: CmReportSummary };
  cm_my_blocks: { args: Record<string, never>; result: { blocks: CmBlockView[] } };
  cm_comment_children: { args: { p_parent: Id; p_cursor?: string | null; p_limit?: number }; result: { comments: CmCommentOut[]; next_cursor: string | null } };
  // ---- reads for everyone (anon and authenticated; RLS and redaction apply)
  cm_post_comments: { args: { p_post: Id; p_sort?: CommentSort; p_cursor?: string | null; p_limit?: number }; result: CmCommentPage };
  cm_request_board: { args: { p_site: SiteId }; result: { rows: CmRequestRow[]; votes_left: number | null } };
  cm_public_staff: { args: { p_site: SiteId }; result: { staff: CmPublicStaff[] } };
  cm_legacy_post: { args: { p_ref: string }; result: { space_slug: string; post_id: Id; slug: string; status: ContentStatus } | null };
  cm_profile_card: { args: { p_user: Uuid; p_space?: Id | null }; result: CmProfileCard | null };
  cm_user_spaces: { args: { p_user: Uuid; p_site: SiteId }; result: { spaces: CmUserSpace[] } };
  cm_list_spaces: { args: { p_site?: SiteId | null }; result: { spaces: CmSpaceView[] } };
  cm_get_space: { args: { p_site: SiteId; p_slug: string }; result: { space: CmSpaceView; channels: CmChannelRow[] } | null };
  cm_board: { args: { p_space: Id; p_sort?: PostSort; p_window?: TopWindow; p_flair?: string | null; p_q?: string | null; p_cursor?: string | null; p_limit?: number }; result: CmBoardPage };
  cm_get_post: { args: { p_post: Id }; result: CmPostFull | null };
  cm_list_events: { args: { p_space?: Id | null; p_site?: SiteId | null }; result: { events: CmEventOut[] } };
}

export type RpcName = keyof CmRpcMap;
export type RpcArgs<N extends RpcName> = CmRpcMap[N]['args'];
export type RpcResult<N extends RpcName> = CmRpcMap[N]['result'];

/** Who may execute an RPC (revoke from public, anon, authenticated, then grant). */
export type RpcGrant = 'service' | 'authenticated' | 'public';

export const CM_RPC_GRANTS = {
  cm_onboard: 'service', cm_accept_rules: 'service', cm_set_prefs: 'service', cm_join: 'service', cm_leave: 'service',
  cm_invite_create: 'service', cm_redeem_invite: 'service', cm_send: 'service', cm_edit_message: 'service', cm_delete_message: 'service', cm_sticker_list: 'public', cm_sticker_sync: 'service', cm_sticker_seen: 'service',
  cm_react: 'service', cm_pin: 'service', cm_mark_read: 'authenticated', cm_message_ctx: 'service', cm_message_out: 'service', cm_room_state: 'service', cm_post_create: 'service', cm_post_edit: 'service',
  cm_post_delete: 'service', cm_post_pin: 'service', cm_comment: 'service', cm_comment_edit: 'service', cm_comment_delete: 'service',
  cm_heart: 'service', cm_poll_vote: 'service', cm_report: 'service', cm_filter_hit: 'service', cm_block: 'service', cm_mod_act: 'service',
  cm_mod_undo: 'service', cm_queue_claim: 'service', cm_appeal: 'service', cm_appeal_decide: 'service', cm_member_note: 'service',
  cm_channel_create: 'service', cm_channel_update: 'service', cm_space_update: 'service', cm_grant_role: 'service',
  cm_revoke_role: 'service', cm_event_upsert: 'service', cm_event_remind: 'service', cm_vote_request: 'service', cm_apply: 'service',
  cm_apply_withdraw: 'service', cm_apply_status: 'service', cm_my_export: 'service', cm_probation_review: 'service', cm_queue_reveal: 'service', cm_space_create: 'service', cm_space_set_status: 'service', cm_staff_set: 'service', cm_user_by_handle: 'service',
  cm_filter_upsert: 'service', cm_link_upsert: 'service', cm_rules_extra_approve: 'service', cm_application_decide: 'service',
  cm_gif_gate: 'service', cm_gif_media_upsert: 'service', cm_gif_block: 'service', cm_gif_unblock: 'service', cm_gif_term_upsert: 'service',
  cm_gif_blocklist: 'service', cm_gif_block_list: 'service', cm_rate_take: 'service', cm_daily: 'service', cm_daily_thread: 'service', cm_digest_batch: 'service',
  cm_digest_mark: 'service', cm_queue: 'service', cm_queue_item: 'service', cm_notice_of: 'service', cm_report_notifier: 'service', cm_notice_take: 'service', cm_audit: 'service', cm_member_list: 'service',
  cm_staff_list: 'service', cm_application_list: 'service', cm_admin_spaces: 'service', cm_site_facts: 'service', cm_stats: 'service',
  cm_sanction_list: 'service', cm_filter_list: 'service', cm_automod_log: 'service', cm_automod_escalate: 'service', cm_automod_rule_set: 'service', cm_automod_overview: 'service', cm_automod_purge: 'service', cm_filter_propose: 'service', cm_filter_proposals: 'service', cm_filter_decide: 'service', cm_rest_dismiss: 'service', cm_viewer_state: 'authenticated', cm_topic_ok: 'authenticated', cm_history: 'authenticated',
  cm_around: 'authenticated', cm_member_search: 'authenticated', cm_reactors: 'authenticated', cm_my_notice: 'authenticated',
  cm_my_reports: 'authenticated', cm_my_blocks: 'authenticated', cm_comment_children: 'public', cm_post_comments: 'public',
  cm_request_board: 'public', cm_public_staff: 'public', cm_legacy_post: 'public', cm_profile_card: 'public', cm_user_spaces: 'public', cm_list_spaces: 'public', cm_get_space: 'public', cm_board: 'public', cm_get_post: 'public',
  cm_list_events: 'public',
} as const satisfies Record<RpcName, RpcGrant>;

/** The SQL parameter names of every RPC, required ones first then the defaulted ones (S2 writes the signatures from this list; CONTRACT.md section 4 prints it). */
export const CM_RPC_PARAMS = {
  cm_onboard: ['p_actor', 'p_birth_ym', 'p_rules_version', 'p_bell_mentions', 'p_digest_weekly'],
  cm_accept_rules: ['p_actor', 'p_version'],
  cm_set_prefs: ['p_actor', 'p_bell_mentions', 'p_digest_weekly', 'p_gif_autoplay', 'p_space', 'p_space_notif'],
  cm_join: ['p_actor', 'p_space'],
  cm_leave: ['p_actor', 'p_space'],
  cm_invite_create: ['p_actor', 'p_space', 'p_code_hash', 'p_max_uses', 'p_expires_at'],
  cm_redeem_invite: ['p_actor', 'p_code_hash'],
  cm_send: ['p_actor', 'p_channel', 'p_kind', 'p_nonce', 'p_body', 'p_entities', 'p_embed', 'p_reply_to', 'p_hold', 'p_flag', 'p_gif'],
  cm_sticker_list: [],
  cm_sticker_sync: ['p_actor'],
  cm_sticker_seen: ['p_actor', 'p_sticker'],
  cm_edit_message: ['p_actor', 'p_message', 'p_body', 'p_entities', 'p_remove_gif'],
  cm_delete_message: ['p_actor', 'p_message'],
  cm_react: ['p_actor', 'p_message', 'p_reaction', 'p_on'],
  cm_pin: ['p_actor', 'p_message', 'p_on'],
  cm_mark_read: ['p_channel', 'p_seq'],
  cm_message_ctx: ['p_message'],
  cm_message_out: ['p_message'],
  cm_room_state: ['p_channel'],
  cm_post_create: ['p_actor', 'p_space', 'p_flair', 'p_title', 'p_slug', 'p_body', 'p_body_text', 'p_summary', 'p_cover', 'p_spoiler_arc_ord', 'p_search_opt_in', 'p_poll', 'p_hold', 'p_flag', 'p_series_group_id'],
  cm_post_edit: ['p_actor', 'p_post', 'p_title', 'p_body', 'p_body_text', 'p_summary', 'p_cover', 'p_spoiler_arc_ord', 'p_search_opt_in', 'p_hold', 'p_flag'],
  cm_post_delete: ['p_actor', 'p_post'],
  cm_post_pin: ['p_actor', 'p_post', 'p_on'],
  cm_comment: ['p_actor', 'p_post', 'p_parent', 'p_body', 'p_entities', 'p_gif', 'p_hold', 'p_flag'],
  cm_comment_edit: ['p_actor', 'p_comment', 'p_body', 'p_entities', 'p_remove_gif', 'p_hold', 'p_flag'],
  cm_comment_delete: ['p_actor', 'p_comment'],
  cm_heart: ['p_actor', 'p_target_type', 'p_target_id', 'p_on'],
  cm_poll_vote: ['p_actor', 'p_poll', 'p_option_id'],
  cm_report: ['p_actor', 'p_site', 'p_target_type', 'p_target_id', 'p_reason', 'p_space', 'p_details', 'p_notifier', 'p_ip_hash'],
  cm_filter_hit: ['p_actor', 'p_category', 'p_channel_kind', 'p_space'],
  cm_block: ['p_actor', 'p_other', 'p_kind', 'p_on'],
  cm_mod_act: ['p_actor', 'p_target_type', 'p_target_id', 'p_actions', 'p_space', 'p_site', 'p_rule', 'p_reason', 'p_report'],
  cm_mod_undo: ['p_actor', 'p_bundle'],
  cm_queue_claim: ['p_actor', 'p_report_ids', 'p_space'],
  cm_appeal: ['p_actor', 'p_bundle', 'p_body'],
  cm_appeal_decide: ['p_actor', 'p_appeal', 'p_outcome', 'p_note'],
  cm_member_note: ['p_actor', 'p_space', 'p_user', 'p_body'],
  cm_channel_create: ['p_actor', 'p_space', 'p_kind', 'p_slug', 'p_name', 'p_topic', 'p_min_write_role', 'p_spoiler_room', 'p_starts_at', 'p_ends_at'],
  cm_channel_update: ['p_actor', 'p_channel', 'p_patch'],
  cm_space_update: ['p_actor', 'p_space', 'p_patch'],
  cm_grant_role: ['p_actor', 'p_space', 'p_target', 'p_role'],
  cm_revoke_role: ['p_actor', 'p_space', 'p_target'],
  cm_event_upsert: ['p_actor', 'p_space', 'p_kind', 'p_title', 'p_starts_at', 'p_ends_at', 'p_event', 'p_body', 'p_channel', 'p_live_room_code', 'p_status', 'p_spoiler_room', 'p_cancel_note'],
  cm_event_remind: ['p_actor', 'p_event', 'p_on'],
  cm_vote_request: ['p_actor', 'p_site', 'p_target', 'p_on', 'p_would_mod'],
  cm_apply: ['p_actor', 'p_space_target', 'p_site', 'p_answers', 'p_adult', 'p_code_accepted'],
  cm_apply_withdraw: ['p_actor', 'p_application'],
  cm_apply_status: ['p_actor', 'p_site'],
  cm_my_export: ['p_actor'],
  cm_probation_review: ['p_actor', 'p_space', 'p_user', 'p_action'],
  cm_queue_reveal: ['p_actor', 'p_key'],
  cm_space_create: ['p_actor', 'p_site', 'p_kind', 'p_slug', 'p_name', 'p_group_id', 'p_fandom_name', 'p_tagline', 'p_welcome', 'p_color', 'p_text_color', 'p_access'],
  cm_space_set_status: ['p_actor', 'p_space', 'p_status', 'p_access'],
  cm_staff_set: ['p_actor', 'p_user', 'p_role', 'p_note'],
  cm_user_by_handle: ['p_actor', 'p_handle'],
  cm_filter_upsert: ['p_actor', 'p_term', 'p_lang', 'p_category', 'p_action', 'p_on', 'p_near_name', 'p_note'],
  cm_link_upsert: ['p_actor', 'p_domain', 'p_on', 'p_site', 'p_note'],
  cm_rules_extra_approve: ['p_actor', 'p_space', 'p_approve'],
  cm_application_decide: ['p_actor', 'p_application', 'p_status', 'p_note'],
  cm_gif_gate: ['p_actor', 'p_space', 'p_channel'],
  cm_gif_media_upsert: ['p_rows'],
  cm_gif_block: ['p_actor', 'p_provider', 'p_gif_id', 'p_rule', 'p_reason', 'p_report'],
  cm_gif_unblock: ['p_actor', 'p_block'],
  cm_gif_term_upsert: ['p_actor', 'p_term', 'p_on'],
  cm_gif_blocklist: [],
  cm_gif_block_list: ['p_actor'],
  cm_rate_take: ['p_actor', 'p_bucket', 'p_window_s', 'p_max'],
  cm_daily: ['p_day'],
  cm_daily_thread: ['p_site', 'p_quiz', 'p_day'],
  cm_digest_batch: ['p_week', 'p_limit'],
  cm_digest_mark: ['p_user', 'p_week'],
  cm_queue: ['p_actor', 'p_space', 'p_site', 'p_filter', 'p_cursor', 'p_limit'],
  cm_queue_item: ['p_actor', 'p_key', 'p_radius'],
  cm_notice_of: ['p_actor', 'p_user', 'p_id'],
  cm_report_notifier: ['p_actor', 'p_report'],
  cm_notice_take: ['p_key', 'p_window_s', 'p_max'],
  cm_audit: ['p_actor', 'p_space', 'p_site', 'p_staff', 'p_action', 'p_from', 'p_cursor', 'p_limit'],
  cm_member_list: ['p_actor', 'p_space', 'p_q', 'p_cursor', 'p_limit'],
  cm_staff_list: ['p_actor', 'p_space'],
  cm_application_list: ['p_actor', 'p_status'],
  cm_admin_spaces: ['p_actor'],
  cm_site_facts: ['p_actor', 'p_site'],
  cm_stats: ['p_actor', 'p_site', 'p_from', 'p_to', 'p_space'],
  cm_sanction_list: ['p_actor', 'p_space', 'p_active'],
  cm_filter_propose: ['p_actor', 'p_kind', 'p_term', 'p_lang', 'p_category', 'p_action', 'p_near_name', 'p_domain', 'p_site', 'p_note'],
  cm_filter_proposals: ['p_actor', 'p_status'],
  cm_filter_decide: ['p_actor', 'p_id', 'p_approve'],
  cm_rest_dismiss: ['p_actor', 'p_space', 'p_on'],
  cm_filter_list: ['p_actor'],
  cm_automod_log: ['p_rows'],
  cm_automod_escalate: ['p_site', 'p_space', 'p_author', 'p_category', 'p_reason', 'p_surface', 'p_snapshot'],
  cm_automod_rule_set: ['p_actor', 'p_id', 'p_mode', 'p_note'],
  cm_automod_overview: ['p_actor'],
  cm_automod_purge: [],
  cm_viewer_state: ['p_site'],
  cm_topic_ok: ['p_topic'],
  cm_history: ['p_channel', 'p_before_seq', 'p_after_seq', 'p_limit'],
  cm_around: ['p_channel', 'p_seq', 'p_radius'],
  cm_member_search: ['p_space', 'p_prefix'],
  cm_reactors: ['p_message', 'p_reaction'],
  cm_my_notice: ['p_id'],
  cm_my_reports: [],
  cm_my_blocks: [],
  cm_comment_children: ['p_parent', 'p_cursor', 'p_limit'],
  cm_post_comments: ['p_post', 'p_sort', 'p_cursor', 'p_limit'],
  cm_request_board: ['p_site'],
  cm_public_staff: ['p_site'],
  cm_legacy_post: ['p_ref'],
  cm_profile_card: ['p_user', 'p_space'],
  cm_user_spaces: ['p_user', 'p_site'],
  cm_list_spaces: ['p_site'],
  cm_get_space: ['p_site', 'p_slug'],
  cm_board: ['p_space', 'p_sort', 'p_window', 'p_flair', 'p_q', 'p_cursor', 'p_limit'],
  cm_get_post: ['p_post'],
  cm_list_events: ['p_space', 'p_site'],
} as const satisfies { [N in RpcName]: ReadonlyArray<keyof RpcArgs<N> & string> };

/** The identity a call runs as: the service role (writes, staff reads, cron), a signed-in user (auth.uid()), or the anon key. */
export type CmIdentity = { kind: 'service' } | { kind: 'user'; id: Uuid } | { kind: 'anon' };

export interface CmClient {
  call<N extends AnyRpcName>(name: N, args: AnyRpcArgs<N>): Promise<AnyRpcResult<N>>;
}

// ---------------------------------------------------------------------------------------------
// 5. Routes (CONTRACT.md section 6). The error body is the same on every route.

export interface CmErrorBody {
  error: CmErrorCode; retry_after?: number; until?: Iso; rule?: RuleCode; reason?: string; care?: boolean; notice?: number;
  current?: number; missing?: string[]; limit?: number;
}

export interface MeResponse extends CmViewerState {
  gifs: { on: boolean };
  /** The viewer's site, so the island does not guess. */ site_id: SiteId;
  /** Present while a sanction would block the composer. */ chat_on: boolean;
}
export interface OnboardBody { birth_ym: string; rules_version: number; bell_mentions?: boolean; digest_weekly?: boolean }
export interface OnboardResponse extends OnboardResult { next: string | null }
export interface PrefsBody { bell_mentions?: boolean; digest_weekly?: boolean; gif_autoplay?: boolean; space?: Id; space_notif?: NotifMode }
export interface RulesAcceptBody { version: number }
export interface JoinBody { invite_code?: string }
export interface InviteRedeemBody { code: string }
export interface SendBody { kind: MessageKind; body?: string; reply_to?: Id; client_nonce: Uuid; embed?: CmEmbed; gif?: GifInput }
export interface EditMessageBody { body: string; remove_gif?: boolean }
export interface ReactBody { reaction: Reaction; on: boolean }
export interface PinBody { on: boolean }
export interface ReadBody { seq: number }
export interface PostBodyIn { flair: string; title: string; body: CmDoc; summary?: string; cover?: CmPostRow['cover']; spoiler_arc_ord?: number | null; series_group_id?: number | null; search_opt_in?: boolean; poll?: { options: string[]; closes_at: Iso } }
export interface CommentBodyIn { parent_id?: Id; body?: string; gif?: GifInput }
export interface HeartBody { target_type: HeartTarget; target_id: Id; on: boolean }
export interface StickerSeenBody { id: string }
export interface PollVoteBody { option_id: number }
export interface ShareResultBody { play_id: string; space: Id; line?: string }
export interface ReportBody { target_type: Exclude<ReportTargetType, 'url'>; target_id: string; reason: ReportReason; details?: string; space?: Id }
export interface NoticeFormBody { url: string; reason: ReportReason; explanation: string; name?: string; email?: string; good_faith: true; website?: string }
export interface BlockBody { other: Uuid; kind: BlockKind; on: boolean }
export interface RequestBody { target: string; on: boolean; would_moderate?: boolean }
export interface ApplyBody { target: string; timezone: string; hours: number; languages: string[]; why: string; answers: string[]; adult: true; code_accepted: true }
export interface AppealBody { body: string }
export interface EventBody { space: Id; id?: Id; kind: EventKind; title: string; body?: string; starts_at: Iso; ends_at: Iso; channel?: Id; live_room_code?: string; status?: EventStatus; spoiler_room?: boolean; cancel_note?: string }
export interface ModActBody { space?: Id; target_type: AuditTargetType; target_id: string; actions: ModActItem[]; rule?: RuleCode; reason?: string; report?: Id }
export interface ModGifBlockBody { provider: GifProvider; id: string; rule: RuleCode; reason: string; report?: Id }
export interface GifSearchBody { space: Id; q: string; cursor?: string }
export interface GifTrendingBody { space: Id; cursor?: string }
export interface GifItem { p: GifProvider; id: string; w: number; h: number; alt: string; thumb: string; thumbLoop: string }
export interface GifListResponse { items: GifItem[]; next: string | null }

export type RouteMethod = 'GET' | 'POST' | 'PATCH' | 'DELETE';
export type RouteWho = 'anyone' | 'signed_in' | 'member' | 'author' | 'staff_aal2' | 'owner_admin' | 'cron' | 'eligible' | 'notice_owner' | 'adult_18';
export type FlagNeeded = 'community' | 'chat' | 'gifs' | 'none';
export interface CmRoute { method: RouteMethod[]; path: string; who: RouteWho; lane: 'B' | 'C' | 'D'; flag: FlagNeeded; rpcs: RpcName[]; body?: string; note?: string }

/** The route table of 11.13 + 17.4 + corrections 5 and 6. `docs/community/CONTRACT.md` section 6 prints it; a test compares both. */
export const CM_ROUTES: readonly CmRoute[] = [
  { method: ['GET'], path: '/api/community/me', who: 'anyone', lane: 'C', flag: 'community', rpcs: ['cm_viewer_state'], note: 'guest: { signed_in: false }' },
  { method: ['POST'], path: '/api/community/onboard', who: 'signed_in', lane: 'C', flag: 'community', rpcs: ['cm_onboard'], body: 'OnboardBody', note: 'correction 5: carries the two alerts; under 13 starts the passport deletion' },
  { method: ['PATCH'], path: '/api/community/me/prefs', who: 'signed_in', lane: 'C', flag: 'community', rpcs: ['cm_set_prefs'], body: 'PrefsBody', note: 'correction 5' },
  { method: ['POST'], path: '/api/community/rules/accept', who: 'signed_in', lane: 'C', flag: 'community', rpcs: ['cm_accept_rules'], body: 'RulesAcceptBody', note: 'correction 6' },
  { method: ['POST'], path: '/api/community/spaces/[id]/join', who: 'signed_in', lane: 'C', flag: 'community', rpcs: ['cm_join', 'cm_redeem_invite'], body: 'JoinBody', note: 'calls ensure_membership first on anime and hub' },
  { method: ['POST'], path: '/api/community/spaces/[id]/leave', who: 'member', lane: 'C', flag: 'community', rpcs: ['cm_leave'] },
  { method: ['POST'], path: '/api/community/invites/redeem', who: 'signed_in', lane: 'C', flag: 'community', rpcs: ['cm_redeem_invite'], body: 'InviteRedeemBody' },
  { method: ['GET', 'POST'], path: '/api/community/channels/[id]/messages', who: 'member', lane: 'B', flag: 'chat', rpcs: ['cm_history', 'cm_around', 'cm_send', 'cm_filter_hit', 'cm_automod_log', 'cm_automod_escalate'], body: 'SendBody', note: 'GET: before, after, around, limit' },
  { method: ['GET'], path: '/api/community/stickers', who: 'signed_in', lane: 'B', flag: 'chat', rpcs: ['cm_sticker_list'], note: 'CM-ST01: the 16 stickers, open or locked for the viewer' },
  { method: ['POST'], path: '/api/community/stickers/sync', who: 'signed_in', lane: 'B', flag: 'chat', rpcs: ['cm_rate_take', 'cm_sticker_sync'], note: 'CM-ST01: writes the unlocks earned, answers the new ids and the progress of the others; no body. CM-ST04: bucket `sticker_sync`, 6 a minute' },
  { method: ['POST'], path: '/api/community/stickers/seen', who: 'signed_in', lane: 'B', flag: 'chat', rpcs: ['cm_sticker_seen'], body: 'StickerSeenBody', note: 'CM-ST01: the member opened a new sticker' },
  { method: ['PATCH', 'DELETE'], path: '/api/community/messages/[id]', who: 'author', lane: 'B', flag: 'chat', rpcs: ['cm_edit_message', 'cm_delete_message'], body: 'EditMessageBody' },
  { method: ['GET', 'POST'], path: '/api/community/messages/[id]/reactions', who: 'member', lane: 'B', flag: 'chat', rpcs: ['cm_reactors', 'cm_react'], body: 'ReactBody' },
  { method: ['POST'], path: '/api/community/posts/[id]/pin', who: 'staff_aal2', lane: 'C', flag: 'community', rpcs: ['cm_post_pin'], body: 'PinBody', note: 'R-C-6: a post is pinned here, not through /api/community/mod/actions (pin is not a cm_mod_act action)' },
  { method: ['GET'], path: '/api/community/me/export', who: 'signed_in', lane: 'C', flag: 'community', rpcs: ['cm_my_export', 'cm_rate_take'], note: 'R-C-7: JSON download of the fan\'s own posts, comments and messages; bucket `export`, 3 an hour' },
  { method: ['POST'], path: '/api/community/messages/[id]/pin', who: 'staff_aal2', lane: 'B', flag: 'chat', rpcs: ['cm_pin'], body: 'PinBody' },
  { method: ['POST'], path: '/api/community/channels/[id]/read', who: 'member', lane: 'B', flag: 'chat', rpcs: ['cm_mark_read'], body: 'ReadBody' },
  { method: ['GET'], path: '/api/community/spaces/[id]/members', who: 'member', lane: 'C', flag: 'community', rpcs: ['cm_member_search'], note: 'q= mention search' },
  { method: ['GET', 'POST'], path: '/api/community/spaces/[id]/posts', who: 'anyone', lane: 'C', flag: 'community', rpcs: ['cm_board', 'cm_post_create', 'cm_filter_hit', 'cm_automod_log', 'cm_automod_escalate'], body: 'PostBodyIn', note: 'POST: members' },
  { method: ['GET', 'PATCH', 'DELETE'], path: '/api/community/posts/[id]', who: 'anyone', lane: 'C', flag: 'community', rpcs: ['cm_get_post', 'cm_post_edit', 'cm_post_delete'], body: 'PostBodyIn', note: 'PATCH and DELETE: author' },
  { method: ['GET', 'POST'], path: '/api/community/posts/[id]/comments', who: 'anyone', lane: 'C', flag: 'community', rpcs: ['cm_post_comments', 'cm_comment_children', 'cm_comment', 'cm_filter_hit', 'cm_automod_log', 'cm_automod_escalate'], body: 'CommentBodyIn', note: 'POST: members' },
  { method: ['PATCH', 'DELETE'], path: '/api/community/comments/[id]', who: 'author', lane: 'C', flag: 'community', rpcs: ['cm_comment_edit', 'cm_comment_delete'], body: 'EditMessageBody' },
  { method: ['POST'], path: '/api/community/hearts', who: 'member', lane: 'C', flag: 'community', rpcs: ['cm_heart'], body: 'HeartBody' },
  { method: ['POST'], path: '/api/community/polls/[id]/vote', who: 'member', lane: 'C', flag: 'community', rpcs: ['cm_poll_vote'], body: 'PollVoteBody' },
  { method: ['POST'], path: '/api/community/share-result', who: 'signed_in', lane: 'B', flag: 'chat', rpcs: ['cm_send'], body: 'ShareResultBody' },
  { method: ['GET'], path: '/api/community/cards/quiz', who: 'anyone', lane: 'B', flag: 'chat', rpcs: [], note: 'resolves a pasted quiz URL of the allowed site' },
  { method: ['POST'], path: '/api/community/reports', who: 'signed_in', lane: 'D', flag: 'community', rpcs: ['cm_report'], body: 'ReportBody' },
  { method: ['GET'], path: '/api/community/reports', who: 'signed_in', lane: 'D', flag: 'community', rpcs: ['cm_my_reports'], note: 'Settings: your reports' },
  { method: ['POST'], path: '/api/community/notice', who: 'anyone', lane: 'D', flag: 'community', rpcs: ['cm_report', 'cm_notice_take'], body: 'NoticeFormBody', note: 'public form, IP-hash limiter, honeypot field `website`' },
  { method: ['GET', 'POST'], path: '/api/community/blocks', who: 'signed_in', lane: 'C', flag: 'community', rpcs: ['cm_block', 'cm_my_blocks'], body: 'BlockBody' },
  { method: ['GET', 'POST'], path: '/api/community/requests', who: 'anyone', lane: 'C', flag: 'community', rpcs: ['cm_request_board', 'cm_vote_request'], body: 'RequestBody', note: 'POST: eligible voters' },
  { method: ['GET', 'POST'], path: '/api/community/apply', who: 'adult_18', lane: 'D', flag: 'community', rpcs: ['cm_apply', 'cm_apply_withdraw', 'cm_apply_status'], body: 'ApplyBody', note: 'GET: the fan\'s own application and eligibility (CmApplyStatus)' },
  { method: ['GET'], path: '/api/community/notices/[id]', who: 'notice_owner', lane: 'D', flag: 'community', rpcs: ['cm_my_notice'] },
  { method: ['POST'], path: '/api/community/notices/[id]/appeals', who: 'notice_owner', lane: 'D', flag: 'community', rpcs: ['cm_appeal'], body: 'AppealBody' },
  { method: ['POST'], path: '/api/community/events', who: 'staff_aal2', lane: 'C', flag: 'community', rpcs: ['cm_event_upsert', 'cm_list_events'], body: 'EventBody' },
  { method: ['POST'], path: '/api/community/events/[id]/remind', who: 'member', lane: 'C', flag: 'community', rpcs: ['cm_event_remind'] },
  { method: ['GET', 'POST'], path: '/api/community/mod/queue', who: 'staff_aal2', lane: 'D', flag: 'community', rpcs: ['cm_queue', 'cm_queue_item', 'cm_queue_claim', 'cm_queue_reveal'], note: '404 for everyone else; GET key= with radius= (10 to 50); POST { reveal: key } logs one audit line' },
  { method: ['POST'], path: '/api/community/mod/actions', who: 'staff_aal2', lane: 'D', flag: 'community', rpcs: ['cm_mod_act', 'cm_mod_undo', 'cm_notice_of', 'cm_report_notifier'], body: 'ModActBody', note: 'cm_notice_of builds the statement of the heavy-case email' },
  { method: ['GET'], path: '/api/community/mod/log', who: 'staff_aal2', lane: 'D', flag: 'community', rpcs: ['cm_audit'] },
  { method: ['GET', 'POST'], path: '/api/community/mod/appeals/[id]', who: 'staff_aal2', lane: 'D', flag: 'community', rpcs: ['cm_appeal_decide'] },
  { method: ['GET', 'POST', 'PATCH'], path: '/api/community/mod/channels', who: 'staff_aal2', lane: 'D', flag: 'community', rpcs: ['cm_channel_create', 'cm_channel_update'] },
  { method: ['GET', 'PATCH'], path: '/api/community/mod/spaces/[id]', who: 'staff_aal2', lane: 'D', flag: 'community', rpcs: ['cm_space_update', 'cm_member_list', 'cm_member_note'] },
  { method: ['GET', 'POST'], path: '/api/community/mod/filters/propose', who: 'staff_aal2', lane: 'D', flag: 'community', rpcs: ['cm_filter_propose'], note: 'a space staff member proposes a term or a link; global staff decide in the console' },
  { method: ['GET', 'POST'], path: '/api/community/mod/roles', who: 'staff_aal2', lane: 'D', flag: 'community', rpcs: ['cm_grant_role', 'cm_revoke_role', 'cm_staff_list'] },
  { method: ['POST'], path: '/api/community/mod/gifs/block', who: 'staff_aal2', lane: 'D', flag: 'gifs', rpcs: ['cm_gif_block'], body: 'ModGifBlockBody' },
  { method: ['GET', 'POST', 'PATCH', 'DELETE'], path: '/api/admin/community/[...path]', who: 'owner_admin', lane: 'D', flag: 'community', rpcs: ['cm_space_create', 'cm_space_set_status', 'cm_grant_role', 'cm_staff_set', 'cm_filter_upsert', 'cm_link_upsert', 'cm_rules_extra_approve', 'cm_application_decide', 'cm_application_list', 'cm_admin_spaces', 'cm_site_facts', 'cm_stats', 'cm_sanction_list', 'cm_filter_list', 'cm_invite_create', 'cm_user_by_handle', 'cm_probation_review', 'cm_filter_proposals', 'cm_filter_decide', 'cm_rest_dismiss', 'cm_automod_rule_set', 'cm_automod_overview'], note: 'requireAdmin(api) at aal2: spaces, status, staff (by handle), staff/probation, applications, requests, filters, links, sanctions, stats, invites' },
  { method: ['GET', 'POST', 'DELETE'], path: '/api/admin/community/gifs', who: 'owner_admin', lane: 'D', flag: 'gifs', rpcs: ['cm_gif_unblock', 'cm_gif_term_upsert', 'cm_gif_blocklist', 'cm_gif_block_list'], note: 'blocked GIFs and search words; GET /gifs/[id]/still returns a blocked still, no-store' },
  { method: ['GET'], path: '/api/cron/community-daily-thread', who: 'cron', lane: 'D', flag: 'community', rpcs: ['cm_daily_thread'], note: '20 0 * * * UTC, answers disabled when the flag is off' },
  { method: ['GET'], path: '/api/community/people/[id]/card', who: 'anyone', lane: 'C', flag: 'community', rpcs: ['cm_profile_card'], note: 'R-C-19: the public card of a member; `space` in the query gives the site XP, the join date and the staff flair' },
  { method: ['GET', 'POST'], path: '/api/community/digest/unsubscribe', who: 'anyone', lane: 'D', flag: 'community', rpcs: ['cm_set_prefs'], note: 'one-click unsubscribe of the weekly digest (RFC 8058); account id and an HMAC of it in the query, no session' },
  { method: ['GET'], path: '/api/cron/community-daily', who: 'cron', lane: 'D', flag: 'community', rpcs: ['cm_daily', 'cm_automod_purge'], note: '35 3 * * * UTC' },
  { method: ['GET'], path: '/api/cron/community-digest', who: 'cron', lane: 'D', flag: 'community', rpcs: ['cm_digest_batch', 'cm_digest_mark'], note: '17 8 * * 1 UTC, also needs NET_COMMUNITY_EMAIL' },
  { method: ['POST'], path: '/api/community/gifs/search', who: 'member', lane: 'B', flag: 'gifs', rpcs: ['cm_gif_gate', 'cm_rate_take', 'cm_gif_media_upsert', 'cm_gif_blocklist', 'cm_filter_hit'], body: 'GifSearchBody' },
  { method: ['POST'], path: '/api/community/gifs/trending', who: 'member', lane: 'B', flag: 'gifs', rpcs: ['cm_gif_gate', 'cm_rate_take', 'cm_gif_media_upsert', 'cm_gif_blocklist'], body: 'GifTrendingBody' },
  { method: ['GET'], path: '/api/community/gifs/m/[provider]/[id]/[rendition]', who: 'anyone', lane: 'B', flag: 'gifs', rpcs: [], note: 'the media proxy; reads cm_gif_media with the service role' },
] as const;

// ---------------------------------------------------------------------------------------------
// 6. Realtime payloads (CONTRACT.md section 7). Each is under 4 KB, never carries an email, an age, a band, an IP hash or a held item.

/** `m`: a new visible message (the body of the stored row, redacted). */
export type RtMessage = CmMessageOut;
/** `e`: an edit within the 15-minute window, or a removed GIF. */
export interface RtEdit { id: Id; channel_id: Id; body: string | null; entities: CmEntities | null; gif: GifStored | null; edited_at: Iso }
/** `d`: a message left the room (deleted by its author, or hidden by staff): no text, no author. */
export interface RtRemoved { id: Id; channel_id: Id; status: 'deleted' | 'hidden' }
/** `r`: the reaction counts of one message. */
export interface RtReactions { id: Id; channel_id: Id; counts: Partial<Record<Reaction, number>> }
/** `p`: the pinned messages of the room, newest pin last. */
export interface RtPins { channel_id: Id; pins: Id[] }
/** `s`: the state of the room (slow mode, lock). */
export interface RtRoomState { channel_id: Id; status: ChannelStatus; slow_mode_s: number; slow_temp_s: number | null; slow_temp_until: Iso | null; locked_until: Iso | null }
/** `gif_removed`: a GIF was blocked everywhere; the tile becomes "GIF removed" without a reload. */
export interface RtGifRemoved { p: GifProvider; id: string }
/** `m` again: a hidden or held message came back (the same shape). `n`: a notification arrived (toast and dot). */
export interface RtNotification { type: CmNotificationType }
/** `k`: the fan was muted, banned or lifted in a space (or community-wide: `space_id` null): the client closes the composer or leaves the room. */
export interface RtKick { space_id: Id | null; kind: SanctionKind | 'lift' }

export interface RtEvents {
  m: RtMessage; e: RtEdit; d: RtRemoved; r: RtReactions; p: RtPins; s: RtRoomState; gif_removed: RtGifRemoved; n: RtNotification; k: RtKick;
}
/** Which topic each event travels on. */
export const RT_TOPIC_OF: Readonly<Record<keyof RtEvents, 'channel' | 'user'>> = { m: 'channel', e: 'channel', d: 'channel', r: 'channel', p: 'channel', s: 'channel', gif_removed: 'channel', n: 'user', k: 'user' };

/** The tables of section 2 (`docs/community/CONTRACT.md`), in the order of the SQL files C01 to C05. A test compares it with the document. */
export const CM_TABLES = [
  'cm_staff', 'cm_spaces', 'cm_channels', 'cm_members', 'cm_profiles', 'cm_age', 'cm_mod_actions', 'cm_sanctions', 'cm_member_notes',
  'cm_messages', 'cm_message_edits', 'cm_reactions', 'cm_pins', 'cm_reads', 'cm_events', 'cm_event_reminders',
  'cm_posts', 'cm_post_edits', 'cm_comments', 'cm_hearts', 'cm_polls', 'cm_poll_votes',
  'cm_reports', 'cm_appeals', 'cm_blocks', 'cm_filter_terms', 'cm_filter_hits', 'cm_link_allow', 'cm_gif_media', 'cm_gif_blocks', 'cm_rate_buckets', 'cm_stickers', 'cm_sticker_unlocks',
  'cm_automod_rules', 'cm_automod_settings', 'cm_automod_decisions', 'cm_legacy_screen',
  'cm_space_requests', 'cm_mod_applications', 'cm_invites', 'cm_stats_daily', 'cm_digest_sends', 'cm_filter_proposals', 'cm_rest_dismissals', 'cm_rate_hits', 'cm_notice_hits',
] as const;

// ---------------------------------------------------------------------------------------------
// CM-6: direct messages, message requests and friend requests (CM-DM01 and CM-DM02, docs/community/sql, private files applied by the owner).
// A map of its own, next to CmRpcMap: CmRpcMap mirrors the SQL files of the repository and CONTRACT.md section 4, which do not hold these
// functions. Names, parameters, grants and answers are those of the SQL (the shapes the PGlite tests of sql/dm02.test.ts and sql/dm-cases.test.ts pin).
// None of these answers ever holds an age band: CM-DM02 makes every answer the same whatever the ages of the two people.

export type DmKind = 'text' | 'sticker' | 'card';
export type DmStatus = 'visible' | 'held' | 'hidden' | 'deleted';
export const DM_REACTIONS = ['love', 'haha', 'shook', 'crying', 'fire', 'cheer'] as const;
export type DmReaction = (typeof DM_REACTIONS)[number];
/** The one answer of cm_dm_gate: who may write to whom. */
export type DmGate = 'friend' | 'request' | 'blocked' | 'cannot_message';
export { DM_RT_EVENTS } from './types';
export type { DmRtEvent } from './types';
/** An entry of effects.dm. Ids only, never a text: the browser that gets it reads the thread again. */
export interface CmDmEffect {
  user_id: Uuid; event: DmRtEvent; thread_id?: Id; message_id?: Id; seq?: number; muted?: boolean | null; accepted?: boolean; with?: Uuid; from?: Uuid;
}
/** What a browser receives for one effects.dm entry: the entry without the person it is sent to. */
export type RtDm = Omit<CmDmEffect, 'user_id'>;
/** The card of a direct message (cm_dm_card_ok): a game or a share, never a free text. */
export type CmDmCard =
  | { t: 'duel'; battle: Uuid; quiz?: Uuid; n: number }
  | { t: 'duel_result'; battle: Uuid; a: Uuid; a_score: number; b: Uuid; b_score: number; n: number }
  | { t: 'beat'; game: 'quiz' | 'blindtest'; ref: string; score: number; n: number; time_ms?: number }
  | { t: 'dle'; game: string; date: string; guesses: number; won: boolean; rows?: number[] }
  | { t: 'quiz'; quiz: Uuid }
  | { t: 'post'; post: number };
/** cm_dm_msg_out: a message as its viewer sees it (seq without a gap, a quote only when the viewer may see the quoted message). */
export interface CmDmMessageOut {
  id: Id; thread_id: Id; seq: number; author_id: Uuid | null; mine: boolean; kind: DmKind; status: DmStatus;
  body: string | null; sticker: string | null; card: CmDmCard | null; at: Iso;
  reply_to: { id: Id; author_id: Uuid | null; kind: DmKind; excerpt: string | null; sticker: string | null } | null;
  reactions: Array<{ user_id: Uuid; reaction: DmReaction }>;
}
export interface CmDmSendResult {
  thread_id: Id; message: CmDmMessageOut; created: boolean; held: boolean;
  /** Absent on a replay of the same nonce (created false). */ request?: boolean; new_thread?: boolean; effects: CmEffects;
}
export interface CmDmInboxItem { thread_id: Id; with: CmAuthor | null; pending: boolean; muted: boolean; at: Iso; unread: number; last: CmDmMessageOut | null }
export interface CmDmInbox { threads: CmDmInboxItem[]; next_cursor: Id | null }
export interface CmDmHistory {
  thread_id: Id; with: CmAuthor | null; status: 'open' | 'sent' | 'received'; can_write: boolean; friend: boolean; blocked: boolean; muted: boolean;
  read_seq: number; seen_seq: number | null; messages: CmDmMessageOut[];
}
export interface CmDmState { can: DmGate; friend: boolean; thread_id: Id | null; request: 'received' | 'sent' | 'none' }
export interface CmDmUnread { messages: number; requests: number; friend_requests: number }
export interface CmDmPrefs { message_requests: boolean; friend_requests: boolean; show_seen: boolean }
export interface CmFriendList {
  friends: Array<CmAuthor & { since: Iso }>; received: Array<CmAuthor & { at: Iso }>; sent: Array<CmAuthor & { at: Iso }>;
}
export interface CmDmExport {
  direct_messages: Array<{ thread_id: Id; at: Iso; kind: DmKind; body: string | null; sticker: string | null; card: CmDmCard | null; status: DmStatus }>;
  friend_requests: Array<{ sent: boolean; status: 'pending' | 'accepted' | 'declined'; at: Iso }>;
  preferences: (CmDmPrefs & { updated_at: Iso }) | null;
}
export const DM_REPORT_REASONS = ['insult', 'hate', 'sexual', 'minor_risk', 'private_life', 'sasaeng', 'spam', 'spoiler', 'lyrics', 'self_harm', 'illegal', 'impersonation', 'other'] as const;
export type DmReportReason = (typeof DM_REPORT_REASONS)[number];

export interface CmDmRpcMap {
  cm_dm_send: { args: Svc<{ p_to: Uuid; p_kind: DmKind; p_nonce: Uuid; p_body?: string | null; p_sticker?: string | null; p_card?: CmDmCard | null; p_reply_to?: Id | null; p_hold?: FilterCategory | null; p_flag?: FilterCategory | null; p_site?: SiteId }>; result: CmDmSendResult };
  cm_dm_request_answer: { args: Svc<{ p_thread: Id; p_answer: 'accept' | 'delete' | 'block' }>; result: { ok: true; effects: CmEffects } };
  cm_dm_read: { args: Svc<{ p_thread: Id; p_seq: number }>; result: { ok: true; effects: CmEffects } };
  cm_dm_typing: { args: Svc<{ p_thread: Id }>; result: { effects: CmEffects } };
  cm_dm_react: { args: Svc<{ p_message: Id; p_reaction: DmReaction; p_on: boolean }>; result: { message: CmDmMessageOut; effects: CmEffects } };
  cm_dm_unsend: { args: Svc<{ p_message: Id }>; result: { ok: true; effects: CmEffects } };
  cm_dm_thread_set: { args: Svc<{ p_thread: Id; p_muted?: boolean | null; p_clear?: boolean }>; result: { ok: true } };
  cm_dm_set_prefs: { args: Svc<{ p_message_requests?: boolean | null; p_friend_requests?: boolean | null; p_show_seen?: boolean | null }>; result: CmDmPrefs };
  cm_dm_search: { args: Svc<{ p_q: string }>; result: { members: Array<CmAuthor & { friend: boolean }> } };
  cm_friend_request: { args: Svc<{ p_to: Uuid }>; result: { ok: true; friend: boolean; effects: CmEffects } };
  cm_friend_answer: { args: Svc<{ p_from: Uuid; p_accept: boolean }>; result: { ok: true; friend: boolean; effects: CmEffects } };
  cm_friend_remove: { args: Svc<{ p_other: Uuid }>; result: { ok: true } };
  cm_dm_report: { args: Svc<{ p_message: Id; p_reason: DmReportReason; p_details?: string | null; p_block?: boolean; p_site?: SiteId }>; result: { report_id: Id; reference: string; blocked: boolean; effects: CmEffects } };
  cm_dm_mod_act: { args: Svc<{ p_message: Id; p_action: 'hide' | 'delete' | 'restore' | 'approve'; p_rule?: RuleCode | null; p_reason?: string | null }>; result: { bundle_id: Id; notice_id: Id | null; target_user: Uuid | null; effects: CmEffects } };
  cm_dm_purge: { args: Record<string, never>; result: { messages: number; wiped: number; threads: number; friend_requests: number } };
  cm_dm_export: { args: ArgActor; result: CmDmExport };
  // reads: the viewer is auth.uid()
  cm_dm_inbox: { args: { p_box?: 'main' | 'requests'; p_cursor?: Id | null; p_limit?: number }; result: CmDmInbox };
  cm_dm_history: { args: { p_thread: Id; p_before?: number | null; p_after?: number | null; p_limit?: number }; result: CmDmHistory };
  cm_dm_unread: { args: Record<string, never>; result: CmDmUnread };
  cm_dm_state: { args: { p_other: Uuid }; result: CmDmState };
  cm_friend_list: { args: Record<string, never>; result: CmFriendList };
}
export type DmRpcName = keyof CmDmRpcMap;

/** The grants of CM-DM01 (cm_grant_fn): the writes to the service role, the five reads to authenticated. */
export const CM_DM_RPC_GRANTS = {
  cm_dm_send: 'service', cm_dm_request_answer: 'service', cm_dm_read: 'service', cm_dm_typing: 'service', cm_dm_react: 'service', cm_dm_unsend: 'service',
  cm_dm_thread_set: 'service', cm_dm_set_prefs: 'service', cm_dm_search: 'service', cm_friend_request: 'service', cm_friend_answer: 'service', cm_friend_remove: 'service',
  cm_dm_report: 'service', cm_dm_mod_act: 'service', cm_dm_purge: 'service', cm_dm_export: 'service',
  cm_dm_inbox: 'authenticated', cm_dm_history: 'authenticated', cm_dm_unread: 'authenticated', cm_dm_state: 'authenticated', cm_friend_list: 'authenticated',
} as const satisfies Record<DmRpcName, RpcGrant>;

/** The SQL parameter names, in the order of the SQL signatures. */
export const CM_DM_RPC_PARAMS = {
  cm_dm_send: ['p_actor', 'p_to', 'p_kind', 'p_nonce', 'p_body', 'p_sticker', 'p_card', 'p_reply_to', 'p_hold', 'p_flag', 'p_site'],
  cm_dm_request_answer: ['p_actor', 'p_thread', 'p_answer'],
  cm_dm_read: ['p_actor', 'p_thread', 'p_seq'],
  cm_dm_typing: ['p_actor', 'p_thread'],
  cm_dm_react: ['p_actor', 'p_message', 'p_reaction', 'p_on'],
  cm_dm_unsend: ['p_actor', 'p_message'],
  cm_dm_thread_set: ['p_actor', 'p_thread', 'p_muted', 'p_clear'],
  cm_dm_set_prefs: ['p_actor', 'p_message_requests', 'p_friend_requests', 'p_show_seen'],
  cm_dm_search: ['p_actor', 'p_q'],
  cm_friend_request: ['p_actor', 'p_to'],
  cm_friend_answer: ['p_actor', 'p_from', 'p_accept'],
  cm_friend_remove: ['p_actor', 'p_other'],
  cm_dm_report: ['p_actor', 'p_message', 'p_reason', 'p_details', 'p_block', 'p_site'],
  cm_dm_mod_act: ['p_actor', 'p_message', 'p_action', 'p_rule', 'p_reason'],
  cm_dm_purge: [],
  cm_dm_export: ['p_actor'],
  cm_dm_inbox: ['p_box', 'p_cursor', 'p_limit'],
  cm_dm_history: ['p_thread', 'p_before', 'p_after', 'p_limit'],
  cm_dm_unread: [],
  cm_dm_state: ['p_other'],
  cm_friend_list: [],
} as const satisfies { [N in DmRpcName]: ReadonlyArray<keyof CmDmRpcMap[N]['args'] & string> };

/** Every RPC the typed caller knows: the contract of section 4 and the direct messages. */
export type AnyRpcMap = CmRpcMap & CmDmRpcMap;
export type AnyRpcName = keyof AnyRpcMap;
export type AnyRpcArgs<N extends AnyRpcName> = AnyRpcMap[N]['args'];
export type AnyRpcResult<N extends AnyRpcName> = AnyRpcMap[N]['result'];
export const ANY_RPC_GRANTS: Readonly<Record<AnyRpcName, RpcGrant>> = { ...CM_RPC_GRANTS, ...CM_DM_RPC_GRANTS };
export const ANY_RPC_PARAMS: Readonly<Record<AnyRpcName, readonly string[]>> = { ...CM_RPC_PARAMS, ...CM_DM_RPC_PARAMS };
