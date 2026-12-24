// CM-6: the direct messages of the fake store (CM-DM01 and CM-DM02, docs/community/sql, private files). The same rules as the SQL, line for line where a
// rule decides an answer: the gate (blocks, account unavailable, friend with consent, the recipient's setting, else a request), the ghost of a request
// between two age bands (a conversation whose only member is the sender), the shadow message of a pair of two bands that already has a conversation,
// the numbering without a gap (cm_dm_vseq, cm_dm_pseq), the adoption of the ghosts when two people become friends with consent and the fold of a ghost
// when the two become of one band. Every answer a sender gets is the same whatever the ages (sql/dm-cases.test.ts runs the same cases on the SQL).
// Tests and local development only: nothing here is imported by a page or a route.

import { CmError, LIMITS } from './types';
import { DM_REACTIONS, DM_REPORT_REASONS } from './contract.types';
import { dmCardOk } from './dm-card';

export { dmCardOk };

import type {
  CmAuthor, CmBlockRow, CmDmCard, CmDmEffect, CmDmMessageOut, CmDmRpcMap, CmEffects, CmModActionRow, CmProfileRow, CmReportRow, CmSanctionRow, DmGate, DmKind,
  DmReaction, DmStatus, Id, Iso, JsonObject, Uuid,
} from './contract.types';
import type { CmErrorCode, CmErrorField, FilterCategory, SiteId } from './types';

type A<N extends keyof CmDmRpcMap> = CmDmRpcMap[N]['args'];
type R<N extends keyof CmDmRpcMap> = CmDmRpcMap[N]['result'];

const MS = 1000;
const DAY = 86400 * MS;

/** The parts of FakeCommunity this file reads (its private helpers, reached through a cast: one store, two files). */
export interface DmHost {
  profiles: Map<Uuid, { id: Uuid; handle: string; team: boolean; banned: boolean; created_at: Iso }>;
  cmProfiles: Map<Uuid, CmProfileRow>;
  blocks: CmBlockRow[];
  sanctions: CmSanctionRow[];
  reports: CmReportRow[];
  posts: Array<{ id: Id; status: string }>;
  rateHits: Array<{ user: Uuid; kind: string; at: Iso }>;
  now(): number;
  iso(ms?: number): Iso;
  t(iso: Iso | null | undefined): number;
  next(table: string): number;
  pre(actor: Uuid | null | undefined): unknown;
  assertNotRestricted(uid: Uuid, spaceId: Id | null, allowMute?: boolean): void;
  activeSanction(uid: Uuid, spaceId: Id | null): CmSanctionRow | undefined;
  hasBlocked(blocker: Uuid, other: Uuid): boolean;
  author(uid: Uuid | null, spaceId: Id | null): CmAuthor | null;
  windowCheck(stamps: number[], windows: readonly { seconds: number; max: number }[]): number;
  stickerUsable(uid: Uuid, id: string): boolean;
  filterReport(site: SiteId, spaceId: Id | null, targetType: CmReportRow['target_type'], targetId: string, authorId: Uuid | null, cat: FilterCategory, snapshot: JsonObject, fx: CmEffects): void;
  rpc_cm_block(a: { p_actor: Uuid; p_other: Uuid; p_kind: 'block' | 'mute'; p_on: boolean }): unknown;
  globalRole(uid: Uuid): 'owner' | 'global_admin' | null;
  audit(x: { actor: Uuid | null; role: CmModActionRow['actor_role']; site: SiteId; space: Id | null; action: CmModActionRow['action']; targetType: CmModActionRow['target_type']; targetId: string | null; targetUser?: Uuid | null; rule?: CmModActionRow['rule']; reason?: string | null; report?: Id | null; bundle: Id; detail?: JsonObject }): CmModActionRow;
  notify(to: Uuid | null, type: 'cm_mod', site: SiteId, groupKey: string, actor: Uuid | null, ref: string, payload: JsonObject, fx: CmEffects): void;
}

export interface DmThreadRow {
  id: Id; user_low: Uuid | null; user_high: Uuid | null; status: 'request' | 'open' | 'declined'; requested_by: Uuid | null; created_at: Iso; opened_at: Iso | null;
  last_seq: number; last_message_at: Iso | null; ghost: boolean; ghost_to: Uuid | null;
}
export interface DmMemberRow { thread_id: Id; user_id: Uuid; read_seq: number; cleared_seq: number; muted: boolean; pub_read_seq: number }
export interface DmMessageRow {
  id: Id; thread_id: Id; seq: number; author_id: Uuid | null; kind: DmKind; body: string | null; sticker_id: string | null; card: CmDmCard | null; reply_to_id: Id | null;
  status: DmStatus; client_nonce: Uuid; created_at: Iso; wipe_at: Iso | null; moderation: { action_id: Id; rule: string | null; bundle_id: Id } | null; legal_hold: boolean; shadow: boolean;
}
export interface DmReactionRow { message_id: Id; user_id: Uuid; reaction: DmReaction; created_at: Iso; shadow: boolean }
export interface FriendRequestRow { id: Id; from_id: Uuid; to_id: Uuid; status: 'pending' | 'accepted' | 'declined'; created_at: Iso; answered_at: Iso | null }

const WRITE_CATS: readonly string[] = ['abuse', 'sexual_idol', 'private_life', 'sasaeng', 'contact', 'self_harm', 'lyrics', 'spam', 'grooming', 'doxxing', 'scam', 'rumour'];
const SITES: readonly string[] = ['kpop', 'anime', 'hub'];
const norm = (s: string): string => s.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
const least = (a: Uuid, b: Uuid): Uuid => (a < b ? a : b);
const greatest = (a: Uuid, b: Uuid): Uuid => (a < b ? b : a);

export class FakeDm {
  readonly friends: Array<{ user_id: Uuid; friend_id: Uuid; created_at: Iso }> = [];
  readonly friendCodes: Array<{ code: string; user_id: Uuid; used_at: Iso | null; used_by: Uuid | null }> = [];
  readonly friendRequests: FriendRequestRow[] = [];
  readonly prefs = new Map<Uuid, { message_requests: boolean; friend_requests: boolean; show_seen: boolean; updated_at: Iso }>();
  readonly threads: DmThreadRow[] = [];
  readonly members: DmMemberRow[] = [];
  readonly messages: DmMessageRow[] = [];
  readonly reactions: DmReactionRow[] = [];
  /** What a card may point at in the fake (the SQL reads quizzes, battles, Kpopdle and plays): `quiz:<id>`, `battle:<id>`, `dle:<user>:<game>:<date>:<won>`, `play:<user>:<ref>:<score>:<n>`. */
  readonly cardRefs = new Set<string>();

  constructor(private readonly s: DmHost) {}

  // =========================================================================================
  // World helpers (tests): the KpopCards friends the SQL reads from cards_friends and cards_friend_codes.

  /** Both rows of a friendship, as a reusable invite link makes it (no consent of its own). */
  linkFriends(a: Uuid, b: Uuid): void { this.addFriendRows(a, b); }
  /** A friendship made by a one-time code (consent). */
  codeFriends(a: Uuid, b: Uuid): void {
    this.addFriendRows(a, b);
    this.friendCodes.push({ code: `C${this.s.next('dm_codes')}`, user_id: a, used_at: this.s.iso(), used_by: b });
  }
  private addFriendRows(a: Uuid, b: Uuid): void {
    for (const [x, y] of [[a, b], [b, a]] as const) if (!this.friends.some((f) => f.user_id === x && f.friend_id === y)) this.friends.push({ user_id: x, friend_id: y, created_at: this.s.iso() });
  }

  // =========================================================================================
  // Rules

  private err(code: CmErrorCode, fields: Partial<Record<CmErrorField, unknown>> = {}): CmError { return new CmError(code, fields); }
  private ms(): number { return this.s.now(); }
  private blocked(a: Uuid, b: Uuid): boolean { return this.s.hasBlocked(a, b); }

  /** cm_dm_band: the band of a reachable account, or null. */
  band(uid: Uuid | null): '15_17' | '18p' | null {
    if (!uid) return null;
    const p = this.s.profiles.get(uid);
    const c = this.s.cmProfiles.get(uid);
    if (!p || !c || p.banned || !c.onboarded_at || p.team) return null;
    if (c.age_band !== '15_17' && c.age_band !== '18p') return null;
    const now = this.ms();
    const sanctioned = this.s.sanctions.some((x) => x.user_id === uid && x.scope === 'community' && (x.kind === 'ban' || x.kind === 'age_hold') && !x.lifted_at
      && this.s.t(x.starts_at) <= now && (x.ends_at === null || this.s.t(x.ends_at) > now));
    return sanctioned ? null : c.age_band;
  }
  private friendIs(a: Uuid, b: Uuid): boolean { return this.friends.some((f) => f.user_id === a && f.friend_id === b); }
  /** cm_dm_friend_ok: friends AND consent, the same rule at every age. */
  friendOk(a: Uuid, b: Uuid): boolean {
    const f1 = this.friends.find((f) => f.user_id === a && f.friend_id === b);
    const f2 = this.friends.find((f) => f.user_id === b && f.friend_id === a);
    if (!f1 || !f2) return false;
    const since = Math.max(this.s.t(f1.created_at), this.s.t(f2.created_at));
    if (this.friendRequests.some((q) => q.status === 'accepted' && q.answered_at !== null && this.s.t(q.answered_at) >= since && ((q.from_id === a && q.to_id === b) || (q.from_id === b && q.to_id === a)))) return true;
    if (this.friendCodes.some((c) => c.used_at !== null && this.s.t(c.used_at) >= since - 60 * MS && ((c.user_id === a && c.used_by === b) || (c.user_id === b && c.used_by === a)))) return true;
    const t = this.pairThread(a, b);
    return !!t && t.status === 'open' && this.messages.some((m) => m.thread_id === t.id && m.author_id === a && !m.shadow) && this.messages.some((m) => m.thread_id === t.id && m.author_id === b && !m.shadow);
  }
  private cross(a: Uuid | null, b: Uuid | null): boolean { const x = this.band(a); const y = this.band(b); return x !== null && y !== null && x !== y; }
  private pairThread(a: Uuid, b: Uuid): DmThreadRow | undefined { return this.threads.find((t) => !t.ghost && t.user_low === least(a, b) && t.user_high === greatest(a, b)); }
  private ghostOf(from: Uuid, to: Uuid): DmThreadRow | undefined { return this.threads.find((t) => t.ghost && t.user_low === from && t.ghost_to === to); }
  private other(t: DmThreadRow, uid: Uuid): Uuid | null { return t.ghost ? t.ghost_to : t.user_low === uid ? t.user_high : t.user_low; }
  /** The other person the DM01 functions name (no ghost_to): null on a ghost. */
  private otherPlain(t: DmThreadRow, uid: Uuid): Uuid | null { return t.user_low === uid ? t.user_high : t.user_low; }

  /** cm_dm_gate. */
  gate(actor: Uuid, to: Uuid | null): DmGate {
    if (!to || to === actor) return 'cannot_message';
    if (this.blocked(actor, to)) return 'blocked';
    if (this.blocked(to, actor)) return 'cannot_message';
    if (this.band(actor) === null || this.band(to) === null) return 'cannot_message';
    if (this.friendOk(actor, to)) return 'friend';
    const p = this.prefs.get(to);
    if (p && !p.message_requests) {
      const t = this.pairThread(actor, to);
      if (!(t && (t.status === 'open' || t.requested_by === to))) return 'cannot_message';
    }
    return 'request';
  }

  /** cm_dm_pre: account, onboarding, age, sanctions. */
  private dmPre(actor: Uuid): void {
    this.s.pre(actor);
    const c = this.s.cmProfiles.get(actor);
    if (!c?.onboarded_at) throw this.err('not_onboarded');
    if (c.age_band !== '15_17' && c.age_band !== '18p') throw this.err('under_age');
    this.s.assertNotRestricted(actor, null, false);
  }
  private threadOf(uid: Uuid, id: Id): DmThreadRow {
    const t = this.threads.find((x) => x.id === id && (x.user_low === uid || x.user_high === uid));
    if (!t) throw this.err('not_found');
    return t;
  }
  private member(thread: Id, uid: Uuid | null): DmMemberRow | undefined { return uid ? this.members.find((m) => m.thread_id === thread && m.user_id === uid) : undefined; }
  private addMember(thread: Id, uid: Uuid): void {
    const t = this.threads.find((x) => x.id === thread)!;
    if (t.ghost && uid !== t.user_low) throw new Error('cm_dm: a ghost conversation has no member but its sender');
    if (!this.member(thread, uid)) this.members.push({ thread_id: thread, user_id: uid, read_seq: 0, cleared_seq: 0, muted: false, pub_read_seq: 0 });
  }
  /** Every write of read_seq goes here: the trigger cm_dm_members_pub_seq. */
  private setRead(m: DmMemberRow, v: number): void {
    if (m.read_seq === v) return;
    m.read_seq = v;
    const t = this.threads.find((x) => x.id === m.thread_id)!;
    const o = this.other(t, m.user_id);
    if (o === null || !(this.cross(m.user_id, o) && !this.friendOk(m.user_id, o))) m.pub_read_seq = v;
  }
  private hiddenFrom(m: DmMessageRow, viewer: Uuid | null): boolean { return (m.shadow || m.status === 'held') && m.author_id !== viewer; }
  /** cm_dm_vseq. */
  private vseq(thread: Id, viewer: Uuid | null, seq: number): number {
    return seq - this.messages.filter((x) => x.thread_id === thread && x.seq <= seq && this.hiddenFrom(x, viewer)).length;
  }
  /** cm_dm_pseq. */
  private pseq(thread: Id, viewer: Uuid, display: number | null | undefined): number | null {
    if (display === null || display === undefined) return null;
    let v = display;
    for (const h of this.messages.filter((x) => x.thread_id === thread && this.hiddenFrom(x, viewer)).map((x) => x.seq).sort((a, b) => a - b)) {
      if (h <= v) v += 1; else break;
    }
    return v;
  }
  /** cm_dm_msg_out. */
  private out(m: DmMessageRow, viewer: Uuid | null): CmDmMessageOut {
    const live = m.status === 'visible' || m.status === 'held';
    const q = m.reply_to_id !== null ? this.messages.find((x) => x.id === m.reply_to_id) : undefined;
    const quote = q && (q.author_id === viewer || (q.status !== 'held' && !q.shadow))
      ? { id: q.id, author_id: q.author_id, kind: q.kind, excerpt: q.status === 'visible' && q.body !== null ? q.body.slice(0, 120) : null, sticker: q.status === 'visible' ? q.sticker_id : null }
      : null;
    return {
      id: m.id, thread_id: m.thread_id, seq: this.vseq(m.thread_id, viewer, m.seq), author_id: m.author_id, mine: m.author_id === viewer, kind: m.kind, status: m.status,
      body: live ? m.body : null, sticker: live ? m.sticker_id : null, card: live ? m.card : null, at: m.created_at, reply_to: quote,
      reactions: this.reactions.filter((x) => x.message_id === m.id && (!x.shadow || x.user_id === viewer))
        .sort((a, b) => this.s.t(a.created_at) - this.s.t(b.created_at) || (a.reaction < b.reaction ? -1 : a.reaction > b.reaction ? 1 : 0))
        .map((x) => ({ user_id: x.user_id, reaction: x.reaction })),
    };
  }
  private fxAdd(fx: CmEffects, e: CmDmEffect): CmEffects { (fx.dm ??= []).push(e); return fx; }
  private moveIn(ids: Id[], into: DmThreadRow): void {
    const rows = this.messages.filter((m) => ids.includes(m.id)).sort((a, b) => this.s.t(a.created_at) - this.s.t(b.created_at) || a.id - b.id);
    rows.forEach((m, i) => { m.thread_id = into.id; m.seq = into.last_seq + i + 1; m.shadow = true; });
    into.last_seq += rows.length;
  }
  private dropThread(id: Id): void {
    for (let i = this.members.length - 1; i >= 0; i--) if (this.members[i]!.thread_id === id) this.members.splice(i, 1);
    const ids = new Set(this.messages.filter((m) => m.thread_id === id).map((m) => m.id));
    for (let i = this.reactions.length - 1; i >= 0; i--) if (ids.has(this.reactions[i]!.message_id)) this.reactions.splice(i, 1);
    for (let i = this.messages.length - 1; i >= 0; i--) if (this.messages[i]!.thread_id === id) this.messages.splice(i, 1);
    for (const m of this.messages) if (m.reply_to_id !== null && ids.has(m.reply_to_id)) m.reply_to_id = null;
    const k = this.threads.findIndex((t) => t.id === id); if (k >= 0) this.threads.splice(k, 1);
  }
  /** cm_dm_ghost_adopt. */
  private ghostAdopt(a: Uuid, b: Uuid): void {
    if (a === b) return;
    let t = this.pairThread(a, b);
    let gids = this.threads.filter((x) => x.ghost && ((x.user_low === a && x.ghost_to === b) || (x.user_low === b && x.ghost_to === a))).map((x) => x.id).sort((x, y) => x - y);
    if (gids.length === 0) return;
    if (!t) {
      t = this.threads.find((x) => x.id === gids[0])!;
      Object.assign(t, { ghost: false, ghost_to: null, user_low: least(a, b), user_high: greatest(a, b), status: 'open', opened_at: this.s.iso(), last_message_at: null });
      for (const m of this.messages) if (m.thread_id === t.id) m.shadow = true;
      gids = gids.slice(1);
    } else if (t.status !== 'open') { t.status = 'open'; t.opened_at = this.s.iso(); }
    this.addMember(t.id, t.user_low!); this.addMember(t.id, t.user_high!);
    const ids = this.messages.filter((m) => gids.includes(m.thread_id)).map((m) => m.id);
    if (ids.length > 0) this.moveIn(ids, t);
    for (const g of gids) { for (let i = this.members.length - 1; i >= 0; i--) if (this.members[i]!.thread_id === g) this.members.splice(i, 1); const k = this.threads.findIndex((x) => x.id === g); if (k >= 0) this.threads.splice(k, 1); }
  }
  /** cm_dm_ghost_fold. */
  private ghostFold(actor: Uuid, to: Uuid, requester: Uuid | null): void {
    const g = this.ghostOf(actor, to);
    if (!g) return;
    const t = this.pairThread(actor, to);
    if (!t) {
      Object.assign(g, { ghost: false, ghost_to: null, user_low: least(actor, to), user_high: greatest(actor, to), last_message_at: null, requested_by: requester ?? g.requested_by });
      for (const m of this.messages) if (m.thread_id === g.id) m.shadow = true;
      this.addMember(g.id, to);
    } else {
      const ids = this.messages.filter((m) => m.thread_id === g.id).map((m) => m.id);
      if (ids.length > 0) this.moveIn(ids, t);
      for (let i = this.members.length - 1; i >= 0; i--) if (this.members[i]!.thread_id === g.id) this.members.splice(i, 1);
      const k = this.threads.findIndex((x) => x.id === g.id); if (k >= 0) this.threads.splice(k, 1);
    }
  }

  // =========================================================================================
  // Writes

  rpc_cm_dm_send(a: A<'cm_dm_send'>): R<'cm_dm_send'> {
    const actor = a.p_actor;
    this.dmPre(actor);
    if (!a.p_nonce) throw this.err('body_invalid');
    const replay = this.messages.find((m) => m.author_id === actor && m.client_nonce === a.p_nonce);
    if (replay) return { thread_id: replay.thread_id, message: this.out(replay, actor), created: false, held: replay.status === 'held', effects: {} };
    const prof = this.s.profiles.get(actor)!;
    const age = this.ms() - this.s.t(prof.created_at);
    if (age < LIMITS.accountAgeChat * MS) throw this.err('account_too_new', { retry_after: Math.ceil((this.s.t(prof.created_at) + LIMITS.accountAgeChat * MS - this.ms()) / MS) });
    const to = a.p_to;
    const g = this.gate(actor, to);
    if (g === 'blocked' || g === 'cannot_message') throw this.err(g);

    const kind = a.p_kind;
    const body = a.p_body == null ? null : (a.p_body.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, '') || null);
    const site = a.p_site ?? 'kpop';
    if (!kind || !['text', 'sticker', 'card'].includes(kind)) throw this.err('body_invalid');
    if ((a.p_hold != null && !WRITE_CATS.includes(a.p_hold)) || (a.p_flag != null && !WRITE_CATS.includes(a.p_flag)) || !SITES.includes(site)) throw this.err('body_invalid');
    if ((kind === 'text') !== (body !== null) || (kind === 'sticker') !== (a.p_sticker != null) || (kind === 'card') !== (a.p_card != null)) throw this.err('body_invalid');
    if (body !== null && body.length > 1000) throw this.err('too_long', { limit: 1000 });
    if (kind === 'sticker' && !this.s.stickerUsable(actor, a.p_sticker!)) throw this.err('forbidden', { reason: 'sticker_locked' });
    if (kind === 'card') {
      const c = a.p_card as unknown as Record<string, unknown>;
      if (!dmCardOk(c)) throw this.err('body_invalid', { reason: 'card' });
      if (c.t === 'quiz' && !this.cardRefs.has(`quiz:${String(c.quiz)}`)) throw this.err('not_found');
      if (c.t === 'post' && !this.s.posts.some((p) => p.id === c.post && p.status === 'visible')) throw this.err('not_found');
      if ((c.t === 'duel' || c.t === 'duel_result') && !this.cardRefs.has(`battle:${String(c.battle)}`)) throw this.err('not_found');
      if (c.t === 'duel_result' && !([actor, to].includes(c.a as Uuid) && [actor, to].includes(c.b as Uuid) && c.a !== c.b)) throw this.err('body_invalid', { reason: 'card' });
      if (c.t === 'dle' && !this.cardRefs.has(`dle:${actor}:${String(c.game)}:${String(c.date)}:${String(c.won)}`)) throw this.err('not_found');
      if (c.t === 'beat' && c.game === 'quiz' && !this.cardRefs.has(`play:${actor}:${String(c.ref)}:${String(c.score)}:${String(c.n)}`)) throw this.err('not_found');
    }

    const cross = g === 'request' && this.cross(actor, to);
    if (g === 'friend') this.ghostAdopt(actor, to);
    if (g === 'request' && !cross) { this.ghostFold(actor, to, null); this.ghostFold(to, actor, actor); }
    let t = this.pairThread(actor, to);
    let found = !!t;
    let ghost = false; let shadow = false; let fresh = false;
    if (!found && cross) { ghost = true; t = this.ghostOf(actor, to); found = !!t; }
    else if (found) shadow = cross;
    if (!found) {
      const c = this.s.cmProfiles.get(actor)!;
      const isNew = this.ms() - this.s.t(c.onboarded_at) < LIMITS.newMemberHours * 3600 * MS;
      if (g === 'request') {
        const n = this.threads.filter((x) => x.requested_by === actor && x.status !== 'open' && this.ms() - this.s.t(x.created_at) < DAY).length;
        if (n >= (isNew ? 3 : 10)) throw this.err('rate_limited', { retry_after: 86400, reason: 'requests' });
      }
      const row: DmThreadRow = ghost
        ? { id: this.s.next('dm_threads'), user_low: actor, user_high: null, status: 'request', requested_by: actor, created_at: this.s.iso(), opened_at: null, last_seq: 0, last_message_at: null, ghost: true, ghost_to: to }
        : { id: this.s.next('dm_threads'), user_low: least(actor, to), user_high: greatest(actor, to), status: g === 'friend' ? 'open' : 'request', requested_by: actor, created_at: this.s.iso(), opened_at: g === 'friend' ? this.s.iso() : null, last_seq: 0, last_message_at: null, ghost: false, ghost_to: null };
      this.threads.push(row);
      t = row; fresh = true;
      this.addMember(row.id, actor);
      if (!ghost) this.addMember(row.id, to);
    }
    const th = t!;
    if (!fresh && !this.messages.some((z) => z.thread_id === th.id && (z.author_id === actor || (z.status !== 'held' && !z.shadow)))) fresh = true;
    if (th.status !== 'open' && (g === 'friend' || th.requested_by !== actor)) { th.status = 'open'; th.opened_at = this.s.iso(); }
    if (th.status !== 'open') {
      if (this.messages.some((x) => x.thread_id === th.id && x.author_id === actor)) throw this.err('request_pending');
      if (kind !== 'text') throw this.err('forbidden', { reason: 'request_text_only' });
      if (body!.length >= 12 && new Set(this.messages.filter((x) => x.author_id === actor && x.thread_id !== th.id && this.ms() - this.s.t(x.created_at) < DAY && x.body !== null && norm(x.body) === norm(body!)).map((x) => x.thread_id)).size >= 2) {
        throw this.err('duplicate');
      }
    }
    if (a.p_reply_to != null && !this.messages.some((q) => q.id === a.p_reply_to && q.thread_id === th.id && q.status === 'visible' && (!q.shadow || q.author_id === actor))) throw this.err('reply_invalid');
    const mine = this.messages.filter((x) => x.author_id === actor && this.ms() - this.s.t(x.created_at) < 3600 * MS).map((x) => this.s.t(x.created_at));
    const retry = this.s.windowCheck(mine, LIMITS.chat[th.status === 'open' ? 'member' : 'new']);
    if (retry > 0) throw this.err('rate_limited', { retry_after: retry });
    if (body !== null && body.length >= 12 && this.messages.some((x) => x.thread_id === th.id && x.author_id === actor && this.ms() - this.s.t(x.created_at) < 60 * MS && x.body !== null && norm(x.body) === norm(body))) throw this.err('duplicate');
    if (kind === 'sticker') {
      const last2 = this.messages.filter((x) => x.thread_id === th.id && (!x.shadow || x.author_id === actor)).sort((x, y) => y.seq - x.seq).slice(0, 2);
      if (last2.filter((z) => z.author_id === actor && z.sticker_id === a.p_sticker).length === 2) throw this.err('duplicate');
    }

    th.last_seq += 1;
    if (a.p_hold == null && shadow === false) th.last_message_at = this.s.iso();
    const m: DmMessageRow = {
      id: this.s.next('dm_messages'), thread_id: th.id, seq: th.last_seq, author_id: actor, kind, body, sticker_id: a.p_sticker ?? null, card: a.p_card ?? null, reply_to_id: a.p_reply_to ?? null,
      status: a.p_hold == null ? 'visible' : 'held', client_nonce: a.p_nonce, created_at: this.s.iso(), wipe_at: null, moderation: null,
      legal_hold: a.p_hold === 'grooming' || a.p_hold === 'sasaeng', shadow,
    };
    this.messages.push(m);
    const me = this.member(th.id, actor); if (me) this.setRead(me, th.last_seq);
    let fx: CmEffects = {};
    const cat = a.p_hold ?? a.p_flag;
    if (cat) {
      const snap = { kind: 'dm_message', body: m.body, sticker: m.sticker_id, card: m.card, thread_id: th.id, at: m.created_at, request: th.status !== 'open', delivered: !(ghost || shadow) } as unknown as JsonObject;
      this.s.filterReport(site as SiteId, null, 'dm_message' as CmReportRow['target_type'], String(m.id), actor, cat, snap, fx);
    }
    if (a.p_hold == null && !(ghost || shadow)) fx = this.fxAdd(fx, { user_id: to, event: th.status === 'open' ? 'dm' : 'dm_request', thread_id: th.id, message_id: m.id, muted: this.member(th.id, to)?.muted ?? null });
    return { thread_id: th.id, message: this.out(m, actor), created: true, held: a.p_hold != null, request: th.status !== 'open', new_thread: fresh, effects: fx };
  }

  rpc_cm_dm_request_answer(a: A<'cm_dm_request_answer'>): R<'cm_dm_request_answer'> {
    this.s.pre(a.p_actor);
    const t = this.threadOf(a.p_actor, a.p_thread);
    if (t.status !== 'request' || t.requested_by === a.p_actor) throw this.err('action_invalid');
    const other = this.otherPlain(t, a.p_actor);
    const fx: CmEffects = {};
    if (a.p_answer === 'accept') {
      if (other === null || ['blocked', 'cannot_message'].includes(this.gate(a.p_actor, other))) throw this.err('cannot_message');
      t.status = 'open'; t.opened_at = this.s.iso();
      this.fxAdd(fx, { user_id: other, event: 'dm_request', thread_id: t.id, accepted: true });
    } else if (a.p_answer === 'delete' || a.p_answer === 'block') {
      if (a.p_answer === 'block' && other !== null) this.s.rpc_cm_block({ p_actor: a.p_actor, p_other: other, p_kind: 'block', p_on: true });
      t.status = 'declined';
      const me = this.member(t.id, a.p_actor);
      if (me) { me.cleared_seq = t.last_seq; this.setRead(me, t.last_seq); }
    } else throw this.err('action_invalid');
    return { ok: true, effects: fx };
  }

  rpc_cm_dm_read(a: A<'cm_dm_read'>): R<'cm_dm_read'> {
    this.s.pre(a.p_actor);
    const t = this.threadOf(a.p_actor, a.p_thread);
    const v = Math.min(Math.max(this.pseq(t.id, a.p_actor, Math.max(a.p_seq ?? 0, 0)) ?? 0, 0), t.last_seq);
    const me = this.member(t.id, a.p_actor);
    let n = 0;
    if (me && me.read_seq < v) { this.setRead(me, v); n = 1; }
    const other = this.otherPlain(t, a.p_actor);
    const fx: CmEffects = {};
    if (n === 1 && t.status === 'open' && other !== null && !(this.cross(a.p_actor, other) && !this.friendOk(a.p_actor, other)) && (this.prefs.get(a.p_actor)?.show_seen ?? true) && !this.blocked(a.p_actor, other)) {
      this.fxAdd(fx, { user_id: other, event: 'dm_seen', thread_id: t.id, seq: this.vseq(t.id, other, v) });
    }
    return { ok: true, effects: fx };
  }

  rpc_cm_dm_typing(a: A<'cm_dm_typing'>): R<'cm_dm_typing'> {
    this.s.pre(a.p_actor);
    const t = this.threadOf(a.p_actor, a.p_thread);
    const other = this.otherPlain(t, a.p_actor);
    if (t.status !== 'open' || other === null || this.s.activeSanction(a.p_actor, null) !== undefined || ['blocked', 'cannot_message'].includes(this.gate(a.p_actor, other))
      || (this.cross(a.p_actor, other) && !this.friendOk(a.p_actor, other))) return { effects: {} };
    return { effects: { dm: [{ user_id: other, event: 'dm_typing', thread_id: t.id }] } };
  }

  rpc_cm_dm_react(a: A<'cm_dm_react'>): R<'cm_dm_react'> {
    this.dmPre(a.p_actor);
    if (!a.p_reaction || !(DM_REACTIONS as readonly string[]).includes(a.p_reaction) || a.p_on == null) throw this.err('body_invalid');
    const m = this.messages.find((x) => x.id === a.p_message && x.status === 'visible' && (!x.shadow || x.author_id === a.p_actor));
    if (!m) throw this.err('not_found');
    const t = this.threadOf(a.p_actor, m.thread_id);
    if (t.status !== 'open') throw this.err('action_invalid');
    const other = this.otherPlain(t, a.p_actor);
    const g = this.gate(a.p_actor, other);
    if (g === 'blocked' || g === 'cannot_message') throw this.err(g);
    const sh = this.cross(a.p_actor, other) && !this.friendOk(a.p_actor, other!);
    if (a.p_on) {
      const stamps = this.reactions.filter((x) => x.user_id === a.p_actor && this.ms() - this.s.t(x.created_at) < 60 * MS).map((x) => this.s.t(x.created_at));
      const retry = this.s.windowCheck(stamps, [{ seconds: 60, max: 60 }]);
      if (retry > 0) throw this.err('rate_limited', { retry_after: retry });
      if (!this.reactions.some((x) => x.message_id === m.id && x.user_id === a.p_actor && x.reaction === a.p_reaction)) this.reactions.push({ message_id: m.id, user_id: a.p_actor, reaction: a.p_reaction, created_at: this.s.iso(), shadow: sh });
    } else {
      const k = this.reactions.findIndex((x) => x.message_id === m.id && x.user_id === a.p_actor && x.reaction === a.p_reaction);
      if (k >= 0) this.reactions.splice(k, 1);
    }
    return { message: this.out(m, a.p_actor), effects: sh ? {} : { dm: [{ user_id: other!, event: 'dm_react', thread_id: t.id, message_id: m.id }] } };
  }

  rpc_cm_dm_unsend(a: A<'cm_dm_unsend'>): R<'cm_dm_unsend'> {
    this.s.pre(a.p_actor);
    const m = this.messages.find((x) => x.id === a.p_message && x.author_id === a.p_actor);
    if (!m) throw this.err('not_found');
    if (m.status !== 'visible' && m.status !== 'held') return { ok: true, effects: {} };
    const t = this.threadOf(a.p_actor, m.thread_id);
    const other = this.otherPlain(t, a.p_actor);
    const was = m.status;
    m.status = 'deleted'; m.wipe_at = this.s.iso(this.ms() + 30 * DAY);
    return { ok: true, effects: other === null || was === 'held' || m.shadow ? {} : { dm: [{ user_id: other, event: 'dm_gone', thread_id: t.id, message_id: m.id }] } };
  }

  rpc_cm_dm_thread_set(a: A<'cm_dm_thread_set'>): R<'cm_dm_thread_set'> {
    this.s.pre(a.p_actor);
    const t = this.threadOf(a.p_actor, a.p_thread);
    const me = this.member(t.id, a.p_actor);
    if (me) {
      if (a.p_muted != null) me.muted = a.p_muted;
      if (a.p_clear) { me.cleared_seq = t.last_seq; this.setRead(me, t.last_seq); }
    }
    return { ok: true };
  }

  rpc_cm_dm_set_prefs(a: A<'cm_dm_set_prefs'>): R<'cm_dm_set_prefs'> {
    this.s.pre(a.p_actor);
    const p = this.prefs.get(a.p_actor) ?? { message_requests: true, friend_requests: true, show_seen: true, updated_at: this.s.iso() };
    if (a.p_message_requests != null) p.message_requests = a.p_message_requests;
    if (a.p_friend_requests != null) p.friend_requests = a.p_friend_requests;
    if (a.p_show_seen != null) p.show_seen = a.p_show_seen;
    p.updated_at = this.s.iso();
    this.prefs.set(a.p_actor, p);
    return { message_requests: p.message_requests, friend_requests: p.friend_requests, show_seen: p.show_seen };
  }

  rpc_cm_dm_search(a: A<'cm_dm_search'>): R<'cm_dm_search'> {
    this.dmPre(a.p_actor);
    const q = (a.p_q ?? '').trim().replace(/^@/, '').toLowerCase();
    if (q.length < 2 || q.length > 30) return { members: [] };
    const stamps = this.s.rateHits.filter((h) => h.user === a.p_actor && h.kind === 'dm_search').map((h) => this.s.t(h.at));
    const retry = this.s.windowCheck(stamps, [{ seconds: 60, max: 30 }]);
    if (retry > 0) throw this.err('rate_limited', { retry_after: retry });
    this.s.rateHits.push({ user: a.p_actor, kind: 'dm_search', at: this.s.iso() });
    const hits = [...this.s.profiles.values()]
      .filter((p) => p.handle.toLowerCase().startsWith(q) && p.id !== a.p_actor && this.band(p.id) !== null && !this.blocked(p.id, a.p_actor) && !this.blocked(a.p_actor, p.id))
      .map((p) => ({ p, fr: this.friendIs(a.p_actor, p.id) }))
      .sort((x, y) => Number(y.fr) - Number(x.fr) || (x.p.handle < y.p.handle ? -1 : x.p.handle > y.p.handle ? 1 : 0))
      .slice(0, 8);
    return { members: hits.map((h) => ({ ...this.s.author(h.p.id, null)!, friend: h.fr })) };
  }

  rpc_cm_friend_answer(a: A<'cm_friend_answer'>): R<'cm_friend_answer'> {
    this.dmPre(a.p_actor);
    const q = this.friendRequests.find((x) => x.from_id === a.p_from && x.to_id === a.p_actor && x.status === 'pending');
    if (!q || a.p_accept == null) throw this.err('not_found');
    const fx: CmEffects = {};
    if (a.p_accept) {
      if (this.blocked(a.p_actor, a.p_from) || this.blocked(a.p_from, a.p_actor) || this.band(a.p_from) === null) throw this.err('cannot_add');
      if (this.friends.filter((f) => f.user_id === a.p_actor && f.friend_id !== a.p_from).length >= 100 || this.friends.filter((f) => f.user_id === a.p_from && f.friend_id !== a.p_actor).length >= 100) {
        throw this.err('limit_reached', { limit: 100 });
      }
      this.addFriendRows(a.p_actor, a.p_from);
      const t = this.pairThread(a.p_actor, a.p_from);
      if (t && t.status !== 'open') { t.status = 'open'; t.opened_at = this.s.iso(); }
      this.ghostAdopt(a.p_actor, a.p_from);
      this.fxAdd(fx, { user_id: a.p_from, event: 'friend', with: a.p_actor });
    }
    q.status = a.p_accept ? 'accepted' : 'declined'; q.answered_at = this.s.iso();
    return { ok: true, friend: a.p_accept, effects: fx };
  }

  rpc_cm_friend_request(a: A<'cm_friend_request'>): R<'cm_friend_request'> {
    this.dmPre(a.p_actor);
    if (this.blocked(a.p_actor, a.p_to)) throw this.err('blocked');
    if (!a.p_to || a.p_to === a.p_actor || this.blocked(a.p_to, a.p_actor) || this.band(a.p_to) === null) throw this.err('cannot_add');
    if (this.friendRequests.some((x) => x.from_id === a.p_to && x.to_id === a.p_actor && x.status === 'pending')) return this.rpc_cm_friend_answer({ p_actor: a.p_actor, p_from: a.p_to, p_accept: true });
    if (this.friendIs(a.p_actor, a.p_to) && this.gate(a.p_actor, a.p_to) === 'friend') return { ok: true, friend: true, effects: {} };
    const p = this.prefs.get(a.p_to);
    if (p && !p.friend_requests) throw this.err('cannot_add');
    const q = this.friendRequests.find((x) => x.from_id === a.p_actor && x.to_id === a.p_to);
    if (q && (q.status === 'pending' || (q.status === 'declined' && q.answered_at !== null && this.ms() - this.s.t(q.answered_at) < 30 * DAY))) return { ok: true, friend: false, effects: {} };
    if (this.friends.filter((f) => f.user_id === a.p_actor).length >= 100) throw this.err('limit_reached', { limit: 100 });
    const stamps = this.friendRequests.filter((x) => x.from_id === a.p_actor && this.ms() - this.s.t(x.created_at) < DAY).map((x) => this.s.t(x.created_at));
    const retry = this.s.windowCheck(stamps, [{ seconds: 86400, max: 20 }]);
    if (retry > 0) throw this.err('rate_limited', { retry_after: retry });
    if (q) { q.status = 'pending'; q.created_at = this.s.iso(); q.answered_at = null; }
    else this.friendRequests.push({ id: this.s.next('dm_friend_requests'), from_id: a.p_actor, to_id: a.p_to, status: 'pending', created_at: this.s.iso(), answered_at: null });
    return { ok: true, friend: false, effects: { dm: [{ user_id: a.p_to, event: 'friend', from: a.p_actor }] } };
  }

  rpc_cm_friend_remove(a: A<'cm_friend_remove'>): R<'cm_friend_remove'> {
    this.s.pre(a.p_actor);
    for (let i = this.friends.length - 1; i >= 0; i--) { const f = this.friends[i]!; if ((f.user_id === a.p_actor && f.friend_id === a.p_other) || (f.user_id === a.p_other && f.friend_id === a.p_actor)) this.friends.splice(i, 1); }
    for (let i = this.friendRequests.length - 1; i >= 0; i--) {
      const q = this.friendRequests[i]!;
      if ((q.from_id === a.p_actor && q.to_id === a.p_other) || (q.from_id === a.p_other && q.to_id === a.p_actor && q.status !== 'declined')) this.friendRequests.splice(i, 1);
    }
    return { ok: true };
  }

  rpc_cm_dm_report(a: A<'cm_dm_report'>): R<'cm_dm_report'> {
    this.s.pre(a.p_actor);
    if (!a.p_reason || !(DM_REPORT_REASONS as readonly string[]).includes(a.p_reason)) throw this.err('reason_invalid');
    if ((a.p_details ?? '').length > 500) throw this.err('too_long', { limit: 500 });
    const m = this.messages.find((x) => x.id === a.p_message && x.status !== 'held' && !x.shadow);
    if (!m) throw this.err('not_found');
    const t = this.threadOf(a.p_actor, m.thread_id);
    if (m.author_id === a.p_actor) throw this.err('cannot_report_self');
    const c = this.s.cmProfiles.get(a.p_actor);
    if (c?.reports_paused_until && this.s.t(c.reports_paused_until) > this.ms()) throw this.err('report_paused', { until: c.reports_paused_until });
    if (this.s.reports.some((r) => r.reporter_id === a.p_actor && (r.target_type as string) === 'dm_message' && r.target_id === String(a.p_message))) throw this.err('already_reported');
    const stamps = this.s.reports.filter((r) => r.reporter_id === a.p_actor && this.ms() - this.s.t(r.created_at) < DAY).map((r) => this.s.t(r.created_at));
    const retry = this.s.windowCheck(stamps, [{ seconds: 86400, max: LIMITS.reportsPerDay.member as number }]);
    if (retry > 0) throw this.err('rate_limited', { retry_after: retry });
    const base: Record<string, 0 | 1 | 2 | 3> = { minor_risk: 0, sasaeng: 0, self_harm: 0, insult: 1, hate: 1, sexual: 1, illegal: 1, private_life: 2, spam: 2, spoiler: 2, impersonation: 2 };
    let prio: 0 | 1 | 2 | 3 = base[a.p_reason] ?? 3;
    if (c?.age_band === '15_17' && m.author_id && this.s.cmProfiles.get(m.author_id)?.age_band === '18p') prio = a.p_reason === 'sexual' ? 0 : (Math.min(prio, 1) as 0 | 1);
    const cleared = this.member(t.id, a.p_actor)?.cleared_seq ?? 0;
    const ctx = this.messages.filter((x) => x.thread_id === t.id && x.seq < m.seq && x.seq > cleared && x.status !== 'held' && !x.shadow).sort((x, y) => y.seq - x.seq).slice(0, 20).sort((x, y) => x.seq - y.seq)
      .map((x) => ({ id: x.id, by: x.author_id === a.p_actor ? 'reporter' : 'reported', at: x.created_at, kind: x.kind, body: x.body, sticker: x.sticker_id, card: x.card, status: x.status }));
    const site = (a.p_site ?? 'kpop') as SiteId;
    const row = {
      id: this.s.next('reports'), site_id: site, space_id: null, target_type: 'dm_message' as CmReportRow['target_type'], target_id: String(m.id), target_author: m.author_id,
      snapshot: { kind: 'dm_message', body: m.body, sticker: m.sticker_id, card: m.card, status: m.status, thread_id: t.id, at: m.created_at, friends: m.author_id ? this.friendIs(a.p_actor, m.author_id) : false, context: ctx } as unknown as JsonObject,
      reporter_id: a.p_actor, notifier: null, reason: a.p_reason as CmReportRow['reason'], details: a.p_details ?? null, priority: prio, status: 'open' as const, is_notice: false, source: 'fan' as const,
      filter_category: null, ip_hash: null, assigned_to: null, resolved_by: null, resolved_at: null, action_id: null, legal_hold: prio === 0 && a.p_reason !== 'self_harm', created_at: this.s.iso(),
    } satisfies CmReportRow;
    this.s.reports.push(row);
    const fx: CmEffects = {};
    if (prio === 0) {
      if (a.p_reason !== 'self_harm') for (const x of this.messages) if (x.thread_id === t.id && x.seq <= m.seq && x.seq > m.seq - 21) x.legal_hold = true;
      (fx.alerts ??= []).push({ kind: 'p0', space_id: null, ref: `report:${row.id}` });
    } else if (new Set(this.s.reports.filter((r) => (r.target_type as string) === 'dm_message' && r.target_author === m.author_id && r.source === 'fan' && this.ms() - this.s.t(r.created_at) < 7 * DAY).map((r) => r.reporter_id)).size >= 3) {
      (fx.alerts ??= []).push({ kind: 'escalation', space_id: null, ref: `report:${row.id}` });
    }
    const block = a.p_block === true && m.author_id !== null;
    if (block) this.s.rpc_cm_block({ p_actor: a.p_actor, p_other: m.author_id!, p_kind: 'block', p_on: true });
    const d = new Date(this.ms());
    const ym = `${String(d.getUTCFullYear()).slice(2)}${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    return { report_id: row.id, reference: `N-${ym}-${String(row.id).padStart(4, '0')}`, blocked: block, effects: fx };
  }

  rpc_cm_dm_mod_act(a: A<'cm_dm_mod_act'>): R<'cm_dm_mod_act'> {
    this.s.pre(a.p_actor);
    const role = this.s.globalRole(a.p_actor);
    if (!role) throw this.err('forbidden', { reason: 'role' });
    const m = this.messages.find((x) => x.id === a.p_message);
    if (!m) throw this.err('not_found');
    const reps = this.s.reports.filter((r) => (r.target_type as string) === 'dm_message' && r.target_id === String(m.id));
    const rep = [...reps].sort((x, y) => Number(['open', 'escalated'].includes(y.status)) - Number(['open', 'escalated'].includes(x.status)) || x.id - y.id)[0];
    if (!rep) throw this.err('not_found');
    const act = a.p_action;
    const ok = (act === 'hide' && (m.status === 'visible' || m.status === 'held')) || (act === 'delete' && m.status !== 'deleted')
      || (act === 'restore' && m.status === 'hidden' && (m.body ?? m.sticker_id ?? m.card) !== null) || (act === 'approve' && m.status === 'held');
    if (!act || !ok) throw this.err('action_invalid');
    if (m.author_id !== null && m.author_id === a.p_actor) throw this.err('target_protected');
    const restrict = act === 'hide' || act === 'delete';
    if (restrict) {
      if (!a.p_rule || !/^(R([1-9]|10)|LAW)$/.test(a.p_rule)) throw this.err('rule_required');
      if (!(a.p_reason ?? '').trim()) throw this.err('reason_required');
      if (a.p_reason!.length > 500) throw this.err('too_long', { limit: 500 });
    }
    const t = this.threads.find((x) => x.id === m.thread_id)!;
    let other: Uuid | null = m.author_id === t.user_low ? t.user_high : t.user_low;
    if (m.shadow) other = null;
    const bundle = this.s.next('bundles');
    const row = this.s.audit({ actor: a.p_actor, role, site: rep.site_id, space: null, action: act, targetType: 'dm_message' as CmModActionRow['target_type'], targetId: String(m.id), targetUser: m.author_id, rule: (a.p_rule ?? null) as CmModActionRow['rule'], reason: a.p_reason ?? null, report: rep.id, bundle });
    const fx: CmEffects = {};
    const was = m.status;
    if (restrict) {
      m.status = 'hidden'; m.wipe_at = this.s.iso(this.ms() + 183 * DAY); m.moderation = { action_id: row.id, rule: a.p_rule ?? null, bundle_id: bundle };
      if (other !== null && was === 'visible') this.fxAdd(fx, { user_id: other, event: 'dm_gone', thread_id: t.id, message_id: m.id });
      if (m.author_id !== null) {
        this.fxAdd(fx, { user_id: m.author_id, event: 'dm_gone', thread_id: t.id, message_id: m.id });
        this.s.notify(m.author_id, 'cm_mod', rep.site_id, `mod:bundle:${bundle}`, null, `bundle:${bundle}`, { bundle_id: bundle }, fx);
      }
    } else {
      m.status = 'visible'; m.wipe_at = null; m.moderation = null;
      if (was === 'held' && !m.shadow) {
        const om = this.member(t.id, other); if (om) this.setRead(om, Math.min(om.read_seq, m.seq - 1));
        t.last_message_at = this.s.iso(Math.max(this.s.t(t.last_message_at ?? m.created_at), this.s.t(m.created_at)));
      }
      if (other !== null) this.fxAdd(fx, { user_id: other, event: 'dm', thread_id: t.id, message_id: m.id });
    }
    for (const r of reps) if (r.status === 'open' || r.status === 'escalated') { r.status = 'actioned'; r.resolved_by = a.p_actor; r.resolved_at = this.s.iso(); r.action_id = row.id; }
    return { bundle_id: bundle, notice_id: restrict ? bundle : null, target_user: m.author_id, effects: fx };
  }

  rpc_cm_dm_purge(): R<'cm_dm_purge'> {
    const now = this.ms();
    let wiped = 0;
    for (const m of this.messages) {
      if ((m.status === 'hidden' || m.status === 'deleted') && m.wipe_at !== null && this.s.t(m.wipe_at) <= now && !m.legal_hold && (m.body !== null || m.card !== null || m.sticker_id !== null)) {
        m.body = null; m.card = null; m.sticker_id = null; wiped += 1;
      }
    }
    const before = this.messages.length;
    const gone = new Set(this.messages.filter((m) => now - this.s.t(m.created_at) > 90 * DAY && !m.legal_hold && !(m.status === 'hidden' && m.wipe_at !== null && this.s.t(m.wipe_at) > now)).map((m) => m.id));
    for (let i = this.messages.length - 1; i >= 0; i--) if (gone.has(this.messages[i]!.id)) this.messages.splice(i, 1);
    for (const m of this.messages) if (m.reply_to_id !== null && gone.has(m.reply_to_id)) m.reply_to_id = null;
    for (let i = this.reactions.length - 1; i >= 0; i--) if (gone.has(this.reactions[i]!.message_id)) this.reactions.splice(i, 1);
    const n = before - this.messages.length;
    const old = this.threads.filter((t) => now - this.s.t(t.created_at) > 30 * DAY && !this.messages.some((m) => m.thread_id === t.id && (m.legal_hold || m.status === 'hidden' || t.status === 'open' || now - this.s.t(m.created_at) < 30 * DAY))).map((t) => t.id);
    for (const id of old) this.dropThread(id);
    const fr = this.friendRequests.length;
    for (let i = this.friendRequests.length - 1; i >= 0; i--) { const q = this.friendRequests[i]!; if (q.status !== 'accepted' && now - this.s.t(q.answered_at ?? q.created_at) > 30 * DAY) this.friendRequests.splice(i, 1); }
    return { messages: n, wiped, threads: old.length, friend_requests: fr - this.friendRequests.length };
  }

  rpc_cm_dm_export(a: A<'cm_dm_export'>): R<'cm_dm_export'> {
    this.s.pre(a.p_actor);
    const p = this.prefs.get(a.p_actor);
    return {
      direct_messages: this.messages.filter((m) => m.author_id === a.p_actor).sort((x, y) => x.id - y.id).map((m) => ({ thread_id: m.thread_id, at: m.created_at, kind: m.kind, body: m.body, sticker: m.sticker_id, card: m.card, status: m.status })),
      friend_requests: this.friendRequests.filter((q) => q.from_id === a.p_actor || q.to_id === a.p_actor).sort((x, y) => x.id - y.id)
        .map((q) => ({ sent: q.from_id === a.p_actor, status: q.from_id === a.p_actor && q.status === 'declined' ? 'pending' as const : q.status, at: q.created_at })),
      preferences: p ? { message_requests: p.message_requests, friend_requests: p.friend_requests, show_seen: p.show_seen, updated_at: p.updated_at } : null,
    };
  }

  // =========================================================================================
  // Reads (the viewer is auth.uid())

  private viewer(v: Uuid | null): Uuid { this.s.pre(v); return v!; }

  rpc_cm_friend_list(_a: A<'cm_friend_list'>, v0: Uuid | null): R<'cm_friend_list'> {
    const v = this.viewer(v0);
    const by = (x: { handle: string }, y: { handle: string }): number => (x.handle < y.handle ? -1 : x.handle > y.handle ? 1 : 0);
    const friends = this.friends.filter((f) => f.user_id === v && this.s.profiles.get(f.friend_id) && !this.s.profiles.get(f.friend_id)!.banned && !this.blocked(v, f.friend_id))
      .map((f) => ({ ...this.s.author(f.friend_id, null)!, since: f.created_at })).sort(by);
    const recv = this.friendRequests.filter((q) => q.to_id === v && q.status === 'pending' && this.band(q.from_id) !== null && !this.blocked(v, q.from_id))
      .sort((x, y) => this.s.t(y.created_at) - this.s.t(x.created_at)).map((q) => ({ ...this.s.author(q.from_id, null)!, at: q.created_at }));
    const sent = this.friendRequests.filter((q) => q.from_id === v && (q.status === 'pending' || q.status === 'declined') && this.ms() - this.s.t(q.created_at) < 30 * DAY)
      .sort((x, y) => this.s.t(y.created_at) - this.s.t(x.created_at)).map((q) => ({ ...this.s.author(q.to_id, null)!, at: q.created_at }));
    return { friends, received: recv, sent };
  }

  private effAt(t: DmThreadRow, v: Uuid): number {
    const own = this.messages.filter((s) => s.thread_id === t.id && s.shadow && s.author_id === v).map((s) => this.s.t(s.created_at));
    return Math.max(this.s.t(t.last_message_at ?? t.created_at), ...own);
  }

  rpc_cm_dm_inbox(a: A<'cm_dm_inbox'>, v0: Uuid | null): R<'cm_dm_inbox'> {
    const v = this.viewer(v0);
    const box = a.p_box ?? 'main';
    if (box !== 'main' && box !== 'requests') throw this.err('body_invalid');
    const lim = Math.min(Math.max(a.p_limit ?? 30, 1), 50);
    let cur: number | null = null;
    if (a.p_cursor != null) { const c = this.threads.find((x) => x.id === a.p_cursor && (x.user_low === v || x.user_high === v)); cur = c ? this.effAt(c, v) : null; }
    const rows = this.members.filter((me) => me.user_id === v).map((me) => ({ me, t: this.threads.find((x) => x.id === me.thread_id)! })).filter(({ t }) => t && (t.user_low === v || t.user_high === v))
      .map(({ me, t }) => {
        const lm = this.messages.filter((m) => m.thread_id === t.id && m.seq > me.cleared_seq && (m.author_id === v || (m.status !== 'held' && !m.shadow))).sort((x, y) => y.seq - x.seq)[0];
        return { me, t, other: this.other(t, v), eff: this.effAt(t, v), lm };
      })
      .filter((r) => r.lm !== undefined)
      .filter((r) => (box === 'main' ? r.t.status === 'open' || r.t.requested_by === v : r.t.status === 'request' && r.t.requested_by !== v))
      .filter((r) => r.other === null || !this.blocked(v, r.other))
      .filter((r) => a.p_cursor == null || r.eff < (cur ?? Infinity) || (r.eff === (cur ?? Infinity) && r.t.id < a.p_cursor))
      .sort((x, y) => y.eff - x.eff || y.t.id - x.t.id)
      .slice(0, lim);
    const threads = rows.map((r) => ({
      thread_id: r.t.id, with: this.s.author(r.other, null), pending: r.t.status !== 'open', muted: r.me.muted, at: this.s.iso(r.eff),
      unread: Math.min(100, this.messages.filter((m) => m.thread_id === r.t.id && m.seq > Math.max(r.me.read_seq, r.me.cleared_seq) && m.author_id !== v && m.status === 'visible' && !m.shadow).length),
      last: this.out(r.lm!, v),
    }));
    return { threads, next_cursor: rows.length === lim ? rows[rows.length - 1]!.t.id : null };
  }

  rpc_cm_dm_history(a: A<'cm_dm_history'>, v0: Uuid | null): R<'cm_dm_history'> {
    const v = this.viewer(v0);
    const t = this.threadOf(v, a.p_thread);
    const me = this.member(t.id, v)!;
    const other = this.other(t, v);
    const lim = Math.min(Math.max(a.p_limit ?? 50, 1), 100);
    const before = a.p_before != null ? this.pseq(t.id, v, a.p_before) : null;
    const after = a.p_after != null ? this.pseq(t.id, v, a.p_after) : null;
    const pool = this.messages.filter((m) => m.thread_id === t.id && m.seq > me.cleared_seq && (m.author_id === v || (m.status !== 'held' && !m.shadow)) && (before === null || m.seq < before) && (after === null || m.seq > after));
    const picked = (a.p_after == null ? pool.sort((x, y) => y.seq - x.seq) : pool.sort((x, y) => x.seq - y.seq)).slice(0, lim).sort((x, y) => x.seq - y.seq);
    const g = other === null ? 'cannot_message' : this.gate(v, other);
    const om = this.member(t.id, other);
    return {
      thread_id: t.id, with: this.s.author(other, null), status: t.status === 'open' ? 'open' : t.requested_by === v ? 'sent' : 'received',
      can_write: g === 'friend' || g === 'request', friend: g === 'friend', blocked: g === 'blocked', muted: me.muted, read_seq: this.vseq(t.id, v, me.read_seq),
      seen_seq: t.status === 'open' && other !== null && (this.prefs.get(other)?.show_seen ?? true) ? (om ? this.vseq(t.id, v, om.pub_read_seq) : null) : null,
      messages: picked.map((m) => this.out(m, v)),
    };
  }

  rpc_cm_dm_unread(_a: A<'cm_dm_unread'>, v0: Uuid | null): R<'cm_dm_unread'> {
    const v = this.viewer(v0);
    let main = 0; let req = 0;
    for (const me of this.members.filter((x) => x.user_id === v)) {
      const t = this.threads.find((x) => x.id === me.thread_id)!;
      if (t.status !== 'open' && t.status !== 'request') continue;
      const mark = Math.max(me.read_seq, me.cleared_seq);
      if (!(t.last_seq > mark)) continue;
      if (!this.messages.some((m) => m.thread_id === t.id && m.seq > mark && m.author_id !== v && m.status === 'visible' && !m.shadow)) continue;
      const o = t.user_low === v ? t.user_high : t.user_low;
      if (o !== null && this.blocked(v, o)) continue;
      if (t.status === 'open' && !me.muted) main += 1;
      if (t.status === 'request' && t.requested_by !== v) req += 1;
    }
    const fr = this.friendRequests.filter((q) => q.to_id === v && q.status === 'pending' && this.band(q.from_id) !== null && !this.blocked(v, q.from_id)).length;
    return { messages: main, requests: req, friend_requests: fr };
  }

  rpc_cm_dm_state(a: A<'cm_dm_state'>, v0: Uuid | null): R<'cm_dm_state'> {
    const v = this.viewer(v0);
    const o = a.p_other;
    const cands = this.threads.filter((t) => this.member(t.id, v) && ((!t.ghost && t.user_low === least(v, o) && t.user_high === greatest(v, o)) || (t.ghost && t.user_low === v && t.ghost_to === o)))
      .filter((t) => t.status === 'open' || t.requested_by === v || (t.status === 'request' && this.messages.some((m) => m.thread_id === t.id && m.status === 'visible' && !m.shadow)))
      .filter((t) => this.messages.some((m) => m.thread_id === t.id && (m.author_id === v || (m.status !== 'held' && !m.shadow))))
      .sort((x, y) => Number(x.ghost) - Number(y.ghost) || x.id - y.id);
    const request = this.friendRequests.some((q) => q.from_id === o && q.to_id === v && q.status === 'pending') ? 'received'
      : this.friendRequests.some((q) => q.from_id === v && q.to_id === o && (q.status === 'pending' || q.status === 'declined')) ? 'sent' : 'none';
    return { can: this.gate(v, o), friend: this.friendIs(v, o), thread_id: cands[0]?.id ?? null, request };
  }
}
