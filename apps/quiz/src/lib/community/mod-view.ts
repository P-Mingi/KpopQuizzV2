// View-model helpers of the moderator queue (boards S25 and flow-moderation, plan 9.4): labels, priority names, the SLA countdown,
// ordering, grouping, bulk selection, excerpts, reliability and author panel rows. Pure: no React, no clock (every function takes `now`),
// no fetch. The components of components/community/cm/mod are thin renderers of these. Lane D (CMD), sub-agent U2.

import { canDecideAppeal } from './permissions';
import { ruleLine } from './rules-text';
import { REPORT_REASON_TEXT, SLA_SECONDS } from './types';

import type { StaffRole } from './permissions';
import type { CmModActionRow, CmQueueDetail, CmQueueItem, CmStaffMessage } from './contract.types';
import type { ModAction, ReportReason } from './types';

// ---------------------------------------------------------------------------------------------
// Priorities and sources

export const PRIORITY_NAMES = ['P0', 'P1', 'P2', 'P3'] as const;
export type PriorityName = (typeof PRIORITY_NAMES)[number];
export const priorityName = (p: 0 | 1 | 2 | 3): PriorityName => PRIORITY_NAMES[p];

/** "1 h", "12 h", "24 h", "72 h": the target per level, from SLA_SECONDS (callout a of S25). */
export const priorityTarget = (p: 0 | 1 | 2 | 3): string => `${SLA_SECONDS[p] / 3600} h`;

export interface PriorityChip { key: PriorityName; target: string; count: number; label: string }
/** The four chips above the list: "P0 1 h". `count` is the number of waiting items of that level. */
export function priorityChips(items: readonly CmQueueItem[]): PriorityChip[] {
  return PRIORITY_NAMES.map((key, i) => {
    const count = items.filter((q) => q.priority === i).length;
    const target = priorityTarget(i as 0 | 1 | 2 | 3);
    return { key, target, count, label: `${key}, target ${target}, ${count} waiting` };
  });
}

export const QUEUE_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'reports', label: 'Reports' },
  { id: 'held', label: 'Held' },
  { id: 'flags', label: 'Flags' },
  { id: 'appeals', label: 'Appeals' },
  { id: 'escalations', label: 'Escalations' },
] as const;
export type QueueFilterId = (typeof QUEUE_FILTERS)[number]['id'];

export const SOURCE_LABEL: Readonly<Record<CmQueueItem['source'], string>> = {
  reports: 'Reports', held: 'Held', flags: 'Flags', appeals: 'Appeals', escalations: 'Escalations',
};

export function filterQueue(items: readonly CmQueueItem[], filter: QueueFilterId): CmQueueItem[] {
  return items.filter((q) => filter === 'all' || q.source === filter);
}

/** Priority P0 to P3, then age (oldest first), then key, so the order never jumps. */
export function sortQueue(items: readonly CmQueueItem[]): CmQueueItem[] {
  return [...items].sort((a, b) => a.priority - b.priority || Date.parse(a.created_at) - Date.parse(b.created_at) || a.key.localeCompare(b.key));
}

// ---------------------------------------------------------------------------------------------
// SLA countdown

export type SlaTone = 'ok' | 'urgent' | 'overdue';
export interface Sla {
  seconds: number;
  /** "22 min left", "11 h 39 min left", "2 days left", "Overdue by 12 min". */
  text: string;
  /** "P0 · 22 min left", "Appeal · 6 days left". */
  label: string;
  tone: SlaTone;
  overdue: boolean;
}

const APPEAL_TARGET_S = 7 * 86400;

export function formatSpan(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(s / 60);
  if (m < 60) return `${Math.max(m, 1)} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return m % 60 ? `${h} h ${m % 60} min` : `${h} h`;
  const d = Math.floor(h / 24);
  return `${d} ${d === 1 ? 'day' : 'days'}`;
}

/** The countdown of one item from its `sla_due_at` (an appeal counts down its 7 days). `now` in ms or a Date. */
export function slaCountdown(item: Pick<CmQueueItem, 'sla_due_at' | 'priority' | 'source'>, now: number | Date): Sla {
  const nowMs = typeof now === 'number' ? now : now.getTime();
  const seconds = Math.round((Date.parse(item.sla_due_at) - nowMs) / 1000);
  const prefix = item.source === 'appeals' ? 'Appeal' : priorityName(item.priority);
  const overdue = seconds <= 0;
  const text = overdue ? `Overdue by ${formatSpan(-seconds)}` : `${formatSpan(seconds)} left`;
  const target = item.source === 'appeals' ? APPEAL_TARGET_S : SLA_SECONDS[item.priority];
  const tone: SlaTone = overdue ? 'overdue' : item.priority === 0 && item.source !== 'appeals' ? 'urgent' : seconds / target < 0.25 ? 'urgent' : 'ok';
  return { seconds, text, label: `${prefix} · ${text}`, tone, overdue };
}

/** The banner over the list while a P0 waits: "P0 waiting: 22 min left." (null when none). Uses the most urgent P0. */
export function p0Banner(items: readonly CmQueueItem[], now: number | Date): string | null {
  const p0 = items.filter((q) => q.priority === 0 && q.source !== 'appeals');
  if (!p0.length) return null;
  const first = [...p0].sort((a, b) => Date.parse(a.sla_due_at) - Date.parse(b.sla_due_at))[0]!;
  return `P0 waiting: ${slaCountdown(first, now).text}.`;
}
export const P0_EMAIL_LINE = 'Mingi and the on-call staff got an email.';

// ---------------------------------------------------------------------------------------------
// Titles and excerpts

const REASON_SHORT: Partial<Record<ReportReason, string>> = { insult: 'Insult' };
export const reasonLabel = (r: ReportReason): string => REASON_SHORT[r] ?? REASON_TEXT_SAFE(r);
const REASON_TEXT_SAFE = (r: ReportReason): string => REPORT_REASON_TEXT[r] ?? r;

export interface TitleCtx { /** Channel slug by channel id (the queue item carries the id only). */ channelSlug?: (id: number) => string | null | undefined }

const ACTION_WORD: Partial<Record<ModAction, string>> = { hide: 'a hide', delete: 'a removal', warn: 'a warning', mute: 'a mute', ban: 'a ban', community_mute: 'a community mute', community_ban: 'a community ban', age_hold: 'an age hold', gif_block: 'a GIF block' };

/** "@yuna_dive appeals a hide and a mute" from the server's list title "Appeal by @yuna_dive · hide + mute". */
export function appealListTitle(item: Pick<CmQueueItem, 'title' | 'author'>): string {
  const m = /^Appeal by @(\S+) · (.+)$/.exec(item.title);
  const handle = m?.[1] ?? item.author?.handle ?? '';
  const words = (m?.[2] ?? '').split(' + ').map((a) => ACTION_WORD[a as ModAction] ?? `a ${a.replace(/_/g, ' ')}`).filter(Boolean);
  return `@${handle} appeals ${joinAnd(words) || 'a decision'}`;
}

/** The list title of an item, built from the data (never the raw reason codes of the server title):
 *  "3 reports · Insult · @pablo_atiny in #general", "Held by the filter · sasaeng ...", "Lyrics heuristic ...". */
export function itemTitle(item: CmQueueItem, ctx: TitleCtx = {}): string {
  if (item.source === 'appeals') return appealListTitle(item);
  const reasons = item.reasons.map(reasonLabel);
  const where = item.author ? ` · @${item.author.handle}${item.channel_id !== null && ctx.channelSlug?.(item.channel_id) ? ` in #${ctx.channelSlug(item.channel_id)}` : ''}` : '';
  switch (item.source) {
    case 'held':
      return `Held by the filter${reasons.length ? ` · ${reasons.join(', ')}` : ''}${where}`;
    case 'flags':
      return `${reasons.length ? reasons.join(', ') : 'Filter flag'}${where}`;
    case 'escalations':
      return `Escalated${reasons.length ? ` · ${reasons.join(', ')}` : ''}${where}`;
    default: {
      const n = item.report_count || 1;
      return `${n} ${n === 1 ? 'report' : 'reports'}${reasons.length ? ` · ${reasons.join(', ')}` : ''}${where}`;
    }
  }
}

function joinAnd(parts: string[]): string {
  if (parts.length <= 1) return parts[0] ?? '';
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/** One line of a message for a list: whitespace collapsed, cut at a word edge, three ASCII dots. */
export function excerpt(text: string | null | undefined, max = 80): string {
  const t = (text ?? '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, Math.max(1, max - 3));
  const edge = cut.lastIndexOf(' ');
  return `${(edge > max * 0.5 ? cut.slice(0, edge) : cut).trimEnd()}...`;
}

/** Blurred by default for P0 and for sexual content (S25 callout b). */
export function blurByDefault(item: Pick<CmQueueItem, 'priority' | 'reasons'>): boolean {
  return item.priority === 0 || item.reasons.includes('sexual');
}

// ---------------------------------------------------------------------------------------------
// "Lucie is looking at this"

export type Assignee = { id: string; handle: string; name?: string | undefined };

export const assigneeName = (a: Assignee): string => a.name?.trim() || `@${a.handle}`;

/** The claim line shown on an item another moderator opened; null for an unclaimed item or one the viewer holds. */
export function claimLine(assigned: Assignee | null, viewerId: string): string | null {
  if (!assigned || assigned.id === viewerId) return null;
  return `${assigneeName(assigned)} is looking at this`;
}

// ---------------------------------------------------------------------------------------------
// Bulk selection (S25 state 9, callout e)

export interface BulkState {
  count: number;
  /** All selected items have one author. */
  ok: boolean;
  author: string | null;
  /** "2 selected · @noor_once" (null when nothing is selected). */
  label: string | null;
  /** "Act on both" for two, "Act on all 3" otherwise. */
  actLabel: string;
  /** "Pick items of one fan to act together." for mixed authors. */
  warning: string | null;
}
export const BULK_MIXED = 'Pick items of one fan to act together.';

export function bulkState(items: readonly CmQueueItem[], selected: readonly string[]): BulkState {
  const picked = items.filter((q) => selected.includes(q.key));
  const authors = new Set(picked.map((q) => q.author?.id ?? `none:${q.key}`));
  const ok = picked.length > 0 && authors.size === 1 && picked.every((q) => q.author !== null);
  const author = ok ? picked[0]!.author!.handle : null;
  return {
    count: picked.length,
    ok,
    author,
    label: picked.length ? `${picked.length} selected${author ? ` · @${author}` : ''}` : null,
    actLabel: picked.length === 2 ? 'Act on both' : `Act on all ${picked.length}`,
    warning: picked.length > 1 && !ok ? BULK_MIXED : null,
  };
}

/** Items that can be selected for a bulk action: reports, held and flags with an author (never an appeal). */
export const selectable = (q: CmQueueItem): boolean => q.author !== null && q.source !== 'appeals';

export function groupByAuthor(items: readonly CmQueueItem[]): Array<{ author: string | null; items: CmQueueItem[] }> {
  const out = new Map<string, { author: string | null; items: CmQueueItem[] }>();
  for (const q of items) {
    const k = q.author?.id ?? '';
    const g = out.get(k) ?? { author: q.author?.handle ?? null, items: [] };
    g.items.push(q);
    out.set(k, g);
  }
  return [...out.values()];
}

// ---------------------------------------------------------------------------------------------
// Context view: author panel, reporters, messages

export function accountAge(days: number): string {
  if (days < 1) return 'Under 1 day';
  if (days === 1) return '1 day';
  if (days < 60) return `${days} days`;
  const months = Math.floor(days / 30);
  if (months < 24) return `${months} months`;
  return `${Math.floor(months / 12)} years`;
}

export interface PanelRow { k: string; v: string }

export function authorPanelRows(a: NonNullable<CmQueueDetail['author']>): PanelRow[] {
  return [
    { k: 'Account age', v: accountAge(a.account_age_days) },
    { k: 'Member status', v: a.is_new_member ? 'New member' : 'Member' },
    { k: 'Sanctions in this space', v: a.sanctions_here === 0 ? 'None' : String(a.sanctions_here) },
    { k: 'Prior reports', v: String(a.prior_upheld_reports) },
    ...(a.plays !== undefined ? [{ k: 'Quiz plays', v: String(a.plays) }] : []),
  ];
}

type Reporter = CmQueueDetail['reporters'][number];

/** "reliable: 9 of 10 upheld", "first report", "new reporter: fewer than 3 reports so far", "unreliable: 1 of 6 upheld". */
export function reliabilityLabel(r: Pick<Reporter, 'reliability' | 'led_to_action' | 'of'>): string {
  if (r.reliability === 'new') return r.of === 0 ? 'first report' : 'new reporter: fewer than 3 reports so far';
  return `${r.reliability}: ${r.led_to_action} of ${r.of} upheld`;
}

/** "Insult · 3 reports" style summary under a cluster title (S25 state 7). */
export function reporterLine(r: Reporter): string {
  const tier = r.tier === 'trusted' || r.tier === 'staff' ? ' · trusted, counts twice' : '';
  return `${r.handle ? `@${r.handle}` : 'A visitor'} · ${reliabilityLabel(r)}${tier}`;
}

export interface ContextRow { key: string; time: string; handle: string; text: string | null; gif: CmStaffMessage['gif']; reported: boolean; hidden: boolean }

const pad = (n: number): string => String(n).padStart(2, '0');
/** "18:52" in the given time zone (the reader's own when omitted). */
export function clock(iso: string, timeZone?: string): string {
  const d = new Date(iso);
  try {
    const parts = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', ...(timeZone ? { timeZone } : {}) }).formatToParts(d);
    const g = (t: string): string => parts.find((p) => p.type === t)?.value ?? '00';
    return `${g('hour')}:${g('minute')}`;
  } catch {
    return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
  }
}

export function contextRows(msgs: readonly CmStaffMessage[], timeZone?: string): ContextRow[] {
  return msgs.map((m) => ({
    key: String(m.id), time: clock(m.at, timeZone), handle: m.author ? `@${m.author.handle}` : 'System', text: m.body, gif: m.gif, reported: m.reported,
    hidden: m.status === 'hidden' || m.status === 'deleted',
  }));
}

/** "Show 10 earlier" and "Show 10 later": the context pages by 10 (S25 callout c). */
export const MORE_BEFORE = 'Show 10 earlier';
export const MORE_AFTER = 'Show 10 later';

// ---------------------------------------------------------------------------------------------
// Actions as words (appeal review, audit)

export function durationShort(s: number | null | undefined): string {
  if (s === null || s === undefined) return '';
  if (s <= 86400 && s % 3600 === 0) return `${s / 3600} h`;
  if (s % 86400 === 0) return `${s / 86400} d`;
  if (s % 3600 === 0) return `${s / 3600} h`;
  return `${Math.round(s / 60)} min`;
}

const ACTION_NAME: Partial<Record<ModAction, string>> = {
  hide: 'Hide', delete: 'Delete', warn: 'Warn', mute: 'Mute', ban: 'Ban', community_mute: 'Community mute', community_ban: 'Community ban',
  age_hold: 'Age hold', restore: 'Restore', approve: 'Approve', unmute: 'Unmute', unban: 'Unban', lift: 'Lift', lock: 'Lock', unlock: 'Unlock',
  mark_spoiler: 'Mark spoiler', escalate: 'Escalate', report_dismiss: 'Dismiss', gif_block: 'Block GIF', appeal_decide: 'Appeal decided',
};
/** "Hide", "Mute 24 h", "Ban permanent". */
export function actionLabel(action: ModAction, durationS: number | null | undefined): string {
  const base = ACTION_NAME[action] ?? action.replace(/_/g, ' ');
  if (action === 'ban' || action === 'community_ban') return durationS == null ? `${base} permanent` : `${base} ${durationShort(durationS)}`;
  if (action === 'mute' || action === 'community_mute') return durationS == null ? base : `${base} ${durationShort(durationS)}`;
  return base;
}

/** "@yuna_dive appeals a hide and a 24 h mute (R2)" from the action rows of the appealed bundle. */
export function appealTitle(handle: string, rows: readonly Pick<CmModActionRow, 'action' | 'duration_s' | 'rule'>[]): string {
  const words = rows
    .filter((r) => ACTION_WORD[r.action])
    .map((r) => {
      const w = ACTION_WORD[r.action]!;
      if ((r.action === 'mute' || r.action === 'ban') && r.duration_s !== null) return `a ${durationShort(r.duration_s)} ${w.replace(/^an? /, '')}`;
      return w;
    });
  const rule = rows.find((r) => r.rule)?.rule;
  return `@${handle} appeals ${joinAnd(words) || 'a decision'}${rule ? ` (${rule})` : ''}`;
}

export const ruleSentence = (rule: CmModActionRow['rule']): string => ruleLine(rule) ?? 'No rule is attached.';

// ---------------------------------------------------------------------------------------------
// From a queue item to the target of the action sheet

export interface SpaceFacts { id: number; slug: string; name: string; site: import('./types').SiteId }

/** The `SheetTarget` of a queue item (and its detail when loaded). An item with no report (a held post, a flag) still acts on its target. */
export function sheetTargetOf(item: CmQueueItem, detail: CmQueueDetail | null, space: SpaceFacts, channelSlug?: (id: number) => string | null | undefined): import('./action-sheet').SheetTarget {
  const t = item.target.type;
  const type = t === 'url' ? 'report' : t;
  // D8: a public notice (URL target) that names no space is closed by global staff with dismiss or escalate, on the report itself.
  const spaceless = t === 'url' && item.space_id === null;
  const slug = item.channel_id !== null ? channelSlug?.(item.channel_id) : null;
  const msg = detail?.context.target ?? null;
  return {
    type: type as import('./types').AuditTargetType,
    id: t === 'url' ? String(item.report_ids[0] ?? '') : item.target.id,
    spaceId: spaceless ? null : (item.space_id ?? space.id),
    site: space.site,
    spaceName: space.name,
    spaceSlug: space.slug,
    channel: item.channel_id !== null && slug ? { id: item.channel_id, slug } : null,
    authorHandle: item.author?.handle ?? null,
    noun: type === 'message' || type === 'post' || type === 'comment' ? type : (t as string) === 'dm_message' ? 'message' : type === 'member' ? 'member' : 'item',
    excerpt: msg?.body ?? item.excerpt,
    reasons: item.reasons,
    reportCount: item.report_count,
    reportId: item.report_ids[0] ?? null,
    status: item.hidden ? 'hidden' : item.source === 'held' ? 'held' : 'visible',
    sensitive: blurByDefault(item),
  };
}

// ---------------------------------------------------------------------------------------------
// CM-6: a reported or filtered direct message (target type dm_message, CM-DM01). The console shows its words from the report's snapshot, the
// conversation lines before it when a fan reported it, and "Not delivered" when the recipient never got it (a request between two age bands, or a
// message the other person cannot see: snapshot.delivered false, CM-DM02). Never an age: the priority alone says how urgent it is.

export const isDmItem = (item: Pick<CmQueueItem, 'target'>): boolean => (item.target.type as string) === 'dm_message';

export interface DmItemFacts {
  /** "Direct message", "Message request" or "Direct message · not delivered". */
  label: string;
  delivered: boolean;
  body: string | null;
  sticker: string | null;
  /** The lines of the conversation before the message (a fan report), oldest first: who wrote it, from the reporter's side. */
  context: Array<{ key: string; by: 'reporter' | 'reported'; text: string }>;
}

const str = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);

/** What the console shows of a direct message item, from its snapshot. Null for any other item. */
export function dmItemFacts(item: Pick<CmQueueItem, 'target'>, snapshot: Readonly<Record<string, unknown>> | null | undefined): DmItemFacts | null {
  if (!isDmItem(item)) return null;
  const snap = snapshot ?? {};
  const delivered = snap.delivered !== false;
  const kind = snap.request === true ? 'Message request' : 'Direct message';
  const ctx = Array.isArray(snap.context) ? snap.context : [];
  return {
    label: delivered ? kind : `${kind} · not delivered`,
    delivered,
    body: str(snap.body),
    sticker: str(snap.sticker),
    context: ctx.flatMap((c, i) => {
      if (typeof c !== 'object' || c === null) return [];
      const o = c as Record<string, unknown>;
      const text = str(o.body) ?? (str(o.sticker) ? `Sticker: ${String(o.sticker)}` : o.card ? 'A game or share card' : null);
      return text ? [{ key: `${String(o.id ?? i)}`, by: o.by === 'reporter' ? 'reporter' as const : 'reported' as const, text }] : [];
    }),
  };
}

/** True for a public notice that names no space: only Dismiss and Escalate are offered, and only global staff reach it. */
export const isSpacelessNotice = (item: Pick<CmQueueItem, 'target' | 'space_id'>): boolean => item.target.type === 'url' && item.space_id === null;

/** "8 min ago" for the age of an item. */
export const ageText = (createdAt: string, now: number | Date): string =>
  `${formatSpan((((typeof now === 'number' ? now : now.getTime()) - Date.parse(createdAt)) / 1000))} ago`;

/** The small meta line under an item title: "#general · 8 min ago · escalated to the owner automatically" (P0). */
export function itemMeta(item: CmQueueItem, now: number | Date, channelSlug?: (id: number) => string | null | undefined): string {
  const slug = item.channel_id !== null ? channelSlug?.(item.channel_id) : null;
  return [slug ? `#${slug}` : null, ageText(item.created_at, now), item.priority === 0 && item.source !== 'appeals' ? 'escalated to the owner automatically' : null].filter(Boolean).join(' · ');
}

/** The note under a list row (the board's second line). */
export function itemNote(item: CmQueueItem): string | null {
  if (item.source === 'reports' && item.hidden) return 'Hidden automatically after 3 reports.';
  return item.excerpt ? excerpt(item.excerpt, 90) : null;
}

// ---------------------------------------------------------------------------------------------
// Appeal review (flow screen 14, correction 3): who may decide

export type AppealBlock = 'actor' | 'probation' | 'power' | 'chain';
export interface AppealRouting { canDecide: boolean; block: AppealBlock | null; message: string | null }

/** The heaviest action of the appealed bundle, as the key of ACTION_POWER. */
export function heaviestKind(rows: ReadonlyArray<Pick<CmModActionRow, 'action' | 'duration_s'>>): string {
  const has = (a: ModAction): boolean => rows.some((r) => r.action === a);
  if (has('community_ban') || has('community_mute') || has('age_hold')) return 'community_sanction';
  const ban = rows.find((r) => r.action === 'ban');
  if (ban) return ban.duration_s === null ? 'ban_permanent' : 'ban_temp';
  const mute = rows.find((r) => r.action === 'mute');
  if (mute) return (mute.duration_s ?? 0) > 86400 ? 'mute_7d' : 'mute_short';
  return has('warn') ? 'warn' : 'hide';
}

/** Can this viewer decide this appeal, and if not, why. The assignee rule: not the staff member who acted, a power at least equal to the
 *  action's, a space admin or the owner when the actor is a space admin. A probation moderator never decides. */
export function appealRouting(viewer: { id: string; role: StaffRole }, rows: ReadonlyArray<Pick<CmModActionRow, 'action' | 'duration_s' | 'actor_id' | 'actor_role'>>, spaceLabel: string): AppealRouting {
  const isActor = rows.some((r) => r.actor_id === viewer.id);
  const human = rows.find((r) => r.actor_role !== 'system');
  const actorRole: StaffRole = human && human.actor_role !== 'system' ? human.actor_role : 'moderator';
  const kind = heaviestKind(rows);
  const ownerDecision = rows.some((r) => r.actor_role === 'owner');
  if (canDecideAppeal({ deciderRole: viewer.role, deciderIsActor: isActor, actionKind: kind, actorRole, ownerDecision })) return { canDecide: true, block: null, message: null };
  if (isActor) return { canDecide: false, block: 'actor', message: `You took this action, so you cannot decide this appeal. It waits for another moderator of ${spaceLabel} or the owner.` };
  if (viewer.role === 'probation') return { canDecide: false, block: 'probation', message: `You are on probation, so you cannot decide appeals. It waits for a moderator or a space admin of ${spaceLabel}.` };
  if (actorRole === 'space_admin' || actorRole === 'global_admin') return { canDecide: false, block: 'chain', message: 'An appeal against an admin goes to a global admin or the owner.' };
  return { canDecide: false, block: 'power', message: `This appeal needs a higher role. It waits for a space admin of ${spaceLabel} or the owner.` };
}

/** "Keep: the mute runs to its end. Reverse: the message is restored, the mute is lifted, the notice says so." from the rows. */
export function decisionHelp(rows: ReadonlyArray<Pick<CmModActionRow, 'action'>>): string {
  const has = (a: ModAction): boolean => rows.some((r) => r.action === a);
  const kept: string[] = [];
  const undone: string[] = [];
  if (has('mute') || has('community_mute')) { kept.push('the mute runs to its end'); undone.push('the mute is lifted'); }
  if (has('ban') || has('community_ban')) { kept.push('the ban stands'); undone.push('the ban is lifted'); }
  if (has('hide') || has('delete')) { if (!kept.length) kept.push('the content stays removed'); undone.unshift('the content is restored'); }
  if (has('warn') && !kept.length) { kept.push('the warning stands'); undone.push('the warning is withdrawn'); }
  const join = (l: string[]): string => l.join(', ');
  return `Keep: ${join(kept) || 'the decision stands'}. Reverse: ${join(undone) || 'the decision is undone'}, the notice says so.`;
}
