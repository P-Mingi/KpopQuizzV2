// COMMUNITY-1 fake store (lane A, CMA): an in-memory implementation of every RPC of docs/community/CONTRACT.md,
// with the same checks, the same order of checks, the same errors and the same effects as the SQL files of S2.
// Lanes B, C and D build every screen and route on it (like lib/live/fake.ts); the shared contract cases
// (contract-cases.ts) run against it now and against the SQL later. Nothing here is imported by a page or a route
// in production: server/rpc.ts picks it only when a test injects it or COMMUNITY_FAKE is set in development.

import {
  ACTIONS, APPEAL_DECIDE_DAYS, APPEAL_WINDOW_DAYS, AUTOHIDE_RULE, BAN_SECONDS, CHANNEL_SLUG_RE, CONTACT_FLAG_HITS,
  CONTACT_FLAG_WINDOW_S, CmError, GIF_MEDIA_HOSTS, FAST_HIDE_REASONS, FILTER_TO_REPORT, FLAIRS, GIF_BUCKET_LIMITS, GIF_ID_RE, JOIN_LINE,
  LIMITS, LOCKDOWN_MAX_SECONDS, MUTE_SECONDS, REACTIONS, REPORT_PRIORITY, REPORT_REASONS, RESERVED_SLUGS, RESTRICTING_ACTIONS,
  MIN_ROLE, ROLE_RANK, RULES_VERSION, RULE_CODES, SIZES, SLA_SECONDS, SLOW_MODE_VALUES, SLOW_TEMP_MAX_SECONDS, SPACE_SLUG_RE,
  STAFF_FLAIRS, SYSTEM_FLAIRS, POST_SLUG_RE, UNDO_WINDOW_SECONDS, UNLOCK, spaceTypeOf, FILTER_ACTIONS, FILTER_CATEGORIES,
} from './types';

import { STICKER_RATE } from './limits';
import { notificationTitle } from './notification-text';
import { STICKERS } from './stickers/catalogue';

const FILTER_LANGS = ['en', 'fr', 'es', 'id', 'pt', 'ko'];
import { ANY_RPC_GRANTS, CM_DM_RPC_GRANTS } from './contract.types';
import { FakeDm } from './fake-dm';

import type { AnyRpcName } from './contract.types';
import type { DmHost } from './fake-dm';

import type {
  AgeBand, AuditTargetType, ChannelKind, CmErrorCode, CmErrorField, FilterCategory, GifBucket,
  ModAction, RankedRole, Reaction, RuleCode, SanctionKind, SiteId, Tier,
} from './types';
import type {
  CmAdminSpace, CmAppealRow, CmAuditRow, CmAuthor, CmBlockRow, CmChannelRow, CmClient, CmCommentOut, CmCommentRow,
  CmEffects, CmEntities, CmEventOut, CmEventRow, CmFilterHitRow, CmFilterTermRow, CmGifBlockRow, CmGifMediaRow, CmHeartRow,
  CmHistory, CmHistoryItem, CmIdentity, CmInviteRow, CmJoinLine, CmLinkAllowRow, CmMemberNoteRow, CmMemberRow, CmMessageOut,
  CmMessageRow, CmMessageView, CmModActionRow, CmModApplicationRow, CmNotice, CmPinRow, CmPollOut,
  CmPollRow, CmPollVoteRow, CmPostCard, CmPostFull, CmPostRow, CmProfileRow, CmQueueItem, CmRateBucketRow,
  CmReactionRow, CmReadRow, CmReportRow, CmRequestRow, CmSanctionRow, CmSpaceRequestRow, CmSpaceRow, CmSpaceView,
  CmStaffRow, CmStaffRowView, CmFilterProposalRow, CmFilterProposalView, CmRestDismissalRow, CmDayKpi, CmStaffMessage, CmUserSpace, CmDigestSendRow, CmEventReminderRow, CmMessageEditRow, CmPostEditRow,
  AutomodDecisionIn, AutomodMode, CmAgeRow, CmStatsDailyRow, CmNotificationRow as NotifRow, GifInput, GifStored, Id, Iso, JsonObject, RpcArgs,
  RpcResult, StaffFlair, Uuid,
} from './contract.types';

/** A person of the world the community sits on (`profiles`, `auth.users`, `editorial_accounts`, quiz plays). */
export interface FakeProfile {
  id: Uuid; handle: string; name: string; avatar: string | null; created_at: Iso; team: boolean; banned: boolean;
  /** Has played at least one quiz (the 7.4 hold rule). */ played: boolean;
  /** Quiz plays of the account (the applicant bar is 20). */ plays: number;
  /** The card: bio, XP (kpop), the XP of the other sites, bias group, the pinned badge and the badges earned, oldest first. */ bio?: string; xp?: number; siteXp?: Partial<Record<SiteId, number>>; bias?: string | null; pinnedBadge?: string | null; badges?: Array<{ id: string; name: string }>;
}
export type FakeUserInit = Partial<Omit<FakeProfile, 'id' | 'handle'>> & { id: Uuid; handle: string };

const MS = 1000;
const DAY = 86400 * MS;
const APPLY_ANSWER_DAYS = 7;
const APPLY_REAPPLY_DAYS = 90;
export const FAKE_START = Date.parse('2026-11-24T12:00:00.000Z');

const norm = (s: string): string => s.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
const lines = (s: string): number => s.split('\n').length;
const clip = (s: string, n: number): string => (s.length > n ? s.slice(0, n) : s);
const monthIndex = (ym: string): number => Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1;
const effectsEmpty = (): CmEffects => ({});
const uniq = <T>(a: readonly T[]): T[] => [...new Set(a)];
const asRanked = (r: string): RankedRole => r as RankedRole;

/** The band of a month of birth at `now` (age in whole months from the first of the birth month). */
export function bandOf(birthYm: string, nowMs: number): AgeBand {
  const now = new Date(nowMs);
  const months = now.getUTCFullYear() * 12 + now.getUTCMonth() - monthIndex(birthYm);
  const years = Math.floor(months / 12);
  if (years < 13) return 'u13';
  if (years < 15) return '13_14';
  if (years < 18) return '15_17';
  return '18p';
}

interface Window { seconds: number; max: number }

export class FakeCommunity {
  // ---- clock
  private ms: number;
  private counters = new Map<string, number>();

  // ---- the world
  readonly profiles = new Map<Uuid, FakeProfile>();
  readonly stamps = new Set<string>();
  /** Plays of a group's quizzes, in lots (the site's plays query of the last 90 days reads these). */
  readonly groupPlays: Array<{ group_id: number; n: number; at: Iso }> = [];
  /** Accounts with a verified two-step factor (`auth.mfa_factors`). */
  readonly twoStep = new Set<Uuid>();
  /** Published series (`series.group_id`), the groups a Lounge post may name. */
  readonly series = new Set<number>();
  /** `badge_definitions` ids and the rows of `user_badges` the community awards (the Founding member badge, D-21). */
  readonly badgeDefs = new Set<string>();
  readonly userBadges: Array<{ user: Uuid; badge: string }> = [];
  /** Quizzes a fan wrote (the applicant bar accepts one published quiz in place of 20 plays). */
  readonly quizzes: Array<{ author: Uuid; group_id: number; published: boolean }> = [];
  readonly arcs = new Map<Id, number>();

  // ---- the tables
  readonly staff: CmStaffRow[] = [];
  readonly spaces: CmSpaceRow[] = [];
  readonly channels: CmChannelRow[] = [];
  readonly members: CmMemberRow[] = [];
  readonly cmProfiles = new Map<Uuid, CmProfileRow>();
  readonly ages = new Map<Uuid, CmAgeRow>();
  readonly actions: CmModActionRow[] = [];
  readonly sanctions: CmSanctionRow[] = [];
  readonly messages: CmMessageRow[] = [];
  readonly messageEdits: CmMessageEditRow[] = [];
  readonly reactions: CmReactionRow[] = [];
  readonly pins: CmPinRow[] = [];
  readonly reads: CmReadRow[] = [];
  readonly events: CmEventRow[] = [];
  readonly reminders: CmEventReminderRow[] = [];
  readonly posts: CmPostRow[] = [];
  readonly postEdits: CmPostEditRow[] = [];
  readonly comments: CmCommentRow[] = [];
  readonly hearts: CmHeartRow[] = [];
  readonly polls: CmPollRow[] = [];
  readonly pollVotes: CmPollVoteRow[] = [];
  readonly reports: CmReportRow[] = [];
  readonly appeals: CmAppealRow[] = [];
  readonly blocks: CmBlockRow[] = [];
  readonly filterTerms: CmFilterTermRow[] = [];
  readonly filterProposals: CmFilterProposalRow[] = [];
  /** `cm_notice_hits`: counts of the public notice form by HMAC key and window. */
  readonly noticeHits = new Map<string, { hits: number; at: Iso }>();
  /** `cm_rate_hits`: the stamps of edits, hearts, joins and leaves (security review F13). */
  readonly rateHits: Array<{ user: Uuid; kind: string; at: Iso }> = [];
  readonly restDismissals: CmRestDismissalRow[] = [];
  /** Plays by user, group and time (the WAP who played a quiz in the same week). */
  readonly playLog: Array<{ user: Uuid; group_id: number; at: Iso }> = [];
  readonly filterHits: CmFilterHitRow[] = [];
  /** AUTOMOD-1: `cm_automod_rules` (the owner's overrides only) and `cm_automod_decisions` (the append-only journal, never any text). */
  readonly automodRules: Array<{ id: string; mode: AutomodMode; note: string | null; updated_by: Uuid; updated_at: Iso }> = [];
  readonly automodDecisions: Array<AutomodDecisionIn & { id: Id; at: Iso }> = [];
  readonly linkAllow: CmLinkAllowRow[] = [];
  readonly requests: CmSpaceRequestRow[] = [];
  readonly applications: CmModApplicationRow[] = [];
  readonly invites: CmInviteRow[] = [];
  readonly stats: CmStatsDailyRow[] = [];
  readonly digestSends: CmDigestSendRow[] = [];
  readonly notes: CmMemberNoteRow[] = [];
  readonly gifMedia: CmGifMediaRow[] = [];
  readonly gifBlocks: CmGifBlockRow[] = [];
  /** `cm_sticker_unlocks` (CM-ST01): the stickers a member earned. The catalogue is the closed list of `stickers/catalogue.ts`. */
  readonly stickerUnlocks: Array<{ user: Uuid; sticker: string; unlocked_at: Iso; seen_at: Iso | null }> = [];
  /** What a sticker rule counts for a member, set by a test: the fake has no plays tables behind the rules it cannot read from its own rows. */
  private readonly stickerCounts = new Map<string, number>();
  readonly rateBuckets: CmRateBucketRow[] = [];
  readonly notifications: NotifRow[] = [];
  /** The groups table the request board reads (`groups`): slug, name, site. */
  readonly groups: Array<{ id: number; slug: string; name: string; site_id: SiteId; color?: string }> = [];
  /** Plays of a group in the last 90 days, by slug (the site's documented plays query, supplied by the world). */
  readonly plays = new Map<string, number>();

  /** CM-6: direct messages, friends and their requests (fake-dm.ts), on the same rows (profiles, blocks, reports). */
  readonly dm: FakeDm;

  constructor(opts: { start?: number } = {}) {
    this.ms = opts.start ?? FAKE_START;
    this.dm = new FakeDm(this as unknown as DmHost);
  }

  // =========================================================================================
  // World helpers (tests and local dev only; not RPCs)

  now(): number { return this.ms; }
  advance(ms: number): void { this.ms += ms; }
  setNow(ms: number): void { this.ms = ms; }
  private iso(ms: number = this.ms): Iso { return new Date(ms).toISOString(); }
  private t(iso: Iso | null | undefined): number { return iso ? Date.parse(iso) : 0; }
  private next(table: string): number { const n = (this.counters.get(table) ?? 0) + 1; this.counters.set(table, n); return n; }

  addUser(init: FakeUserInit): FakeProfile {
    const p: FakeProfile = {
      id: init.id, handle: init.handle, name: init.name ?? init.handle, avatar: init.avatar ?? null,
      created_at: init.created_at ?? this.iso(this.ms - 400 * DAY), team: init.team ?? false, banned: init.banned ?? false,
      played: init.played ?? true, plays: init.plays ?? ((init.played ?? true) ? 30 : 0), xp: init.xp ?? 0,
    };
    this.profiles.set(p.id, p);
    // The kpop stamp exists for every profile (backfill); anime and hub stamps are made by ensure_membership.
    this.stamps.add(`kpop:${p.id}`);
    return p;
  }
  stamp(user: Uuid, site: SiteId): void { this.stamps.add(`${site}:${user}`); }
  /** World helper: the number a sticker rule counts for a member (the SQL reads plays, blind tests, Kpopdle and duels). */
  setStickerCount(user: Uuid, rule: string, n: number): void { this.stickerCounts.set(`${user}:${rule}`, n); }
  playsOf(user: Uuid): number { return this.profiles.get(user)?.plays ?? 0; }
  addGroupPlays(groupId: number, n: number, daysAgo = 0): void { this.groupPlays.push({ group_id: groupId, n, at: this.iso(this.ms - daysAgo * DAY) }); }
  addPlayLog(user: Uuid, groupId: number, daysAgo = 0): void { this.playLog.push({ user, group_id: groupId, at: this.iso(this.ms - daysAgo * DAY) }); }
  addQuiz(author: Uuid, groupId: number, published = true): void { this.quizzes.push({ author, group_id: groupId, published }); }
  defineBadge(id: string): void { this.badgeDefs.add(id); }
  badgesOf(user: Uuid): string[] { return this.userBadges.filter((b) => b.user === user).map((b) => b.badge); }
  setSpaceOpened(spaceId: Id, daysAgo: number): void { this.space(spaceId).opened_at = this.iso(this.ms - daysAgo * DAY); }
  /** D-21 and O-6: joining a space within 30 days of its opening earns the site's Founding member badge, once, never for a Team account, no XP. */
  private awardFounding(user: Uuid, spaceId: Id): void {
    const sp = this.space(spaceId);
    const m = this.memberRow(spaceId, user);
    if (!sp.opened_at || !m || m.status !== 'active' || this.t(m.joined_at) > this.t(sp.opened_at) + 30 * DAY || this.profiles.get(user)?.team) return;
    const badge = ({ kpop: 'founding_member', anime: 'anime_founding_member', hub: 'hub_founding_member' } as const)[sp.site_id];
    if (this.badgeDefs.has(badge) && !this.userBadges.some((b) => b.user === user && b.badge === badge)) this.userBadges.push({ user, badge });
  }
  addSeries(groupId: number): void { this.series.add(groupId); }
  setTwoStep(user: Uuid, on: boolean): void { if (on) this.twoStep.add(user); else this.twoStep.delete(user); }
  addGroup(g: { slug: string; name: string; site_id: SiteId; color?: string }): number {
    const id = this.next('groups');
    this.groups.push({ id, ...g });
    return id;
  }

  /** A client bound to an identity. Grants are enforced like the SQL ones (revoke from public, anon, authenticated). */
  client(identity: CmIdentity): CmClient {
    return { call: (name, args) => Promise.resolve().then(() => this.dispatch(identity, name, args as unknown as Record<string, unknown>) as never) };
  }
  asService(): CmClient { return this.client({ kind: 'service' }); }
  as(user: Uuid): CmClient { return this.client({ kind: 'user', id: user }); }
  anon(): CmClient { return this.client({ kind: 'anon' }); }

  private dispatch(identity: CmIdentity, name: AnyRpcName, args: Record<string, unknown>): unknown {
    this.expire();
    const grant = ANY_RPC_GRANTS[name];
    if (grant === undefined) throw new CmError('not_found');
    if (grant === 'service' && identity.kind !== 'service') throw new CmError('permission_denied');
    if (grant === 'authenticated' && identity.kind !== 'user') throw new CmError('permission_denied');
    const viewer = identity.kind === 'user' ? identity.id : null;
    // CM-6: the direct messages live in fake-dm.ts (the same store, its own file).
    const host = Object.prototype.hasOwnProperty.call(CM_DM_RPC_GRANTS, name) ? this.dm : this;
    const fn = (host as unknown as Record<string, (a: Record<string, unknown>, v: Uuid | null) => unknown>)[`rpc_${name}`];
    if (typeof fn !== 'function') throw new CmError('not_live');
    // Results leave the store as a copy, like a JSON answer, so a caller cannot mutate a row.
    return JSON.parse(JSON.stringify(fn.call(host, args, viewer)) ?? 'null');
  }

  // =========================================================================================
  // Core lookups

  private err(code: CmErrorCode, fields: Partial<Record<CmErrorField, unknown>> = {}): CmError { return new CmError(code, fields); }
  private must<T>(v: T | undefined | null, code: CmErrorCode, fields: Partial<Record<CmErrorField, unknown>> = {}): T {
    if (v === undefined || v === null) throw this.err(code, fields);
    return v;
  }
  private profile(uid: Uuid): FakeProfile { return this.must(this.profiles.get(uid), 'unauthorized'); }
  /** The preamble of every write RPC (11.4): actor exists, not a Team account, not platform banned. */
  private pre(actor: Uuid | null | undefined): FakeProfile {
    const p = this.profile(this.must(actor, 'unauthorized'));
    if (p.team) throw this.err('team_account');
    if (p.banned) throw this.err('platform_banned');
    return p;
  }
  private space(id: Id): CmSpaceRow { return this.must(this.spaces.find((s) => s.id === id), 'space_not_found'); }
  private channel(id: Id): CmChannelRow { return this.must(this.channels.find((c) => c.id === id), 'channel_not_found'); }
  private spaceOfChannel(c: CmChannelRow): CmSpaceRow { return this.space(c.space_id); }
  private globalRole(uid: Uuid): 'owner' | 'global_admin' | null { return this.staff.find((s) => s.user_id === uid)?.role ?? null; }
  private memberRow(spaceId: Id, uid: Uuid): CmMemberRow | undefined { return this.members.find((m) => m.space_id === spaceId && m.user_id === uid); }
  private activeMember(spaceId: Id, uid: Uuid): CmMemberRow | undefined {
    const m = this.memberRow(spaceId, uid);
    return m && m.status === 'active' ? m : undefined;
  }
  /** `cm_role_in`: the staff or member role of a user in a space, null when neither. Global staff hold their role everywhere. */
  private roleIn(spaceId: Id | null, uid: Uuid): RankedRole | null {
    const g = this.globalRole(uid);
    if (g) return g;
    if (spaceId === null) return null;
    const m = this.activeMember(spaceId, uid);
    if (!m) return null;
    if (m.role === 'moderator') return m.probation_until && this.t(m.probation_until) > this.ms ? 'probation' : 'moderator';
    return m.role;
  }
  private rank(r: RankedRole | null): number { return r === null ? -1 : ROLE_RANK[r]; }
  private isStaffIn(spaceId: Id | null, uid: Uuid): boolean { return this.rank(this.roleIn(spaceId, uid)) >= ROLE_RANK.probation; }
  /** Staff of at least one space of a site (the mod room readers), or global staff. */
  private isStaffOfSite(site: SiteId, uid: Uuid): boolean {
    if (this.globalRole(uid)) return true;
    return this.members.some((m) => m.user_id === uid && m.status === 'active' && m.role !== 'member' && this.space(m.space_id).site_id === site);
  }
  /** The tier of a user in a space (6.1 and 6.3). Staff of any rank (probation included) have the staff tier. */
  private tierOf(spaceId: Id, uid: Uuid): Tier {
    if (this.isStaffIn(spaceId, uid)) return 'staff';
    const m = this.activeMember(spaceId, uid);
    const prof = this.cmProfiles.get(uid);
    const onboarded = this.t(prof?.onboarded_at ?? null);
    const fresh = this.ms - onboarded < LIMITS.newMemberHours * 3600 * MS;
    if (fresh || (m?.visible_messages ?? 0) < LIMITS.newMemberVisible) return 'new';
    if (m?.trusted_at && !this.activeSanction(uid, spaceId)) return 'trusted';
    return 'member';
  }
  /** `cm_active_sanction`: the strongest active restriction (community ban, space ban, community mute, space mute, age hold). */
  private activeSanction(uid: Uuid, spaceId: Id | null): CmSanctionRow | undefined {
    const live = this.sanctions.filter((s) => s.user_id === uid && !s.lifted_at && this.t(s.starts_at) <= this.ms && (s.ends_at === null || this.t(s.ends_at) > this.ms)
      && (s.scope === 'community' || (spaceId !== null && s.space_id === spaceId)));
    const order = (s: CmSanctionRow): number => (s.kind === 'age_hold' ? 5 : s.kind === 'ban' ? (s.scope === 'community' ? 4 : 3) : s.scope === 'community' ? 2 : 1);
    return live.sort((a, b) => order(b) - order(a))[0];
  }
  private noticeOf(s: CmSanctionRow): Id { return this.must(this.actions.find((a) => a.id === s.action_id), 'internal').bundle_id; }
  private ruleOf(s: CmSanctionRow): RuleCode | null { return this.actions.find((a) => a.id === s.action_id)?.rule ?? null; }
  /** Access to write in a space: refuses a ban, a mute, an age hold. */
  private assertNotRestricted(uid: Uuid, spaceId: Id | null, allowMute = false): void {
    const s = this.activeSanction(uid, spaceId);
    if (!s) return;
    const until = s.ends_at;
    if (s.kind === 'age_hold') throw this.err('community_banned', { until, notice: this.noticeOf(s) });
    if (s.kind === 'ban') throw this.err(s.scope === 'community' ? 'community_banned' : 'space_banned', { until, notice: this.noticeOf(s) });
    if (!allowMute) throw this.err('muted', { until, rule: this.ruleOf(s), notice: this.noticeOf(s) });
  }
  /** Has `blocker` blocked `other` (a block, not a mute)? */
  private hasBlocked(blocker: Uuid, other: Uuid): boolean { return this.blocks.some((b) => b.user_id === blocker && b.other_id === other && b.kind === 'block'); }
  private hasMutedOrBlocked(blocker: Uuid, other: Uuid): boolean { return this.blocks.some((b) => b.user_id === blocker && b.other_id === other); }

  private handleOf(uid: Uuid | null): string | null { return uid ? this.profiles.get(uid)?.handle ?? null : null; }
  private flairIn(spaceId: Id | null, uid: Uuid): StaffFlair | null {
    const g = this.globalRole(uid);
    if (g === 'owner') return 'Owner';
    if (g === 'global_admin') return 'Admin';
    if (spaceId === null) return null;
    const m = this.activeMember(spaceId, uid);
    if (m?.role === 'space_admin') return 'Admin';
    if (m?.role === 'moderator') return 'Mod';
    return null;
  }
  private author(uid: Uuid | null, spaceId: Id | null): CmAuthor | null {
    if (!uid) return null;
    const p = this.profiles.get(uid);
    if (!p) return null;
    return { id: p.id, handle: p.handle, name: p.name, avatar: p.avatar, flair: this.flairIn(spaceId, uid) };
  }

  // ---- rate windows
  private windowCheck(stamps: number[], windows: readonly Window[]): number {
    let retry = 0;
    for (const w of windows) {
      const inside = stamps.filter((s) => this.ms - s < w.seconds * MS).sort((a, b) => b - a);
      if (inside.length >= w.max) {
        const edge = inside[w.max - 1] ?? this.ms;
        retry = Math.max(retry, Math.max(1, Math.ceil((edge + w.seconds * MS - this.ms) / MS)));
      }
    }
    return retry;
  }
  private rateHit(user: Uuid, kind: string, windows: readonly { seconds: number; max: number }[]): void {
    this.limitOr(this.windowCheck(this.rateHits.filter((h) => h.user === user && h.kind === kind).map((h) => this.t(h.at)), windows));
    this.rateHits.push({ user, kind, at: this.iso() });
  }
  private limitOr(retry: number, code: CmErrorCode = 'rate_limited', extra: Partial<Record<CmErrorField, unknown>> = {}): void {
    if (retry > 0) throw this.err(code, { retry_after: retry, ...extra });
  }

  // ---- notifications (the creator_notifications stand-in)
  private notify(
    to: Uuid | null, type: NotifRow['type'], site: SiteId, groupKey: string, actor: Uuid | null, ref: string, payload: NotifRow['payload'],
    fx: CmEffects, opts: { community?: boolean; spaceId?: Id | null } = {},
  ): void {
    if (!to || to === actor) return;
    const rec = this.profiles.get(to);
    if (!rec || rec.team) return;
    if (opts.community) {
      const prof = this.cmProfiles.get(to);
      if (prof && !prof.bell_mentions) return;
      if (opts.spaceId != null && this.memberRow(opts.spaceId, to)?.notif === 'none') return;
      if (actor && this.hasMutedOrBlocked(to, actor)) return;
    }
    const open = this.notifications.find((n) => n.user_id === to && n.group_key === groupKey && !n.is_read);
    const src = { actor, ref, at: this.iso() };
    if (open && (type === 'cm_reply' || type === 'cm_comment')) { open.sources.push(src); open.title = this.notifTitle(type, open.sources, payload); }
    else this.notifications.push({ id: this.next('notifications'), user_id: to, type, site_id: site, group_key: groupKey, sources: [src], payload, title: this.notifTitle(type, [src], payload), is_read: false, created_at: this.iso() });
    (fx.pings ??= []).push({ user_id: to, type });
  }

  /** The title of a bell row: the words of plan 8.9 (the same function lane C's bell uses), never the type code. */
  private notifTitle(type: NotifRow['type'], sources: NotifRow['sources'], payload: NotifRow['payload']): string {
    const sp = payload.space_id != null ? this.spaces.find((x) => x.id === payload.space_id) : undefined;
    const ch = payload.channel_id != null ? this.channels.find((x) => x.id === payload.channel_id) : undefined;
    const role = payload.role === 'moderator' ? 'a moderator' : payload.role === 'space_admin' ? 'an admin' : undefined;
    return notificationTitle(type, {
      actors: sources.map((s) => this.handleOf(s.actor)).filter((h): h is string => !!h), space: sp ? sp.fandom_name ?? sp.name : undefined, channel: ch?.slug,
      on: payload.comment_id != null ? 'comment' : 'message', spaceStatus: payload.space_status === 'resting' ? 'resting' : 'open', role,
    });
  }

  // ---- audit (cm_mod_actions is append-only: this is the only writer)
  private audit(x: {
    actor: Uuid | null; role: CmModActionRow['actor_role']; site: SiteId; space: Id | null; action: ModAction; targetType: AuditTargetType;
    targetId: string | null; targetUser?: Uuid | null; rule?: RuleCode | null; reason?: string | null; automated?: boolean; durationS?: number | null;
    report?: Id | null; appeal?: Id | null; bundle: Id; detail?: JsonObject;
  }): CmModActionRow {
    const row: CmModActionRow = {
      id: this.next('actions'), at: this.iso(), site_id: x.site, space_id: x.space, actor_id: x.actor, actor_role: x.role, action: x.action,
      target_type: x.targetType, target_id: x.targetId, target_user: x.targetUser ?? null, rule: x.rule ?? null, reason: x.reason ?? null,
      automated: x.automated ?? false, duration_s: x.durationS ?? null, report_id: x.report ?? null, appeal_id: x.appeal ?? null,
      bundle_id: x.bundle, detail: x.detail ?? {}, notice_sent_at: null,
    };
    this.actions.push(row);
    return row;
  }
  private actorRole(spaceId: Id | null, uid: Uuid): CmModActionRow['actor_role'] {
    const r = this.roleIn(spaceId, uid);
    return r === null || r === 'member' ? 'moderator' : r;
  }

  // =========================================================================================
  // Identity, rules, preferences

  rpc_cm_onboard(a: RpcArgs<'cm_onboard'>): RpcResult<'cm_onboard'> {
    this.pre(a.p_actor);
    if (this.ages.has(a.p_actor)) throw this.err('age_locked');
    const ym = a.p_birth_ym;
    if (!/^\d{4}-\d{2}-01$/.test(ym) || Number.isNaN(Date.parse(ym))) throw this.err('age_invalid');
    if (Number(ym.slice(0, 4)) < 1900 || monthIndex(ym) > new Date(this.ms).getUTCFullYear() * 12 + new Date(this.ms).getUTCMonth()) throw this.err('age_invalid');
    if (a.p_rules_version !== RULES_VERSION) throw this.err('rules_stale', { current: RULES_VERSION });
    const band = bandOf(ym, this.ms);
    this.ages.set(a.p_actor, { user_id: a.p_actor, birth_ym: ym, declared_at: this.iso(), source: 'self', corrected_by: null, corrected_at: null });
    this.cmProfiles.set(a.p_actor, {
      user_id: a.p_actor, rules_version: RULES_VERSION, rules_accepted_at: this.iso(), age_band: band, onboarded_at: this.iso(),
      digest_weekly: a.p_digest_weekly ?? false, bell_mentions: a.p_bell_mentions ?? true, gif_autoplay: true, reports_paused_until: null,
      created_at: this.iso(), updated_at: this.iso(),
    });
    return { band, locked: band === 'u13' || band === '13_14', start_deletion: band === 'u13' };
  }

  rpc_cm_accept_rules(a: RpcArgs<'cm_accept_rules'>): RpcResult<'cm_accept_rules'> {
    this.pre(a.p_actor);
    const prof = this.must(this.cmProfiles.get(a.p_actor), 'not_onboarded');
    if (a.p_version !== RULES_VERSION) throw this.err('rules_stale', { current: RULES_VERSION });
    prof.rules_version = RULES_VERSION;
    prof.rules_accepted_at = this.iso();
    prof.updated_at = this.iso();
    return { rules_version: RULES_VERSION };
  }

  rpc_cm_set_prefs(a: RpcArgs<'cm_set_prefs'>): RpcResult<'cm_set_prefs'> {
    this.pre(a.p_actor);
    const prof = this.must(this.cmProfiles.get(a.p_actor), 'not_onboarded');
    if (a.p_space != null) {
      const m = this.must(this.activeMember(a.p_space, a.p_actor), 'not_member');
      if (a.p_space_notif != null) m.notif = a.p_space_notif;
    }
    if (a.p_bell_mentions != null) prof.bell_mentions = a.p_bell_mentions;
    if (a.p_digest_weekly != null) prof.digest_weekly = a.p_digest_weekly;
    if (a.p_gif_autoplay != null) prof.gif_autoplay = a.p_gif_autoplay;
    prof.updated_at = this.iso();
    return { bell_mentions: prof.bell_mentions, digest_weekly: prof.digest_weekly, gif_autoplay: prof.gif_autoplay };
  }

  // =========================================================================================
  // Membership

  private joinCore(actor: Uuid, sp: CmSpaceRow, via: CmMemberRow['joined_via'], fx: CmEffects): { member: CmMemberRow; joined: boolean } {
    const prof = this.must(this.cmProfiles.get(actor), 'not_onboarded');
    if (prof.age_band !== '15_17' && prof.age_band !== '18p') throw this.err('under_age');
    if (prof.rules_version !== RULES_VERSION) throw this.err('rules_stale', { current: RULES_VERSION });
    const s = this.activeSanction(actor, sp.id);
    if (s && (s.kind === 'age_hold' || (s.kind === 'ban' && s.scope === 'community'))) throw this.err('community_banned', { until: s.ends_at, notice: this.noticeOf(s) });
    if (s && s.kind === 'ban') throw this.err('space_banned', { until: s.ends_at, notice: this.noticeOf(s) });
    const global = this.globalRole(actor) !== null;
    if (!global) {
      if (sp.status === 'resting') throw this.err('space_resting');
      if (sp.status !== 'open') throw this.err('space_not_open');
    }
    if (!this.stamps.has(`${sp.site_id}:${actor}`)) throw this.err('no_stamp');
    const existing = this.memberRow(sp.id, actor);
    if (existing?.status === 'active') return { member: existing, joined: false };
    if (via === 'join' && sp.access === 'invite' && !global && existing?.joined_via !== 'invite' && existing?.joined_via !== 'owner') throw this.err('invite_required');
    this.rateHit(actor, 'join', LIMITS.join);
    let m = existing;
    if (m) {
      m.status = 'active'; m.left_at = null; m.joined_at = this.iso(); m.role = 'member'; m.probation_until = null;
      if (via === 'invite') m.joined_via = 'invite';
    } else {
      m = {
        id: this.next('members'), space_id: sp.id, user_id: actor, role: 'member', probation_until: null, status: 'active', trusted_at: null,
        notif: 'mentions', joined_via: via, joined_at: this.iso(), left_at: null, last_seen_at: null, last_staff_action_at: null,
        visible_messages: 0, visible_posts: 0, active_days: 0,
      };
      this.members.push(m);
    }
    sp.member_count += 1;
    this.awardFounding(actor, sp.id);
    // Raid guard (6.3): 10 joins in 10 minutes.
    const recent = this.members.filter((x) => x.space_id === sp.id && x.status === 'active' && this.ms - this.t(x.joined_at) < LIMITS.raid.joinWindow * MS).length;
    if (recent >= LIMITS.raid.joins) {
      for (const c of this.channels.filter((x) => x.space_id === sp.id && (x.kind === 'chat' || x.kind === 'event'))) this.raidSlow(c, fx);
      (fx.alerts ??= []).push({ kind: 'raid', space_id: sp.id, ref: `joins:${sp.id}` });
    }
    return { member: m, joined: true };
  }
  private raidSlow(c: CmChannelRow, fx: CmEffects): void {
    if (c.slow_temp_until && this.t(c.slow_temp_until) > this.ms) return;
    c.slow_temp_s = LIMITS.raid.slowSeconds;
    c.slow_temp_until = this.iso(this.ms + LIMITS.raid.slowFor * MS);
    c.slow_temp_new_only = true;
    (fx.room_state ??= []).push({ channel_id: c.id });
  }

  rpc_cm_join(a: RpcArgs<'cm_join'>): RpcResult<'cm_join'> {
    this.pre(a.p_actor);
    const sp = this.space(a.p_space);
    const fx = effectsEmpty();
    const { member, joined } = this.joinCore(a.p_actor, sp, 'join', fx);
    return { space_id: sp.id, joined, role: member.role, raid_guard: !!fx.alerts?.length, effects: fx };
  }

  rpc_cm_leave(a: RpcArgs<'cm_leave'>): RpcResult<'cm_leave'> {
    this.pre(a.p_actor);
    const sp = this.space(a.p_space);
    const m = this.must(this.activeMember(sp.id, a.p_actor), 'not_member');
    if (m.role === 'space_admin') {
      const others = this.members.filter((x) => x.space_id === sp.id && x.status === 'active' && x.role === 'space_admin' && x.user_id !== a.p_actor).length;
      if (others === 0) throw this.err('last_admin');
    }
    this.rateHit(a.p_actor, 'leave', LIMITS.leave);
    m.status = 'left'; m.left_at = this.iso(); m.role = 'member'; m.probation_until = null;
    sp.member_count = Math.max(0, sp.member_count - 1);
    return { left: true };
  }

  rpc_cm_invite_create(a: RpcArgs<'cm_invite_create'>): RpcResult<'cm_invite_create'> {
    this.pre(a.p_actor);
    const sp = this.space(a.p_space);
    if (this.rank(this.roleIn(sp.id, a.p_actor)) < ROLE_RANK.space_admin) throw this.err('forbidden');
    if (a.p_max_uses < 1 || !/^[0-9a-f]{64}$/.test(a.p_code_hash)) throw this.err('body_invalid');
    if (this.invites.some((i) => i.code_hash === a.p_code_hash)) throw this.err('duplicate');
    const row: CmInviteRow = { id: this.next('invites'), space_id: sp.id, code_hash: a.p_code_hash, max_uses: a.p_max_uses, uses: 0, expires_at: a.p_expires_at ?? null, created_by: a.p_actor, created_at: this.iso() };
    this.invites.push(row);
    return { invite_id: row.id };
  }

  rpc_cm_redeem_invite(a: RpcArgs<'cm_redeem_invite'>): RpcResult<'cm_redeem_invite'> {
    this.pre(a.p_actor);
    const inv = this.must(this.invites.find((i) => i.code_hash === a.p_code_hash), 'invite_invalid');
    if ((inv.expires_at && this.t(inv.expires_at) <= this.ms) || inv.uses >= inv.max_uses) throw this.err('invite_invalid');
    const sp = this.space(inv.space_id);
    const fx = effectsEmpty();
    const { member, joined } = this.joinCore(a.p_actor, sp, 'invite', fx);
    if (joined) inv.uses += 1;
    return { space_id: sp.id, joined, role: member.role, raid_guard: !!fx.alerts?.length, effects: fx };
  }

  // =========================================================================================
  // Reading a room

  /** `cm_can_read_channel`. */
  private canRead(c: CmChannelRow, uid: Uuid | null): boolean {
    if (uid && this.profiles.get(uid)?.banned) return false;
    const sp = this.spaceOfChannel(c);
    if (c.read_role === 'public') return sp.status !== 'closed';
    if (!uid) return false;
    if (c.read_role === 'staff') return this.isStaffOfSite(sp.site_id, uid);
    if (this.globalRole(uid)) return true;
    if (!this.activeMember(sp.id, uid)) return false;
    const s = this.activeSanction(uid, sp.id);
    return !(s && (s.kind === 'ban' || s.kind === 'age_hold'));
  }

  rpc_cm_topic_ok(a: { p_topic: string }, viewer: Uuid | null): boolean {
    if (!viewer || !this.profiles.has(viewer) || this.profiles.get(viewer)?.banned) return false;
    const m = /^cm:c:([0-9]{1,18})$/.exec(a.p_topic);
    if (m) { const c = this.channels.find((x) => x.id === Number(m[1])); return !!c && c.kind !== 'board' && this.canRead(c, viewer); }
    const u = /^cm:u:([0-9a-f-]{36})$/.exec(a.p_topic);
    return !!u && u[1] === viewer;
  }

  private reply(m: CmMessageRow | undefined, viewer: Uuid | null): CmMessageOut['reply'] {
    if (!m) return null;
    const live = m.status === 'visible' || (m.status === 'held' && m.author_id === viewer);
    return { id: m.id, handle: live ? this.handleOf(m.author_id) : null, snippet: live ? clip(m.body ?? '', 80) : '', gif: live && m.gif !== null && !('removed' in m.gif) };
  }

  /** The redacted message: a hidden or deleted row has no text, no author, no GIF. */
  private msgOut(m: CmMessageRow, viewer: Uuid | null): CmMessageOut {
    const gone = m.status === 'hidden' || m.status === 'deleted';
    return {
      id: m.id, channel_id: m.channel_id, seq: m.seq, kind: m.kind, author: gone ? null : this.author(m.author_id, m.space_id),
      body: gone ? null : m.body, entities: gone ? null : m.entities, embed: gone ? null : m.embed, gif: gone ? null : m.gif,
      reply: this.reply(m.reply_to_id ? this.messages.find((x) => x.id === m.reply_to_id) : undefined, viewer), status: m.status,
      reaction_counts: gone ? {} : { ...m.reaction_counts }, edited_at: m.edited_at, at: m.created_at,
    };
  }
  private msgView(m: CmMessageRow, viewer: Uuid): CmMessageView {
    const mine = this.reactions.filter((r) => r.message_id === m.id && r.user_id === viewer).map((r) => r.reaction);
    const own = m.author_id === viewer && m.status === 'hidden';
    return {
      ...this.msgOut(m, viewer), mine_reactions: mine, notice_id: own ? m.moderation?.bundle_id ?? null : null, rule: own ? m.moderation?.rule ?? null : null,
      pinned: this.pins.some((p) => p.message_id === m.id),
    };
  }

  private joinLines(ch: CmChannelRow, viewer: Uuid): CmJoinLine[] {
    const sp = this.spaceOfChannel(ch);
    if (!sp.settings.join_notices) return [];
    const primary = this.channels.filter((c) => c.space_id === sp.id && c.kind === 'chat').sort((x, y) => x.sort - y.sort || x.id - y.id)[0];
    if (!primary || primary.id !== ch.id) return [];
    const byDay = new Map<string, CmMemberRow[]>();
    for (const m of this.members.filter((x) => x.space_id === sp.id && x.status === 'active')) {
      if (this.hasBlocked(m.user_id, viewer)) continue;
      const day = m.joined_at.slice(0, 10);
      byDay.set(day, [...(byDay.get(day) ?? []), m]);
    }
    const out: CmJoinLine[] = [];
    for (const [day, ms] of byDay) {
      if (ms.length < JOIN_LINE.minJoins) continue;
      const sorted = [...ms].sort((x, y) => this.t(x.joined_at) - this.t(y.joined_at) || x.id - y.id);
      const at = sorted[sorted.length - 1]!.joined_at;
      const before = this.messages.filter((m) => m.channel_id === ch.id && this.t(m.created_at) <= this.t(at));
      out.push({
        kind: 'join_line', id: `join:${ch.id}:${day}`, day, at, after_seq: before.reduce((mx, m) => Math.max(mx, m.seq), 0),
        handles: sorted.slice(0, JOIN_LINE.maxHandles).map((m) => this.handleOf(m.user_id) ?? ''), more: Math.max(0, sorted.length - JOIN_LINE.maxHandles), count: sorted.length,
      });
    }
    return out.sort((x, y) => x.after_seq - y.after_seq || x.day.localeCompare(y.day));
  }

  private historyCore(ch: CmChannelRow, viewer: Uuid, pick: (rows: CmMessageRow[]) => { rows: CmMessageRow[]; before: boolean; after: boolean }): CmHistory {
    const all = this.messages.filter((m) => m.channel_id === ch.id && (m.status !== 'held' || m.author_id === viewer)).sort((x, y) => x.seq - y.seq);
    const { rows, before, after } = pick(all);
    const lo = before ? (rows[0]?.seq ?? 0) : 0;
    const hi = after ? (rows[rows.length - 1]?.seq ?? Infinity) : Infinity;
    const lines = this.joinLines(ch, viewer).filter((l) => l.after_seq >= lo && l.after_seq < hi);
    const items: CmHistoryItem[] = [];
    const pending = [...lines];
    const flush = (upto: number): void => { while (pending.length && pending[0]!.after_seq <= upto) items.push(pending.shift()!); };
    flush(rows.length ? (rows[0]!.seq - 1) : -1);
    for (const m of rows) { items.push(this.msgView(m, viewer)); flush(m.seq); }
    while (pending.length) items.push(pending.shift()!);
    return {
      items, has_more_before: before, has_more_after: after, last_seq: ch.last_seq,
      pins: this.pins.filter((p) => p.channel_id === ch.id).map((p) => p.message_id),
      channel: { id: ch.id, status: ch.status, slow_mode_s: ch.slow_mode_s, slow_temp_s: this.slowTempActive(ch) ? ch.slow_temp_s : null, slow_temp_until: this.slowTempActive(ch) ? ch.slow_temp_until : null, last_seq: ch.last_seq, last_message_at: ch.last_message_at },
    };
  }
  private slowTempActive(c: CmChannelRow): boolean { return !!c.slow_temp_s && !!c.slow_temp_until && this.t(c.slow_temp_until) > this.ms; }

  rpc_cm_history(a: RpcArgs<'cm_history'>, viewer: Uuid | null): RpcResult<'cm_history'> {
    const v = this.must(viewer, 'unauthorized');
    const ch = this.channel(a.p_channel);
    if (ch.kind === 'board' || !this.canRead(ch, v)) throw this.err('not_member');
    const limit = Math.min(Math.max(a.p_limit ?? SIZES.historyPage, 1), SIZES.historyMax);
    return this.historyCore(ch, v, (all) => {
      if (a.p_after_seq != null) {
        const rest = all.filter((m) => m.seq > a.p_after_seq!);
        return { rows: rest.slice(0, limit), before: all.some((m) => m.seq <= a.p_after_seq!), after: rest.length > limit };
      }
      const pool = a.p_before_seq != null ? all.filter((m) => m.seq < a.p_before_seq!) : all;
      return { rows: pool.slice(Math.max(0, pool.length - limit)), before: pool.length > limit, after: a.p_before_seq != null ? all.some((m) => m.seq >= a.p_before_seq!) : false };
    });
  }

  rpc_cm_around(a: RpcArgs<'cm_around'>, viewer: Uuid | null): RpcResult<'cm_around'> {
    const v = this.must(viewer, 'unauthorized');
    const ch = this.channel(a.p_channel);
    if (ch.kind === 'board' || !this.canRead(ch, v)) throw this.err('not_member');
    const radius = Math.min(Math.max(a.p_radius ?? 25, 1), SIZES.aroundRadiusMax);
    return this.historyCore(ch, v, (all) => {
      const rows = all.filter((m) => Math.abs(m.seq - a.p_seq) <= radius);
      const first = rows[0]?.seq ?? a.p_seq;
      const last = rows[rows.length - 1]?.seq ?? a.p_seq;
      return { rows, before: all.some((m) => m.seq < first), after: all.some((m) => m.seq > last) };
    });
  }

  rpc_cm_mark_read(a: RpcArgs<'cm_mark_read'>, viewer: Uuid | null): RpcResult<'cm_mark_read'> {
    const v = this.must(viewer, 'unauthorized');
    const ch = this.channel(a.p_channel);
    if (!this.canRead(ch, v) || ch.kind === 'board') throw this.err('not_member');
    let r = this.reads.find((x) => x.user_id === v && x.channel_id === ch.id);
    if (!r) { r = { id: this.next('reads'), user_id: v, channel_id: ch.id, last_read_seq: 0, updated_at: this.iso() }; this.reads.push(r); }
    r.last_read_seq = Math.max(r.last_read_seq, Math.min(a.p_seq, ch.last_seq));
    r.updated_at = this.iso();
    return { last_read_seq: r.last_read_seq };
  }

  rpc_cm_message_ctx(a: RpcArgs<'cm_message_ctx'>): RpcResult<'cm_message_ctx'> {
    const m = this.must(this.messages.find((x) => x.id === a.p_message), 'not_found');
    return { channel_id: m.channel_id, space_id: m.space_id };
  }

  rpc_cm_message_out(a: RpcArgs<'cm_message_out'>): RpcResult<'cm_message_out'> {
    const m = this.messages.find((x) => x.id === a.p_message && x.status === 'visible');
    return m ? this.msgOut(m, null) : null;
  }

  rpc_cm_room_state(a: RpcArgs<'cm_room_state'>): RpcResult<'cm_room_state'> {
    const c = this.channel(a.p_channel);
    const slow = this.slowTempActive(c);
    return {
      channel_id: c.id, status: c.status, slow_mode_s: c.slow_mode_s, slow_temp_s: slow ? c.slow_temp_s : null, slow_temp_until: slow ? c.slow_temp_until : null,
      locked_until: c.status === 'locked' ? c.locked_until : null,
    };
  }

  rpc_cm_member_search(a: RpcArgs<'cm_member_search'>, viewer: Uuid | null): RpcResult<'cm_member_search'> {
    const v = this.must(viewer, 'unauthorized');
    const sp = this.space(a.p_space);
    if (!this.activeMember(sp.id, v) && !this.globalRole(v)) throw this.err('not_member');
    const q = a.p_prefix.toLowerCase().replace(/^@/, '');
    const found = this.members
      .filter((m) => m.space_id === sp.id && m.status === 'active' && m.user_id !== v && !this.hasBlocked(m.user_id, v))
      .map((m) => this.profiles.get(m.user_id)).filter((p): p is FakeProfile => !!p && !p.team && p.handle.toLowerCase().startsWith(q))
      .sort((x, y) => x.handle.localeCompare(y.handle)).slice(0, SIZES.memberSearchRows);
    return { members: found.map((p) => this.author(p.id, sp.id)!) };
  }

  rpc_cm_reactors(a: RpcArgs<'cm_reactors'>, viewer: Uuid | null): RpcResult<'cm_reactors'> {
    const v = this.must(viewer, 'unauthorized');
    const m = this.must(this.messages.find((x) => x.id === a.p_message), 'not_found');
    const ch = this.channel(m.channel_id);
    if (!this.canRead(ch, v) || m.status !== 'visible') throw this.err('not_member');
    const rows = this.reactions.filter((r) => r.message_id === m.id && r.reaction === a.p_reaction && !this.hasBlocked(r.user_id, v));
    return { users: rows.slice(0, SIZES.reactorRows).map((r) => this.author(r.user_id, m.space_id)!).filter(Boolean), total: rows.length };
  }

  // =========================================================================================
  // GIF helpers (17.5)

  /** The checks every write that carries a GIF shares. Returns the stored object (w and h come from the media row, never the client). */
  private gifCheck(input: GifInput, tier: Tier, chKind: ChannelKind | null): GifStored {
    if (Object.keys(input).some((k) => !['p', 'id', 'alt', 'spoiler'].includes(k))) throw this.err('gif_invalid');
    if (chKind === 'mod') throw this.err('gif_not_here');
    if (tier === 'new') throw this.err('gif_locked', { reason: 'new_member' });
    if (!GIF_ID_RE.test(input.id) || (input.p !== 'klipy' && input.p !== 'fixture')) throw this.err('gif_invalid');
    const media = this.must(this.gifMedia.find((g) => g.provider === input.p && g.gif_id === input.id), 'gif_invalid');
    if (media.gone_at || this.ms - this.t(media.resolved_at) > 24 * 3600 * MS) throw this.err('gif_invalid');
    if (media.blocked) throw this.err('gif_blocked');
    if (input.alt !== undefined && input.alt.length > SIZES.alt) throw this.err('body_invalid');
    const out: GifStored = { p: input.p, id: input.id, w: media.w, h: media.h };
    if (input.alt) (out as { alt?: string }).alt = input.alt;
    if (input.spoiler) (out as { spoiler?: boolean }).spoiler = true;
    return out;
  }
  private gifStamps(uid: Uuid): number[] {
    return [...this.messages.filter((m) => m.author_id === uid && m.gif && !('removed' in m.gif)).map((m) => this.t(m.created_at)),
      ...this.comments.filter((m) => m.author_id === uid && m.gif && !('removed' in m.gif)).map((m) => this.t(m.created_at))];
  }
  private gifDuplicate(uid: Uuid, g: GifStored): boolean {
    const same = (x: GifStored | null): boolean => !!x && x.p === g.p && x.id === g.id;
    return [...this.messages.filter((m) => m.author_id === uid && same(m.gif)).map((m) => this.t(m.created_at)),
      ...this.comments.filter((m) => m.author_id === uid && same(m.gif)).map((m) => this.t(m.created_at))].some((s) => this.ms - s < LIMITS.duplicateWindow * MS);
  }
  private gifUsed(g: GifStored): void {
    const media = this.gifMedia.find((x) => x.provider === g.p && x.gif_id === g.id);
    if (media) { media.sent_count += 1; media.last_sent_at = this.iso(); }
  }

  /** A filter hold or flag becomes a queue row (source `filter`, no reporter). */
  private filterReport(
    site: SiteId, spaceId: Id | null, targetType: CmReportRow['target_type'], targetId: string, authorId: Uuid | null, cat: FilterCategory,
    snapshot: JsonObject, fx: CmEffects,
  ): void {
    const map = FILTER_TO_REPORT[cat];
    if (!map) return;
    this.reports.push({
      id: this.next('reports'), site_id: site, space_id: spaceId, target_type: targetType, target_id: targetId, target_author: authorId, snapshot,
      reporter_id: null, notifier: null, reason: map.reason, details: null, priority: map.priority, status: 'open', is_notice: false, source: 'filter',
      filter_category: cat, ip_hash: null, assigned_to: null, resolved_by: null, resolved_at: null, action_id: null, legal_hold: false, created_at: this.iso(),
    });
    if (map.priority === 0) (fx.alerts ??= []).push({ kind: 'p0', space_id: spaceId, ref: `${targetType}:${targetId}` });
  }

  private recount(m: CmMessageRow): void {
    const counts: Partial<Record<Reaction, number>> = {};
    for (const r of this.reactions.filter((x) => x.message_id === m.id)) counts[r.reaction] = (counts[r.reaction] ?? 0) + 1;
    m.reaction_counts = counts;
  }
  private touchMember(m: CmMemberRow | undefined, kind: 'message' | 'post'): void {
    if (!m) return;
    if (kind === 'post') m.visible_posts += 1; else m.visible_messages += 1;
    const day = this.iso().slice(0, 10);
    if (!m.last_seen_at || m.last_seen_at.slice(0, 10) !== day) m.active_days += 1;
    m.last_seen_at = this.iso();
  }
  private mentionIds(sp: CmSpaceRow, e: CmEntities | null | undefined, actor: Uuid, tier: Tier): Uuid[] {
    const ids = uniq((e?.mentions ?? []).map((x) => x.user_id));
    if ((e?.mentions ?? []).length > LIMITS.mentions[tier]) throw this.err('mention_limit', { limit: LIMITS.mentions[tier] });
    return ids.filter((id) => id !== actor && !!this.activeMember(sp.id, id) && !this.profiles.get(id)?.team);
  }
  private validText(body: string | null | undefined, max: number, lineMax: number | null): string {
    const b = body ?? '';
    if (b.length > max) throw this.err('too_long', { limit: max });
    if (lineMax !== null && lines(b) > lineMax) throw this.err('too_long', { limit: lineMax });
    return b;
  }

  // =========================================================================================
  // Chat

  rpc_cm_send(a: RpcArgs<'cm_send'>): RpcResult<'cm_send'> {
    this.pre(a.p_actor);
    const ch = this.channel(a.p_channel);
    const sp = this.spaceOfChannel(ch);
    const fx = effectsEmpty();
    // A retry with the same nonce returns the stored row, before any limit can refuse it.
    const same = this.messages.find((m) => m.author_id === a.p_actor && m.client_nonce === a.p_nonce);
    if (same) return { message: this.msgOut(same, a.p_actor), created: false, held: same.status === 'held', effects: fx };
    this.assertNotRestricted(a.p_actor, sp.id);
    const role = this.roleIn(sp.id, a.p_actor);
    if (ch.kind === 'mod') {
      if (!this.isStaffOfSite(sp.site_id, a.p_actor)) throw this.err('not_member');
    } else if (role === null) throw this.err('not_member');
    if (ch.kind === 'board') throw this.err('channel_not_chat');
    if (sp.status === 'resting') throw this.err('space_resting');
    if (ch.kind !== 'mod' && sp.status !== 'open') throw this.err('space_not_open');
    if (sp.status === 'closed') throw this.err('space_not_open');
    const tier = this.tierOf(sp.id, a.p_actor);
    const staff = tier === 'staff';
    if (ch.status === 'archived') throw this.err('channel_closed', { reason: 'archived' });
    if (ch.status === 'locked' && !staff) throw this.err('channel_closed', { reason: 'locked' });
    if (ch.kind === 'event') {
      if (ch.starts_at && this.t(ch.starts_at) > this.ms) throw this.err('channel_closed', { reason: 'not_open' });
      if (ch.ends_at && this.t(ch.ends_at) <= this.ms) throw this.err('channel_closed', { reason: 'ended' });
    }
    if (ch.min_write_role === 'trusted' && tier !== 'trusted' && !staff) throw this.err('role_required');
    if (ch.min_write_role === 'moderator' && !staff) throw this.err('role_required');
    const prof = this.profile(a.p_actor);
    if (!staff && this.ms - this.t(prof.created_at) < LIMITS.accountAgeChat * MS) {
      throw this.err('account_too_new', { retry_after: Math.ceil((this.t(prof.created_at) + LIMITS.accountAgeChat * MS - this.ms) / MS) });
    }
    if (a.p_kind === 'system') throw this.err('forbidden', { reason: 'system_kind' });
    if (a.p_kind !== 'text' && a.p_gif) throw this.err('gif_invalid');
    if (a.p_kind === 'quiz_card' && (a.p_embed?.kind !== 'quiz' || !(a.p_embed.site === sp.site_id || sp.site_id === 'hub'))) throw this.err('body_invalid');
    if (a.p_kind === 'result_card' && (a.p_embed?.kind !== 'result' || !(a.p_embed.site === sp.site_id || sp.site_id === 'hub'))) throw this.err('body_invalid');
    const body = this.validText(a.p_body, SIZES.chatBody, SIZES.chatLines);
    if (a.p_kind === 'text' && !body.trim() && !a.p_gif) throw this.err('body_invalid');
    if (a.p_kind === 'sticker') this.stickerCheck(a, ch, tier, body);
    const mentions = this.mentionIds(sp, a.p_entities, a.p_actor, tier);
    let reply: CmMessageRow | undefined;
    if (a.p_reply_to != null) {
      reply = this.messages.find((m) => m.id === a.p_reply_to);
      if (!reply || reply.channel_id !== ch.id || reply.status !== 'visible') throw this.err('reply_invalid');
      if (reply.author_id && this.hasBlocked(reply.author_id, a.p_actor)) throw this.err('blocked');
    }
    let gif: GifStored | null = null;
    if (a.p_gif) {
      gif = this.gifCheck(a.p_gif, tier, ch.kind);
      if (this.gifDuplicate(a.p_actor, gif)) throw this.err('duplicate');
    }
    const mine = this.messages.filter((m) => m.author_id === a.p_actor);
    if (body.trim() && mine.some((m) => m.body !== null && norm(m.body) === norm(body) && this.ms - this.t(m.created_at) < LIMITS.duplicateWindow * MS)) throw this.err('duplicate');
    if (!staff) {
      const slow = Math.max(ch.slow_mode_s, this.slowTempActive(ch) && (!ch.slow_temp_new_only || tier === 'new') ? ch.slow_temp_s ?? 0 : 0);
      const last = mine.filter((m) => m.channel_id === ch.id).sort((x, y) => this.t(y.created_at) - this.t(x.created_at))[0];
      if (slow > 0 && last && this.ms - this.t(last.created_at) < slow * MS) throw this.err('slow_mode', { retry_after: Math.ceil((this.t(last.created_at) + slow * MS - this.ms) / MS) });
    }
    this.limitOr(this.windowCheck(mine.map((m) => this.t(m.created_at)), LIMITS.chat[tier]));
    if (gif) this.limitOr(this.windowCheck(this.gifStamps(a.p_actor), LIMITS.gif[tier]), 'gif_rate');
    // ---- effect
    ch.last_seq += 1;
    const held = !!a.p_hold;
    const row: CmMessageRow = {
      id: this.next('messages'), channel_id: ch.id, space_id: sp.id, site_id: sp.site_id, seq: ch.last_seq, author_id: a.p_actor, kind: a.p_kind,
      body: body.trim() || a.p_kind !== 'text' ? body : null, entities: a.p_entities ?? null, embed: a.p_embed ?? null, gif, reply_to_id: reply?.id ?? null,
      client_nonce: a.p_nonce, status: held ? 'held' : 'visible', moderation: null, reaction_counts: {}, edited_at: null, created_at: this.iso(),
      legal_hold: false, wipe_at: null,
    };
    this.messages.push(row);
    if (gif) this.gifUsed(gif);
    const snapshot: JsonObject = { kind: 'message', body: row.body, gif: (row.gif as unknown as JsonObject) ?? null, channel_id: ch.id, at: row.created_at };
    if (a.p_hold) this.filterReport(sp.site_id, sp.id, 'message', String(row.id), a.p_actor, a.p_hold, snapshot, fx);
    if (!held) {
      ch.last_message_at = row.created_at;
      sp.last_activity_at = row.created_at;
      this.touchMember(this.memberRow(sp.id, a.p_actor), 'message');
      if (a.p_flag) this.filterReport(sp.site_id, sp.id, 'message', String(row.id), a.p_actor, a.p_flag, snapshot, fx);
      const payload = { space_id: sp.id, channel_id: ch.id, message_id: row.id };
      if (reply?.author_id) this.notify(reply.author_id, 'cm_reply', sp.site_id, `reply:message:${reply.id}`, a.p_actor, `message:${row.id}`, payload, fx, { community: true, spaceId: sp.id });
      for (const u of mentions) if (u !== reply?.author_id) this.notify(u, 'cm_mention', sp.site_id, `mention:message:${row.id}`, a.p_actor, `message:${row.id}`, payload, fx, { community: true, spaceId: sp.id });
      const burst = this.messages.filter((m) => m.channel_id === ch.id && this.ms - this.t(m.created_at) <= LIMITS.raid.messageWindow * MS).length;
      if (burst >= LIMITS.raid.messages) {
        this.raidSlow(ch, fx);
        (fx.alerts ??= []).push({ kind: 'raid', space_id: sp.id, ref: `messages:${ch.id}` });
      }
    }
    return { message: this.msgOut(row, a.p_actor), created: true, held, effects: fx };
  }

  /** `cm_sticker_check`: what a sticker send needs on top of the checks of a message (CM-ST02). */
  private stickerCheck(a: RpcArgs<'cm_send'>, ch: CmChannelRow, tier: Tier, body: string): void {
    if ((ch.min_write_role as string) === 'owner' || (ch.min_write_role as string) === 'cards') throw this.err('role_required');
    const e = a.p_embed;
    const id = e && e.kind === 'sticker' ? e.id : null;
    if (!e || typeof id !== 'string' || Object.keys(e).length !== 2 || body.trim() !== '' || (a.p_entities?.mentions.length ?? 0) > 0) throw this.err('body_invalid');
    if (!this.stickerUsable(a.p_actor, id)) throw this.err('forbidden', { reason: 'sticker_locked' });
    const last = this.messages.filter((m) => m.channel_id === ch.id && m.author_id === a.p_actor).sort((x, y) => y.seq - x.seq).slice(0, 2);
    if (last.length === 2 && last.every((m) => m.kind === 'sticker' && m.embed?.kind === 'sticker' && m.embed.id === id)) throw this.err('duplicate');
    const stamps = this.messages.filter((m) => m.author_id === a.p_actor && m.kind === 'sticker' && this.ms - this.t(m.created_at) < 3600 * MS).map((m) => this.t(m.created_at));
    this.limitOr(this.windowCheck(stamps, STICKER_RATE[tier]));
  }
  /** `cm_sticker_usable`: in the closed list, and free or earned. */
  private stickerUsable(uid: Uuid, id: string): boolean {
    const s = STICKERS.find((x) => x.id === id);
    return !!s && (s.rule === null || this.stickerUnlocks.some((u) => u.user === uid && u.sticker === id));
  }
  /** `cm_sticker_value`: reads what the fake has (plays, the play log), else the number a test set. */
  private stickerValue(uid: Uuid, rule: string): number {
    const set = this.stickerCounts.get(`${uid}:${rule}`);
    if (set !== undefined) return set;
    if (rule === 'distinct_quizzes_finished') return this.profiles.get(uid)?.plays ?? 0;
    if (rule === 'distinct_groups_played') return new Set(this.playLog.filter((p) => p.user === uid).map((p) => p.group_id)).size;
    return 0;
  }

  rpc_cm_sticker_list(_a: Record<string, never>, viewer: Uuid | null): RpcResult<'cm_sticker_list'> {
    return {
      stickers: STICKERS.map((s) => {
        const u = viewer ? this.stickerUnlocks.find((x) => x.user === viewer && x.sticker === s.id) : undefined;
        return { id: s.id, name: s.name, alt: s.alt, free: s.rule === null, unlocked: s.rule === null || !!u, unlocked_at: u?.unlocked_at ?? null, is_new: !!u && u.seen_at === null, label: s.label, threshold: s.threshold };
      }),
    };
  }

  rpc_cm_sticker_sync(a: RpcArgs<'cm_sticker_sync'>): RpcResult<'cm_sticker_sync'> {
    this.pre(a.p_actor);
    const unlocked: string[] = [];
    const progress: Record<string, { have: number; need: number }> = {};
    for (const s of STICKERS) {
      if (s.rule === null || this.stickerUnlocks.some((u) => u.user === a.p_actor && u.sticker === s.id)) continue;
      const v = this.stickerValue(a.p_actor, s.rule);
      if (v >= s.threshold) { this.stickerUnlocks.push({ user: a.p_actor, sticker: s.id, unlocked_at: this.iso(), seen_at: null }); unlocked.push(s.id); }
      else progress[s.id] = { have: v, need: s.threshold };
    }
    return { unlocked, progress };
  }

  rpc_cm_sticker_seen(a: RpcArgs<'cm_sticker_seen'>): RpcResult<'cm_sticker_seen'> {
    this.pre(a.p_actor);
    const u = this.stickerUnlocks.find((x) => x.user === a.p_actor && x.sticker === a.p_sticker && x.seen_at === null);
    if (u) u.seen_at = this.iso();
    return { ok: true };
  }

  rpc_cm_edit_message(a: RpcArgs<'cm_edit_message'>): RpcResult<'cm_edit_message'> {
    this.pre(a.p_actor);
    const m = this.must(this.messages.find((x) => x.id === a.p_message), 'not_found');
    if (m.author_id !== a.p_actor) throw this.err('not_author');
    if (m.status === 'deleted') throw this.err('not_found');
    if (m.status === 'hidden') throw this.err('forbidden', { reason: 'hidden' });
    if (m.kind === 'sticker') throw this.err('forbidden', { reason: 'sticker' });
    this.assertNotRestricted(a.p_actor, m.space_id);
    if (this.ms - this.t(m.created_at) > LIMITS.editWindowChat * MS) throw this.err('edit_window');
    const body = this.validText(a.p_body, SIZES.chatBody, SIZES.chatLines);
    const keepGif = !a.p_remove_gif && m.gif !== null && !('removed' in m.gif);
    if (!body.trim() && !keepGif && m.kind === 'text') throw this.err('body_invalid');
    this.rateHit(a.p_actor, 'edit_message', LIMITS.editMessage[this.tierOf(m.space_id, a.p_actor)]);
    this.messageEdits.push({ id: this.next('messageEdits'), message_id: m.id, old_body: m.body, edited_at: this.iso() });
    m.body = body;
    if (a.p_entities !== undefined) m.entities = a.p_entities;
    if (a.p_remove_gif) m.gif = null;
    m.edited_at = this.iso();
    return { message: this.msgOut(m, a.p_actor), effects: effectsEmpty() };
  }

  rpc_cm_delete_message(a: RpcArgs<'cm_delete_message'>): RpcResult<'cm_delete_message'> {
    this.pre(a.p_actor);
    const m = this.must(this.messages.find((x) => x.id === a.p_message), 'not_found');
    if (m.author_id !== a.p_actor) throw this.err('not_author');
    if (m.status === 'deleted') throw this.err('not_found');
    m.status = 'deleted'; m.body = null; m.gif = null; m.entities = null; m.embed = null;
    for (let i = this.messageEdits.length - 1; i >= 0; i--) if (this.messageEdits[i]!.message_id === m.id) this.messageEdits.splice(i, 1);
    for (let i = this.pins.length - 1; i >= 0; i--) if (this.pins[i]!.message_id === m.id) this.pins.splice(i, 1);
    return { id: m.id, channel_id: m.channel_id, effects: { removed: [{ channel_id: m.channel_id, id: m.id, status: 'deleted' }] } };
  }

  rpc_cm_react(a: RpcArgs<'cm_react'>): RpcResult<'cm_react'> {
    this.pre(a.p_actor);
    if (!REACTIONS.includes(a.p_reaction)) throw this.err('body_invalid');
    const m = this.must(this.messages.find((x) => x.id === a.p_message), 'not_found');
    const ch = this.channel(m.channel_id);
    const sp = this.spaceOfChannel(ch);
    this.assertNotRestricted(a.p_actor, sp.id);
    if (this.roleIn(sp.id, a.p_actor) === null) throw this.err('not_member');
    if (ch.kind === 'mod' || !this.canRead(ch, a.p_actor)) throw this.err('not_member');
    if (sp.status === 'resting') throw this.err('space_resting');
    if (ch.status === 'archived') throw this.err('channel_closed', { reason: 'archived' });
    if (m.status !== 'visible') throw this.err('not_found');
    if (m.author_id && this.hasBlocked(m.author_id, a.p_actor)) throw this.err('blocked');
    const tier = this.tierOf(sp.id, a.p_actor);
    const idx = this.reactions.findIndex((r) => r.message_id === m.id && r.user_id === a.p_actor && r.reaction === a.p_reaction);
    if (a.p_on && idx < 0) {
      const recent = this.reactions.filter((r) => r.user_id === a.p_actor && this.ms - this.t(r.created_at) < 60 * MS).map((r) => this.t(r.created_at));
      const cap = LIMITS.reactionsPerMinute[tier];
      if (cap !== null) this.limitOr(this.windowCheck(recent, [{ seconds: 60, max: cap }]));
      this.reactions.push({ id: this.next('reactions'), message_id: m.id, user_id: a.p_actor, reaction: a.p_reaction, created_at: this.iso() });
    } else if (!a.p_on && idx >= 0) this.reactions.splice(idx, 1);
    this.recount(m);
    return { message_id: m.id, channel_id: m.channel_id, counts: { ...m.reaction_counts }, mine: this.reactions.filter((r) => r.message_id === m.id && r.user_id === a.p_actor).map((r) => r.reaction) };
  }

  rpc_cm_pin(a: RpcArgs<'cm_pin'>): RpcResult<'cm_pin'> {
    this.pre(a.p_actor);
    const m = this.must(this.messages.find((x) => x.id === a.p_message), 'not_found');
    const ch = this.channel(m.channel_id);
    const sp = this.spaceOfChannel(ch);
    if (this.rank(this.roleIn(sp.id, a.p_actor)) < ROLE_RANK[asRanked(this.minRole('pin'))]) throw this.err('forbidden');
    if (m.status !== 'visible') throw this.err('not_found');
    const have = this.pins.find((p) => p.message_id === m.id);
    if (a.p_on && !have) {
      if (this.pins.filter((p) => p.channel_id === ch.id).length >= SIZES.pins) throw this.err('limit_reached', { limit: SIZES.pins });
      this.pins.push({ id: this.next('pins'), channel_id: ch.id, message_id: m.id, pinned_by: a.p_actor, pinned_at: this.iso() });
    }
    if (!a.p_on && have) this.pins.splice(this.pins.indexOf(have), 1);
    this.audit({ actor: a.p_actor, role: this.actorRole(sp.id, a.p_actor), site: sp.site_id, space: sp.id, action: a.p_on ? 'pin' : 'unpin', targetType: 'message', targetId: String(m.id), bundle: this.next('bundles') });
    return { channel_id: ch.id, pins: this.pins.filter((p) => p.channel_id === ch.id).map((p) => p.message_id), effects: effectsEmpty() };
  }
  private minRole(key: string): string {
    return (MIN_ROLE[key] as string | undefined) ?? 'owner';
  }

  // =========================================================================================
  // Posts and comments

  private hot(p: CmPostRow): number {
    const ageH = Math.max(0, (this.ms - this.t(p.created_at)) / 3600000);
    return Math.round((p.heart_count + p.comment_count + 1) * Math.pow(0.5, ageH / 24) * 1e6) / 1e6;
  }
  private boardOf(spaceId: Id): CmChannelRow { return this.must(this.channels.find((c) => c.space_id === spaceId && c.kind === 'board'), 'channel_not_found'); }

  /** Shape check of a post document and its GIF nodes (the SQL side checks `jsonb_path_query` on `$.content[*]`). */
  private checkDoc(doc: unknown, tier: Tier): GifStored[] {
    const d = doc as { type?: unknown; content?: unknown };
    if (!d || d.type !== 'doc' || !Array.isArray(d.content)) throw this.err('body_invalid');
    const gifs: GifStored[] = [];
    const nodes = d.content as Array<{ type?: string; attrs?: Record<string, unknown>; content?: unknown[] }>;
    const nested = (n: { content?: unknown[] }): boolean => (n.content ?? []).some((c) => typeof c === 'object' && c !== null && ((c as { type?: string }).type === 'gif' || nested(c as { content?: unknown[] })));
    for (const n of nodes) {
      if (n.type === 'gif') {
        const at = n.attrs ?? {};
        if (Object.keys(at).some((k) => !['p', 'id', 'w', 'h', 'alt', 'spoiler'].includes(k))) throw this.err('gif_invalid');
        const stored = this.gifCheck({ p: at.p as 'klipy', id: String(at.id), ...(typeof at.alt === 'string' ? { alt: at.alt } : {}) }, tier, null);
        if (!('removed' in stored) && (at.w !== stored.w || at.h !== stored.h)) throw this.err('gif_invalid');
        gifs.push(stored);
      } else if (nested(n)) throw this.err('body_invalid');
    }
    if (gifs.length > SIZES.gifPerPost) throw this.err('gif_limit');
    return gifs;
  }
  private checkCover(c: CmPostRow['cover'] | undefined): CmPostRow['cover'] {
    if (c == null) return null;
    if (c.kind === 'generated' || (c.kind === 'library' && Number.isInteger(c.photo_id) && c.photo_id > 0)) return c;
    throw this.err('cover_invalid');
  }
  private words(t: string): number { return t.trim() ? t.trim().split(/\s+/).length : 0; }

  private pollOut(poll: CmPollRow, viewer: Uuid | null): CmPollOut {
    const votes = this.pollVotes.filter((v) => v.poll_id === poll.id);
    const mine = viewer ? votes.find((v) => v.user_id === viewer) : undefined;
    const closed = this.t(poll.closes_at) <= this.ms;
    const show = votes.length >= 5 && (!!mine || closed);
    return {
      id: poll.id, options: poll.options, closes_at: poll.closes_at, closed, voted: !!mine, my_option: mine?.option_id ?? null,
      results: show ? poll.options.map((o) => { const n = votes.filter((v) => v.option_id === o.id).length; return { id: o.id, votes: n, percent: Math.round((n / votes.length) * 100) }; }) : null,
      total_votes: show ? votes.length : null,
    };
  }
  private postCard(p: CmPostRow, viewer: Uuid | null): CmPostCard {
    const gone = p.status === 'hidden' || p.status === 'deleted';
    return {
      id: p.id, space_id: p.space_id, slug: p.slug, title: gone ? '' : p.title, flair: p.flair, author: gone ? null : this.author(p.author_id, p.space_id), author_kind: p.author_kind,
      excerpt: gone ? '' : clip(p.body_text ?? '', 160), cover: gone ? null : p.cover, status: p.status, held_for_viewer: p.status === 'held' && p.author_id === viewer,
      locked: !!p.locked_at, pinned: !!p.pinned_at, featured: !!p.featured_at, heart_count: p.heart_count, comment_count: p.comment_count,
      spoiler_arc_ord: p.spoiler_arc_ord, series_group_id: p.series_group_id ?? null, created_at: p.created_at, last_activity_at: p.last_activity_at,
      hearted: !!viewer && this.hearts.some((h) => h.target_type === 'post' && h.target_id === p.id && h.user_id === viewer),
    };
  }
  private postFull(p: CmPostRow, viewer: Uuid | null): CmPostFull {
    const gone = p.status === 'hidden' || p.status === 'deleted';
    const poll = this.polls.find((x) => x.post_id === p.id);
    return {
      ...this.postCard(p, viewer), body: gone ? null : p.body, summary: gone ? null : p.summary, word_count: p.word_count, edited_at: p.edited_at,
      indexable: p.indexable, search_opt_in: p.search_opt_in, poll: poll && !gone ? this.pollOut(poll, viewer) : null,
      notice_id: viewer && p.author_id === viewer && p.status === 'hidden' ? p.moderation?.bundle_id ?? null : null,
    };
  }
  /** Can a viewer see this post's row at all (RLS: visible rows, plus the author's own held rows)? */
  private postSeen(p: CmPostRow, viewer: Uuid | null): boolean {
    if (p.status === 'held') return !!viewer && p.author_id === viewer;
    return true;
  }

  rpc_cm_post_create(a: RpcArgs<'cm_post_create'>): RpcResult<'cm_post_create'> {
    const prof = this.pre(a.p_actor);
    const sp = this.space(a.p_space);
    const board = this.boardOf(sp.id);
    this.assertNotRestricted(a.p_actor, sp.id);
    if (this.roleIn(sp.id, a.p_actor) === null) throw this.err('not_member');
    if (sp.status === 'resting') throw this.err('space_resting');
    if (sp.status !== 'open') throw this.err('space_not_open');
    const tier = this.tierOf(sp.id, a.p_actor);
    const staff = tier === 'staff';
    if (board.status !== 'open' && !staff) throw this.err('channel_closed', { reason: board.status });
    const flairs = FLAIRS[spaceTypeOf(sp.site_id, sp.kind)];
    if (!flairs.includes(a.p_flair)) throw this.err('flair_invalid');
    if (SYSTEM_FLAIRS.includes(a.p_flair) || (STAFF_FLAIRS.includes(a.p_flair) && !staff)) throw this.err('forbidden', { reason: 'flair' });
    if (a.p_title.length < SIZES.titleMin || a.p_title.length > SIZES.titleMax) throw this.err('title_invalid');
    if (!POST_SLUG_RE.test(a.p_slug)) throw this.err('body_invalid');
    if (a.p_body_text.length > SIZES.postBodyChars) throw this.err('too_long', { limit: SIZES.postBodyChars });
    const words = this.words(a.p_body_text);
    if (a.p_flair === 'Blog' && words < SIZES.blogMinWords) throw this.err('blog_too_short', { limit: SIZES.blogMinWords });
    this.checkDoc(a.p_body, tier);
    if ((a.p_summary ?? '').length > SIZES.summary) throw this.err('too_long', { limit: SIZES.summary });
    if (a.p_spoiler_arc_ord != null && (sp.site_id !== 'anime' || a.p_spoiler_arc_ord < 1)) throw this.err('spoiler_invalid');
    // R-C-1: a Lounge post names the series its spoiler line is about; only the anime Lounge, only a published series.
    if (a.p_series_group_id != null && (sp.site_id !== 'anime' || sp.kind !== 'lounge' || !this.series.has(a.p_series_group_id))) throw this.err('spoiler_invalid');
    if (a.p_spoiler_arc_ord != null && sp.kind === 'lounge' && a.p_series_group_id == null) throw this.err('spoiler_invalid');
    const cover = this.checkCover(a.p_cover);
    if (a.p_poll) {
      if (tier !== 'trusted' && !staff) throw this.err('poll_locked');
      const o = a.p_poll.options;
      const days = (this.t(a.p_poll.closes_at) - this.ms) / DAY;
      if (o.length < SIZES.pollOptionMin || o.length > SIZES.pollOptionMax || o.some((x) => !x.trim() || x.length > SIZES.pollLabel) || days < SIZES.pollDaysMin || days > SIZES.pollDaysMax) throw this.err('poll_invalid');
      if (tier === 'trusted' && this.polls.some((p) => this.posts.find((q) => q.id === p.post_id)?.author_id === a.p_actor && this.ms - this.t(p.created_at) < DAY)) throw this.err('rate_limited', { retry_after: 3600 });
    }
    const mine = this.posts.filter((p) => p.author_id === a.p_actor).map((p) => this.t(p.created_at));
    const cap = LIMITS.postsPerDay[tier];
    if (cap !== null) this.limitOr(this.windowCheck(mine, [{ seconds: 86400, max: cap }]));
    const fresh = this.ms - this.t(prof.created_at) < LIMITS.holdAccountHours * 3600 * MS;
    const held = !!a.p_hold || (!staff && (fresh || !prof.played));
    const fx = effectsEmpty();
    const row: CmPostRow = {
      id: this.next('posts'), space_id: sp.id, channel_id: board.id, site_id: sp.site_id, author_id: a.p_actor, author_kind: 'fan', title: a.p_title, slug: a.p_slug,
      body: a.p_body, body_text: a.p_body_text, word_count: words, summary: a.p_summary ?? null, flair: a.p_flair, cover, spoiler_arc_ord: a.p_spoiler_arc_ord ?? null, series_group_id: a.p_series_group_id ?? null,
      status: held ? 'held' : 'visible', locked_at: null, pinned_at: null, featured_at: null, featured_by: null, search_opt_in: !!a.p_search_opt_in, indexable: false,
      heart_count: 0, comment_count: 0, hot_score: 0, last_activity_at: this.iso(), edited_at: null, created_at: this.iso(), updated_at: this.iso(), legacy_ref: null,
      legal_hold: false, moderation: null,
    };
    row.hot_score = this.hot(row);
    this.posts.push(row);
    for (const g of (a.p_body.content as Array<{ type?: string; attrs?: { p: 'klipy'; id: string } }>).filter((n) => n.type === 'gif')) if (g.attrs) this.gifUsed({ removed: true, p: g.attrs.p, id: g.attrs.id });
    if (a.p_poll) this.polls.push({ id: this.next('polls'), post_id: row.id, options: a.p_poll.options.map((label, i) => ({ id: i + 1, label })), closes_at: a.p_poll.closes_at, created_at: this.iso() });
    const snap: JsonObject = { kind: 'post', title: row.title, body_text: clip(row.body_text ?? '', 2000), flair: row.flair };
    if (a.p_hold) this.filterReport(sp.site_id, sp.id, 'post', String(row.id), a.p_actor, a.p_hold, snap, fx);
    else if (held) {
      // 7.4: a new account or one with no quiz play is held for a moderator (P2, reason other, no filter category).
      this.reports.push({
        id: this.next('reports'), site_id: sp.site_id, space_id: sp.id, target_type: 'post', target_id: String(row.id), target_author: a.p_actor, snapshot: { ...snap, hold: 'new_account' },
        reporter_id: null, notifier: null, reason: 'other', details: null, priority: 2, status: 'open', is_notice: false, source: 'filter', filter_category: null, ip_hash: null,
        assigned_to: null, resolved_by: null, resolved_at: null, action_id: null, legal_hold: false, created_at: this.iso(),
      });
    }
    if (!held) {
      sp.last_activity_at = row.created_at;
      this.touchMember(this.memberRow(sp.id, a.p_actor), 'post');
      if (a.p_flag) this.filterReport(sp.site_id, sp.id, 'post', String(row.id), a.p_actor, a.p_flag, snap, fx);
    }
    return { post: this.postFull(row, a.p_actor), held, effects: fx };
  }

  rpc_cm_post_edit(a: RpcArgs<'cm_post_edit'>): RpcResult<'cm_post_edit'> {
    this.pre(a.p_actor);
    const p = this.must(this.posts.find((x) => x.id === a.p_post), 'not_found');
    if (p.author_id !== a.p_actor) throw this.err('not_author');
    if (p.status === 'deleted') throw this.err('not_found');
    if (p.status === 'hidden') throw this.err('forbidden', { reason: 'hidden' });
    this.assertNotRestricted(a.p_actor, p.space_id);
    // F1: a filter hold is refused on an edit (nothing is queued, the text is not published); a flag files a report
    if (a.p_hold) throw this.err('edit_held');
    const tier = this.tierOf(p.space_id, a.p_actor);
    if (a.p_title.length < SIZES.titleMin || a.p_title.length > SIZES.titleMax) throw this.err('title_invalid');
    if (a.p_body_text.length > SIZES.postBodyChars) throw this.err('too_long', { limit: SIZES.postBodyChars });
    const words = this.words(a.p_body_text);
    if (p.flair === 'Blog' && words < SIZES.blogMinWords) throw this.err('blog_too_short', { limit: SIZES.blogMinWords });
    this.checkDoc(a.p_body, tier);
    if ((a.p_summary ?? '').length > SIZES.summary) throw this.err('too_long', { limit: SIZES.summary });
    if (a.p_spoiler_arc_ord != null && (p.site_id !== 'anime' || a.p_spoiler_arc_ord < 1)) throw this.err('spoiler_invalid');
    this.rateHit(a.p_actor, 'edit_post', LIMITS.editPost[tier]);
    this.postEdits.push({ id: this.next('postEdits'), post_id: p.id, old_title: p.title, old_body: p.body, edited_at: this.iso() });
    p.title = a.p_title; p.body = a.p_body; p.body_text = a.p_body_text; p.word_count = words; p.summary = a.p_summary ?? null;
    if (a.p_cover !== undefined) p.cover = this.checkCover(a.p_cover);
    if (a.p_spoiler_arc_ord !== undefined) p.spoiler_arc_ord = a.p_spoiler_arc_ord;
    if (a.p_search_opt_in !== undefined) p.search_opt_in = a.p_search_opt_in;
    p.edited_at = this.iso(); p.updated_at = this.iso();
    const fx = effectsEmpty();
    if (a.p_flag) this.filterReport(p.site_id, p.space_id, 'post', String(p.id), a.p_actor, a.p_flag, { kind: 'post', title: p.title, body_text: clip(p.body_text ?? '', 2000), flair: p.flair }, fx);
    return { post: this.postFull(p, a.p_actor), held: p.status === 'held', effects: fx };
  }

  rpc_cm_post_delete(a: RpcArgs<'cm_post_delete'>): RpcResult<'cm_post_delete'> {
    this.pre(a.p_actor);
    const p = this.must(this.posts.find((x) => x.id === a.p_post), 'not_found');
    if (p.author_id !== a.p_actor) throw this.err('not_author');
    if (p.status === 'deleted') throw this.err('not_found');
    p.status = 'deleted'; p.body = null; p.body_text = null; p.summary = null; p.indexable = false; p.pinned_at = null; p.featured_at = null;
    for (let i = this.postEdits.length - 1; i >= 0; i--) if (this.postEdits[i]!.post_id === p.id) this.postEdits.splice(i, 1);
    p.updated_at = this.iso();
    return { id: p.id };
  }

  rpc_cm_post_pin(a: RpcArgs<'cm_post_pin'>): RpcResult<'cm_post_pin'> {
    this.pre(a.p_actor);
    const p = this.must(this.posts.find((x) => x.id === a.p_post), 'not_found');
    const sp = this.space(p.space_id);
    if (this.rank(this.roleIn(sp.id, a.p_actor)) < ROLE_RANK.moderator) throw this.err('forbidden');
    if (p.status !== 'visible') throw this.err('not_found');
    if (a.p_on && !p.pinned_at) {
      if (this.posts.filter((x) => x.space_id === sp.id && x.pinned_at).length >= SIZES.boardPins) throw this.err('limit_reached', { limit: SIZES.boardPins });
      p.pinned_at = this.iso();
    }
    if (!a.p_on) p.pinned_at = null;
    this.audit({ actor: a.p_actor, role: this.actorRole(sp.id, a.p_actor), site: sp.site_id, space: sp.id, action: a.p_on ? 'pin' : 'unpin', targetType: 'post', targetId: String(p.id), bundle: this.next('bundles') });
    return { pinned: this.posts.filter((x) => x.space_id === sp.id && x.pinned_at).map((x) => x.id) };
  }

  private commentOut(c: CmCommentRow, viewer: Uuid | null, withKids = true): CmCommentOut {
    const gone = c.status === 'hidden' || c.status === 'deleted';
    const kids = this.comments.filter((k) => k.parent_id === c.id && this.commentSeen(k, viewer)).sort((x, y) => this.t(x.created_at) - this.t(y.created_at) || x.id - y.id);
    const own = !!viewer && c.author_id === viewer && c.status === 'hidden';
    return {
      id: c.id, post_id: c.post_id, parent_id: c.parent_id, depth: c.depth, author: gone ? null : this.author(c.author_id, c.space_id),
      reply_to: c.reply_to_user && !gone ? { id: c.reply_to_user, handle: this.handleOf(c.reply_to_user) ?? '' } : null,
      body: gone ? null : c.body, entities: gone ? null : c.entities, gif: gone ? null : c.gif, status: c.status, heart_count: c.heart_count,
      hearted: !!viewer && this.hearts.some((h) => h.target_type === 'comment' && h.target_id === c.id && h.user_id === viewer),
      at: c.created_at, edited_at: c.edited_at, notice_id: own ? c.moderation?.bundle_id ?? null : null,
      children: withKids ? kids.slice(0, SIZES.commentChildrenInline).map((k) => this.commentOut(k, viewer, true)) : [],
      more_children: withKids ? Math.max(0, kids.length - SIZES.commentChildrenInline) : kids.length,
    };
  }
  private commentSeen(c: CmCommentRow, viewer: Uuid | null): boolean { return c.status !== 'held' || (!!viewer && c.author_id === viewer); }

  rpc_cm_comment(a: RpcArgs<'cm_comment'>): RpcResult<'cm_comment'> {
    this.pre(a.p_actor);
    const post = this.must(this.posts.find((x) => x.id === a.p_post && x.status === 'visible'), 'not_found');
    const sp = this.space(post.space_id);
    this.assertNotRestricted(a.p_actor, sp.id);
    if (this.roleIn(sp.id, a.p_actor) === null) throw this.err('not_member');
    if (sp.status === 'resting') throw this.err('space_resting');
    if (sp.status !== 'open') throw this.err('space_not_open');
    if (post.locked_at) throw this.err('post_locked');
    const tier = this.tierOf(sp.id, a.p_actor);
    let parent: CmCommentRow | undefined;
    if (a.p_parent != null) {
      parent = this.comments.find((c) => c.id === a.p_parent && c.post_id === post.id);
      if (!parent || parent.status !== 'visible') throw this.err('reply_invalid');
      if (parent.author_id && this.hasBlocked(parent.author_id, a.p_actor)) throw this.err('blocked');
    }
    const body = this.validText(a.p_body, SIZES.commentBody, null);
    if (!body.trim() && !a.p_gif) throw this.err('body_invalid');
    const mentions = this.mentionIds(sp, a.p_entities, a.p_actor, tier);
    let gif: GifStored | null = null;
    if (a.p_gif) {
      gif = this.gifCheck(a.p_gif, tier, null);
      if (this.gifDuplicate(a.p_actor, gif)) throw this.err('duplicate');
    }
    const texts = [...this.messages.filter((m) => m.author_id === a.p_actor), ...this.comments.filter((m) => m.author_id === a.p_actor)];
    if (body.trim() && texts.some((m) => m.body !== null && norm(m.body) === norm(body) && this.ms - this.t(m.created_at) < LIMITS.duplicateWindow * MS)) throw this.err('duplicate');
    this.limitOr(this.windowCheck(this.comments.filter((c) => c.author_id === a.p_actor).map((c) => this.t(c.created_at)), LIMITS.comment[tier]));
    if (gif) this.limitOr(this.windowCheck(this.gifStamps(a.p_actor), LIMITS.gif[tier]), 'gif_rate');
    // Depth rule: a reply to a level-3 comment attaches to level 3 with "replying to".
    let parentId: Id | null = null; let depth: 0 | 1 | 2 = 0; let replyTo: Uuid | null = null;
    if (parent) {
      replyTo = parent.author_id;
      if (parent.depth === 2) { parentId = parent.parent_id; depth = 2; } else { parentId = parent.id; depth = (parent.depth + 1) as 1 | 2; }
    }
    const held = !!a.p_hold;
    const fx = effectsEmpty();
    const row: CmCommentRow = {
      id: this.next('comments'), post_id: post.id, space_id: sp.id, site_id: sp.site_id, author_id: a.p_actor, parent_id: parentId, depth, reply_to_user: replyTo,
      body: body || null, entities: a.p_entities ?? null, gif, status: held ? 'held' : 'visible', heart_count: 0, created_at: this.iso(), edited_at: null, legal_hold: false, moderation: null,
    };
    this.comments.push(row);
    if (gif) this.gifUsed(gif);
    const snap: JsonObject = { kind: 'comment', body: row.body, gif: (row.gif as unknown as JsonObject) ?? null, post_id: post.id };
    if (a.p_hold) this.filterReport(sp.site_id, sp.id, 'comment', String(row.id), a.p_actor, a.p_hold, snap, fx);
    if (!held) {
      post.comment_count += 1; post.last_activity_at = row.created_at; post.hot_score = this.hot(post); sp.last_activity_at = row.created_at;
      this.touchMember(this.memberRow(sp.id, a.p_actor), 'message');
      if (a.p_flag) this.filterReport(sp.site_id, sp.id, 'comment', String(row.id), a.p_actor, a.p_flag, snap, fx);
      const payload = { space_id: sp.id, post_id: post.id, comment_id: row.id };
      if (parent?.author_id) this.notify(parent.author_id, 'cm_reply', sp.site_id, `reply:comment:${parent.id}`, a.p_actor, `comment:${row.id}`, payload, fx, { community: true, spaceId: sp.id });
      else if (!parent) this.notify(post.author_id, 'cm_comment', sp.site_id, `comment:post:${post.id}`, a.p_actor, `comment:${row.id}`, payload, fx, { community: true, spaceId: sp.id });
      for (const u of mentions) if (u !== parent?.author_id) this.notify(u, 'cm_mention', sp.site_id, `mention:comment:${row.id}`, a.p_actor, `comment:${row.id}`, payload, fx, { community: true, spaceId: sp.id });
    }
    return { comment: this.commentOut(row, a.p_actor, false), held, post_comment_count: post.comment_count, effects: fx };
  }

  rpc_cm_comment_edit(a: RpcArgs<'cm_comment_edit'>): RpcResult<'cm_comment_edit'> {
    this.pre(a.p_actor);
    const c = this.must(this.comments.find((x) => x.id === a.p_comment), 'not_found');
    if (c.author_id !== a.p_actor) throw this.err('not_author');
    if (c.status === 'deleted') throw this.err('not_found');
    if (c.status === 'hidden') throw this.err('forbidden', { reason: 'hidden' });
    this.assertNotRestricted(a.p_actor, c.space_id);
    if (a.p_hold) throw this.err('edit_held');
    if (this.ms - this.t(c.created_at) > LIMITS.editWindowComment * MS) throw this.err('edit_window');
    const body = this.validText(a.p_body, SIZES.commentBody, null);
    const keepGif = !a.p_remove_gif && c.gif !== null && !('removed' in c.gif);
    if (!body.trim() && !keepGif) throw this.err('body_invalid');
    this.rateHit(a.p_actor, 'edit_comment', LIMITS.editComment[this.tierOf(c.space_id, a.p_actor)]);
    c.body = body;
    if (a.p_entities !== undefined) c.entities = a.p_entities;
    if (a.p_remove_gif) c.gif = null;
    c.edited_at = this.iso();
    const fx = effectsEmpty();
    if (a.p_flag) this.filterReport(c.site_id, c.space_id, 'comment', String(c.id), a.p_actor, a.p_flag, { kind: 'comment', body: clip(body, 2000), gif: (c.gif ?? null) as never, post_id: c.post_id }, fx);
    return { comment: this.commentOut(c, a.p_actor, false), effects: fx };
  }

  rpc_cm_comment_delete(a: RpcArgs<'cm_comment_delete'>): RpcResult<'cm_comment_delete'> {
    this.pre(a.p_actor);
    const c = this.must(this.comments.find((x) => x.id === a.p_comment), 'not_found');
    if (c.author_id !== a.p_actor) throw this.err('not_author');
    if (c.status === 'deleted') throw this.err('not_found');
    const post = this.posts.find((p) => p.id === c.post_id);
    if (post && c.status === 'visible') post.comment_count = Math.max(0, post.comment_count - 1);
    c.status = 'deleted'; c.body = null; c.gif = null; c.entities = null;
    return { id: c.id, post_id: c.post_id };
  }

  rpc_cm_heart(a: RpcArgs<'cm_heart'>): RpcResult<'cm_heart'> {
    this.pre(a.p_actor);
    const target = a.p_target_type === 'post' ? this.posts.find((p) => p.id === a.p_target_id) : this.comments.find((c) => c.id === a.p_target_id);
    const t = this.must(target, 'not_found');
    if (t.status !== 'visible') throw this.err('not_found');
    this.assertNotRestricted(a.p_actor, t.space_id);
    if (this.roleIn(t.space_id, a.p_actor) === null) throw this.err('not_member');
    if (t.author_id && this.hasBlocked(t.author_id, a.p_actor)) throw this.err('blocked');
    const idx = this.hearts.findIndex((h) => h.target_type === a.p_target_type && h.target_id === t.id && h.user_id === a.p_actor);
    if (a.p_on && idx < 0) this.rateHit(a.p_actor, 'heart', LIMITS.heart[this.tierOf(t.space_id, a.p_actor)]);
    if (a.p_on && idx < 0) this.hearts.push({ id: this.next('hearts'), target_type: a.p_target_type, target_id: t.id, user_id: a.p_actor, created_at: this.iso() });
    if (!a.p_on && idx >= 0) this.hearts.splice(idx, 1);
    t.heart_count = this.hearts.filter((h) => h.target_type === a.p_target_type && h.target_id === t.id).length;
    if (a.p_target_type === 'post') (t as CmPostRow).hot_score = this.hot(t as CmPostRow);
    return { target_type: a.p_target_type, target_id: t.id, count: t.heart_count, hearted: a.p_on };
  }

  rpc_cm_poll_vote(a: RpcArgs<'cm_poll_vote'>): RpcResult<'cm_poll_vote'> {
    this.pre(a.p_actor);
    const poll = this.must(this.polls.find((p) => p.id === a.p_poll), 'not_found');
    const post = this.must(this.posts.find((p) => p.id === poll.post_id && p.status === 'visible'), 'not_found');
    this.assertNotRestricted(a.p_actor, post.space_id);
    if (this.roleIn(post.space_id, a.p_actor) === null) throw this.err('not_member');
    if (this.t(poll.closes_at) <= this.ms) throw this.err('poll_closed');
    if (this.pollVotes.some((v) => v.poll_id === poll.id && v.user_id === a.p_actor)) throw this.err('already_voted');
    if (!poll.options.some((o) => o.id === a.p_option_id)) throw this.err('option_invalid');
    this.pollVotes.push({ id: this.next('pollVotes'), poll_id: poll.id, user_id: a.p_actor, option_id: a.p_option_id, created_at: this.iso() });
    return { poll: this.pollOut(poll, a.p_actor) };
  }

  // ---- reads of boards and posts (RLS selects in SQL; the fake is the reference for the result shape)

  rpc_cm_board(a: RpcArgs<'cm_board'>, viewer: Uuid | null): RpcResult<'cm_board'> {
    const sp = this.space(a.p_space);
    if (sp.status === 'closed') throw this.err('space_not_found');
    const sort = a.p_sort ?? 'new';
    const limit = Math.min(Math.max(a.p_limit ?? SIZES.boardPage, 1), SIZES.boardPage);
    const windowMs = a.p_window === 'week' ? 7 * DAY : a.p_window === 'month' ? 30 * DAY : Infinity;
    let rows = this.posts.filter((p) => p.space_id === sp.id && p.status !== 'deleted' && p.status !== 'hidden' && this.postSeen(p, viewer));
    if (a.p_flair) rows = rows.filter((p) => p.flair === a.p_flair);
    if (a.p_q) { const q = a.p_q.toLowerCase(); rows = rows.filter((p) => p.title.toLowerCase().includes(q) || (p.body_text ?? '').toLowerCase().includes(q)); }
    if (sort === 'top') rows = rows.filter((p) => this.ms - this.t(p.created_at) <= windowMs);
    const key = (p: CmPostRow): number => (sort === 'hot' ? p.hot_score : sort === 'top' ? p.heart_count : this.t(p.created_at));
    rows = [...rows].sort((x, y) => (sort === 'new' ? Number(!!y.pinned_at) - Number(!!x.pinned_at) : 0) || key(y) - key(x) || y.id - x.id);
    const start = Number(a.p_cursor ?? 0) || 0;
    const page = rows.slice(start, start + limit);
    return { posts: page.map((p) => this.postCard(p, viewer)), next_cursor: start + limit < rows.length ? String(start + limit) : null };
  }

  rpc_cm_get_post(a: RpcArgs<'cm_get_post'>, viewer: Uuid | null): RpcResult<'cm_get_post'> {
    const p = this.posts.find((x) => x.id === a.p_post);
    if (!p || !this.postSeen(p, viewer)) return null;
    if (this.space(p.space_id).status === 'closed') return null;
    return this.postFull(p, viewer);
  }

  rpc_cm_post_comments(a: RpcArgs<'cm_post_comments'>, viewer: Uuid | null): RpcResult<'cm_post_comments'> {
    const post = this.posts.find((p) => p.id === a.p_post);
    if (!post || !this.postSeen(post, viewer)) return { comments: [], next_cursor: null, total: 0 };
    const limit = Math.min(Math.max(a.p_limit ?? SIZES.commentTopLevelPage, 1), SIZES.historyMax);
    const top = this.comments.filter((c) => c.post_id === post.id && c.depth === 0 && this.commentSeen(c, viewer));
    const sorted = [...top].sort((x, y) => (a.p_sort === 'new' ? this.t(y.created_at) - this.t(x.created_at) : y.heart_count - x.heart_count || this.t(x.created_at) - this.t(y.created_at)) || x.id - y.id);
    const start = Number(a.p_cursor ?? 0) || 0;
    return { comments: sorted.slice(start, start + limit).map((c) => this.commentOut(c, viewer)), next_cursor: start + limit < sorted.length ? String(start + limit) : null, total: post.comment_count };
  }

  rpc_cm_comment_children(a: RpcArgs<'cm_comment_children'>, viewer: Uuid | null): RpcResult<'cm_comment_children'> {
    const parent = this.comments.find((c) => c.id === a.p_parent);
    if (!parent) return { comments: [], next_cursor: null };
    const kids = this.comments.filter((k) => k.parent_id === parent.id && this.commentSeen(k, viewer)).sort((x, y) => this.t(x.created_at) - this.t(y.created_at) || x.id - y.id);
    const start = a.p_cursor != null ? Number(a.p_cursor) || 0 : SIZES.commentChildrenInline;
    const limit = Math.min(Math.max(a.p_limit ?? 20, 1), SIZES.historyMax);
    return { comments: kids.slice(start, start + limit).map((k) => this.commentOut(k, viewer, true)), next_cursor: start + limit < kids.length ? String(start + limit) : null };
  }

  // =========================================================================================
  // Safety: reports, blocks, moderation

  /** Lazy expiry of timed lockdowns (SQL does the same inside the helper that reads a channel). */
  private expire(): void {
    for (const c of this.channels) if (c.status === 'locked' && c.locked_until && this.t(c.locked_until) <= this.ms) { c.status = 'open'; c.locked_until = null; }
  }

  private contentRow(type: AuditTargetType | CmReportRow['target_type'], id: string): CmMessageRow | CmPostRow | CmCommentRow | undefined {
    const n = Number(id);
    if (type === 'message') return this.messages.find((m) => m.id === n);
    if (type === 'post') return this.posts.find((m) => m.id === n);
    if (type === 'comment') return this.comments.find((m) => m.id === n);
    return undefined;
  }
  private snapshotOf(type: string, row: CmMessageRow | CmPostRow | CmCommentRow): JsonObject {
    if (type === 'post') { const p = row as CmPostRow; return { kind: 'post', title: p.title, body_text: clip(p.body_text ?? '', 2000), flair: p.flair }; }
    const m = row as CmMessageRow | CmCommentRow;
    const out: JsonObject = { kind: type, body: m.body, gif: (m.gif as unknown as JsonObject) ?? null };
    if (type === 'message' && (m as CmMessageRow).kind === 'sticker' && (m as CmMessageRow).embed?.kind === 'sticker') out.sticker = ((m as CmMessageRow).embed as { id: string }).id;
    return out;
  }

  rpc_cm_block(a: RpcArgs<'cm_block'>): RpcResult<'cm_block'> {
    this.pre(a.p_actor);
    if (a.p_other === a.p_actor) throw this.err('cannot_block_self');
    this.must(this.profiles.get(a.p_other), 'not_found');
    const i = this.blocks.findIndex((b) => b.user_id === a.p_actor && b.other_id === a.p_other);
    if (!a.p_on) { if (i >= 0) this.blocks.splice(i, 1); return { ok: true }; }
    if (i >= 0) this.blocks[i]!.kind = a.p_kind;
    else this.blocks.push({ id: this.next('blocks'), user_id: a.p_actor, other_id: a.p_other, kind: a.p_kind, created_at: this.iso() });
    return { ok: true };
  }

  rpc_cm_filter_hit(a: RpcArgs<'cm_filter_hit'>): RpcResult<'cm_filter_hit'> {
    this.pre(a.p_actor);
    this.filterHits.push({ id: this.next('filterHits'), user_id: a.p_actor, category: a.p_category, channel_kind: a.p_channel_kind, at: this.iso() });
    const hits = this.filterHits.filter((h) => h.user_id === a.p_actor && h.category === a.p_category && this.ms - this.t(h.at) < CONTACT_FLAG_WINDOW_S * MS).length;
    let flagged = false;
    if (a.p_category === 'contact' && hits >= CONTACT_FLAG_HITS) {
      const open = this.reports.find((r) => r.source === 'filter' && r.filter_category === 'contact' && r.target_id === a.p_actor && r.status === 'open' && this.ms - this.t(r.created_at) < CONTACT_FLAG_WINDOW_S * MS);
      if (!open) {
        const sp = a.p_space != null ? this.space(a.p_space) : undefined;
        this.filterReport(sp?.site_id ?? 'kpop', sp?.id ?? null, 'member', a.p_actor, a.p_actor, 'contact', { kind: 'contact_hits', hits }, effectsEmpty());
      }
      flagged = true;
    }
    return { hits_24h: hits, flagged };
  }

  rpc_cm_report(a: RpcArgs<'cm_report'>): RpcResult<'cm_report'> {
    const fx = effectsEmpty();
    const actor = a.p_actor;
    if (actor) this.pre(actor);
    if (!REPORT_REASONS.includes(a.p_reason)) throw this.err('reason_invalid');
    if ((a.p_details ?? '').length > SIZES.details) throw this.err('too_long', { limit: SIZES.details });
    if (!actor && (!a.p_notifier || a.p_notifier.good_faith !== true || !a.p_notifier.explanation?.trim() || !a.p_ip_hash)) throw this.err('body_invalid');
    // ---- the target
    let space: CmSpaceRow | undefined = a.p_space != null ? this.space(a.p_space) : undefined;
    let author: Uuid | null = null;
    let snapshot: JsonObject = {};
    if (a.p_target_type === 'message' || a.p_target_type === 'post' || a.p_target_type === 'comment') {
      const row = this.must(this.contentRow(a.p_target_type, a.p_target_id), 'not_found');
      space = this.space(row.space_id);
      author = row.author_id;
      snapshot = this.snapshotOf(a.p_target_type, row);
    } else if (a.p_target_type === 'member') {
      this.must(this.profiles.get(a.p_target_id), 'not_found');
      author = a.p_target_id;
      snapshot = { kind: 'member', handle: this.handleOf(author) };
    } else if (a.p_target_type === 'space') {
      space = this.space(Number(a.p_target_id));
    } else if (!actor && a.p_target_id.length > 0 && a.p_target_id.length <= 500) {
      snapshot = { kind: 'url', url: a.p_target_id };
    } else throw this.err('not_found');
    const site = space?.site_id ?? a.p_site;
    if (actor) {
      if (author === actor) throw this.err('cannot_report_self');
      const prof = this.cmProfiles.get(actor);
      // F3, MOD12: the reporter is onboarded, 13 or more (fans of 13 and 14 may report), and can read what they report (a members-only room is not theirs to report)
      if (!prof?.onboarded_at) throw this.err('not_onboarded');
      if (prof.age_band === 'u13') throw this.err('under_age');
      if (a.p_target_type === 'message' && !this.canRead(this.channel((this.contentRow('message', a.p_target_id) as CmMessageRow).channel_id), actor)) throw this.err('not_found');
      if (prof?.reports_paused_until && this.t(prof.reports_paused_until) > this.ms) throw this.err('report_paused', { until: prof.reports_paused_until });
      if (this.reports.some((r) => r.reporter_id === actor && r.target_type === a.p_target_type && r.target_id === a.p_target_id)) throw this.err('already_reported');
      const tier: Tier = space && this.activeMember(space.id, actor) ? this.tierOf(space.id, actor) : 'member';
      const today = this.reports.filter((r) => r.reporter_id === actor && this.ms - this.t(r.created_at) < DAY).map((r) => this.t(r.created_at));
      const cap = LIMITS.reportsPerDay[tier];
      if (cap !== null) this.limitOr(this.windowCheck(today, [{ seconds: 86400, max: cap }]));
    }
    const row: CmReportRow = {
      id: this.next('reports'), site_id: site, space_id: space?.id ?? null, target_type: a.p_target_type, target_id: a.p_target_id, target_author: author, snapshot,
      reporter_id: actor, notifier: actor ? null : a.p_notifier ?? null, reason: a.p_reason, details: a.p_details ?? null, priority: REPORT_PRIORITY[a.p_reason],
      status: 'open', is_notice: !actor, source: actor ? 'fan' : 'notice', filter_category: null, ip_hash: actor ? null : a.p_ip_hash ?? null, assigned_to: null,
      resolved_by: null, resolved_at: null, action_id: null, legal_hold: a.p_reason === 'minor_risk', created_at: this.iso(),
    };
    this.reports.push(row);
    if (row.priority === 0) (fx.alerts ??= []).push({ kind: 'p0', space_id: space?.id ?? null, ref: `report:${row.id}` });
    // ---- auto-hide while waiting (9.3)
    let bundle: Id | null = null;
    const target = actor ? this.contentRow(a.p_target_type, a.p_target_id) : undefined;
    if (target && space && target.status === 'visible') {
      const live = this.reports.filter((r) => r.source === 'fan' && r.target_type === a.p_target_type && r.target_id === a.p_target_id && this.ms - this.t(r.created_at) < LIMITS.autoHide.windowHours * 3600 * MS && r.reporter_id);
      const reporters = uniq(live.map((r) => r.reporter_id!)).filter((u) => this.ms - this.t(this.profiles.get(u)?.created_at ?? null) >= LIMITS.autoHide.reporterAccountDays * DAY && !!this.activeMember(space!.id, u));
      const weight = reporters.reduce((s, u) => s + (this.tierOf(space!.id, u) === 'trusted' ? 2 : 1), 0);
      const trusted = reporters.filter((u) => this.tierOf(space!.id, u) === 'trusted').length;
      const fast = FAST_HIDE_REASONS.includes(a.p_reason) && (trusted >= 1 || reporters.length >= 2);
      const rule = AUTOHIDE_RULE[a.p_reason] ?? live.map((r) => AUTOHIDE_RULE[r.reason]).find(Boolean);
      if ((weight >= LIMITS.autoHide.weight || fast) && rule) {
        bundle = this.next('bundles');
        const act = this.modApply({
          actor: null, role: 'system', site: space.site_id, space: space.id, action: 'hide', targetType: a.p_target_type as AuditTargetType, targetId: a.p_target_id, targetUser: author,
          rule, reason: `Hidden automatically after ${reporters.length} ${reporters.length === 1 ? 'report' : 'reports'}, waiting for a moderator.`, automated: true, durationS: null, report: row.id, appeal: null, bundle, detail: { auto: true },
        }, fx);
        row.action_id = act.id;
        this.notify(author, 'cm_mod', space.site_id, `mod:bundle:${bundle}`, null, `bundle:${bundle}`, { bundle_id: bundle, space_id: space.id }, fx);
      }
    }
    return { report_id: row.id, reference: `N-${row.created_at.slice(2, 4)}${row.created_at.slice(5, 7)}-${String(row.id).padStart(4, '0')}`, hidden: bundle !== null, bundle_id: bundle, effects: fx };
  }

  // ---- moderation core

  private requiredRank(action: ModAction, durationS: number | null | undefined, role: 'moderator' | 'space_admin' | 'global_admin' | 'owner'): number {
    const keyed = action === 'mute' ? ((durationS ?? 0) > 86400 ? 'mute_long' : 'mute_short') : action === 'ban' ? (durationS == null ? 'ban_permanent' : 'ban_timed') : action;
    const r = MIN_ROLE[keyed] ?? 'owner';
    void role;
    return ROLE_RANK[r];
  }

  /** `cm_mod_apply` (internal, not granted): the effect of one action. Called by cm_mod_act, by the auto-hide of cm_report and by appeal decisions. */
  private modApply(
    x: {
      actor: Uuid | null; role: CmModActionRow['actor_role']; site: SiteId; space: Id | null; action: ModAction; targetType: AuditTargetType; targetId: string | null;
      targetUser: Uuid | null; rule: RuleCode | null; reason: string | null; automated: boolean; durationS: number | null; report: Id | null; appeal: Id | null;
      bundle: Id; detail: JsonObject;
    },
    fx: CmEffects,
  ): CmModActionRow {
    const row = this.audit({ ...x, targetUser: x.targetUser });
    const content = x.targetId ? this.contentRow(x.targetType, x.targetId) : undefined;
    const mod = { action_id: row.id, rule: x.rule, automated: x.automated, bundle_id: x.bundle };
    const until = x.durationS == null ? null : this.iso(this.ms + x.durationS * MS);
    const sanction = (kind: SanctionKind, scope: 'space' | 'community'): void => {
      if (!x.targetUser) throw this.err('action_invalid');
      this.sanctions.push({ id: this.next('sanctions'), site_id: x.site, scope, space_id: scope === 'space' ? x.space : null, user_id: x.targetUser, kind, starts_at: this.iso(), ends_at: until, action_id: row.id, lifted_at: null, lifted_by: null, lift_action_id: null });
      (fx.kicks ??= []).push({ user_id: x.targetUser, space_id: scope === 'space' ? x.space : null, kind });
    };
    const lift = (match: (s: CmSanctionRow) => boolean): void => {
      for (const s of this.sanctions.filter((q) => q.user_id === x.targetUser && !q.lifted_at && match(q))) {
        s.lifted_at = this.iso(); s.lifted_by = x.actor; s.lift_action_id = row.id;
        (fx.kicks ??= []).push({ user_id: s.user_id, space_id: s.space_id, kind: 'lift' });
      }
    };
    switch (x.action) {
      case 'hide': case 'delete': {
        if (!content) break;
        if (x.targetType === 'message') {
          const m = content as CmMessageRow;
          m.status = 'hidden'; m.moderation = mod; m.wipe_at = this.iso(this.ms + APPEAL_WINDOW_DAYS * DAY);
          for (let i = this.pins.length - 1; i >= 0; i--) if (this.pins[i]!.message_id === m.id) this.pins.splice(i, 1);
          (fx.removed ??= []).push({ channel_id: m.channel_id, id: m.id, status: 'hidden' });
        } else if (x.targetType === 'comment') {
          const c = content as CmCommentRow;
          if (c.status === 'visible') { const p = this.posts.find((q) => q.id === c.post_id); if (p) p.comment_count = Math.max(0, p.comment_count - 1); }
          c.status = 'hidden'; c.moderation = mod;
        } else {
          const p = content as CmPostRow;
          p.status = 'hidden'; p.moderation = mod; p.indexable = false; p.pinned_at = null; p.featured_at = null;
        }
        break;
      }
      case 'restore': case 'approve': {
        if (!content) break;
        const wasHeld = content.status === 'held';
        content.status = 'visible';
        if ('moderation' in content) content.moderation = null;
        if (x.targetType === 'message') {
          const m = content as CmMessageRow; m.wipe_at = null;
          const ch = this.channels.find((c) => c.id === m.channel_id);
          if (ch && (!ch.last_message_at || this.t(ch.last_message_at) < this.t(m.created_at))) ch.last_message_at = m.created_at;
          (fx.restored ??= []).push({ channel_id: m.channel_id, id: m.id });
        } else if (x.targetType === 'comment') {
          const c = content as CmCommentRow; const p = this.posts.find((q) => q.id === c.post_id); if (p) p.comment_count += 1;
        }
        if (wasHeld && content.author_id) this.touchMember(this.memberRow(content.space_id, content.author_id), x.targetType === 'post' ? 'post' : 'message');
        if (x.action === 'approve') for (const r of this.reports.filter((q) => q.target_type === x.targetType && q.target_id === x.targetId && q.source === 'filter' && q.status === 'open')) { r.status = 'actioned'; r.resolved_by = x.actor; r.resolved_at = this.iso(); r.action_id = row.id; }
        break;
      }
      case 'warn': break;
      case 'mute': sanction('mute', 'space'); break;
      case 'ban': sanction('ban', 'space'); break;
      case 'community_mute': sanction('mute', 'community'); break;
      case 'community_ban': sanction('ban', 'community'); break;
      case 'age_hold': sanction('age_hold', 'community'); (fx.alerts ??= []).push({ kind: 'escalation', space_id: x.space, ref: `age_hold:${x.targetUser}` }); break;
      case 'unmute': lift((s) => s.kind === 'mute' && s.scope === 'space' && s.space_id === x.space); break;
      case 'unban': lift((s) => s.kind === 'ban' && s.scope === 'space' && s.space_id === x.space); break;
      case 'lift': lift((s) => s.scope === 'community'); break;
      case 'lock': case 'unlock': {
        const on = x.action === 'lock';
        if (x.targetType === 'post' && content) (content as CmPostRow).locked_at = on ? this.iso() : null;
        if (x.targetType === 'channel') { const c = this.channel(Number(x.targetId)); c.status = on ? 'locked' : 'open'; c.locked_until = null; (fx.room_state ??= []).push({ channel_id: c.id }); }
        break;
      }
      case 'feature': case 'unfeature': {
        const p = content as CmPostRow | undefined;
        if (!p) break;
        p.featured_at = x.action === 'feature' ? this.iso() : null; p.featured_by = x.action === 'feature' ? x.actor : null;
        if (x.action === 'unfeature') p.indexable = false;
        break;
      }
      case 'move': {
        const p = content as CmPostRow | undefined;
        const to = this.space(Number(x.detail.to_space));
        if (!p) break;
        p.space_id = to.id; p.channel_id = this.boardOf(to.id).id; p.pinned_at = null;
        if (!FLAIRS[spaceTypeOf(to.site_id, to.kind)].includes(p.flair)) p.flair = 'Discussion';
        for (const c of this.comments.filter((q) => q.post_id === p.id)) c.space_id = to.id;
        break;
      }
      case 'mark_spoiler': {
        if (x.targetType === 'post' && content) (content as CmPostRow).spoiler_arc_ord = Number(x.detail.arc_ord ?? 1);
        else if (content && 'entities' in content) {
          const len = ((content as CmMessageRow).body ?? '').length;
          const e = (content.entities ?? { mentions: [], spoilers: [], links: [] }) as CmEntities;
          content.entities = { ...e, spoilers: [{ start: 0, end: len }] };
        }
        break;
      }
      case 'flair': if (content && x.targetType === 'post') (content as CmPostRow).flair = String(x.detail.flair); break;
      case 'slow_mode': {
        const c = this.channel(Number(x.targetId));
        c.slow_temp_s = Number(x.detail.seconds); c.slow_temp_until = until; c.slow_temp_new_only = false; (fx.room_state ??= []).push({ channel_id: c.id });
        break;
      }
      case 'lockdown': {
        const targets = x.targetType === 'space' ? this.channels.filter((c) => c.space_id === Number(x.targetId) && (c.kind === 'chat' || c.kind === 'event')) : [this.channel(Number(x.targetId))];
        for (const c of targets) { c.status = 'locked'; c.locked_until = until; (fx.room_state ??= []).push({ channel_id: c.id }); }
        (fx.alerts ??= []).push({ kind: 'lockdown', space_id: x.space, ref: `${x.targetType}:${x.targetId}` });
        break;
      }
      case 'report_dismiss': break;
      case 'escalate': {
        const ap = x.targetType === 'appeal' ? this.appeals.find((q) => q.id === x.appeal) : undefined;
        const owner = this.staff.find((q) => q.role === 'owner');
        if (ap && owner) { ap.assigned_to = owner.user_id; (fx.alerts ??= []).push({ kind: 'escalation', space_id: x.space, ref: `appeal:${ap.id}` }); }
        break;
      }
      default: break;
    }
    return row;
  }

  private resolveTarget(a: { p_space?: Id | null; p_site?: SiteId | null; p_target_type: AuditTargetType; p_target_id: string }): {
    space: CmSpaceRow | null; site: SiteId; user: Uuid | null; content?: CmMessageRow | CmPostRow | CmCommentRow;
  } {
    const t = a.p_target_type;
    if (t === 'message' || t === 'post' || t === 'comment') {
      const content = this.must(this.contentRow(t, a.p_target_id), 'not_found');
      const space = this.space(content.space_id);
      if (a.p_space != null && a.p_space !== space.id) throw this.err('not_found');
      return { space, site: space.site_id, user: content.author_id, content };
    }
    if (t === 'member') {
      this.must(this.profiles.get(a.p_target_id), 'not_found');
      const space = a.p_space != null ? this.space(a.p_space) : null;
      return { space, site: space?.site_id ?? a.p_site ?? 'kpop', user: a.p_target_id };
    }
    if (t === 'channel') { const c = this.channel(Number(a.p_target_id)); const space = this.spaceOfChannel(c); return { space, site: space.site_id, user: null }; }
    if (t === 'space') { const space = this.space(Number(a.p_target_id)); return { space, site: space.site_id, user: null }; }
    if (t === 'appeal') {
      const ap = this.must(this.appeals.find((x) => x.id === Number(a.p_target_id)), 'not_found');
      const head = this.bundleRows(ap.bundle_id)[0];
      const space = head?.space_id ? this.space(head.space_id) : null;
      return { space, site: head?.site_id ?? 'kpop', user: ap.user_id };
    }
    if (t === 'report') { const r = this.must(this.reports.find((x) => x.id === Number(a.p_target_id)), 'not_found'); const space = r.space_id ? this.space(r.space_id) : null; return { space, site: r.site_id, user: r.target_author }; }
    throw this.err('action_invalid');
  }

  private static readonly CONTENT_ONLY: readonly ModAction[] = ['hide', 'delete', 'restore', 'approve'];
  private static readonly USER_SANCTION: readonly ModAction[] = ['warn', 'mute', 'unmute', 'ban', 'unban', 'community_mute', 'community_ban', 'lift', 'age_hold'];

  rpc_cm_mod_act(a: RpcArgs<'cm_mod_act'>): RpcResult<'cm_mod_act'> {
    this.pre(a.p_actor);
    const tt = a.p_target_type;
    if (!a.p_actions.length || a.p_actions.length > 4) throw this.err('action_invalid');
    const res = this.resolveTarget(a);
    const { space, site, user, content } = res;
    const items = a.p_actions;
    const actorRole = this.roleIn(space?.id ?? null, a.p_actor);
    const actorRank = this.rank(actorRole);
    if (actorRank < ROLE_RANK.probation) throw this.err('forbidden', { reason: 'not_staff' });
    // ---- every action, before any effect
    const restricting = items.filter((i) => RESTRICTING_ACTIONS.includes(i.action));
    if (tt === 'appeal' && (items.some((i) => i.action !== 'escalate') || this.appeals.find((x) => x.id === Number(a.p_target_id))?.status !== 'open')) throw this.err('action_invalid');
    for (const it of items) {
      if (!ACTIONS.includes(it.action)) throw this.err('action_invalid');
      const ok =
        (FakeCommunity.CONTENT_ONLY.includes(it.action) && !!content) ||
        (FakeCommunity.USER_SANCTION.includes(it.action) && (tt === 'member' || !!content)) ||
        (['lock', 'unlock'].includes(it.action) && (tt === 'post' || tt === 'channel')) ||
        (['feature', 'unfeature', 'move', 'flair'].includes(it.action) && tt === 'post') ||
        (it.action === 'mark_spoiler' && !!content) ||
        (['slow_mode', 'lockdown'].includes(it.action) && (tt === 'channel' || (it.action === 'lockdown' && tt === 'space'))) ||
        (['report_dismiss', 'escalate'].includes(it.action));
      if (!ok) throw this.err('action_invalid');
      const community = it.action === 'community_mute' || it.action === 'community_ban' || it.action === 'lift';
      // a public notice has no space: global staff may dismiss or escalate it (D8)
      if (!community && !space && it.action !== 'report_dismiss' && it.action !== 'escalate') throw this.err('action_invalid');
      const need = this.requiredRank(it.action, it.duration_s, 'moderator');
      if (actorRank < need) throw this.err('forbidden', { reason: actorRole === 'probation' ? 'probation' : 'role' });
      const d = it.duration_s ?? null;
      if (it.action === 'mute' || it.action === 'community_mute') { if (d === null || !(MUTE_SECONDS as readonly number[]).includes(d)) throw this.err('duration_invalid'); }
      if (it.action === 'ban' || it.action === 'community_ban') { if (d !== null && !(BAN_SECONDS as readonly number[]).includes(d)) throw this.err('duration_invalid'); }
      if (it.action === 'slow_mode') {
        const sec = Number(it.detail?.seconds);
        if (d === null || d < 1 || d > SLOW_TEMP_MAX_SECONDS || !SLOW_MODE_VALUES.includes(sec as 5) || sec === 0) throw this.err('duration_invalid');
      }
      if (it.action === 'lockdown') {
        const cap = LOCKDOWN_MAX_SECONDS[actorRole === 'probation' || actorRole === null || actorRole === 'member' ? 'moderator' : actorRole];
        if (d === null || d < 1 || d > cap) throw this.err('duration_invalid');
      }
      if (it.action === 'move') {
        const to = this.must(this.spaces.find((s) => s.id === Number(it.detail?.to_space)), 'space_not_found');
        if (!space || to.site_id !== space.site_id || to.id === space.id || to.status === 'closed') throw this.err('action_invalid');
      }
      if (it.action === 'flair' && !FLAIRS[spaceTypeOf(space!.site_id, space!.kind)].includes(String(it.detail?.flair))) throw this.err('flair_invalid');
      if (it.action === 'mark_spoiler' && tt === 'post' && (space?.site_id !== 'anime' || !(Number(it.detail?.arc_ord) >= 1))) throw this.err('spoiler_invalid');
      if (it.action === 'hide' && content && content.status !== 'visible' && content.status !== 'held') throw this.err('action_invalid');
      if (it.action === 'delete' && content && content.status === 'deleted') throw this.err('action_invalid');
      if (it.action === 'restore' && content && content.status !== 'hidden') throw this.err('action_invalid');
      if (it.action === 'approve' && content && content.status !== 'held') throw this.err('action_invalid');
      if ((it.action === 'report_dismiss' || it.action === 'escalate') && a.p_report == null && tt !== 'appeal') throw this.err('action_invalid');
      if (it.action === 'feature' && (!content || (content as CmPostRow).status !== 'visible')) throw this.err('action_invalid');
    }
    // ---- who the target is: a staff member of equal or higher rank, or the owner, is protected
    if (user && user !== a.p_actor) {
      // A moderator on probation is still a moderator for protection (a moderator cannot sanction a moderator).
      const base = this.rank(this.roleIn(space?.id ?? null, user));
      const isMod = !!space && this.activeMember(space.id, user)?.role === 'moderator';
      const targetRank = isMod ? Math.max(base, ROLE_RANK.moderator) : base;
      const userActs = items.some((i) => FakeCommunity.USER_SANCTION.includes(i.action) || ['hide', 'delete'].includes(i.action));
      if (targetRank >= ROLE_RANK.probation && userActs && (targetRank >= actorRank || this.globalRole(user) === 'owner')) throw this.err('target_protected');
    }
    if (user === a.p_actor && items.some((i) => ['mute', 'ban', 'community_mute', 'community_ban', 'warn', 'age_hold'].includes(i.action))) throw this.err('target_protected');
    if (restricting.length) {
      const rule = a.p_rule ?? null;
      if (!rule || !RULE_CODES.includes(rule)) throw this.err('rule_required');
      const extra = rule.startsWith('S') ? Number(rule.slice(1)) : 0;
      if (extra && (!space || extra > space.rules_extra.length)) throw this.err('rule_required');
      if (!a.p_reason?.trim()) throw this.err('reason_required');
      if (a.p_reason.length > SIZES.reason) throw this.err('too_long', { limit: SIZES.reason });
    }
    // ---- effects
    const fx = effectsEmpty();
    const bundle = this.next('bundles');
    const role = this.actorRole(space?.id ?? null, a.p_actor);
    const ids: Id[] = [];
    let first: CmModActionRow | undefined;
    for (const it of items) {
      const row = this.modApply({
        actor: a.p_actor, role, site, space: space?.id ?? null, action: it.action, targetType: tt, targetId: a.p_target_id, targetUser: user,
        rule: a.p_rule ?? null, reason: a.p_reason ?? null, automated: false, durationS: it.duration_s ?? null, report: a.p_report ?? null, appeal: tt === 'appeal' ? Number(a.p_target_id) : null, bundle,
        detail: { ...(it.detail ?? {}) },
      }, fx);
      first ??= row;
      ids.push(row.id);
    }
    const mem = space ? this.memberRow(space.id, a.p_actor) : undefined;
    if (mem) mem.last_staff_action_at = this.iso();
    // ---- reports of the target are resolved together
    if (a.p_report != null) {
      const rep = this.must(this.reports.find((r) => r.id === a.p_report), 'not_found');
      const status = items.some((i) => i.action === 'report_dismiss') ? 'dismissed' : items.some((i) => i.action === 'escalate') ? 'escalated' : 'actioned';
      const cluster = this.reports.filter((r) => r.id === rep.id || (r.target_type === rep.target_type && r.target_id === rep.target_id && r.status === 'open'));
      for (const r of cluster) {
        r.status = status; r.resolved_by = a.p_actor; r.resolved_at = this.iso(); r.action_id = first?.id ?? null;
        if (status === 'dismissed' && r.reporter_id) this.checkReporterReliability(r.reporter_id);
      }
      if (status === 'escalated') (fx.alerts ??= []).push({ kind: 'escalation', space_id: space?.id ?? null, ref: `report:${rep.id}` });
    }
    let noticeId: Id | null = null;
    if (restricting.length && user) {
      noticeId = bundle;
      this.notify(user, 'cm_mod', site, `mod:bundle:${bundle}`, null, `bundle:${bundle}`, { bundle_id: bundle, ...(space ? { space_id: space.id } : {}) }, fx);
    }
    const heavy = items.some((i) => (i.action === 'mute' && (i.duration_s ?? 0) >= 86400) || i.action === 'community_mute' && (i.duration_s ?? 0) >= 86400 || i.action === 'ban' || i.action === 'community_ban' || (i.action === 'delete' && tt === 'post') || (i.action === 'hide' && tt === 'post'));
    return { bundle_id: bundle, action_ids: ids, notice_id: noticeId, notify_email: noticeId !== null && heavy, target_user: user, effects: fx };
  }

  /** Reporter reliability (9.3): the last 10 reports all dismissed pauses reporting 7 days. */
  private checkReporterReliability(reporter: Uuid): void {
    const last = this.reports.filter((r) => r.reporter_id === reporter && r.source === 'fan').sort((x, y) => this.t(y.created_at) - this.t(x.created_at) || y.id - x.id).slice(0, LIMITS.reportPauseAfter);
    if (last.length === LIMITS.reportPauseAfter && last.every((r) => r.status === 'dismissed')) {
      const prof = this.cmProfiles.get(reporter);
      if (prof) prof.reports_paused_until = this.iso(this.ms + LIMITS.reportPauseDays * DAY);
    }
  }

  rpc_cm_mod_undo(a: RpcArgs<'cm_mod_undo'>): RpcResult<'cm_mod_undo'> {
    this.pre(a.p_actor);
    const rows = this.actions.filter((r) => r.bundle_id === a.p_bundle && !r.detail.undo_of);
    if (!rows.length || rows.some((r) => r.actor_id !== a.p_actor)) throw this.err('not_found');
    if (this.actions.some((r) => r.detail.undo_of === a.p_bundle)) throw this.err('action_invalid');
    if (this.ms - this.t(rows[0]!.at) > UNDO_WINDOW_SECONDS * MS) throw this.err('undo_expired');
    const fx = effectsEmpty();
    const bundle = this.next('bundles');
    const reverse: Partial<Record<ModAction, ModAction>> = { hide: 'restore', delete: 'restore', mute: 'unmute', ban: 'unban', community_mute: 'lift', community_ban: 'lift', age_hold: 'lift', lock: 'unlock', warn: 'warn' };
    for (const r of rows) {
      const rev = reverse[r.action];
      if (!rev) throw this.err('action_invalid');
      if (r.action === 'warn') continue;
      this.modApply({
        actor: a.p_actor, role: r.actor_role, site: r.site_id, space: r.space_id, action: rev, targetType: r.target_type, targetId: r.target_id, targetUser: r.target_user, rule: null,
        reason: null, automated: false, durationS: null, report: null, appeal: null, bundle, detail: { undo_of: a.p_bundle },
      }, fx);
    }
    // The notice is retracted: the fan never sees a notice that was undone within the window.
    for (let i = this.notifications.length - 1; i >= 0; i--) if (this.notifications[i]!.payload.bundle_id === a.p_bundle && this.notifications[i]!.type === 'cm_mod') this.notifications.splice(i, 1);
    return { bundle_id: bundle, effects: fx };
  }

  rpc_cm_queue_claim(a: RpcArgs<'cm_queue_claim'>): RpcResult<'cm_queue_claim'> {
    this.pre(a.p_actor);
    const assigned: Id[] = []; const taken: Array<{ report_id: Id; handle: string }> = [];
    for (const id of a.p_report_ids) {
      const r = this.must(this.reports.find((x) => x.id === id), 'not_found');
      if (this.rank(this.roleIn(r.space_id, a.p_actor)) < ROLE_RANK.probation) throw this.err('forbidden', { reason: 'not_staff' });
      if (r.assigned_to && r.assigned_to !== a.p_actor) taken.push({ report_id: id, handle: this.handleOf(r.assigned_to) ?? '' });
      else { r.assigned_to = a.p_actor; assigned.push(id); }
    }
    return { assigned, taken_by: taken };
  }

  rpc_cm_member_note(a: RpcArgs<'cm_member_note'>): RpcResult<'cm_member_note'> {
    this.pre(a.p_actor);
    const sp = this.space(a.p_space);
    if (this.rank(this.roleIn(sp.id, a.p_actor)) < ROLE_RANK.moderator) throw this.err('forbidden');
    this.must(this.memberRow(sp.id, a.p_user), 'not_found');
    if (!a.p_body.trim() || a.p_body.length > SIZES.note) throw this.err('body_invalid');
    const n = { id: this.next('notes'), space_id: sp.id, user_id: a.p_user, author_id: a.p_actor, body: a.p_body, created_at: this.iso() };
    this.notes.push(n);
    return { note_id: n.id };
  }

  // ---- appeals (corrections 2 and 3)

  private bundleRows(bundle: Id): CmModActionRow[] { return this.actions.filter((r) => r.bundle_id === bundle && !r.detail.undo_of); }
  private bundleVoid(bundle: Id): boolean { return this.actions.some((r) => r.detail.undo_of === bundle); }

  /** Who decides: the lowest-ranked staff member, not an actor of the decision, with a power at least equal to the action (never a probation moderator). */
  private pickDecider(rows: CmModActionRow[], appellant: Uuid): Uuid {
    const space = rows[0]?.space_id ?? null;
    const actors = new Set(rows.map((r) => r.actor_id).filter((x): x is Uuid => !!x));
    const actorRank = Math.max(0, ...rows.map((r) => (r.actor_role === 'system' ? 0 : ROLE_RANK[r.actor_role])));
    const required = Math.max(...rows.map((r) => {
      if (r.action === 'gif_block') return ROLE_RANK.global_admin;
      if (r.action === 'community_mute' || r.action === 'community_ban') return ROLE_RANK.global_admin;
      if (r.action === 'age_hold') return ROLE_RANK.space_admin;
      if (r.action === 'ban') return r.duration_s == null ? ROLE_RANK.space_admin : ROLE_RANK.moderator;
      return ROLE_RANK.moderator;
    }));
    const need = Math.max(ROLE_RANK.moderator, required, actorRank >= ROLE_RANK.space_admin ? Math.min(actorRank + 1, ROLE_RANK.owner) : 0);
    const pool = uniq([...this.staff.map((s) => s.user_id), ...this.members.filter((m) => m.status === 'active' && m.role !== 'member' && (space === null || m.space_id === space)).map((m) => m.user_id)])
      .filter((u) => u !== appellant && !actors.has(u) && !this.profiles.get(u)?.team && this.rank(this.roleIn(space, u)) >= need);
    const load = (u: Uuid): number => this.appeals.filter((p) => p.assigned_to === u && p.status === 'open').length;
    pool.sort((x, y) => this.rank(this.roleIn(space, x)) - this.rank(this.roleIn(space, y)) || load(x) - load(y) || x.localeCompare(y));
    const pick = pool[0] ?? this.staff.find((s) => s.role === 'owner')?.user_id ?? this.staff[0]?.user_id;
    return this.must(pick, 'not_found');
  }

  rpc_cm_appeal(a: RpcArgs<'cm_appeal'>): RpcResult<'cm_appeal'> {
    this.pre(a.p_actor);
    const rows = this.bundleRows(a.p_bundle).filter((r) => RESTRICTING_ACTIONS.includes(r.action));
    if (!rows.length || this.bundleVoid(a.p_bundle) || !rows.some((r) => r.target_user === a.p_actor)) throw this.err('not_your_notice');
    const mine = rows.filter((r) => r.target_user === a.p_actor);
    if (this.ms - this.t(mine[0]!.at) > APPEAL_WINDOW_DAYS * DAY) throw this.err('appeal_expired');
    if (this.appeals.some((p) => p.bundle_id === a.p_bundle && p.user_id === a.p_actor)) throw this.err('appeal_exists');
    if (!a.p_body.trim()) throw this.err('body_invalid');
    if (a.p_body.length > SIZES.appeal) throw this.err('too_long', { limit: SIZES.appeal });
    const ownerDecision = mine.some((r) => r.actor_role === 'owner');
    const assignee = ownerDecision ? this.must(this.staff.find((s) => s.role === 'owner')?.user_id, 'not_found') : this.pickDecider(mine, a.p_actor);
    const row: CmAppealRow = {
      id: this.next('appeals'), bundle_id: a.p_bundle, action_id: mine[0]!.id, user_id: a.p_actor, body: a.p_body, status: 'open', assigned_to: assignee,
      due_at: this.iso(this.ms + APPEAL_DECIDE_DAYS * DAY), decided_by: null, decided_at: null, decision_note: null, created_at: this.iso(), owner_decision: ownerDecision,
    };
    this.appeals.push(row);
    return { appeal_id: row.id, assigned_to: assignee, due_at: row.due_at };
  }

  rpc_cm_appeal_decide(a: RpcArgs<'cm_appeal_decide'>): RpcResult<'cm_appeal_decide'> {
    this.pre(a.p_actor);
    const ap = this.must(this.appeals.find((p) => p.id === a.p_appeal), 'not_found');
    if (ap.status !== 'open') throw this.err('appeal_closed');
    const orig = this.bundleRows(ap.bundle_id).filter((r) => r.target_user === ap.user_id);
    if (orig.some((r) => r.actor_id === a.p_actor) && !(ap.owner_decision && this.globalRole(a.p_actor) === 'owner')) throw this.err('forbidden', { reason: 'own_decision' });
    const rankNow = this.rank(this.roleIn(orig[0]?.space_id ?? null, a.p_actor));
    if (rankNow < ROLE_RANK.moderator) throw this.err('forbidden', { reason: rankNow === ROLE_RANK.probation ? 'probation' : 'not_staff' });
    if (ap.assigned_to !== a.p_actor && this.globalRole(a.p_actor) !== 'owner') throw this.err('forbidden', { reason: 'not_assigned' });
    if (!a.p_note.trim()) throw this.err('note_required');
    if (a.p_note.length > SIZES.note) throw this.err('too_long', { limit: SIZES.note });
    const fx = effectsEmpty();
    const space = orig[0]?.space_id ?? null;
    const site = orig[0]?.site_id ?? 'kpop';
    const bundle = this.next('bundles');
    const role = this.actorRole(space, a.p_actor);
    const restored: ModAction[] = [];
    ap.status = a.p_outcome; ap.decided_by = a.p_actor; ap.decided_at = this.iso(); ap.decision_note = a.p_note;
    this.audit({ actor: a.p_actor, role, site, space, action: 'appeal_decide', targetType: 'appeal', targetId: String(ap.id), targetUser: ap.user_id, reason: a.p_note, appeal: ap.id, bundle, detail: { outcome: a.p_outcome } });
    if (a.p_outcome === 'reversed') {
      const back = (action: ModAction, r: CmModActionRow): void => {
        this.modApply({ actor: a.p_actor, role, site, space: r.space_id, action, targetType: r.target_type, targetId: r.target_id, targetUser: r.target_user, rule: null, reason: a.p_note, automated: false, durationS: null, report: null, appeal: ap.id, bundle, detail: {} }, fx);
        restored.push(action);
      };
      for (const r of orig) {
        if (r.action === 'hide' || r.action === 'delete') back('restore', r);
        else if (r.action === 'mute') back('unmute', r);
        else if (r.action === 'ban') back('unban', r);
        else if (r.action === 'community_mute' || r.action === 'community_ban' || r.action === 'age_hold') back('lift', r);
        else if (r.action === 'gif_block') {
          const blockId = Number(r.detail.block_id);
          const blk = this.gifBlocks.find((b) => b.id === blockId && !b.lifted_at);
          if (blk) {
            blk.lifted_at = this.iso(); blk.lifted_by = a.p_actor;
            const media = this.gifMedia.find((g) => g.provider === blk.provider && g.gif_id === blk.gif_id);
            if (media) media.blocked = false;
            this.audit({ actor: a.p_actor, role, site, space: r.space_id, action: 'gif_unblock', targetType: 'gif', targetId: `${blk.provider}:${blk.gif_id}`, appeal: ap.id, bundle });
            restored.push('gif_unblock');
          }
        }
      }
    }
    this.notify(ap.user_id, 'cm_appeal', site, `appeal:${ap.id}`, null, `appeal:${ap.id}`, { appeal_id: ap.id, bundle_id: ap.bundle_id, ...(space ? { space_id: space } : {}) }, fx);
    return { appeal_id: ap.id, status: a.p_outcome, restored, bundle_id: bundle, target_user: ap.user_id, effects: fx };
  }

  // ---- notices and the fan's own safety views

  rpc_cm_my_notice(a: RpcArgs<'cm_my_notice'>, viewer: Uuid | null): RpcResult<'cm_my_notice'> {
    return this.noticeFor(this.must(viewer, 'unauthorized'), a.p_id);
  }

  /** The statement of a notice for the staff side (the heavy-case email): the actor is staff of the space of the notice, or global staff. */
  rpc_cm_notice_of(a: RpcArgs<'cm_notice_of'>): RpcResult<'cm_notice_of'> {
    this.pre(a.p_actor);
    const head = this.bundleRows(a.p_id).find((r) => r.target_user === a.p_user && RESTRICTING_ACTIONS.includes(r.action));
    if (!head || this.bundleVoid(a.p_id)) throw this.err('not_your_notice');
    if (this.staffRank(a.p_actor, head.space_id) < ROLE_RANK.probation) throw this.err('forbidden', { reason: 'not_staff' });
    return this.noticeFor(a.p_user, a.p_id);
  }

  private noticeFor(v: Uuid, id: Id): CmNotice {
    const rows = this.bundleRows(id).filter((r) => r.target_user === v && RESTRICTING_ACTIONS.includes(r.action));
    if (!rows.length || this.bundleVoid(id)) throw this.err('not_your_notice');
    const head = rows[0]!;
    const space = head.space_id ? this.spaces.find((s) => s.id === head.space_id) ?? null : null;
    const content = head.target_id ? this.contentRow(head.target_type, head.target_id) : undefined;
    const channel = content && 'channel_id' in content ? this.channels.find((c) => c.id === (content as CmMessageRow).channel_id) : undefined;
    const report = head.report_id ? this.reports.find((r) => r.id === head.report_id) : undefined;
    const ap = this.appeals.find((p) => p.bundle_id === id && p.user_id === v);
    const expired = this.ms - this.t(head.at) > APPEAL_WINDOW_DAYS * DAY;
    const sanc = this.sanctions.filter((s) => rows.some((r) => r.id === s.action_id));
    const active = sanc.filter((s) => !s.lifted_at && (s.ends_at === null || this.t(s.ends_at) > this.ms));
    const gifBlock = head.action === 'gif_block';
    const notice: CmNotice = {
      id: id, at: head.at, site_id: head.site_id, space: space ? { id: space.id, slug: space.slug, name: space.name, fandom_name: space.fandom_name } : null,
      channel: channel ? { id: channel.id, slug: channel.slug } : null,
      what: rows.map((r) => ({ action: r.action, duration_s: r.duration_s, ends_at: r.duration_s == null ? null : this.iso(this.t(r.at) + r.duration_s * MS) })),
      rule: rows.map((r) => r.rule).find(Boolean) ?? null, reason: head.reason ?? '',
      how: rows.some((r) => r.automated) ? 'auto_reports' : report?.source === 'filter' ? 'filter_then_moderator' : 'moderator',
      content: gifBlock ? { kind: 'gif', text: String(head.detail.alt ?? ''), gif: null } : content ? {
        kind: head.target_type === 'post' ? 'post' : head.target_type === 'comment' ? 'comment' : 'message',
        text: head.target_type === 'post' ? (content as CmPostRow).body_text : (content as CmMessageRow).body, gif: head.target_type === 'post' ? null : (content as CmMessageRow).gif,
        ...(head.target_type === 'post' ? { title: (content as CmPostRow).title } : {}),
      } : null,
      appeal: {
        state: ap ? (ap.status === 'open' ? 'sent' : ap.status) : expired ? 'expired' : 'open', can_appeal: !ap && !expired, until: this.iso(this.t(head.at) + APPEAL_WINDOW_DAYS * DAY),
        appeal_id: ap?.id ?? null, sent_at: ap?.created_at ?? null, decided_at: ap?.decided_at ?? null, note: ap?.decision_note ?? null,
        owner_decision: ap ? ap.owner_decision === true : rows.some((r) => r.actor_role === 'owner'),
      },
      active_until: active.length ? (active.some((s) => s.ends_at === null) ? null : this.iso(Math.max(...active.map((s) => this.t(s.ends_at))))) : null,
      lifted: sanc.length > 0 && sanc.every((s) => !!s.lifted_at), automated: rows.some((r) => r.automated),
    };
    return notice;
  }

  rpc_cm_my_reports(_a: Record<string, never>, viewer: Uuid | null): RpcResult<'cm_my_reports'> {
    const v = this.must(viewer, 'unauthorized');
    const month = this.iso().slice(0, 7);
    const mine = this.reports.filter((r) => r.reporter_id === v && r.created_at.slice(0, 7) === month);
    return { total: mine.length, led_to_action: mine.filter((r) => r.status === 'actioned').length, month, items: mine.map((r) => ({ id: r.id, reason: r.reason, status: r.status, at: r.created_at })) };
  }

  rpc_cm_my_blocks(_a: Record<string, never>, viewer: Uuid | null): RpcResult<'cm_my_blocks'> {
    const v = this.must(viewer, 'unauthorized');
    return { blocks: this.blocks.filter((b) => b.user_id === v).map((b) => ({ user: this.author(b.other_id, null)!, kind: b.kind, at: b.created_at })) };
  }

  // =========================================================================================
  // GIFs (17.5)

  rpc_cm_gif_gate(a: RpcArgs<'cm_gif_gate'>): RpcResult<'cm_gif_gate'> {
    this.pre(a.p_actor);
    const sp = this.space(a.p_space);
    if (!this.cmProfiles.get(a.p_actor)?.onboarded_at) return { gate: 'not_onboarded' };
    const s = this.activeSanction(a.p_actor, sp.id);
    if (s && (s.kind === 'ban' || s.kind === 'age_hold')) return { gate: 'banned' };
    if (s) return { gate: 'muted' };
    if (this.roleIn(sp.id, a.p_actor) === null) return { gate: 'not_member' };
    if (a.p_channel != null && this.channel(a.p_channel).kind === 'mod') return { gate: 'mod_room' };
    if (this.tierOf(sp.id, a.p_actor) === 'new') return { gate: 'new_member' };
    return { gate: 'ok' };
  }

  rpc_cm_gif_media_upsert(a: RpcArgs<'cm_gif_media_upsert'>): RpcResult<'cm_gif_media_upsert'> {
    if (a.p_rows.length > 50) throw this.err('body_invalid');
    for (const r of a.p_rows) {
      const urls = [r.thumb_url, r.thumb_loop_url, r.still_url, r.loop_url, ...(r.webm_url ? [r.webm_url] : [])];
      if (!GIF_ID_RE.test(r.gif_id) || (r.provider !== 'klipy' && r.provider !== 'fixture') || r.w < 16 || r.w > 4000 || r.h < 16 || r.h > 4000
        || urls.some((u) => !new RegExp(`^https://(${GIF_MEDIA_HOSTS[r.provider].map((h) => h.replace(/\./g, '\\.')).join('|')})/`).test(u)) || (r.title ?? '').length > 200 || r.tags.length > 20) throw this.err('gif_invalid');
    }
    for (const r of a.p_rows) {
      const ex = this.gifMedia.find((g) => g.provider === r.provider && g.gif_id === r.gif_id);
      if (ex) Object.assign(ex, r, { gone_at: null });
      else this.gifMedia.push({ id: this.next('gifMedia'), ...r, sent_count: 0, last_sent_at: null, blocked: false, gone_at: null });
    }
    return { upserted: a.p_rows.length };
  }

  rpc_cm_gif_block(a: RpcArgs<'cm_gif_block'>): RpcResult<'cm_gif_block'> {
    this.pre(a.p_actor);
    const home = this.members.filter((m) => m.user_id === a.p_actor && m.status === 'active').map((m) => this.roleIn(m.space_id, m.user_id));
    const top = Math.max(this.rank(this.globalRole(a.p_actor)), ...home.map((r) => this.rank(r)));
    if (top < ROLE_RANK.moderator) throw this.err('forbidden', { reason: top === ROLE_RANK.probation ? 'probation' : 'not_staff' });
    if (!a.p_rule || !RULE_CODES.includes(a.p_rule)) throw this.err('rule_required');
    if (!a.p_reason.trim()) throw this.err('reason_required');
    if (a.p_reason.length > SIZES.reason) throw this.err('too_long', { limit: SIZES.reason });
    if (!GIF_ID_RE.test(a.p_gif_id)) throw this.err('gif_invalid');
    const media = this.must(this.gifMedia.find((g) => g.provider === a.p_provider && g.gif_id === a.p_gif_id), 'gif_invalid');
    const fx = effectsEmpty();
    const authors = new Map<Uuid, Id>();
    const channels = new Set<Id>();
    let places = 0;
    const same = (g: GifStored | null): boolean => !!g && !('removed' in g) && g.p === a.p_provider && g.id === a.p_gif_id;
    const tomb: GifStored = { removed: true, p: a.p_provider, id: a.p_gif_id };
    const hit = (uid: Uuid | null, spaceId: Id): void => { places += 1; if (uid) authors.set(uid, spaceId); };
    for (const m of this.messages) if (same(m.gif)) { m.gif = tomb; channels.add(m.channel_id); hit(m.author_id, m.space_id); }
    for (const c of this.comments) if (same(c.gif)) { c.gif = tomb; hit(c.author_id, c.space_id); }
    for (const p of this.posts) {
      let touched = false;
      for (const n of (p.body?.content ?? []) as Array<{ type?: string; attrs?: Record<string, unknown> }>) {
        if (n.type === 'gif' && n.attrs && n.attrs.id === a.p_gif_id && n.attrs.p === a.p_provider && !n.attrs.removed) { n.attrs = { removed: true, p: a.p_provider, id: a.p_gif_id }; touched = true; places += 1; }
      }
      if (touched && p.author_id) authors.set(p.author_id, p.space_id);
    }
    media.blocked = true;
    let block = this.gifBlocks.find((b) => b.kind === 'gif' && b.provider === a.p_provider && b.gif_id === a.p_gif_id && !b.lifted_at);
    if (!block) {
      block = { id: this.next('gifBlocks'), kind: 'gif', provider: a.p_provider, gif_id: a.p_gif_id, term: null, rule: a.p_rule, reason: a.p_reason, places_removed: 0, action_id: null, created_by: a.p_actor, created_at: this.iso(), lifted_at: null, lifted_by: null };
      this.gifBlocks.push(block);
    }
    block.places_removed += places;
    const role = this.actorRole(null, a.p_actor);
    const rows = [...authors.entries()];
    if (!rows.length) rows.push([a.p_actor, 0]);
    let firstBundle = 0;
    for (const [uid, spaceId] of rows) {
      const bundle = this.next('bundles');
      firstBundle ||= bundle;
      const sp = spaceId ? this.space(spaceId) : undefined;
      const row = this.audit({
        actor: a.p_actor, role, site: sp?.site_id ?? 'kpop', space: sp?.id ?? null, action: 'gif_block', targetType: 'gif', targetId: `${a.p_provider}:${a.p_gif_id}`,
        targetUser: authors.size ? uid : null, rule: a.p_rule, reason: a.p_reason, report: a.p_report ?? null, bundle, detail: { block_id: block.id, alt: media.title ?? '', places },
      });
      block.action_id ??= row.id;
      if (authors.size) this.notify(uid, 'cm_mod', row.site_id, `mod:bundle:${bundle}`, null, `bundle:${bundle}`, { bundle_id: bundle, ...(sp ? { space_id: sp.id } : {}) }, fx);
    }
    if (a.p_report != null) {
      const rep = this.reports.find((r) => r.id === a.p_report);
      if (rep) { rep.status = 'actioned'; rep.resolved_by = a.p_actor; rep.resolved_at = this.iso(); rep.action_id = block.action_id; }
    }
    fx.gif_channels = [...channels].slice(0, 50);
    return { block_id: block.id, places, channels: [...channels], authors: authors.size, bundle_id: firstBundle, effects: fx };
  }

  rpc_cm_gif_unblock(a: RpcArgs<'cm_gif_unblock'>): RpcResult<'cm_gif_unblock'> {
    this.pre(a.p_actor);
    if (this.rank(this.globalRole(a.p_actor)) < ROLE_RANK.global_admin) throw this.err('forbidden');
    const b = this.must(this.gifBlocks.find((x) => x.id === a.p_block && x.kind === 'gif'), 'not_found');
    if (b.lifted_at) throw this.err('action_invalid');
    b.lifted_at = this.iso(); b.lifted_by = a.p_actor;
    const media = this.gifMedia.find((g) => g.provider === b.provider && g.gif_id === b.gif_id);
    if (media) media.blocked = false;
    this.audit({ actor: a.p_actor, role: this.actorRole(null, a.p_actor), site: 'kpop', space: null, action: 'gif_unblock', targetType: 'gif', targetId: `${b.provider}:${b.gif_id}`, bundle: this.next('bundles') });
    return { ok: true };
  }

  rpc_cm_gif_term_upsert(a: RpcArgs<'cm_gif_term_upsert'>): RpcResult<'cm_gif_term_upsert'> {
    this.pre(a.p_actor);
    if (this.rank(this.globalRole(a.p_actor)) < ROLE_RANK.global_admin) throw this.err('forbidden');
    const term = norm(a.p_term);
    if (!term || term.length > 50) throw this.err('body_invalid');
    const live = this.gifBlocks.find((b) => b.kind === 'term' && b.term === term && !b.lifted_at);
    if (a.p_on && !live) this.gifBlocks.push({ id: this.next('gifBlocks'), kind: 'term', provider: null, gif_id: null, term, rule: null, reason: null, places_removed: 0, action_id: null, created_by: a.p_actor, created_at: this.iso(), lifted_at: null, lifted_by: null });
    if (!a.p_on && live) { live.lifted_at = this.iso(); live.lifted_by = a.p_actor; }
    this.audit({ actor: a.p_actor, role: this.actorRole(null, a.p_actor), site: 'kpop', space: null, action: 'filter_update', targetType: 'filter', targetId: `gif_term:${term}`, bundle: this.next('bundles'), detail: { on: a.p_on } });
    return { ok: true };
  }

  rpc_cm_gif_blocklist(): RpcResult<'cm_gif_blocklist'> {
    return {
      ids: this.gifBlocks.filter((b) => b.kind === 'gif' && !b.lifted_at).map((b) => `${b.provider}:${b.gif_id}`),
      terms: this.gifBlocks.filter((b) => b.kind === 'term' && !b.lifted_at).map((b) => b.term!),
    };
  }

  rpc_cm_gif_block_list(a: RpcArgs<'cm_gif_block_list'>): RpcResult<'cm_gif_block_list'> {
    this.pre(a.p_actor);
    this.needRank(a.p_actor, null, 'global_admin');
    return {
      blocks: this.gifBlocks.filter((b) => !b.lifted_at).map((b) => {
        const media = b.kind === 'gif' ? this.gifMedia.find((g) => g.provider === b.provider && g.gif_id === b.gif_id) : undefined;
        return {
          id: b.id, kind: b.kind, provider: b.provider, gif_id: b.gif_id, term: b.term, title: media?.title ?? null, still_url: media?.still_url ?? null, rule: b.rule, reason: b.reason,
          places_removed: b.places_removed, created_by: b.created_by ? { id: b.created_by, handle: this.handleOf(b.created_by) ?? '' } : null, created_at: b.created_at,
        };
      }),
    };
  }

  rpc_cm_rate_take(a: RpcArgs<'cm_rate_take'>): RpcResult<'cm_rate_take'> {
    this.pre(a.p_actor);
    const lim = GIF_BUCKET_LIMITS[a.p_bucket as GifBucket];
    if (!lim || a.p_window_s < 1 || a.p_max < 1) throw this.err('body_invalid');
    const start = Math.floor(this.ms / (a.p_window_s * MS)) * a.p_window_s * MS;
    const key = this.iso(start);
    let row = this.rateBuckets.find((r) => r.user_id === a.p_actor && r.bucket === a.p_bucket && r.window_start === key);
    if (!row) { row = { id: this.next('rateBuckets'), user_id: a.p_actor, bucket: a.p_bucket, window_start: key, hits: 0 }; this.rateBuckets.push(row); }
    row.hits += 1;
    return { retry_after: row.hits > a.p_max ? Math.max(1, Math.ceil((start + a.p_window_s * MS - this.ms) / MS)) : 0 };
  }

  // =========================================================================================
  // Space administration

  private needRank(actor: Uuid, spaceId: Id | null, role: RankedRole): void {
    if (this.rank(this.roleIn(spaceId, actor)) < ROLE_RANK[role]) throw this.err('forbidden', { reason: 'role' });
  }

  rpc_cm_space_create(a: RpcArgs<'cm_space_create'>): RpcResult<'cm_space_create'> {
    this.pre(a.p_actor);
    if (this.globalRole(a.p_actor) !== 'owner') throw this.err('forbidden', { reason: 'owner_only' });
    if (!SPACE_SLUG_RE.test(a.p_slug)) throw this.err('slug_invalid');
    // A Lounge is the one space whose slug is the reserved word `lounge` (3.2); a fandom space may never take a reserved word.
    if (a.p_kind === 'lounge' ? a.p_slug !== 'lounge' : (RESERVED_SLUGS as readonly string[]).includes(a.p_slug)) throw this.err(a.p_kind === 'lounge' ? 'slug_invalid' : 'slug_reserved');
    if (this.spaces.some((s) => s.site_id === a.p_site && s.slug === a.p_slug)) throw this.err('slug_taken');
    if (!a.p_name.trim() || a.p_name.length > SIZES.nameMax || (a.p_fandom_name ?? '').length > SIZES.fandomName || (a.p_tagline ?? '').length > SIZES.tagline || (a.p_welcome ?? '').length > SIZES.welcome) throw this.err('body_invalid');
    let group: number | null = null;
    if (a.p_kind === 'fandom') {
      const g = this.must(this.groups.find((x) => x.id === a.p_group_id && x.site_id === a.p_site), 'target_unknown');
      if (this.spaces.some((s) => s.kind === 'fandom' && s.group_id === g.id)) throw this.err('group_taken');
      group = g.id;
    } else if (a.p_site !== 'hub' && a.p_group_id == null) throw this.err('target_unknown');
    else group = a.p_group_id ?? null;
    const sp: CmSpaceRow = {
      id: this.next('spaces'), site_id: a.p_site, kind: a.p_kind, group_id: group, slug: a.p_slug, name: a.p_name, fandom_name: a.p_fandom_name ?? null, tagline: a.p_tagline ?? null,
      welcome: a.p_welcome ?? null, color: a.p_color ?? null, text_color: a.p_text_color ?? null, status: 'planned', access: a.p_access ?? 'invite', rules_extra: [], rules_extra_pending: null,
      settings: { join_notices: true, default_tab: 'posts' }, member_count: 0, last_activity_at: null, opened_at: null, rested_at: null, created_by: a.p_actor, created_at: this.iso(), updated_at: this.iso(),
    };
    this.spaces.push(sp);
    const mk = (kind: ChannelKind, slug: string, name: string, sort: number, read: CmChannelRow['read_role']): CmChannelRow => {
      const c: CmChannelRow = {
        id: this.next('channels'), space_id: sp.id, kind, slug, name, topic: null, sort, status: 'open', read_role: read, min_write_role: kind === 'mod' ? 'moderator' : 'member', slow_mode_s: 0,
        slow_temp_s: null, slow_temp_until: null, slow_temp_new_only: false, locked_until: null, spoiler_room: false, starts_at: null, ends_at: null, last_seq: 0, last_message_at: null, created_by: a.p_actor,
        created_at: this.iso(), updated_at: this.iso(),
      };
      this.channels.push(c);
      return c;
    };
    const made = [mk('board', 'posts', 'Posts', 0, 'public'), mk('chat', 'general', 'general', 1, 'member')];
    if (a.p_kind === 'lounge' && !this.channels.some((c) => c.kind === 'mod' && this.space(c.space_id).site_id === a.p_site)) made.push(mk('mod', 'mods', 'mods', 9, 'staff'));
    this.audit({ actor: a.p_actor, role: 'owner', site: a.p_site, space: sp.id, action: 'space_create', targetType: 'space', targetId: String(sp.id), bundle: this.next('bundles') });
    return { space: sp, channels: made };
  }

  rpc_cm_space_set_status(a: RpcArgs<'cm_space_set_status'>): RpcResult<'cm_space_set_status'> {
    this.pre(a.p_actor);
    if (this.globalRole(a.p_actor) !== 'owner') throw this.err('forbidden', { reason: 'owner_only' });
    const sp = this.space(a.p_space);
    const fx = effectsEmpty();
    const from = sp.status; const to = a.p_status;
    const legal = (from === 'planned' && (to === 'open' || to === 'closed')) || (from === 'open' && (to === 'resting' || to === 'closed')) || (from === 'resting' && (to === 'open' || to === 'closed'));
    if (to !== from && !legal) throw this.err('action_invalid');
    if (to === 'open' && from !== 'open') {
      const mods = this.members.filter((m) => m.space_id === sp.id && m.status === 'active' && m.role !== 'member' && !this.globalRole(m.user_id) && this.twoStep.has(m.user_id)).length; // CM-1b: a volunteer in probation counts, one without a verified two-step factor does not
      const need = sp.kind === 'fandom' || sp.site_id === 'hub' ? UNLOCK.mods : UNLOCK.loungeMods;
      if (mods < need) throw this.err('unlock_incomplete', { missing: [`moderators:${mods}/${need}`] });
    }
    sp.status = to; sp.updated_at = this.iso();
    if (a.p_access) sp.access = a.p_access;
    if (to === 'open' && from === 'planned') { sp.opened_at = this.iso(); for (const mm of this.members.filter((x) => x.space_id === sp.id && x.status === 'active')) this.awardFounding(mm.user_id, sp.id); }
    if (to === 'resting') sp.rested_at = this.iso();
    if (to !== from) {
      const action: ModAction = to === 'open' ? (from === 'resting' ? 'space_reopen' : 'space_open') : to === 'resting' ? 'space_rest' : 'space_close';
      this.audit({ actor: a.p_actor, role: 'owner', site: sp.site_id, space: sp.id, action, targetType: 'space', targetId: String(sp.id), bundle: this.next('bundles') });
      const who = to === 'open' && from === 'planned'
        ? this.requests.filter((r) => r.site_id === sp.site_id && !r.withdrawn_at && (r.group_id === sp.group_id && sp.group_id !== null || r.target === sp.slug)).map((r) => r.user_id)
        : to === 'resting' ? this.members.filter((m) => m.space_id === sp.id && m.status === 'active').map((m) => m.user_id) : [];
      for (const u of uniq(who)) this.notify(u, 'cm_space', sp.site_id, `space:${sp.id}:${to}`, null, `space:${sp.id}`, { space_id: sp.id, space_status: to }, fx);
    }
    return { space: sp, effects: fx };
  }

  rpc_cm_staff_set(a: RpcArgs<'cm_staff_set'>): RpcResult<'cm_staff_set'> {
    this.pre(a.p_actor);
    if (this.globalRole(a.p_actor) !== 'owner') throw this.err('forbidden', { reason: 'owner_only' });
    const target = this.must(this.profiles.get(a.p_user), 'not_found');
    if (target.team) throw this.err('team_account');
    const i = this.staff.findIndex((s) => s.user_id === a.p_user);
    if (a.p_role === null) {
      if (i < 0) return { ok: true };
      if (this.staff[i]!.role === 'owner') throw this.err('forbidden', { reason: 'owner_only' });
      this.staff.splice(i, 1);
    } else if (i >= 0) {
      if (this.staff[i]!.role === 'owner' || a.p_role === 'owner') throw this.err('forbidden', { reason: 'owner_only' });
      this.staff[i]!.role = a.p_role;
    } else {
      if (a.p_role === 'owner' && this.staff.some((s) => s.role === 'owner')) throw this.err('forbidden', { reason: 'owner_only' });
      this.staff.push({ id: this.next('staff'), user_id: a.p_user, role: a.p_role, granted_by: a.p_actor, granted_at: this.iso(), note: a.p_note ?? null });
    }
    this.audit({ actor: a.p_actor, role: 'owner', site: 'kpop', space: null, action: a.p_role ? 'role_grant' : 'role_revoke', targetType: 'member', targetId: a.p_user, targetUser: a.p_user, bundle: this.next('bundles'), detail: { role: a.p_role } });
    return { ok: true };
  }

  rpc_cm_user_by_handle(a: RpcArgs<'cm_user_by_handle'>): RpcResult<'cm_user_by_handle'> {
    this.pre(a.p_actor);
    this.needRank(a.p_actor, null, 'global_admin');
    const h = a.p_handle.trim().replace(/^@/, '').toLowerCase();
    const p = this.must([...this.profiles.values()].find((x) => x.handle.toLowerCase() === h), 'not_found');
    return { user: this.author(p.id, null)! };
  }

  rpc_cm_filter_upsert(a: RpcArgs<'cm_filter_upsert'>): RpcResult<'cm_filter_upsert'> {
    this.pre(a.p_actor);
    this.needRank(a.p_actor, null, 'global_admin');
    const term = norm(a.p_term);
    if (!term) throw this.err('body_invalid');
    const i = this.filterTerms.findIndex((t) => t.term === term && t.category === a.p_category);
    if (a.p_on) {
      const row: CmFilterTermRow = { id: i >= 0 ? this.filterTerms[i]!.id : this.next('filterTerms'), term, lang: a.p_lang, category: a.p_category, action: a.p_action, near_name: a.p_near_name ?? false, note: a.p_note ?? null, created_by: a.p_actor, created_at: this.iso() };
      if (i >= 0) this.filterTerms[i] = row; else this.filterTerms.push(row);
    } else if (i >= 0) this.filterTerms.splice(i, 1);
    this.audit({ actor: a.p_actor, role: this.actorRole(null, a.p_actor), site: 'kpop', space: null, action: 'filter_update', targetType: 'filter', targetId: `${a.p_category}:${term}`, bundle: this.next('bundles') });
    return { ok: true };
  }

  rpc_cm_link_upsert(a: RpcArgs<'cm_link_upsert'>): RpcResult<'cm_link_upsert'> {
    this.pre(a.p_actor);
    this.needRank(a.p_actor, null, 'global_admin');
    if (!/^[a-z0-9.-]+$/.test(a.p_domain)) throw this.err('body_invalid');
    const i = this.linkAllow.findIndex((l) => l.domain === a.p_domain && l.site_id === (a.p_site ?? null));
    if (a.p_on && i < 0) this.linkAllow.push({ id: this.next('linkAllow'), domain: a.p_domain, site_id: a.p_site ?? null, note: a.p_note ?? null, added_by: a.p_actor, added_at: this.iso() });
    if (!a.p_on && i >= 0) this.linkAllow.splice(i, 1);
    this.audit({ actor: a.p_actor, role: this.actorRole(null, a.p_actor), site: 'kpop', space: null, action: 'link_update', targetType: 'link', targetId: a.p_domain, bundle: this.next('bundles') });
    return { ok: true };
  }

  rpc_cm_rules_extra_approve(a: RpcArgs<'cm_rules_extra_approve'>): RpcResult<'cm_rules_extra_approve'> {
    this.pre(a.p_actor);
    if (this.globalRole(a.p_actor) !== 'owner') throw this.err('forbidden', { reason: 'owner_only' });
    const sp = this.space(a.p_space);
    if (!sp.rules_extra_pending) throw this.err('action_invalid');
    if (a.p_approve) sp.rules_extra = sp.rules_extra_pending;
    sp.rules_extra_pending = null; sp.updated_at = this.iso();
    this.audit({ actor: a.p_actor, role: 'owner', site: sp.site_id, space: sp.id, action: 'rules_update', targetType: 'space', targetId: String(sp.id), bundle: this.next('bundles'), detail: { approved: a.p_approve } });
    return { space: sp };
  }

  rpc_cm_application_decide(a: RpcArgs<'cm_application_decide'>): RpcResult<'cm_application_decide'> {
    this.pre(a.p_actor);
    if (this.globalRole(a.p_actor) !== 'owner') throw this.err('forbidden', { reason: 'owner_only' });
    const app = this.must(this.applications.find((x) => x.id === a.p_application), 'not_found');
    if (app.status === 'withdrawn') throw this.err('action_invalid');
    app.status = a.p_status; app.reviewed_by = a.p_actor; app.reviewed_at = this.iso(); app.note = a.p_note ?? null;
    return { application: app };
  }

  rpc_cm_channel_create(a: RpcArgs<'cm_channel_create'>): RpcResult<'cm_channel_create'> {
    this.pre(a.p_actor);
    const sp = this.space(a.p_space);
    this.needRank(a.p_actor, sp.id, 'space_admin');
    if (sp.status === 'closed') throw this.err('space_not_open');
    if (!CHANNEL_SLUG_RE.test(a.p_slug)) throw this.err('slug_invalid');
    if (this.channels.some((c) => c.space_id === sp.id && c.slug === a.p_slug)) throw this.err('slug_taken');
    if (!a.p_name.trim() || a.p_name.length > SIZES.channelName || (a.p_topic ?? '').length > SIZES.channelTopic) throw this.err('body_invalid');
    if (a.p_kind === 'event') {
      if (!a.p_starts_at || !a.p_ends_at) throw this.err('body_invalid');
      const span = this.t(a.p_ends_at) - this.t(a.p_starts_at);
      if (span <= 0 || span > SIZES.eventRoomMaxDays * DAY) throw this.err('duration_invalid');
      if (this.channels.some((c) => c.space_id === sp.id && c.kind === 'event' && c.status !== 'archived' && (!c.ends_at || this.t(c.ends_at) > this.ms))) throw this.err('limit_reached', { limit: 1 });
    } else {
      const chats = this.channels.filter((c) => c.space_id === sp.id && c.kind === 'chat').length;
      if (chats >= 1 && !this.extraRoomAllowed(sp)) throw this.err('limit_reached', { limit: SIZES.extraRoomMessagesPerDay });
    }
    const c: CmChannelRow = {
      id: this.next('channels'), space_id: sp.id, kind: a.p_kind, slug: a.p_slug, name: a.p_name, topic: a.p_topic ?? null, sort: 10 + this.channels.filter((x) => x.space_id === sp.id).length, status: 'open',
      read_role: 'member', min_write_role: a.p_min_write_role ?? 'member', slow_mode_s: 0, slow_temp_s: null, slow_temp_until: null, slow_temp_new_only: false, locked_until: null,
      spoiler_room: a.p_spoiler_room ?? false, starts_at: a.p_starts_at ?? null, ends_at: a.p_ends_at ?? null, last_seq: 0, last_message_at: null, created_by: a.p_actor, created_at: this.iso(), updated_at: this.iso(),
    };
    this.channels.push(c);
    this.audit({ actor: a.p_actor, role: this.actorRole(sp.id, a.p_actor), site: sp.site_id, space: sp.id, action: 'channel_create', targetType: 'channel', targetId: String(c.id), bundle: this.next('bundles') });
    return { channel: c };
  }
  /** 4.2: an extra chat room needs 200+ visible messages a day and 25+ posters a day over the last 14 days. */
  private extraRoomAllowed(sp: CmSpaceRow): boolean {
    const from = this.ms - SIZES.extraRoomWindowDays * DAY;
    const rows = this.messages.filter((m) => m.space_id === sp.id && m.status === 'visible' && this.t(m.created_at) >= from);
    return rows.length / SIZES.extraRoomWindowDays >= SIZES.extraRoomMessagesPerDay && uniq(rows.map((m) => m.author_id)).length / SIZES.extraRoomWindowDays >= SIZES.extraRoomPostersPerDay;
  }

  rpc_cm_channel_update(a: RpcArgs<'cm_channel_update'>): RpcResult<'cm_channel_update'> {
    this.pre(a.p_actor);
    const c = this.channel(a.p_channel);
    const sp = this.spaceOfChannel(c);
    this.needRank(a.p_actor, sp.id, 'space_admin');
    const p = a.p_patch;
    const fx = effectsEmpty();
    if (p.slow_mode_s !== undefined && !(SLOW_MODE_VALUES as readonly number[]).includes(p.slow_mode_s)) throw this.err('body_invalid');
    if (p.name !== undefined && (!p.name.trim() || p.name.length > SIZES.channelName)) throw this.err('body_invalid');
    if (p.topic != null && p.topic.length > SIZES.channelTopic) throw this.err('body_invalid');
    if (p.starts_at !== undefined || p.ends_at !== undefined) {
      const s = p.starts_at !== undefined ? p.starts_at : c.starts_at; const e = p.ends_at !== undefined ? p.ends_at : c.ends_at;
      if (c.kind !== 'event' || !s || !e || this.t(e) - this.t(s) <= 0 || this.t(e) - this.t(s) > SIZES.eventRoomMaxDays * DAY) throw this.err('duration_invalid');
    }
    if (c.kind === 'board' && (p.status === 'archived' || p.slow_mode_s !== undefined || p.min_write_role !== undefined)) throw this.err('action_invalid');
    if (c.kind === 'mod' && p.status === 'archived') throw this.err('action_invalid');
    Object.assign(c, p);
    c.updated_at = this.iso();
    if (p.status !== undefined && p.status !== 'locked') c.locked_until = null;
    this.audit({ actor: a.p_actor, role: this.actorRole(sp.id, a.p_actor), site: sp.site_id, space: sp.id, action: p.status === 'archived' ? 'channel_archive' : 'channel_update', targetType: 'channel', targetId: String(c.id), bundle: this.next('bundles'), detail: { keys: Object.keys(p) } });
    fx.room_state = [{ channel_id: c.id }];
    return { channel: c, effects: fx };
  }

  rpc_cm_space_update(a: RpcArgs<'cm_space_update'>): RpcResult<'cm_space_update'> {
    this.pre(a.p_actor);
    const sp = this.space(a.p_space);
    this.needRank(a.p_actor, sp.id, 'space_admin');
    const p = a.p_patch;
    if ((p.tagline ?? '').length > SIZES.tagline || (p.welcome ?? '').length > SIZES.welcome) throw this.err('body_invalid');
    if (p.rules_extra && (p.rules_extra.length > SIZES.rulesExtraMax || p.rules_extra.some((r) => !r.trim() || r.length > 200))) throw this.err('rules_extra_invalid');
    if (p.tagline !== undefined) sp.tagline = p.tagline;
    if (p.welcome !== undefined) sp.welcome = p.welcome;
    if (p.join_notices !== undefined) sp.settings = { ...sp.settings, join_notices: p.join_notices };
    if (p.default_tab !== undefined) sp.settings = { ...sp.settings, default_tab: p.default_tab };
    if (p.rules_extra) sp.rules_extra_pending = p.rules_extra;
    sp.updated_at = this.iso();
    this.audit({ actor: a.p_actor, role: this.actorRole(sp.id, a.p_actor), site: sp.site_id, space: sp.id, action: 'rules_update', targetType: 'space', targetId: String(sp.id), bundle: this.next('bundles'), detail: { keys: Object.keys(p) } });
    return { space: sp };
  }

  rpc_cm_grant_role(a: RpcArgs<'cm_grant_role'>): RpcResult<'cm_grant_role'> {
    this.pre(a.p_actor);
    const sp = this.space(a.p_space);
    if (a.p_role !== 'moderator' && a.p_role !== 'space_admin') throw this.err('action_invalid');
    this.needRank(a.p_actor, sp.id, a.p_role === 'space_admin' ? 'owner' : 'space_admin');
    const owner = this.globalRole(a.p_actor) === 'owner';
    const holds = this.members.filter((x) => x.user_id === a.p_target && x.status === 'active' && x.space_id !== sp.id && x.role !== 'member');
    if (!owner) {
      // Anyone but the owner appoints from an approved application of the same site and space, and every refusal about the person is one plain error.
      const slug = sp.slug.toLowerCase();
      const groupSlug = this.groups.find((g) => g.id === sp.group_id)?.slug.toLowerCase();
      const approved = this.applications.some((x) => x.user_id === a.p_target && x.site_id === sp.site_id && x.status === 'accepted' && (x.target.toLowerCase() === slug || x.target.toLowerCase() === groupSlug));
      const ok = !!this.profiles.get(a.p_target) && !this.profiles.get(a.p_target)!.team && !!this.activeMember(sp.id, a.p_target) && !!this.cmProfiles.get(a.p_target)?.onboarded_at
        && this.cmProfiles.get(a.p_target)?.age_band === '18p' && this.stamps.has(`${sp.site_id}:${a.p_target}`) && approved
        && (a.p_role === 'moderator' ? holds.length < LIMITS.maxModeratorSpaces : !holds.some((x) => x.role === 'space_admin'));
      if (!ok) throw this.err('not_eligible');
    }
    const target = this.must(this.profiles.get(a.p_target), 'not_found');
    if (target.team) throw this.err('team_account');
    let m = this.activeMember(sp.id, a.p_target);
    // Before a space opens its first volunteers are appointed by the owner without a join (the unlock rule needs them first).
    if (!m && owner) {
      const prof = this.cmProfiles.get(a.p_target);
      if (!prof?.onboarded_at) throw this.err('not_onboarded');
      if (prof.age_band !== '18p') throw this.err('not_eligible', { reason: 'age' });
      if (!this.stamps.has(`${sp.site_id}:${a.p_target}`)) throw this.err('no_stamp');
      m = this.memberRow(sp.id, a.p_target);
      if (m) { m.status = 'active'; m.left_at = null; m.joined_at = this.iso(); } else {
        m = { id: this.next('members'), space_id: sp.id, user_id: a.p_target, role: 'member', probation_until: null, status: 'active', trusted_at: null, notif: 'mentions', joined_via: 'owner', joined_at: this.iso(), left_at: null, last_seen_at: null, last_staff_action_at: null, visible_messages: 0, visible_posts: 0, active_days: 0 };
        this.members.push(m);
      }
      sp.member_count += 1;
      this.awardFounding(a.p_target, sp.id);
    }
    if (!m) throw this.err('not_member');
    if (this.cmProfiles.get(a.p_target)?.age_band !== '18p') throw this.err('not_eligible', { reason: 'age' });
    if (a.p_role === 'moderator' && holds.length >= LIMITS.maxModeratorSpaces) throw this.err('not_eligible', { reason: 'max_spaces' });
    if (a.p_role === 'space_admin' && holds.some((x) => x.role === 'space_admin')) throw this.err('not_eligible', { reason: 'max_spaces' });
    m.role = a.p_role;
    m.probation_until = a.p_role === 'moderator' ? this.iso(this.ms + LIMITS.probationDays * DAY) : null;
    m.last_staff_action_at = this.iso();
    const fx = effectsEmpty();
    this.audit({ actor: a.p_actor, role: this.actorRole(sp.id, a.p_actor), site: sp.site_id, space: sp.id, action: 'role_grant', targetType: 'member', targetId: a.p_target, targetUser: a.p_target, bundle: this.next('bundles'), detail: { role: a.p_role } });
    this.notify(a.p_target, 'cm_role', sp.site_id, `role:${sp.id}`, a.p_actor, `role:${sp.id}`, { space_id: sp.id, role: a.p_role }, fx);
    return { member: m, effects: fx };
  }

  rpc_cm_revoke_role(a: RpcArgs<'cm_revoke_role'>): RpcResult<'cm_revoke_role'> {
    this.pre(a.p_actor);
    const sp = this.space(a.p_space);
    const m = this.must(this.activeMember(sp.id, a.p_target), 'not_member');
    if (m.role === 'member') throw this.err('action_invalid');
    this.needRank(a.p_actor, sp.id, m.role === 'space_admin' ? 'owner' : 'space_admin');
    m.role = 'member'; m.probation_until = null;
    const fx = effectsEmpty();
    this.audit({ actor: a.p_actor, role: this.actorRole(sp.id, a.p_actor), site: sp.site_id, space: sp.id, action: 'role_revoke', targetType: 'member', targetId: a.p_target, targetUser: a.p_target, bundle: this.next('bundles') });
    this.notify(a.p_target, 'cm_role', sp.site_id, `role:${sp.id}`, a.p_actor, `role:${sp.id}`, { space_id: sp.id, role: 'member' }, fx);
    return { member: m, effects: fx };
  }

  /** 6.4 probation review: confirm ends probation, extend adds 30 days once, remind pings a moderator who has been away for 30 days. */
  rpc_cm_probation_review(a: RpcArgs<'cm_probation_review'>): RpcResult<'cm_probation_review'> {
    this.pre(a.p_actor);
    const sp = this.space(a.p_space);
    this.needRank(a.p_actor, sp.id, 'space_admin');
    const m = this.must(this.activeMember(sp.id, a.p_user), 'not_member');
    if (m.role === 'member' || !['confirm', 'extend', 'remind'].includes(a.p_action)) throw this.err('action_invalid');
    const fx = effectsEmpty();
    if (a.p_action === 'remind') {
      if (this.ms - Math.max(this.t(m.last_staff_action_at), this.t(m.last_seen_at)) <= 30 * DAY) throw this.err('action_invalid', { reason: 'not_away' });
      this.notify(a.p_user, 'cm_role', sp.site_id, `role:${sp.id}:away`, a.p_actor, `role:${sp.id}:away`, { space_id: sp.id, role: m.role, reminder: 'away' }, fx);
      return { member: m, effects: fx };
    }
    if (!m.probation_until) throw this.err('action_invalid', { reason: 'not_on_probation' });
    if (a.p_action === 'extend') {
      if (this.probationExtended(sp.id, a.p_user)) throw this.err('action_invalid', { reason: 'already_extended' });
      m.probation_until = this.iso(Math.max(this.t(m.probation_until), this.ms) + LIMITS.probationDays * DAY);
    } else m.probation_until = null;
    this.audit({
      actor: a.p_actor, role: this.actorRole(sp.id, a.p_actor), site: sp.site_id, space: sp.id, action: 'role_grant', targetType: 'member', targetId: a.p_user, targetUser: a.p_user, bundle: this.next('bundles'),
      detail: { role: m.role, ...(a.p_action === 'extend' ? { probation_extended: true } : { probation_confirmed: true }) },
    });
    return { member: m, effects: fx };
  }

  rpc_cm_event_upsert(a: RpcArgs<'cm_event_upsert'>): RpcResult<'cm_event_upsert'> {
    this.pre(a.p_actor);
    const sp = this.space(a.p_space);
    this.needRank(a.p_actor, sp.id, 'moderator');
    if (!a.p_title.trim() || a.p_title.length > SIZES.eventTitle || (a.p_body ?? '').length > SIZES.eventBody) throw this.err('body_invalid');
    if (this.t(a.p_ends_at) <= this.t(a.p_starts_at)) throw this.err('duration_invalid');
    const note = a.p_cancel_note?.trim() || null;
    if ((note ?? '').length > SIZES.eventCancelNote) throw this.err('body_invalid');
    if (a.p_channel != null) {
      const c = this.channel(a.p_channel);
      if (c.space_id !== sp.id || c.kind !== 'event') throw this.err('channel_not_found');
      this.needRank(a.p_actor, sp.id, 'space_admin');
    }
    let e: CmEventRow;
    let room: Id | null;
    if (a.p_event != null) {
      e = this.must(this.events.find((x) => x.id === a.p_event && x.space_id === sp.id), 'not_found');
      const was = e.status;
      const status = a.p_status ?? was;
      room = a.p_channel ?? e.channel_id;
      // The cancel path: the first cancel records who and the note; a later save keeps the canceller and changes the note only when one is sent; any other status clears both.
      const by = status !== 'cancelled' ? null : was !== 'cancelled' ? a.p_actor : e.cancelled_by ?? null;
      const text = status !== 'cancelled' ? null : was !== 'cancelled' ? note : note ?? e.cancel_note ?? null;
      Object.assign(e, { kind: a.p_kind, title: a.p_title, body: a.p_body ?? null, starts_at: a.p_starts_at, ends_at: a.p_ends_at, channel_id: a.p_channel ?? e.channel_id, live_room_code: a.p_live_room_code ?? null, status, cancelled_by: by, cancel_note: text });
    } else {
      const status = a.p_status ?? 'scheduled';
      room = a.p_channel ?? null;
      // A comeback or episode event opens its own event room (board S33): a space admin only, one open room per space, the room takes the event's title, dates and spoiler option.
      if (room === null && (a.p_kind === 'comeback' || a.p_kind === 'episode') && status !== 'cancelled') {
        this.needRank(a.p_actor, sp.id, 'space_admin');
        const base = a.p_title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24) || 'event-room';
        let slug = base;
        for (let i = 2; this.channels.some((c) => c.space_id === sp.id && c.slug === slug); i++) slug = `${base}-${i}`;
        room = this.rpc_cm_channel_create({ p_actor: a.p_actor, p_space: sp.id, p_kind: 'event', p_slug: slug, p_name: a.p_title.slice(0, SIZES.channelName), p_spoiler_room: a.p_spoiler_room ?? false, p_starts_at: a.p_starts_at, p_ends_at: a.p_ends_at }).channel.id;
      }
      e = {
        id: this.next('events'), space_id: sp.id, channel_id: room, kind: a.p_kind, title: a.p_title, body: a.p_body ?? null, starts_at: a.p_starts_at, ends_at: a.p_ends_at,
        live_room_code: a.p_live_room_code ?? null, status, created_by: a.p_actor, created_at: this.iso(),
        cancelled_by: status === 'cancelled' ? a.p_actor : null, cancel_note: status === 'cancelled' ? note : null,
      };
      this.events.push(e);
    }
    // The spoiler option belongs to the event room: it is set on the room this event opens, by a space admin. An event held in #general has no room to mark.
    if (a.p_spoiler_room != null && room !== null) {
      this.needRank(a.p_actor, sp.id, 'space_admin');
      const c = this.channels.find((x) => x.id === room && x.space_id === sp.id && x.kind === 'event');
      if (c) { c.spoiler_room = a.p_spoiler_room; c.updated_at = this.iso(); }
    }
    return { event: this.eventOut(e) };
  }

  /** The public shape of an event row (cm_event_json): the room's spoiler option, and the canceller as a handle, never the user id. */
  private eventOut(e: CmEventRow): CmEventRow {
    const room = e.channel_id !== null ? this.channels.find((c) => c.id === e.channel_id) : undefined;
    return { ...e, spoiler_room: room?.spoiler_room ?? false, cancelled_by: e.cancelled_by ? this.handleOf(e.cancelled_by) : null, cancel_note: e.cancel_note ?? null };
  }

  rpc_cm_event_remind(a: RpcArgs<'cm_event_remind'>): RpcResult<'cm_event_remind'> {
    this.pre(a.p_actor);
    const e = this.must(this.events.find((x) => x.id === a.p_event), 'not_found');
    if (e.status !== 'scheduled' || this.t(e.ends_at) <= this.ms) throw this.err('not_found');
    if (this.roleIn(e.space_id, a.p_actor) === null) throw this.err('not_member');
    const i = this.reminders.findIndex((r) => r.event_id === e.id && r.user_id === a.p_actor);
    if (a.p_on && i < 0) this.reminders.push({ id: this.next('reminders'), event_id: e.id, user_id: a.p_actor, created_at: this.iso() });
    if (!a.p_on && i >= 0) this.reminders.splice(i, 1);
    return { reminder_count: this.reminders.filter((r) => r.event_id === e.id).length, reminded: a.p_on };
  }

  // =========================================================================================
  // Requests and applications

  private eligibleVoter(uid: Uuid): string | null {
    const p = this.profiles.get(uid);
    if (!p || p.team) return 'team';
    const prof = this.cmProfiles.get(uid);
    if (!prof?.onboarded_at) return 'not_onboarded';
    if (prof.age_band !== '15_17' && prof.age_band !== '18p') return 'age';
    if (this.ms - this.t(p.created_at) < LIMITS.voterAccountDays * DAY) return 'account_age';
    if (this.activeSanction(uid, null)) return 'sanction';
    return null;
  }
  private requestTargets(site: SiteId): Array<{ target: string; group_id: number | null; name: string }> {
    const out = this.groups.filter((g) => g.site_id === site).map((g) => ({ target: g.slug, group_id: g.id as number | null, name: g.name }));
    if (site === 'hub') out.push({ target: 'lounge', group_id: null, name: 'Bunnyverse Lounge' });
    return out;
  }
  private requestRow(site: SiteId, tg: { target: string; group_id: number | null; name: string }, viewer: Uuid | null): CmRequestRow {
    const votes = this.requests.filter((r) => r.site_id === site && r.target === tg.target && !r.withdrawn_at && this.ms - this.t(r.created_at) < UNLOCK.demandWindowDays * DAY);
    const active = (u: Uuid): boolean => !!this.profiles.get(u)?.played || this.recentlyPosted(u, UNLOCK.activeWindowDays);
    const sp = this.spaces.find((s) => s.site_id === site && (tg.group_id !== null ? s.group_id === tg.group_id : s.slug === tg.target && s.kind === 'lounge'));
    const mods = sp
      ? this.members.filter((m) => m.space_id === sp.id && m.status === 'active' && m.role !== 'member' && !this.globalRole(m.user_id) && this.twoStep.has(m.user_id)).length
      : this.applications.filter((x) => x.site_id === site && x.target === tg.target && x.status === 'accepted').length;
    const mine = viewer ? this.requests.filter((r) => r.site_id === site && r.user_id === viewer && !r.withdrawn_at).length : 0;
    const key = site === 'anime' ? UNLOCK.anime : UNLOCK.kpop;
    return {
      target: tg.target, group_id: tg.group_id, name: tg.name, status: sp?.status ?? 'none', votes: votes.length, active_voters: votes.filter((r) => active(r.user_id)).length,
      eligible_voters: votes.filter((r) => this.eligibleVoter(r.user_id) === null).length, moderators_ready: mods, would_moderate: votes.filter((r) => r.would_moderate).length,
      viewer_voted: !!viewer && votes.some((r) => r.user_id === viewer), viewer_votes_left: viewer ? Math.max(0, LIMITS.maxActiveVotes - mine) : null,
      reopen_goal: sp?.status === 'resting' ? Math.ceil(key.demandVoters * 0.6) : null,
      plays90: tg.group_id === null ? null : this.groupPlays.filter((g) => g.group_id === tg.group_id && this.ms - this.t(g.at) <= UNLOCK.playsWindowDays * DAY).reduce((n, g) => n + g.n, 0),
    };
  }
  private recentlyPosted(uid: Uuid, days: number): boolean {
    const from = this.ms - days * DAY;
    return this.messages.some((m) => m.author_id === uid && this.t(m.created_at) >= from) || this.posts.some((m) => m.author_id === uid && this.t(m.created_at) >= from) || this.comments.some((m) => m.author_id === uid && this.t(m.created_at) >= from);
  }

  rpc_cm_vote_request(a: RpcArgs<'cm_vote_request'>): RpcResult<'cm_vote_request'> {
    this.pre(a.p_actor);
    const why = this.eligibleVoter(a.p_actor);
    if (why) throw this.err('not_eligible', { reason: why });
    const tg = this.must(this.requestTargets(a.p_site).find((t) => t.target === a.p_target), 'target_unknown');
    const open = this.spaces.find((s) => s.site_id === a.p_site && (tg.group_id !== null ? s.group_id === tg.group_id : s.slug === tg.target) && s.status === 'open');
    if (open && a.p_on) throw this.err('has_open_space');
    const have = this.requests.find((r) => r.site_id === a.p_site && r.target === tg.target && r.user_id === a.p_actor);
    if (a.p_on) {
      const active = this.requests.filter((r) => r.site_id === a.p_site && r.user_id === a.p_actor && !r.withdrawn_at).length;
      if (!(have && !have.withdrawn_at) && active >= LIMITS.maxActiveVotes) throw this.err('vote_limit', { limit: LIMITS.maxActiveVotes });
      if (have) { have.withdrawn_at = null; have.would_moderate = a.p_would_mod ?? have.would_moderate; have.created_at = this.iso(); }
      else this.requests.push({ id: this.next('requests'), site_id: a.p_site, target: tg.target, group_id: tg.group_id, user_id: a.p_actor, would_moderate: a.p_would_mod ?? false, created_at: this.iso(), withdrawn_at: null });
    } else if (have && !have.withdrawn_at) have.withdrawn_at = this.iso();
    const row = this.requestRow(a.p_site, tg, a.p_actor);
    return { votes_left: row.viewer_votes_left ?? 0, row };
  }

  rpc_cm_request_board(a: RpcArgs<'cm_request_board'>, viewer: Uuid | null): RpcResult<'cm_request_board'> {
    const rows = this.requestTargets(a.p_site).map((t) => this.requestRow(a.p_site, t, viewer));
    return { rows, votes_left: rows[0]?.viewer_votes_left ?? (viewer ? LIMITS.maxActiveVotes : null) };
  }

  /** The reasons a fan cannot apply to moderate (6.4), in the order cm_apply checks them. */
  private applyGate(actor: Uuid, adult: boolean, site: SiteId): { reason: 'age' | 'account_age' | 'sanction' | 'reapply' | 'plays' | 'max_spaces'; from?: Iso; played?: number; notice?: Id } | null {
    const prof = this.cmProfiles.get(actor);
    if (prof?.age_band !== '18p' || !adult) return { reason: 'age' };
    const born = this.t(this.profile(actor).created_at);
    if (this.ms - born < LIMITS.applicantAccountDays * DAY) return { reason: 'account_age', from: this.iso(born + LIMITS.applicantAccountDays * DAY) };
    const recent = this.sanctions.filter((s) => s.user_id === actor && this.ms - this.t(s.starts_at) < LIMITS.applicantNoSanctionDays * DAY).sort((x, y) => this.t(y.starts_at) - this.t(x.starts_at) || y.id - x.id)[0];
    if (recent) return { reason: 'sanction', from: this.iso(this.t(recent.starts_at) + LIMITS.applicantNoSanctionDays * DAY), notice: this.noticeOf(recent) };
    const declined = this.applications.filter((x) => x.user_id === actor && x.status === 'declined').map((x) => this.t(x.reviewed_at ?? x.created_at)).sort((x, y) => y - x)[0];
    if (declined !== undefined && this.ms - declined < APPLY_REAPPLY_DAYS * DAY) return { reason: 'reapply', from: this.iso(declined + APPLY_REAPPLY_DAYS * DAY) };
    if (this.playsOf(actor) < LIMITS.applicantPlays && !this.quizzes.some((q) => q.author === actor && q.published && this.groups.find((g) => g.id === q.group_id)?.site_id === site)) return { reason: 'plays', played: this.playsOf(actor) };
    if (this.members.filter((x) => x.user_id === actor && x.status === 'active' && x.role !== 'member').length >= LIMITS.maxModeratorSpaces) return { reason: 'max_spaces' };
    return null;
  }

  /** The items (visible messages, posts, comments) of a site with their author and time. */
  private siteItems(site: SiteId): Array<{ a: Uuid; at: number }> {
    const mine = (sp: Id): boolean => this.space(sp).site_id === site;
    return [
      ...this.messages.filter((m) => m.status === 'visible' && m.author_id && mine(m.space_id)).map((m) => ({ a: m.author_id!, at: this.t(m.created_at) })),
      ...this.posts.filter((m) => m.status === 'visible' && m.author_id && mine(m.space_id)).map((m) => ({ a: m.author_id!, at: this.t(m.created_at) })),
      ...this.comments.filter((m) => m.status === 'visible' && m.author_id && mine(m.space_id)).map((m) => ({ a: m.author_id!, at: this.t(m.created_at) })),
    ];
  }

  /** The KPIs of plan 13.3 that the rows already give, for one site and one day. */
  private dayKpi(site: SiteId, from: number, to: number, reviewSecs: number[]): CmDayKpi {
    const medianOf = (xs: number[]): number | null => { const s = [...xs].sort((x, y) => x - y); return s.length === 0 ? null : Math.floor(s.length % 2 ? s[(s.length - 1) / 2]! : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2); };
    void reviewSecs;
    const replies: number[] = [];
    for (const p of this.posts.filter((x) => x.status === 'visible' && this.space(x.space_id).site_id === site && this.t(x.created_at) >= from && this.t(x.created_at) < to)) {
      const first = this.comments.filter((c) => c.post_id === p.id && c.status === 'visible' && c.author_id && c.author_id !== p.author_id).map((c) => this.t(c.created_at)).sort((x, y) => x - y)[0];
      if (first !== undefined) replies.push((first - this.t(p.created_at)) / MS);
    }
    const items = this.siteItems(site);
    const firstOf = new Map<Uuid, number>();
    for (const i of items) if (!firstOf.has(i.a) || i.at < firstOf.get(i.a)!) firstOf.set(i.a, i.at);
    const cohort = [...firstOf].filter(([, f]) => f >= from - 7 * DAY && f < to - 7 * DAY);
    const again = cohort.filter(([a, f]) => items.some((i) => i.a === a && i.at >= f + 2 * DAY && i.at <= f + 7 * DAY));
    const wap = uniq(items.filter((i) => i.at >= to - 7 * DAY && i.at < to).map((i) => i.a));
    const players = wap.filter((u) => this.playLog.some((p) => p.user === u && this.t(p.at) >= to - 7 * DAY && this.t(p.at) < to && this.groups.find((g) => g.id === p.group_id)?.site_id === site));
    const closed = this.reports.filter((r) => r.site_id === site && (r.status === 'actioned' || r.status === 'dismissed') && r.resolved_at && this.t(r.resolved_at) >= from && this.t(r.resolved_at) < to);
    const p0 = closed.filter((r) => r.priority === 0);
    return {
      first_reply_s: medianOf(replies), first_reply_n: replies.length, d7_joiners: cohort.length, d7_again: again.length, wap_7d: wap.length, wap_players_7d: players.length,
      reports_closed: closed.length, p0_closed: p0.length, p0_fast: p0.filter((r) => (this.t(r.resolved_at) - this.t(r.created_at)) / MS <= 3600).length,
    };
  }

  /** R-C-2: the post a legacy URL (`/community/thread/{id}`, `/community/blog/{id}`) points at. */
  rpc_cm_legacy_post(a: RpcArgs<'cm_legacy_post'>): RpcResult<'cm_legacy_post'> {
    const p = this.posts.find((x) => x.legacy_ref === a.p_ref);
    if (!p) return null;
    return { space_slug: this.space(p.space_id).slug, post_id: p.id, slug: p.slug, status: p.status };
  }

  private siteXpOf(p: FakeProfile, space: Id | null | undefined): { xp: number; site_id: SiteId } | null {
    if (space == null) return null;
    const site = this.space(space).site_id;
    const xp = site === 'kpop' ? p.xp : p.siteXp?.[site];
    return xp === undefined ? null : { xp, site_id: site };
  }

  /** R-C-3: the card never returns the bio, for anybody (CM-PC01); the key stays so the shape is unchanged. */
  rpc_cm_profile_card(a: RpcArgs<'cm_profile_card'>): RpcResult<'cm_profile_card'> {
    const p = this.profiles.get(a.p_user);
    if (!p || p.banned || p.team) return null;
    const m = a.p_space != null ? this.activeMember(a.p_space, a.p_user) : undefined;
    return {
      author: this.author(p.id, a.p_space ?? null)!, level: this.siteXpOf(p, a.p_space), since: m?.joined_at ?? null, bias: p.bias ?? null,
      badges: [...(p.badges ?? [])].reverse().sort((x, y) => Number(y.id === p.pinnedBadge) - Number(x.id === p.pinnedBadge)).slice(0, 3), bio: null,
    };
  }

  /** R-C-5: the spaces of a member on one site: public staff rows, and every row for the member themself. */
  rpc_cm_user_spaces(a: RpcArgs<'cm_user_spaces'>, viewer: Uuid | null): RpcResult<'cm_user_spaces'> {
    const own = viewer === a.p_user;
    const spaces: CmUserSpace[] = [];
    for (const m of this.members.filter((x) => x.user_id === a.p_user && x.status === 'active').sort((x, y) => x.space_id - y.space_id)) {
      const sp = this.space(m.space_id);
      if (sp.site_id !== a.p_site || sp.status === 'closed') continue;
      const staff = m.role !== 'member' && !(m.probation_until && this.t(m.probation_until) > this.ms) && this.ms - Math.max(this.t(m.last_staff_action_at), this.t(m.last_seen_at)) <= 30 * DAY;
      if (!own && !staff) continue;
      spaces.push({ slug: sp.slug, name: sp.name, role: m.role === 'space_admin' ? 'Admin' : m.role === 'moderator' ? 'Mod' : null });
    }
    return { spaces };
  }

  /** R-C-7: the fan's own words, newest first, at most 2000 of each. */
  rpc_cm_my_export(a: RpcArgs<'cm_my_export'>): RpcResult<'cm_my_export'> {
    this.pre(a.p_actor);
    const cap = 2000;
    const newest = <T extends { id: Id }>(rows: T[]): T[] => [...rows].sort((x, y) => y.id - x.id);
    const posts = newest(this.posts.filter((x) => x.author_id === a.p_actor));
    const comments = newest(this.comments.filter((x) => x.author_id === a.p_actor));
    const messages = newest(this.messages.filter((x) => x.author_id === a.p_actor));
    return {
      generated_at: this.iso(), truncated: posts.length > cap || comments.length > cap || messages.length > cap,
      posts: posts.slice(0, cap).map((x) => ({ id: x.id, space_slug: this.space(x.space_id).slug, title: x.title, flair: x.flair, body_text: x.body_text, status: x.status, created_at: x.created_at })),
      comments: comments.slice(0, cap).map((x) => ({ id: x.id, post_id: x.post_id, body: x.body, status: x.status, created_at: x.created_at })),
      messages: messages.slice(0, cap).map((x) => ({ id: x.id, channel_id: x.channel_id, space_slug: this.space(x.space_id).slug, body: x.body, status: x.status, created_at: x.created_at })),
    };
  }

  rpc_cm_public_staff(a: RpcArgs<'cm_public_staff'>): RpcResult<'cm_public_staff'> {
    const out: Array<{ handle: string; flair: StaffFlair; where: string }> = [];
    for (const s of [...this.staff].sort((x, y) => x.id - y.id)) {
      const au = this.author(s.user_id, null);
      if (au?.flair && !this.profiles.get(s.user_id)?.team) out.push({ handle: au.handle, flair: au.flair, where: 'All spaces' });
    }
    const spaces = this.spaces.filter((sp) => sp.site_id === a.p_site && sp.status !== 'closed').sort((x, y) => x.id - y.id);
    for (const sp of spaces) {
      const rows = this.members.filter((m) => m.space_id === sp.id && m.status === 'active' && m.role !== 'member' && !this.globalRole(m.user_id)
        && !(m.probation_until && this.t(m.probation_until) > this.ms) && this.ms - Math.max(this.t(m.last_staff_action_at), this.t(m.last_seen_at)) <= 30 * DAY);
      for (const m of rows.sort((x, y) => (this.handleOf(x.user_id) ?? '').localeCompare(this.handleOf(y.user_id) ?? ''))) {
        const au = this.author(m.user_id, sp.id);
        if (au?.flair) out.push({ handle: au.handle, flair: au.flair, where: sp.name });
      }
    }
    return { staff: out };
  }

  rpc_cm_apply(a: RpcArgs<'cm_apply'>): RpcResult<'cm_apply'> {
    this.pre(a.p_actor);
    const prof = this.cmProfiles.get(a.p_actor);
    if (!prof?.onboarded_at) throw this.err('not_onboarded');
    const gate = this.applyGate(a.p_actor, a.p_adult, a.p_site);
    if (gate) throw this.err('not_eligible', { reason: gate.reason, ...(gate.from ? { until: gate.from } : {}), ...(gate.notice != null ? { notice: gate.notice } : {}), ...(gate.played != null ? { played: gate.played } : {}) });
    if (!a.p_code_accepted) throw this.err('body_invalid');
    if (this.applications.some((x) => x.user_id === a.p_actor && (x.status === 'submitted' || x.status === 'interview'))) throw this.err('application_open');
    if (!this.requestTargets(a.p_site).some((t) => t.target === a.p_space_target)) throw this.err('target_unknown');
    const row: CmModApplicationRow = {
      id: this.next('applications'), user_id: a.p_actor, site_id: a.p_site, target: a.p_space_target, answers: a.p_answers, adult_confirmed: true, code_accepted_at: this.iso(), status: 'submitted',
      reviewed_by: null, reviewed_at: null, note: null, created_at: this.iso(),
    };
    this.applications.push(row);
    return { application_id: row.id };
  }

  rpc_cm_apply_status(a: RpcArgs<'cm_apply_status'>): RpcResult<'cm_apply_status'> {
    this.pre(a.p_actor);
    const app = this.applications.filter((x) => x.user_id === a.p_actor && x.site_id === a.p_site).sort((x, y) => y.id - x.id)[0];
    const prof = this.cmProfiles.get(a.p_actor);
    const gate = prof?.onboarded_at ? this.applyGate(a.p_actor, true, a.p_site) : { reason: 'not_onboarded' as const };
    const waiting = app && (app.status === 'submitted' || app.status === 'interview');
    return {
      application: app ? {
        id: app.id, target: app.target, space_label: this.requestTargets(a.p_site).find((t) => t.target === app.target)?.name ?? app.target, status: app.status, created_at: app.created_at,
        answer_by: waiting ? this.iso(this.t(app.created_at) + APPLY_ANSWER_DAYS * DAY) : null,
        reapply_from: app.status === 'declined' ? this.iso(this.t(app.reviewed_at ?? app.created_at) + APPLY_REAPPLY_DAYS * DAY) : null,
      } : null,
      eligibility: gate ? { ok: false, ...gate } : { ok: true },
    };
  }

  rpc_cm_apply_withdraw(a: RpcArgs<'cm_apply_withdraw'>): RpcResult<'cm_apply_withdraw'> {
    this.pre(a.p_actor);
    const app = this.must(this.applications.find((x) => x.id === a.p_application && x.user_id === a.p_actor), 'not_found');
    if (app.status !== 'submitted' && app.status !== 'interview') throw this.err('action_invalid');
    app.status = 'withdrawn';
    return { ok: true };
  }

  // =========================================================================================
  // Viewer state and public reads

  rpc_cm_viewer_state(a: RpcArgs<'cm_viewer_state'>, viewer: Uuid | null): RpcResult<'cm_viewer_state'> {
    const v = this.must(viewer, 'unauthorized');
    const prof = this.cmProfiles.get(v);
    const band = prof?.age_band;
    const sanctions = this.sanctions.filter((s) => s.user_id === v && !s.lifted_at && (s.ends_at === null || this.t(s.ends_at) > this.ms));
    const spaces = this.members.filter((m) => m.user_id === v && m.status === 'active' && this.space(m.space_id).site_id === a.p_site).map((m) => {
      const sp = this.space(m.space_id);
      const chat = this.channels.filter((c) => c.space_id === sp.id && c.kind === 'chat').sort((x, y) => x.sort - y.sort)[0];
      const read = chat ? this.reads.find((r) => r.user_id === v && r.channel_id === chat.id)?.last_read_seq ?? 0 : 0;
      const tier = this.tierOf(sp.id, v);
      const role = this.roleIn(sp.id, v);
      return {
        space_id: sp.id, slug: sp.slug, name: sp.name, site_id: sp.site_id, role: m.role, probation: role === 'probation', tier, unread_dot: !!chat && chat.last_seq > read,
        notif: m.notif, gif_can: tier !== 'new' && !this.activeSanction(v, sp.id), chat_channel_id: chat?.id ?? null,
      };
    });
    return {
      onboarded: !!prof?.onboarded_at,
      age_lock: band === 'u13' ? 'under_13' : band === '13_14' ? 'under_15' : 'none',
      rules: { version: RULES_VERSION, accepted_version: prof?.rules_version ?? null, current: prof?.rules_version === RULES_VERSION },
      rules_accepted_at: prof?.rules_accepted_at ?? null, age_declared_at: this.ages.get(v)?.declared_at ?? null,
      sanctions: sanctions.map((s) => ({ scope: s.scope, space_id: s.space_id, kind: s.kind, ends_at: s.ends_at, notice_id: this.noticeOf(s), rule: this.ruleOf(s) })),
      prefs: { bell_mentions: prof?.bell_mentions ?? true, digest_weekly: prof?.digest_weekly ?? false, gif_autoplay: prof?.gif_autoplay ?? true },
      spaces, unread_notifications: this.notifications.filter((n) => n.user_id === v && !n.is_read && n.site_id === a.p_site).length,
      staff_role: this.globalRole(v), is_staff: this.globalRole(v) !== null || this.members.some((m) => m.user_id === v && m.status === 'active' && m.role !== 'member'),
    };
  }

  private spaceView(sp: CmSpaceRow, viewer: Uuid | null): CmSpaceView {
    const dayStart = Math.floor(this.ms / DAY) * DAY;
    const today = uniq([
      ...this.messages.filter((m) => m.space_id === sp.id && m.status === 'visible' && this.t(m.created_at) >= dayStart).map((m) => m.author_id),
      ...this.posts.filter((m) => m.space_id === sp.id && m.status === 'visible' && this.t(m.created_at) >= dayStart).map((m) => m.author_id),
      ...this.comments.filter((m) => m.space_id === sp.id && m.status === 'visible' && this.t(m.created_at) >= dayStart).map((m) => m.author_id),
    ].filter(Boolean)).length;
    const chat = this.channels.filter((c) => c.space_id === sp.id && c.kind === 'chat').sort((x, y) => x.sort - y.sort)[0];
    const board = this.channels.find((c) => c.space_id === sp.id && c.kind === 'board');
    const staff: CmSpaceView['staff'] = [];
    for (const s of this.staff) { const au = this.author(s.user_id, sp.id); if (au?.flair) staff.push({ author: au, role: au.flair }); }
    for (const m of this.members.filter((x) => x.space_id === sp.id && x.status === 'active' && x.role !== 'member' && !this.globalRole(x.user_id))) {
      const au = this.author(m.user_id, sp.id);
      if (au?.flair) staff.push({ author: au, role: au.flair });
    }
    void viewer;
    return {
      ...sp, recent_writers_10m: uniq(this.messages.filter((m) => m.space_id === sp.id && m.status === 'visible' && this.ms - this.t(m.created_at) <= 600 * MS).map((m) => m.author_id).filter((x): x is Uuid => !!x)).length, posted_today: today, last_message_at: chat?.last_message_at ?? null, board_channel_id: board?.id ?? null, chat_channel_id: chat?.id ?? null,
      open_event_room: this.channels.find((c) => c.space_id === sp.id && c.kind === 'event' && c.status !== 'archived' && (!c.ends_at || this.t(c.ends_at) > this.ms))?.id ?? null, staff,
    };
  }

  rpc_cm_list_spaces(a: RpcArgs<'cm_list_spaces'>, viewer: Uuid | null): RpcResult<'cm_list_spaces'> {
    return { spaces: this.spaces.filter((s) => s.status !== 'closed' && (!a.p_site || s.site_id === a.p_site)).sort((x, y) => x.id - y.id).map((s) => this.spaceView(s, viewer)) };
  }

  rpc_cm_get_space(a: RpcArgs<'cm_get_space'>, viewer: Uuid | null): RpcResult<'cm_get_space'> {
    const sp = this.spaces.find((s) => s.site_id === a.p_site && s.slug === a.p_slug && s.status !== 'closed');
    if (!sp) return null;
    const staffSee = !!viewer && this.isStaffOfSite(sp.site_id, viewer);
    return { space: this.spaceView(sp, viewer), channels: this.channels.filter((c) => c.space_id === sp.id && (c.read_role !== 'staff' || staffSee) && c.status !== 'archived').sort((x, y) => x.sort - y.sort) };
  }

  rpc_cm_list_events(a: RpcArgs<'cm_list_events'>, viewer: Uuid | null): RpcResult<'cm_list_events'> {
    // Upcoming and live ones, the ones that ended in the last 24 hours ("Read the room"), and cancelled ones until their end.
    const ended = (e: CmEventRow): number => this.ms - this.t(e.ends_at);
    const shown = (e: CmEventRow): boolean =>
      (e.status === 'scheduled' && ended(e) < DAY) || (e.status === 'done' && ended(e) >= 0 && ended(e) < DAY) || (e.status === 'cancelled' && ended(e) < 0);
    const rows = this.events.filter((e) => shown(e) && (a.p_space == null || e.space_id === a.p_space) && (!a.p_site || this.space(e.space_id).site_id === a.p_site));
    return {
      events: rows.sort((x, y) => this.t(x.starts_at) - this.t(y.starts_at) || x.id - y.id).map((e) => ({
        ...this.eventOut(e), reminder_count: this.reminders.filter((r) => r.event_id === e.id).length, reminded: !!viewer && this.reminders.some((r) => r.event_id === e.id && r.user_id === viewer),
        live: e.status === 'scheduled' && this.t(e.starts_at) <= this.ms && ended(e) < 0,
      } satisfies CmEventOut)),
    };
  }

  // =========================================================================================
  // Staff reads (service role behind the staff check)

  private staffRank(actor: Uuid, space: Id | null): number { return this.rank(this.roleIn(space, actor)); }
  private staffSpaces(actor: Uuid, site?: SiteId | null): Id[] {
    return this.spaces.filter((s) => (!site || s.site_id === site) && this.staffRank(actor, s.id) >= ROLE_RANK.probation).map((s) => s.id);
  }
  private requireStaff(actor: Uuid, space: Id | null | undefined, site: SiteId | null | undefined, min = ROLE_RANK.probation): Id[] {
    this.pre(actor);
    if (space != null) {
      this.space(space);
      if (this.staffRank(actor, space) < min) throw this.err('forbidden', { reason: 'not_staff' });
      return [space];
    }
    const ids = this.staffSpaces(actor, site ?? null).filter((id) => this.staffRank(actor, id) >= min);
    if (!ids.length) throw this.err('forbidden', { reason: 'not_staff' });
    return ids;
  }

  private assignee(u: Uuid): { id: Uuid; handle: string; name: string } { return { id: u, handle: this.handleOf(u) ?? '', name: this.profiles.get(u)?.name ?? this.handleOf(u) ?? '' }; }

  private staffMsg(m: CmMessageRow, reported: boolean): CmStaffMessage {
    return { id: m.id, seq: m.seq, author: this.author(m.author_id, m.space_id), body: m.body, gif: m.gif, status: m.status, at: m.created_at, reported };
  }

  rpc_cm_queue(a: RpcArgs<'cm_queue'>): RpcResult<'cm_queue'> {
    const spaces = this.requireStaff(a.p_actor, a.p_space, a.p_site);
    const items: CmQueueItem[] = [];
    const open = this.reports.filter((r) => (r.status === 'open' || r.status === 'escalated') && (r.space_id === null ? this.globalRole(a.p_actor) !== null : spaces.includes(r.space_id)));
    const groups = new Map<string, CmReportRow[]>();
    for (const r of open) { const k = `t:${r.target_type}:${r.target_id}`; groups.set(k, [...(groups.get(k) ?? []), r]); }
    for (const [key, rs] of groups) {
      const head = [...rs].sort((x, y) => x.priority - y.priority || this.t(x.created_at) - this.t(y.created_at))[0]!;
      const target = this.contentRow(head.target_type, head.target_id);
      const prio = Math.min(...rs.map((r) => r.priority)) as 0 | 1 | 2 | 3;
      const created = Math.min(...rs.map((r) => this.t(r.created_at)));
      const source: CmQueueItem['source'] = rs.some((r) => r.status === 'escalated') ? 'escalations' : rs.every((r) => r.source === 'filter') ? (target?.status === 'held' ? 'held' : 'flags') : 'reports';
      const reasons = uniq(rs.map((r) => r.reason));
      const ch = target && 'channel_id' in target ? this.channels.find((c) => c.id === (target as CmMessageRow).channel_id) : undefined;
      items.push({
        key, source, priority: prio, created_at: this.iso(created), sla_due_at: this.iso(created + SLA_SECONDS[prio] * MS), space_id: head.space_id, channel_id: ch?.id ?? null,
        target: { type: head.target_type, id: head.target_id }, title: `${rs.length} ${rs.length === 1 ? 'report' : 'reports'} · ${reasons.map((x) => x).join(', ')}`, reasons, report_ids: rs.map((r) => r.id),
        report_count: rs.length, appeal_id: null, hidden: target?.status === 'hidden', assigned_to: rs.find((r) => r.assigned_to) ? this.assignee(rs.find((r) => r.assigned_to)!.assigned_to!) : null,
        author: head.target_author ? { id: head.target_author, handle: this.handleOf(head.target_author) ?? '' } : null, excerpt: target && 'body' in target ? clip((target as CmMessageRow).body ?? '', 120) : null,
      });
    }
    for (const ap of this.appeals.filter((p) => p.status === 'open')) {
      const rows = this.bundleRows(ap.bundle_id);
      const sid = rows[0]?.space_id ?? null;
      if (sid === null ? this.globalRole(a.p_actor) === null : !spaces.includes(sid)) continue;
      if (this.staffRank(a.p_actor, sid) < ROLE_RANK.moderator) continue;
      items.push({
        key: `appeal:${ap.id}`, source: 'appeals', priority: 2, created_at: ap.created_at, sla_due_at: ap.due_at, space_id: sid, channel_id: null, target: { type: 'appeal', id: String(ap.id) },
        title: `Appeal by @${this.handleOf(ap.user_id) ?? ''} · ${rows.map((r) => r.action).join(' + ')}`, reasons: [], report_ids: [], report_count: 0, appeal_id: ap.id, hidden: false,
        assigned_to: ap.assigned_to ? this.assignee(ap.assigned_to) : null, author: { id: ap.user_id, handle: this.handleOf(ap.user_id) ?? '' }, excerpt: clip(ap.body, 120),
      });
    }
    const f = a.p_filter ?? 'all';
    const list = items.filter((i) => f === 'all' || i.source === f).sort((x, y) => x.priority - y.priority || this.t(x.created_at) - this.t(y.created_at) || x.key.localeCompare(y.key));
    const start = Number(a.p_cursor ?? 0) || 0;
    const limit = Math.min(Math.max(a.p_limit ?? 50, 1), SIZES.historyMax);
    return { items: list.slice(start, start + limit), next_cursor: start + limit < list.length ? String(start + limit) : null };
  }

  /** F5 and F11: the email of a public notice never reaches a client; the route that mails the art. 16 decision reads it here, with the service role. */
  rpc_cm_report_notifier(a: RpcArgs<'cm_report_notifier'>): RpcResult<'cm_report_notifier'> {
    this.pre(a.p_actor);
    const r = this.must(this.reports.find((x) => x.id === a.p_report), 'not_found');
    if (this.staffRank(a.p_actor, r.space_id) < ROLE_RANK.probation) throw this.err('forbidden', { reason: 'not_staff' });
    return { email: r.is_notice ? r.notifier?.email ?? null : null, reference: `N-${r.created_at.slice(2, 4)}${r.created_at.slice(5, 7)}-${String(r.id).padStart(4, '0')}` };
  }

  /** A shared limiter for the public notice form, where no user exists: the key is an HMAC of the caller and the day, made by the route. Fixed windows, the key is never returned. */
  rpc_cm_notice_take(a: RpcArgs<'cm_notice_take'>): RpcResult<'cm_notice_take'> {
    if (!a.p_key || a.p_key.length < 16 || a.p_key.length > 128 || a.p_window_s < 1 || a.p_max < 1) throw this.err('body_invalid');
    const start = Math.floor(this.ms / (a.p_window_s * MS)) * a.p_window_s * MS;
    const k = `${a.p_key}:${a.p_window_s}:${start}`;
    const row = this.noticeHits.get(k) ?? { hits: 0, at: this.iso(start) };
    if (row.hits >= a.p_max) return { retry_after: Math.max(1, Math.ceil((start + a.p_window_s * MS - this.ms) / MS)) };
    row.hits += 1; this.noticeHits.set(k, row);
    return { retry_after: 0 };
  }

  rpc_cm_queue_item(a: RpcArgs<'cm_queue_item'>): RpcResult<'cm_queue_item'> {
    const radius = Math.min(Math.max(a.p_radius ?? 10, 1), 50);
    const page = this.rpc_cm_queue({ p_actor: a.p_actor, p_limit: SIZES.historyMax });
    const item = this.must(page.items.find((i) => i.key === a.p_key), 'not_found');
    const reports = this.reports.filter((r) => item.report_ids.includes(r.id));
    const target = item.target.type !== 'appeal' ? this.contentRow(item.target.type, item.target.id) : undefined;
    const reportedIds = new Set(item.target.type === 'message' ? [Number(item.target.id)] : []);
    let before: CmStaffMessage[] = []; let after: CmStaffMessage[] = []; let tmsg: CmStaffMessage | null = null;
    if (target && item.target.type === 'message') {
      const m = target as CmMessageRow;
      const all = this.messages.filter((x) => x.channel_id === m.channel_id).sort((x, y) => x.seq - y.seq);
      before = all.filter((x) => x.seq < m.seq).slice(-radius).map((x) => this.staffMsg(x, reportedIds.has(x.id)));
      after = all.filter((x) => x.seq > m.seq).slice(0, radius).map((x) => this.staffMsg(x, false));
      tmsg = this.staffMsg(m, true);
    }
    const authorId = item.author?.id ?? null;
    const sp = item.space_id ? this.space(item.space_id) : null;
    const rel = (u: Uuid): { reliability: 'reliable' | 'new' | 'unreliable'; led: number; of: number } => {
      const done = this.reports.filter((r) => r.reporter_id === u && (r.status === 'actioned' || r.status === 'dismissed')).slice(-10);
      const led = done.filter((r) => r.status === 'actioned').length;
      return { reliability: done.length < 3 ? 'new' : led / done.length >= 0.5 ? 'reliable' : 'unreliable', led, of: done.length };
    };
    const ap = item.appeal_id ? this.appeals.find((p) => p.id === item.appeal_id) : undefined;
    return {
      item, snapshot: reports[0]?.snapshot ?? {}, context: { before, target: tmsg, after },
      author: authorId ? {
        id: authorId, handle: this.handleOf(authorId) ?? '', account_age_days: Math.floor((this.ms - this.t(this.profiles.get(authorId)?.created_at ?? null)) / DAY),
        is_new_member: sp ? this.tierOf(sp.id, authorId) === 'new' : false, sanctions_here: this.sanctions.filter((s) => s.user_id === authorId && (!sp || s.space_id === sp.id)).length,
        prior_upheld_reports: this.reports.filter((r) => r.target_author === authorId && r.status === 'actioned').length, plays: this.playsOf(authorId),
      } : null,
      reporters: reports.map((r) => ({ id: r.reporter_id, handle: this.handleOf(r.reporter_id), tier: r.reporter_id && sp && this.activeMember(sp.id, r.reporter_id) ? this.tierOf(sp.id, r.reporter_id) : null, ...(r.reporter_id ? (({ reliability, led, of }) => ({ reliability, led_to_action: led, of }))(rel(r.reporter_id)) : { reliability: 'new' as const, led_to_action: 0, of: 0 }), reason: r.reason, at: r.created_at })),
      appeal: ap ? { ...ap, action_rows: this.bundleRows(ap.bundle_id) } : null,
    };
  }

  /** Logs one audit line when a moderator reveals the blurred text of a queue item (board S25 callout b). */
  rpc_cm_queue_reveal(a: RpcArgs<'cm_queue_reveal'>): RpcResult<'cm_queue_reveal'> {
    const page = this.rpc_cm_queue({ p_actor: a.p_actor, p_limit: SIZES.historyMax });
    const item = this.must(page.items.find((i) => i.key === a.p_key), 'not_found');
    if (item.target.type === 'appeal') throw this.err('action_invalid');
    const sp = item.space_id ? this.space(item.space_id) : null;
    this.audit({
      actor: a.p_actor, role: this.actorRole(item.space_id, a.p_actor), site: sp?.site_id ?? 'kpop', space: item.space_id, action: 'reveal', targetType: item.target.type === 'url' ? 'report' : item.target.type, targetId: item.target.type === 'url' ? String(item.report_ids[0] ?? '') : item.target.id,
      targetUser: item.author?.id ?? null, report: item.report_ids[0] ?? null, bundle: this.next('bundles'), detail: { key: item.key },
    });
    return { ok: true };
  }

  private auditRow(r: CmModActionRow): CmAuditRow {
    return {
      id: r.id, at: r.at, bundle_id: r.bundle_id, actor: r.actor_id ? { id: r.actor_id, handle: this.handleOf(r.actor_id) ?? '' } : null, actor_role: r.actor_role, action: r.action,
      target_type: r.target_type, target_id: r.target_id, target_user: r.target_user ? { id: r.target_user, handle: this.handleOf(r.target_user) ?? '' } : null, rule: r.rule, reason: r.reason,
      automated: r.automated, duration_s: r.duration_s, report_id: r.report_id, appeal_id: r.appeal_id, undone: this.bundleVoid(r.bundle_id),
    };
  }

  rpc_cm_audit(a: RpcArgs<'cm_audit'>): RpcResult<'cm_audit'> {
    this.pre(a.p_actor);
    const global = this.globalRole(a.p_actor) !== null;
    const rank = (r: CmModActionRow): number => this.staffRank(a.p_actor, r.space_id);
    let rows = this.actions.filter((r) => !a.p_site || r.site_id === a.p_site).filter((r) => a.p_space == null || r.space_id === a.p_space);
    if (!global) {
      rows = rows.filter((r) => {
        if (r.space_id === null) return false;
        const k = rank(r);
        if (k >= ROLE_RANK.space_admin) return true;
        if (k === ROLE_RANK.moderator) return this.ms - this.t(r.at) <= 30 * DAY;
        if (k === ROLE_RANK.probation) return r.actor_id === a.p_actor;
        return false;
      });
      if (!rows.length && !this.staffSpaces(a.p_actor).length) throw this.err('forbidden', { reason: 'not_staff' });
    }
    if (a.p_staff) rows = rows.filter((r) => r.actor_id === a.p_staff);
    if (a.p_action) rows = rows.filter((r) => r.action === a.p_action);
    if (a.p_from) rows = rows.filter((r) => this.t(r.at) >= this.t(a.p_from));
    rows = [...rows].sort((x, y) => y.id - x.id);
    const start = Number(a.p_cursor ?? 0) || 0;
    const limit = Math.min(Math.max(a.p_limit ?? 50, 1), SIZES.historyMax);
    return { rows: rows.slice(start, start + limit).map((r) => this.auditRow(r)), next_cursor: start + limit < rows.length ? String(start + limit) : null };
  }

  rpc_cm_member_list(a: RpcArgs<'cm_member_list'>): RpcResult<'cm_member_list'> {
    this.requireStaff(a.p_actor, a.p_space, null);
    const q = (a.p_q ?? '').toLowerCase().replace(/^@/, '');
    const rows = this.members.filter((m) => m.space_id === a.p_space && m.status === 'active' && (this.handleOf(m.user_id) ?? '').toLowerCase().includes(q)).sort((x, y) => x.id - y.id);
    const start = Number(a.p_cursor ?? 0) || 0;
    const limit = Math.min(Math.max(a.p_limit ?? 50, 1), SIZES.historyMax);
    return {
      members: rows.slice(start, start + limit).map((m) => ({
        user: this.author(m.user_id, a.p_space)!, role: m.role, probation_until: m.probation_until, joined_at: m.joined_at, tier: this.tierOf(a.p_space, m.user_id),
        sanctions: this.sanctions.filter((s) => s.user_id === m.user_id && s.space_id === a.p_space).map((s) => ({ kind: s.kind, ends_at: s.ends_at, rule: this.ruleOf(s) })),
        notes: this.notes.filter((n) => n.space_id === a.p_space && n.user_id === m.user_id).map((n) => ({ id: n.id, body: n.body, at: n.created_at })),
      })),
      next_cursor: start + limit < rows.length ? String(start + limit) : null,
    };
  }

  private probationExtended(space: Id, user: Uuid): boolean { return this.actions.some((r) => r.action === 'role_grant' && r.space_id === space && r.target_user === user && r.detail.probation_extended === true); }

  rpc_cm_staff_list(a: RpcArgs<'cm_staff_list'>): RpcResult<'cm_staff_list'> {
    this.pre(a.p_actor);
    const global = this.globalRole(a.p_actor) !== null;
    if (!global) this.requireStaff(a.p_actor, a.p_space, null, ROLE_RANK.space_admin);
    const out: CmStaffRowView[] = [];
    // R-D-31: `against` is the decided appeals on a bundle the fan acted in, `reversed` how many of them were reversed (the two counts of reversal_rate);
    // `decided` is the appeals the fan decided, another set.
    const rates = (u: Uuid): { n30: number; rate: number | null; decided: number; against: number; reversed: number } => {
      const n30 = this.actions.filter((r) => r.actor_id === u && this.ms - this.t(r.at) <= 30 * DAY).length;
      const ap = this.appeals.filter((p) => p.status !== 'open' && this.bundleRows(p.bundle_id).some((r) => r.actor_id === u));
      const reversed = ap.filter((p) => p.status === 'reversed').length;
      return { n30, rate: ap.length ? reversed / ap.length : null, decided: this.appeals.filter((p) => p.decided_by === u).length, against: ap.length, reversed };
    };
    if (global) for (const s of this.staff) { const r = rates(s.user_id); out.push({ user: this.author(s.user_id, null)!, role: s.role, space_id: null, probation_until: null, actions_30d: r.n30, reversal_rate: r.rate, appeals_decided: r.decided, appeals_against: r.against, appeals_reversed: r.reversed, last_staff_action_at: null, away: false, two_step: this.twoStep.has(s.user_id), probation_extended: false }); }
    for (const m of this.members.filter((x) => x.status === 'active' && x.role !== 'member' && (a.p_space == null || x.space_id === a.p_space) && (global || this.staffRank(a.p_actor, x.space_id) >= ROLE_RANK.space_admin))) {
      const r = rates(m.user_id);
      const last = Math.max(this.t(m.last_staff_action_at), this.t(m.last_seen_at));
      out.push({ user: this.author(m.user_id, m.space_id)!, role: this.roleIn(m.space_id, m.user_id) === 'probation' ? 'probation' : m.role === 'space_admin' ? 'space_admin' : 'moderator', space_id: m.space_id, probation_until: m.probation_until, actions_30d: r.n30, reversal_rate: r.rate, appeals_decided: r.decided, appeals_against: r.against, appeals_reversed: r.reversed, last_staff_action_at: m.last_staff_action_at, away: this.ms - last > 30 * DAY, two_step: this.twoStep.has(m.user_id), probation_extended: this.probationExtended(m.space_id, m.user_id) });
    }
    return { staff: out };
  }

  rpc_cm_application_list(a: RpcArgs<'cm_application_list'>): RpcResult<'cm_application_list'> {
    this.pre(a.p_actor);
    this.needRank(a.p_actor, null, 'global_admin');
    return { applications: this.applications.filter((x) => !a.p_status || x.status === a.p_status).map((x) => ({ ...x, applicant: this.author(x.user_id, null)!, account_age_days: Math.floor((this.ms - this.t(this.profiles.get(x.user_id)?.created_at ?? null)) / DAY), plays: this.playsOf(x.user_id), clean_90d: !this.sanctions.some((z) => z.user_id === x.user_id && this.ms - this.t(z.starts_at) < LIMITS.applicantNoSanctionDays * DAY) })) };
  }

  private posters(spaceId: Id | null, site: SiteId | null, from: number, to: number): number {
    const inR = (iso: Iso): boolean => this.t(iso) >= from && this.t(iso) < to;
    const keep = (sp: Id): boolean => (spaceId !== null ? sp === spaceId : site === null || this.space(sp).site_id === site);
    return uniq([
      ...this.messages.filter((m) => m.status === 'visible' && keep(m.space_id) && inR(m.created_at)).map((m) => m.author_id),
      ...this.posts.filter((m) => m.status === 'visible' && keep(m.space_id) && inR(m.created_at)).map((m) => m.author_id),
      ...this.comments.filter((m) => m.status === 'visible' && keep(m.space_id) && inR(m.created_at)).map((m) => m.author_id),
    ].filter((x): x is Uuid => !!x)).length;
  }
  private activity(spaceId: Id, from: number, to: number): number {
    const inR = (iso: Iso): boolean => this.t(iso) >= from && this.t(iso) < to;
    return this.messages.filter((m) => m.space_id === spaceId && m.status === 'visible' && inR(m.created_at)).length + this.posts.filter((m) => m.space_id === spaceId && m.status === 'visible' && inR(m.created_at)).length
      + this.comments.filter((m) => m.space_id === spaceId && m.status === 'visible' && inR(m.created_at)).length;
  }
  /** 5.3: quiet windows of 28 days, counted back from now. */
  private quietWindows(sp: CmSpaceRow): 0 | 1 | 2 {
    const w = 28 * DAY;
    const quiet = (end: number): boolean => this.activity(sp.id, end - w, end) < 40 || this.posters(sp.id, null, end - w, end) < 6;
    if (!quiet(this.ms)) return 0;
    return quiet(this.ms - w) ? 2 : 1;
  }

  rpc_cm_filter_propose(a: RpcArgs<'cm_filter_propose'>): RpcResult<'cm_filter_propose'> {
    this.pre(a.p_actor);
    const staff = this.globalRole(a.p_actor) !== null || this.spaces.some((s) => this.staffRank(a.p_actor, s.id) >= ROLE_RANK.moderator);
    if (!staff) throw this.err('forbidden', { reason: 'not_staff' });
    let row: CmFilterProposalRow;
    if (a.p_kind === 'term') {
      const term = norm(a.p_term ?? '');
      if (!term || !FILTER_LANGS.includes(a.p_lang as never) || !FILTER_CATEGORIES.includes(a.p_category as never) || !FILTER_ACTIONS.includes(a.p_action as never)) throw this.err('body_invalid');
      row = { id: 0, kind: 'term', by_user: a.p_actor, term, lang: a.p_lang!, category: a.p_category!, action: a.p_action!, near_name: a.p_near_name ?? false, domain: null, site_id: null, note: a.p_note ?? null, status: 'pending', decided_by: null, decided_at: null, created_at: this.iso() };
    } else if (a.p_kind === 'link') {
      if (!a.p_domain || !/^[a-z0-9.-]+$/.test(a.p_domain)) throw this.err('body_invalid');
      row = { id: 0, kind: 'link', by_user: a.p_actor, term: null, lang: null, category: null, action: null, near_name: false, domain: a.p_domain, site_id: a.p_site ?? null, note: a.p_note ?? null, status: 'pending', decided_by: null, decided_at: null, created_at: this.iso() };
    } else throw this.err('body_invalid');
    if (this.filterProposals.some((x) => x.status === 'pending' && x.kind === row.kind && x.term === row.term && x.lang === row.lang && x.category === row.category && x.domain === row.domain && x.site_id === row.site_id)) throw this.err('duplicate');
    row.id = this.next('filterProposals');
    this.filterProposals.push(row);
    this.audit({ actor: a.p_actor, role: this.actorRole(null, a.p_actor), site: 'kpop', space: null, action: row.kind === 'term' ? 'filter_update' : 'link_update', targetType: row.kind === 'term' ? 'filter' : 'link', targetId: row.kind === 'term' ? `${row.category}:${row.term}` : row.domain, bundle: this.next('bundles'), detail: { proposal: row.id, stage: 'proposed' } });
    return { proposal: this.proposalView(row) };
  }

  private proposalView(r: CmFilterProposalRow): CmFilterProposalView {
    return {
      id: r.id, kind: r.kind, by: this.handleOf(r.by_user) ?? '', ...(r.term ? { term: r.term } : {}), ...(r.lang ? { lang: r.lang } : {}), ...(r.category ? { category: r.category } : {}), ...(r.action ? { action: r.action } : {}),
      ...(r.kind === 'term' ? { near_name: r.near_name } : {}), ...(r.domain ? { domain: r.domain } : {}), ...(r.site_id ? { site: r.site_id } : {}), ...(r.note ? { note: r.note } : {}), status: r.status, at: r.created_at,
    };
  }

  rpc_cm_filter_proposals(a: RpcArgs<'cm_filter_proposals'>): RpcResult<'cm_filter_proposals'> {
    this.pre(a.p_actor);
    this.needRank(a.p_actor, null, 'global_admin');
    return { proposals: this.filterProposals.filter((r) => r.status === (a.p_status ?? 'pending')).map((r) => this.proposalView(r)) };
  }

  rpc_cm_filter_decide(a: RpcArgs<'cm_filter_decide'>): RpcResult<'cm_filter_decide'> {
    this.pre(a.p_actor);
    this.needRank(a.p_actor, null, 'global_admin');
    const r = this.must(this.filterProposals.find((x) => x.id === a.p_id), 'not_found');
    if (r.status !== 'pending') throw this.err('action_invalid');
    if (a.p_approve) {
      if (r.kind === 'term') this.rpc_cm_filter_upsert({ p_actor: a.p_actor, p_term: r.term!, p_lang: r.lang!, p_category: r.category!, p_action: r.action!, p_near_name: r.near_name, p_note: r.note, p_on: true });
      else this.rpc_cm_link_upsert({ p_actor: a.p_actor, p_domain: r.domain!, p_site: r.site_id, p_note: r.note, p_on: true });
    }
    r.status = a.p_approve ? 'approved' : 'rejected'; r.decided_by = a.p_actor; r.decided_at = this.iso();
    this.audit({ actor: a.p_actor, role: this.actorRole(null, a.p_actor), site: 'kpop', space: null, action: r.kind === 'term' ? 'filter_update' : 'link_update', targetType: r.kind === 'term' ? 'filter' : 'link', targetId: r.kind === 'term' ? `${r.category}:${r.term}` : r.domain, bundle: this.next('bundles'), detail: { proposal: r.id, stage: r.status } });
    return { proposal: this.proposalView(r) };
  }

  /** The owner hides the "rest this space" proposal until the next quiet window (28 days), or brings it back. */
  rpc_cm_rest_dismiss(a: RpcArgs<'cm_rest_dismiss'>): RpcResult<'cm_rest_dismiss'> {
    this.pre(a.p_actor);
    if (this.globalRole(a.p_actor) !== 'owner') throw this.err('forbidden', { reason: 'owner_only' });
    const sp = this.space(a.p_space);
    const i = this.restDismissals.findIndex((x) => x.space_id === sp.id);
    if (i >= 0) this.restDismissals.splice(i, 1);
    if (a.p_on === false) return { until: null };
    const until = this.iso(this.ms + 28 * DAY);
    this.restDismissals.push({ space_id: sp.id, until, by_user: a.p_actor, created_at: this.iso() });
    return { until };
  }

  rpc_cm_admin_spaces(a: RpcArgs<'cm_admin_spaces'>): RpcResult<'cm_admin_spaces'> {
    this.pre(a.p_actor);
    this.needRank(a.p_actor, null, 'global_admin');
    return { spaces: this.spaces.map((s): CmAdminSpace => ({ fandom_name: s.fandom_name, rest_dismissed_until: this.restDismissals.find((x) => x.space_id === s.id && this.t(x.until) > this.ms)?.until ?? null, id: s.id, site_id: s.site_id, slug: s.slug, name: s.name, kind: s.kind, status: s.status, access: s.access, members: s.member_count, wap: this.posters(s.id, null, this.ms - 7 * DAY, this.ms + 1), quiet_windows: s.kind === 'fandom' && s.status === 'open' ? this.quietWindows(s) : 0, staff: this.members.filter((m) => m.space_id === s.id && m.status === 'active' && m.role !== 'member').length })) };
  }

  rpc_cm_site_facts(a: RpcArgs<'cm_site_facts'>): RpcResult<'cm_site_facts'> {
    this.pre(a.p_actor);
    this.needRank(a.p_actor, null, 'global_admin');
    const w1 = this.posters(null, a.p_site, this.ms - 7 * DAY, this.ms + 1);
    const w2 = this.posters(null, a.p_site, this.ms - 14 * DAY, this.ms - 7 * DAY);
    return {
      site_id: a.p_site, open_fandom_spaces: this.spaces.filter((s) => s.site_id === a.p_site && s.kind === 'fandom' && s.status === 'open').length, wap_mean_2w: (w1 + w2) / 2, wap_last_week: w1,
      lounge_wap: this.spaces.filter((s) => s.site_id === a.p_site && s.kind === 'lounge').map((s) => ({ space_id: s.id, wap_w1: this.posters(s.id, null, this.ms - 7 * DAY, this.ms + 1), wap_w2: this.posters(s.id, null, this.ms - 14 * DAY, this.ms - 7 * DAY) })),
    };
  }

  rpc_cm_stats(a: RpcArgs<'cm_stats'>): RpcResult<'cm_stats'> {
    this.pre(a.p_actor);
    this.needRank(a.p_actor, a.p_space ?? null, a.p_space == null ? 'global_admin' : 'space_admin');
    return {
      rows: this.stats.filter((s) => s.site_id === a.p_site && (a.p_space == null ? true : s.space_id === a.p_space) && s.day >= a.p_from && s.day <= a.p_to)
        .map((s) => ({ site_id: s.site_id, space_id: s.space_id, day: s.day, messages: s.messages, posts: s.posts, comments: s.comments, posters: s.posters, new_members: s.new_members, reports: s.reports, actions: s.actions, kpi: s.kpi ?? null, median_review_s: s.median_review_s })),
    };
  }

  rpc_cm_sanction_list(a: RpcArgs<'cm_sanction_list'>): RpcResult<'cm_sanction_list'> {
    this.pre(a.p_actor);
    const global = this.globalRole(a.p_actor) !== null;
    if (!global) this.requireStaff(a.p_actor, a.p_space, null, ROLE_RANK.space_admin);
    const live = (s: CmSanctionRow): boolean => !s.lifted_at && (s.ends_at === null || this.t(s.ends_at) > this.ms);
    return { sanctions: this.sanctions.filter((s) => (a.p_space == null || s.space_id === a.p_space) && (!a.p_active || live(s)) && (global || (s.space_id !== null && this.staffRank(a.p_actor, s.space_id) >= ROLE_RANK.space_admin))).map((s) => ({ ...s, user: this.author(s.user_id, s.space_id)! })) };
  }

  /** AUTOMOD-1 piece 1: the journal. Append only; a row that carries a text, or lacks a field, is refused whole (nothing is half written). */
  rpc_cm_automod_log(a: RpcArgs<'cm_automod_log'>): RpcResult<'cm_automod_log'> {
    if (!Array.isArray(a.p_rows) || a.p_rows.length > 50) throw this.err('body_invalid');
    const keys = ['site_id', 'space_id', 'surface', 'target_type', 'target_id', 'author_id', 'verdict', 'effect', 'rules', 'engine_version', 'night', 'spans', 'legal_hold'];
    for (const r of a.p_rows) {
      if (Object.keys(r).some((k) => !keys.includes(k)) || keys.some((k) => !(k in r))) throw this.err('body_invalid');
    }
    // AM1-05, as AM01: a decision made only of self_harm rules (a help card) is never under legal hold.
    for (const r of a.p_rows) {
      const row = JSON.parse(JSON.stringify(r)) as AutomodDecisionIn;
      if (row.rules.length > 0 && row.rules.every((x) => x.category === 'self_harm')) row.legal_hold = false;
      this.automodDecisions.push({ ...row, id: this.next('automodDecisions'), at: this.iso() });
    }
    return a.p_rows.length;
  }

  /** AUTOMOD-1 piece 4: a refused text that must reach a human. One P0 queue row (source filter), under legal hold, with the p0 alert. */
  rpc_cm_automod_escalate(a: RpcArgs<'cm_automod_escalate'>): RpcResult<'cm_automod_escalate'> {
    this.must(this.profiles.get(a.p_author), 'not_found');
    // As AM01: a filter category and a REPORT reason (never a rule id), else body_invalid.
    if (!FILTER_CATEGORIES.includes(a.p_category as never) || !REPORT_REASONS.includes(a.p_reason)) throw this.err('body_invalid');
    const id = this.next('reports');
    this.reports.push({
      id, site_id: a.p_site, space_id: a.p_space ?? null, target_type: 'member', target_id: a.p_author, target_author: a.p_author, snapshot: { kind: 'escalation', surface: a.p_surface, ...a.p_snapshot },
      reporter_id: null, notifier: null, reason: a.p_reason, details: null, priority: 0, status: 'open', is_notice: false, source: 'filter', filter_category: a.p_category,
      ip_hash: null, assigned_to: null, resolved_by: null, resolved_at: null, action_id: null, legal_hold: a.p_category !== 'self_harm' && a.p_reason !== 'self_harm', created_at: this.iso(),
    });
    return { report_id: id, effects: { alerts: [{ kind: 'p0', space_id: a.p_space ?? null, ref: `report:${id}` }] } };
  }

  rpc_cm_automod_rule_set(a: RpcArgs<'cm_automod_rule_set'>): RpcResult<'cm_automod_rule_set'> {
    this.pre(a.p_actor);
    if (!this.globalRole(a.p_actor)) throw this.err('forbidden', { reason: 'role' });
    if (!['on', 'shadow', 'off'].includes(a.p_mode) || !/^[a-z0-9_]{1,64}$/.test(a.p_id)) throw this.err('body_invalid');
    const i = this.automodRules.findIndex((r) => r.id === a.p_id);
    const row = { id: a.p_id, mode: a.p_mode, note: a.p_note ?? null, updated_by: a.p_actor, updated_at: this.iso() };
    if (i >= 0) this.automodRules[i] = row; else this.automodRules.push(row);
    this.audit({ actor: a.p_actor, role: this.actorRole(null, a.p_actor), site: 'kpop', space: null, action: 'filter_update', targetType: 'filter', targetId: `automod:${a.p_id}`, bundle: this.next('bundles'), detail: { mode: a.p_mode } });
    return { ok: true, rule: { id: a.p_id, mode: a.p_mode, note: a.p_note ?? null, updated_at: row.updated_at } };
  }

  rpc_cm_automod_overview(a: RpcArgs<'cm_automod_overview'>): RpcResult<'cm_automod_overview'> {
    this.pre(a.p_actor);
    if (!this.globalRole(a.p_actor)) throw this.err('forbidden', { reason: 'role' });
    const since = this.ms - 7 * DAY;
    const counts = new Map<string, { rule_id: string; mode: 'on' | 'shadow'; n_7d: number }>();
    for (const d of this.automodDecisions) {
      if (this.t(d.at) < since) continue;
      for (const r of d.rules) {
        const k = `${r.id}:${r.mode}`;
        const c = counts.get(k) ?? { rule_id: r.id, mode: r.mode, n_7d: 0 };
        c.n_7d += 1; counts.set(k, c);
      }
    }
    return { rules: this.automodRules.map((r) => ({ id: r.id, mode: r.mode, note: r.note, updated_at: r.updated_at })), counts: [...counts.values()] };
  }

  /** The purge of the journal: 730 days, never a row under legal hold. */
  rpc_cm_automod_purge(): RpcResult<'cm_automod_purge'> {
    const keep = this.automodDecisions.filter((d) => d.legal_hold || this.ms - this.t(d.at) < 730 * DAY);
    const deleted = this.automodDecisions.length - keep.length;
    this.automodDecisions.splice(0, this.automodDecisions.length, ...keep);
    const kept_legal_hold = keep.filter((d) => d.legal_hold && this.ms - this.t(d.at) >= 730 * DAY).length;
    return { deleted, kept_legal_hold };
  }

  rpc_cm_filter_list(a: RpcArgs<'cm_filter_list'>): RpcResult<'cm_filter_list'> {
    this.pre(a.p_actor);
    this.needRank(a.p_actor, null, 'global_admin');
    return { terms: this.filterTerms, links: this.linkAllow };
  }

  // =========================================================================================
  // Cron

  rpc_cm_daily(a: RpcArgs<'cm_daily'>): RpcResult<'cm_daily'> {
    const day = a.p_day;
    const from = Date.parse(`${day}T00:00:00.000Z`); const to = from + DAY;
    const res: RpcResult<'cm_daily'> = {
      day, stats_rows: 0, trusted_set: 0, trusted_cleared: 0, bands_changed: 0, quiet_spaces: [], away_staff: 0, seats_reopened: 0, events_archived: 0, indexable_changed: [],
      purged: { messages: 0, hidden_text: 0, edits: 0, reports: 0, actions: 0, sanctions: 0, appeals: 0, filter_hits: 0, gif_media: 0, rate_buckets: 0, requests: 0, applications: 0 },
    };
    // stats (idempotent: the day is replaced)
    for (let i = this.stats.length - 1; i >= 0; i--) if (this.stats[i]!.day === day) this.stats.splice(i, 1);
    const inD = (iso: Iso): boolean => this.t(iso) >= from && this.t(iso) < to;
    for (const sp of this.spaces) {
      const msgs = this.messages.filter((m) => m.space_id === sp.id && m.status === 'visible' && inD(m.created_at));
      const posts = this.posts.filter((m) => m.space_id === sp.id && m.status === 'visible' && inD(m.created_at));
      const cms = this.comments.filter((m) => m.space_id === sp.id && m.status === 'visible' && inD(m.created_at));
      const acts: Record<string, number> = {};
      for (const r of this.actions.filter((x) => x.space_id === sp.id && inD(x.at))) acts[r.action] = (acts[r.action] ?? 0) + 1;
      this.stats.push({
        id: this.next('stats'), site_id: sp.site_id, space_id: sp.id, day, messages: msgs.length, posts: posts.length, comments: cms.length, posters: this.posters(sp.id, null, from, to), new_members: this.members.filter((m) => m.space_id === sp.id && inD(m.joined_at)).length,
        reports: this.reports.filter((r) => r.space_id === sp.id && inD(r.created_at)).length, actions: acts, median_review_s: null,
      });
      res.stats_rows += 1;
    }
    // One whole-site row per site per day (space_id null), empty days included, from the day the site opens: the transparency block of /community/rules reads these.
    for (const site of uniq(this.spaces.map((sp) => sp.site_id))) {
      if (!this.spaces.some((sp) => sp.site_id === site && sp.opened_at && this.t(sp.opened_at) < to)) continue;
      const mine = (spaceId: Id): boolean => this.space(spaceId).site_id === site;
      const acts = this.actions.filter((x) => x.site_id === site && inD(x.at) && !x.detail.undo_of && !this.bundleVoid(x.bundle_id));
      const removed: Record<string, number> = {};
      const seenBlocks = new Set<unknown>();
      for (const r of acts) {
        if (!r.rule) continue;
        if (r.action === 'hide' || r.action === 'delete') removed[r.rule] = (removed[r.rule] ?? 0) + 1;
        else if (r.action === 'gif_block' && !seenBlocks.has(r.detail.block_id)) { seenBlocks.add(r.detail.block_id); removed[r.rule] = (removed[r.rule] ?? 0) + Number(r.detail.places ?? 0); }
      }
      const siteAppeal = (ap: CmAppealRow): boolean => this.bundleRows(ap.bundle_id)[0]?.site_id === site;
      const secs = this.reports.filter((r) => r.site_id === site && (r.status === 'actioned' || r.status === 'dismissed') && r.resolved_at && inD(r.resolved_at))
        .map((r) => (this.t(r.resolved_at) - this.t(r.created_at)) / MS).sort((x, y) => x - y);
      const mid = secs.length === 0 ? null : Math.floor(secs.length % 2 ? secs[(secs.length - 1) / 2]! : (secs[secs.length / 2 - 1]! + secs[secs.length / 2]!) / 2);
      this.stats.push({
        id: this.next('stats'), site_id: site, space_id: null, day,
        messages: this.messages.filter((m) => m.status === 'visible' && mine(m.space_id) && inD(m.created_at)).length,
        posts: this.posts.filter((m) => m.status === 'visible' && mine(m.space_id) && inD(m.created_at)).length,
        comments: this.comments.filter((m) => m.status === 'visible' && mine(m.space_id) && inD(m.created_at)).length,
        posters: this.posters(null, site, from, to), new_members: this.members.filter((m) => mine(m.space_id) && inD(m.joined_at)).length,
        reports: this.reports.filter((r) => r.site_id === site && inD(r.created_at)).length,
        actions: {
          removed, mutes: acts.filter((r) => r.action === 'mute' || r.action === 'community_mute').length, space_bans: acts.filter((r) => r.action === 'ban').length,
          community_bans: acts.filter((r) => r.action === 'community_ban').length, appeals: this.appeals.filter((ap) => inD(ap.created_at) && siteAppeal(ap)).length,
          reversed: this.appeals.filter((ap) => ap.status === 'reversed' && ap.decided_at && inD(ap.decided_at) && siteAppeal(ap)).length,
        },
        median_review_s: mid, kpi: this.dayKpi(site, from, to, secs),
      });
      res.stats_rows += 1;
    }
    // trusted (6.1)
    for (const m of this.members.filter((x) => x.status === 'active')) {
      const prof = this.cmProfiles.get(m.user_id);
      const ok = !!prof?.onboarded_at && this.ms - this.t(m.joined_at) >= LIMITS.trusted.memberDays * DAY && m.active_days >= LIMITS.trusted.activeDays
        && (m.visible_messages >= LIMITS.trusted.visibleItems || m.visible_posts >= LIMITS.trusted.visiblePosts)
        && !this.sanctions.some((s) => s.user_id === m.user_id && this.ms - this.t(s.starts_at) < LIMITS.trusted.noSanctionDays * DAY);
      if (ok && !m.trusted_at) { m.trusted_at = this.iso(); res.trusted_set += 1; }
      if (!ok && m.trusted_at) { m.trusted_at = null; res.trusted_cleared += 1; }
    }
    // bands follow the birthday month
    for (const [uid, age] of this.ages) { const prof = this.cmProfiles.get(uid); const b = bandOf(age.birth_ym, this.ms); if (prof && prof.age_band !== b) { prof.age_band = b; res.bands_changed += 1; } }
    // quiet
    for (const sp of this.spaces.filter((s) => s.kind === 'fandom' && s.status === 'open')) { const w = this.quietWindows(sp); if (w > 0) res.quiet_spaces.push({ space_id: sp.id, windows: w as 1 | 2 }); }
    // role decay (6.4): 30 days away, 60 days the seat reopens
    const fx = effectsEmpty();
    for (const m of this.members.filter((x) => x.status === 'active' && x.role !== 'member')) {
      const last = Math.max(this.t(m.last_staff_action_at), this.t(m.last_seen_at), this.t(m.joined_at));
      if (this.ms - last > 60 * DAY) { m.role = 'member'; m.probation_until = null; res.seats_reopened += 1; this.notify(m.user_id, 'cm_role', this.space(m.space_id).site_id, `role:${m.space_id}`, null, `role:${m.space_id}`, { space_id: m.space_id, role: 'member' }, fx); }
      else if (this.ms - last > 30 * DAY) res.away_staff += 1;
    }
    // events archive 7 days after the end
    for (const c of this.channels.filter((x) => x.kind === 'event' && x.status !== 'archived' && x.ends_at && this.ms - this.t(x.ends_at) > 7 * DAY)) { c.status = 'archived'; res.events_archived += 1; }
    for (const e of this.events.filter((x) => x.status === 'scheduled' && this.t(x.ends_at) <= this.ms)) e.status = 'done';
    // indexability (10), without the flag: the flag is read by the route
    for (const p of this.posts) {
      const author = p.author_id ? this.cmProfiles.get(p.author_id) : undefined;
      const sw = (p.summary ?? '').trim().split(/\s+/).filter(Boolean).length;
      const open = this.reports.some((r) => r.target_type === 'post' && r.target_id === String(p.id) && r.status === 'open');
      const ok = !!p.featured_at && p.status === 'visible' && !p.locked_at && p.author_kind === 'fan' && author?.age_band === '18p' && p.search_opt_in && p.word_count >= 300 && sw >= 40 && sw <= 60 && this.ms - this.t(p.created_at) >= 7 * DAY && !open;
      if (ok !== p.indexable) { p.indexable = ok; res.indexable_changed.push(p.id); }
    }
    // retention (9.9)
    const age = (iso: Iso | null, d: number): boolean => iso !== null && this.ms - this.t(iso) > d * DAY;
    const drop = <T>(arr: T[], pred: (x: T) => boolean): number => { let n = 0; for (let i = arr.length - 1; i >= 0; i--) if (pred(arr[i]!)) { arr.splice(i, 1); n++; } return n; };
    const pinned = new Set(this.pins.map((p) => p.message_id));
    res.purged.messages = drop(this.messages, (m) => age(m.created_at, 365) && !pinned.has(m.id) && !m.legal_hold);
    for (const m of this.messages) if (m.status === 'hidden' && m.wipe_at && this.t(m.wipe_at) <= this.ms && m.body !== null) { m.body = null; m.gif = null; m.entities = null; res.purged.hidden_text += 1; }
    res.purged.edits = drop(this.messageEdits, (e) => age(e.edited_at, 30)) + drop(this.postEdits, (e) => age(e.edited_at, 30));
    drop(this.rateHits, (h) => age(h.at, 1));
    for (const [k, v] of [...this.noticeHits]) if (age(v.at, 2)) this.noticeHits.delete(k);
    for (const r of this.reports) if (r.status !== 'open' && !r.legal_hold && age(r.resolved_at, 365) && Object.keys(r.snapshot).length) { r.snapshot = {}; res.purged.reports += 1; }
    this.purging = true;
    res.purged.actions = drop(this.actions, (x) => age(x.at, 730));
    this.purging = false;
    res.purged.sanctions = drop(this.sanctions, (s) => !!s.ends_at && age(s.ends_at, 730));
    res.purged.appeals = drop(this.appeals, (p) => age(p.created_at, 730));
    res.purged.filter_hits = drop(this.filterHits, (h) => age(h.at, 30));
    res.purged.gif_media = drop(this.gifMedia, (g) => g.sent_count === 0 && age(g.resolved_at, 7));
    res.purged.rate_buckets = drop(this.rateBuckets, (r) => age(r.window_start, 1));
    res.purged.requests = drop(this.requests, (r) => age(r.created_at, 365));
    res.purged.applications = drop(this.applications, (x) => x.status === 'declined' && age(x.reviewed_at, 183));
    drop(this.gifBlocks, (b) => !!b.lifted_at && age(b.lifted_at, 730));
    return res;
  }
  /** True only inside the retention purge (`cm.purge` in SQL): the audit log refuses deletes otherwise. */
  private purging = false;
  /** A direct delete of the audit log, as a test would try it: the trigger refuses outside the purge. */
  tryDeleteAudit(id: Id): never | void {
    if (!this.purging) throw this.err('forbidden', { reason: 'append_only' });
    const i = this.actions.findIndex((a) => a.id === id);
    if (i >= 0) this.actions.splice(i, 1);
  }
  tryUpdateAudit(): never { throw this.err('forbidden', { reason: 'append_only' }); }

  rpc_cm_daily_thread(a: RpcArgs<'cm_daily_thread'>): RpcResult<'cm_daily_thread'> {
    // The Lounge itself (kind lounge, slug lounge), never another space of kind lounge: a Lounge that is not open means no thread that day.
    const lounge = this.spaces.find((s) => s.site_id === a.p_site && s.kind === 'lounge' && s.slug === 'lounge' && s.status === 'open' && a.p_site !== 'hub');
    if (!lounge) return { post_id: null, created: false };
    const ref = `daily:${a.p_site}:${a.p_day}`;
    const ex = this.posts.find((p) => p.legacy_ref === ref);
    if (ex) return { post_id: ex.id, created: false };
    const board = this.boardOf(lounge.id);
    const title = `Quiz of the day, ${a.p_day}: talk about it here`;
    const row: CmPostRow = {
      id: this.next('posts'), space_id: lounge.id, channel_id: board.id, site_id: lounge.site_id, author_id: null, author_kind: 'system', title, slug: `quiz-of-the-day-${a.p_day}`,
      body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Talk about the quiz of the day here. Tag answers as spoilers.' }] as never }, { type: 'quiz', attrs: { site: a.p_site, quiz_id: a.p_quiz } }] },
      body_text: 'Talk about the quiz of the day here. Tag answers as spoilers.', word_count: 11, summary: null, flair: 'Daily thread', cover: null, spoiler_arc_ord: null, status: 'visible', locked_at: null,
      pinned_at: null, featured_at: null, featured_by: null, search_opt_in: false, indexable: false, heart_count: 0, comment_count: 0, hot_score: 0, last_activity_at: this.iso(), edited_at: null,
      created_at: this.iso(), updated_at: this.iso(), legacy_ref: ref, legal_hold: false, moderation: null,
    };
    this.posts.push(row);
    return { post_id: row.id, created: true };
  }

  rpc_cm_digest_batch(a: RpcArgs<'cm_digest_batch'>): RpcResult<'cm_digest_batch'> {
    const users: RpcResult<'cm_digest_batch'>['users'] = [];
    const weekFrom = Date.parse(`${a.p_week}T00:00:00.000Z`) - 7 * DAY;
    for (const [uid, prof] of this.cmProfiles) {
      if (users.length >= a.p_limit) break;
      if (!prof.digest_weekly || this.digestSends.some((d) => d.user_id === uid && d.week === a.p_week) || this.profiles.get(uid)?.team) continue;
      const mine = this.members.filter((m) => m.user_id === uid && m.status === 'active');
      const top = mine.flatMap((m) => this.posts.filter((p) => p.space_id === m.space_id && p.status === 'visible' && this.t(p.created_at) >= weekFrom)
        .sort((x, y) => y.heart_count + y.comment_count - (x.heart_count + x.comment_count) || y.id - x.id).slice(0, 3).map((p) => ({ space_id: p.space_id, post_id: p.id, title: p.title })));
      const missed = this.notifications.filter((n) => n.user_id === uid && !n.is_read && (n.type === 'cm_reply' || n.type === 'cm_comment')).length;
      const evs = this.events.filter((e) => e.status === 'scheduled' && mine.some((m) => m.space_id === e.space_id) && this.t(e.starts_at) > this.ms && this.t(e.starts_at) < this.ms + 7 * DAY).map((e) => ({ id: e.id, title: e.title, starts_at: e.starts_at }));
      if (!top.length && !missed && !evs.length) continue;
      users.push({ user_id: uid, site_ids: uniq(mine.map((m) => this.space(m.space_id).site_id)), top_posts: top.slice(0, 3), missed_replies: missed, events: evs });
    }
    return { users };
  }

  rpc_cm_digest_mark(a: RpcArgs<'cm_digest_mark'>): RpcResult<'cm_digest_mark'> {
    if (!this.digestSends.some((d) => d.user_id === a.p_user && d.week === a.p_week)) this.digestSends.push({ id: this.next('digestSends'), user_id: a.p_user, week: a.p_week, sent_at: this.iso() });
    return { ok: true };
  }

  // =========================================================================================
  // Deletion and notifications (not RPCs: C07 extends the passport deletion; the bell reads creator_notifications)

  /** `cm_erase_user` (internal, called by the passport deletion functions, C07): tombstones and deletes everything of a user. */
  eraseUser(uid: Uuid): void {
    for (const m of this.messages) if (m.author_id === uid) { m.status = 'deleted'; m.body = null; m.gif = null; m.entities = null; m.embed = null; m.author_id = null; }
    for (const c of this.comments) if (c.author_id === uid) { c.status = 'deleted'; c.body = null; c.gif = null; c.entities = null; c.author_id = null; }
    for (const p of this.posts) if (p.author_id === uid) { p.status = 'deleted'; p.body = null; p.body_text = null; p.summary = null; p.author_id = null; p.indexable = false; }
    for (let i = this.messageEdits.length - 1; i >= 0; i--) if (!this.messages.some((m) => m.id === this.messageEdits[i]!.message_id) || this.messages.find((m) => m.id === this.messageEdits[i]!.message_id)!.status === 'deleted') this.messageEdits.splice(i, 1);
    for (let i = this.postEdits.length - 1; i >= 0; i--) if (this.posts.find((p) => p.id === this.postEdits[i]!.post_id)?.status === 'deleted') this.postEdits.splice(i, 1);
    for (let i = this.rateHits.length - 1; i >= 0; i--) if (this.rateHits[i]!.user === uid) this.rateHits.splice(i, 1);
    const gone = <T extends { user_id: Uuid }>(arr: T[]): void => { for (let i = arr.length - 1; i >= 0; i--) if (arr[i]!.user_id === uid) arr.splice(i, 1); };
    gone(this.members); gone(this.sanctions); gone(this.reactions); gone(this.reads); gone(this.hearts); gone(this.pollVotes); gone(this.reminders); gone(this.requests); gone(this.applications);
    gone(this.appeals); gone(this.blocks); gone(this.filterHits); gone(this.rateBuckets); gone(this.digestSends); gone(this.notes); gone(this.notifications);
    for (let i = this.blocks.length - 1; i >= 0; i--) if (this.blocks[i]!.other_id === uid) this.blocks.splice(i, 1);
    this.ages.delete(uid); this.cmProfiles.delete(uid);
    for (const r of this.reports) { if (r.reporter_id === uid) r.reporter_id = null; if (r.target_author === uid) r.target_author = null; }
  }

  /** The bell: unread rows of a user (what `creator_notifications` returns). */
  notificationsOf(uid: Uuid): NotifRow[] { return this.notifications.filter((n) => n.user_id === uid); }
  markNotificationsRead(uid: Uuid): void { for (const n of this.notifications) if (n.user_id === uid) n.is_read = true; }
}

/** A store with the world of docs/community/CONTRACT.md section 11 (the invented cast of plan 14.1 and nothing else). Tests and local dev. */
export function newFakeCommunity(opts: { start?: number } = {}): FakeCommunity { return new FakeCommunity(opts); }

// Re-exports the lanes need next to the store.
export type { CmClient, CmIdentity };
