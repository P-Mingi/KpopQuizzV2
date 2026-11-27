// The action sheet of S26 as pure logic: the action catalog (min role from MIN_ROLE and the permission matrix), the rule templates of
// plan 9.4, the validation that mirrors the checks of cm_mod_act, the ModActBody builder, the notice preview (the fan's statement of
// reasons, built by buildStatement from a CmNotice made from the form), the undo window and the staff menu. No React, no fetch,
// every function takes `now`. Lane D (CMD), sub-agent U2.

import { can, ROLES } from './permissions';
import { ruleText } from './rules-text';
import { buildStatement } from './server/notices';
import {
  APPEAL_WINDOW_DAYS, AUTOHIDE_RULE, BAN_SECONDS, LOCKDOWN_MAX_SECONDS, MIN_ROLE, MUTE_SECONDS, RESTRICTING_ACTIONS, ROLE_RANK, RULE_CODES,
  SIZES, SLOW_MODE_VALUES, SLOW_TEMP_MAX_SECONDS, UNDO_WINDOW_SECONDS,
} from './types';

import type { Action as PermAction, StaffRole } from './permissions';
import type { CmNotice, ModActBody, ModActItem } from './contract.types';
import type { Statement } from './server/notices';
import type { AuditTargetType, ContentStatus, ModAction, ModActAction, RankedRole, ReportReason, RuleCode, SiteId } from './types';

// ---------------------------------------------------------------------------------------------
// Catalog

export type ActionGroup = 'content' | 'sanction' | 'community' | 'extra';

export const ACTION_IDS = [
  'hide', 'delete', 'restore', 'approve',
  'warn', 'mute_1h', 'mute_24h', 'mute_7d', 'ban_7d', 'ban_30d', 'ban_perm',
  'cmute_1h', 'cmute_24h', 'cmute_7d', 'cban_7d', 'cban_30d', 'cban_perm',
  'age_hold', 'lock', 'unlock', 'mark_spoiler', 'move', 'slow_mode', 'lockdown',
] as const;
export type ActionId = (typeof ACTION_IDS)[number];

export interface ActionDef {
  id: ActionId;
  action: ModActAction;
  /** Seconds, null = permanent (ban), undefined = no duration. */
  duration_s?: number | null;
  label: string;
  group: ActionGroup;
  /** The key of MIN_ROLE that gates this action. */
  minKey: keyof typeof MIN_ROLE;
  /** The cell of the permission matrix (lib/community/permissions.ts) that says the same, or null when the matrix has no row. */
  perm: PermAction | null;
  /** Creates a notice (statement of reasons): needs a rule and a reason. */
  restricting: boolean;
  targets: readonly AuditTargetType[];
  /** Only offered while the content has this status. */
  whenStatus?: ContentStatus;
  /** "Hide + Mute 24 h" cannot include two of the same exclusive group. */
  undoable: boolean;
}

const CONTENT: readonly AuditTargetType[] = ['message', 'post', 'comment'];
const FAN: readonly AuditTargetType[] = ['message', 'post', 'comment', 'member'];

const def = (d: Omit<ActionDef, 'restricting' | 'undoable'> & { undoable?: boolean }): ActionDef => ({
  ...d,
  restricting: (RESTRICTING_ACTIONS as readonly string[]).includes(d.action),
  undoable: d.undoable ?? ['hide', 'delete', 'mute', 'ban', 'community_mute', 'community_ban', 'age_hold', 'lock', 'warn'].includes(d.action),
});

export const ACTION_DEFS: Readonly<Record<ActionId, ActionDef>> = {
  hide: def({ id: 'hide', action: 'hide', label: 'Hide the message', group: 'content', minKey: 'hide', perm: 'hide_restore', targets: CONTENT }),
  delete: def({ id: 'delete', action: 'delete', label: 'Delete (text wiped after 6 months)', group: 'content', minKey: 'delete', perm: null, targets: CONTENT }),
  restore: def({ id: 'restore', action: 'restore', label: 'Restore', group: 'content', minKey: 'restore', perm: 'hide_restore', targets: CONTENT, whenStatus: 'hidden' }),
  approve: def({ id: 'approve', action: 'approve', label: 'Approve and publish', group: 'content', minKey: 'approve', perm: 'approve_held', targets: CONTENT, whenStatus: 'held' }),
  warn: def({ id: 'warn', action: 'warn', label: 'Warn', group: 'sanction', minKey: 'warn', perm: 'warn', targets: FAN }),
  mute_1h: def({ id: 'mute_1h', action: 'mute', duration_s: MUTE_SECONDS[0], label: 'Mute 1 h', group: 'sanction', minKey: 'mute_short', perm: 'mute_short', targets: FAN }),
  mute_24h: def({ id: 'mute_24h', action: 'mute', duration_s: MUTE_SECONDS[1], label: 'Mute 24 h', group: 'sanction', minKey: 'mute_short', perm: 'mute_short', targets: FAN }),
  mute_7d: def({ id: 'mute_7d', action: 'mute', duration_s: MUTE_SECONDS[2], label: 'Mute 7 d', group: 'sanction', minKey: 'mute_long', perm: 'mute_7d', targets: FAN }),
  ban_7d: def({ id: 'ban_7d', action: 'ban', duration_s: BAN_SECONDS[0], label: 'Ban 7 d', group: 'sanction', minKey: 'ban_timed', perm: 'ban_temp', targets: FAN }),
  ban_30d: def({ id: 'ban_30d', action: 'ban', duration_s: BAN_SECONDS[1], label: 'Ban 30 d', group: 'sanction', minKey: 'ban_timed', perm: 'ban_temp', targets: FAN }),
  ban_perm: def({ id: 'ban_perm', action: 'ban', duration_s: null, label: 'Ban permanent', group: 'sanction', minKey: 'ban_permanent', perm: 'ban_permanent', targets: FAN }),
  cmute_1h: def({ id: 'cmute_1h', action: 'community_mute', duration_s: MUTE_SECONDS[0], label: 'Mute 1 h everywhere', group: 'community', minKey: 'community_mute', perm: 'community_sanction', targets: FAN }),
  cmute_24h: def({ id: 'cmute_24h', action: 'community_mute', duration_s: MUTE_SECONDS[1], label: 'Mute 24 h everywhere', group: 'community', minKey: 'community_mute', perm: 'community_sanction', targets: FAN }),
  cmute_7d: def({ id: 'cmute_7d', action: 'community_mute', duration_s: MUTE_SECONDS[2], label: 'Mute 7 d everywhere', group: 'community', minKey: 'community_mute', perm: 'community_sanction', targets: FAN }),
  cban_7d: def({ id: 'cban_7d', action: 'community_ban', duration_s: BAN_SECONDS[0], label: 'Ban 7 d everywhere', group: 'community', minKey: 'community_ban', perm: 'community_sanction', targets: FAN }),
  cban_30d: def({ id: 'cban_30d', action: 'community_ban', duration_s: BAN_SECONDS[1], label: 'Ban 30 d everywhere', group: 'community', minKey: 'community_ban', perm: 'community_sanction', targets: FAN }),
  cban_perm: def({ id: 'cban_perm', action: 'community_ban', duration_s: null, label: 'Ban permanent everywhere', group: 'community', minKey: 'community_ban', perm: 'community_sanction', targets: FAN }),
  age_hold: def({ id: 'age_hold', action: 'age_hold', label: 'Age concern: pause access', group: 'extra', minKey: 'age_hold', perm: null, targets: FAN }),
  lock: def({ id: 'lock', action: 'lock', label: 'Lock the post', group: 'extra', minKey: 'lock', perm: 'post_tools', targets: ['post', 'channel'] }),
  unlock: def({ id: 'unlock', action: 'unlock', label: 'Unlock the post', group: 'extra', minKey: 'unlock', perm: 'post_tools', targets: ['post', 'channel'] }),
  mark_spoiler: def({ id: 'mark_spoiler', action: 'mark_spoiler', label: 'Mark as spoiler', group: 'extra', minKey: 'mark_spoiler', perm: 'post_tools', targets: CONTENT }),
  move: def({ id: 'move', action: 'move', label: 'Move the post', group: 'extra', minKey: 'move', perm: 'move_post', targets: ['post'] }),
  slow_mode: def({ id: 'slow_mode', action: 'slow_mode', label: 'Slow mode for a while', group: 'extra', minKey: 'slow_mode', perm: 'slow_temp', targets: ['channel'] }),
  lockdown: def({ id: 'lockdown', action: 'lockdown', label: 'Emergency lockdown', group: 'extra', minKey: 'lockdown', perm: 'lockdown', targets: ['channel', 'space'] }),
};

export const EXCLUSIVE_GROUPS: readonly ActionGroup[] = ['content', 'sanction', 'community'];
export const MAX_ACTIONS = 4;

export const minRoleOf = (id: ActionId): RankedRole => MIN_ROLE[ACTION_DEFS[id].minKey]!;

/** The chips of each group, in display order. */
export const idsOf = (g: ActionGroup): ActionId[] => ACTION_IDS.filter((i) => ACTION_DEFS[i].group === g);

/** The sheet always speaks of the item in the target's words: "Hide the message", "Hide the post". */
export function actionLabel(id: ActionId, noun: string): string {
  if (id === 'hide') return `Hide the ${noun}`;
  if (id === 'restore') return `Restore the ${noun}`;
  return ACTION_DEFS[id].label;
}

// ---------------------------------------------------------------------------------------------
// Target and context

export interface SheetTarget {
  type: AuditTargetType;
  id: string;
  spaceId: number | null;
  site: SiteId;
  /** "Stray Kids" and its slug. */
  spaceName: string;
  spaceSlug: string;
  /** `name` is the room's current name (rooms can be renamed); the heading shows it, the notice keeps the slug. */
  channel: { id: number; slug: string; name?: string } | null;
  /** The fan the sanctions land on, without the @. */
  authorHandle: string | null;
  /** "message", "post", "comment", "member". */
  noun: string;
  excerpt: string | null;
  reasons: readonly ReportReason[];
  reportCount: number;
  reportId: number | null;
  status: ContentStatus | null;
  /** Hides the excerpt behind "Tap to reveal". */
  sensitive?: boolean;
}

export interface SheetContext {
  role: StaffRole;
  target: SheetTarget;
  /** Approved space rules, S1 first. */
  spaceRules: readonly string[];
  now: Date;
}

export interface DecisionDraft {
  picks: ActionId[];
  rule: RuleCode | null;
  /** null = the template of the rule, untouched. */
  reason: string | null;
  /** move: the destination space. */
  toSpace?: number | null;
  /** mark_spoiler on an anime post. */
  arcOrd?: number | null;
  /** slow_mode: the message interval, and for how long. lockdown: for how long. */
  slowSeconds?: number | null;
  forSeconds?: number | null;
}

export const emptyDraft = (): DecisionDraft => ({ picks: [], rule: null, reason: null });

/** The rule a decision starts with: the rule the first report reason maps to (the same map the auto-hide uses). */
export function suggestRule(reasons: readonly ReportReason[], spaceRules: readonly string[]): RuleCode | null {
  for (const r of reasons) {
    const code = AUTOHIDE_RULE[r];
    if (code && code !== 'LAW' && !code.startsWith('S')) return code;
  }
  return spaceRules.length ? null : null;
}

/** A draft for an item of the queue or a staff menu choice: picks preselected, rule suggested. */
export function initialDraft(ctx: SheetContext, picks: ActionId[] = []): DecisionDraft {
  const fits = picks.filter((p) => ACTION_DEFS[p].targets.includes(ctx.target.type));
  return { picks: fits, rule: suggestRule(ctx.target.reasons, ctx.spaceRules), reason: null };
}

// ---------------------------------------------------------------------------------------------
// Roles: what is open to whom

export const PROBATION_TITLE = 'Probation: ask a space admin';
export const PROBATION_BODY = 'Hide, Warn, Mute 1 h and 24 h stay open. Pin is also off during probation.';
export const SANCTION_NOTE = 'Ban permanent: space admins only. Community-wide: global staff only.';

const rank = (r: StaffRole): number => ROLE_RANK[r];

const WHO: Record<RankedRole, string> = {
  member: 'Members', probation: 'Any staff', moderator: 'Moderators and above', space_admin: 'Space admins only', global_admin: 'Global staff only', owner: 'The owner only',
};

export interface ChipState { id: ActionId; label: string; on: boolean; disabled: boolean; why: string | null }

/** Is this action available to the role, and if not, in which words. */
export function roleGate(role: StaffRole, id: ActionId): { allowed: boolean; why: string | null } {
  const min = minRoleOf(id);
  if (rank(role) >= ROLE_RANK[min]) return { allowed: true, why: null };
  if (role === 'probation') return { allowed: false, why: PROBATION_TITLE };
  return { allowed: false, why: WHO[min] };
}

/** True when the action applies to this target (type and status). A hidden chip, not a disabled one. */
export function appliesTo(id: ActionId, t: SheetTarget): boolean {
  const d = ACTION_DEFS[id];
  if (!d.targets.includes(t.type)) return false;
  if (d.whenStatus && t.status !== d.whenStatus) return false;
  if (id === 'hide' && (t.status === 'hidden' || t.status === 'deleted')) return false;
  return true;
}

export function chipsOf(group: ActionGroup, ctx: SheetContext, draft: DecisionDraft): ChipState[] {
  return idsOf(group)
    .filter((id) => appliesTo(id, ctx.target))
    .map((id) => {
      const g = roleGate(ctx.role, id);
      return { id, label: actionLabel(id, ctx.target.noun), on: draft.picks.includes(id), disabled: !g.allowed, why: g.why };
    });
}

/** Add or remove a pick; the exclusive groups (one content action, one sanction, one community action) swap. */
export function togglePick(picks: readonly ActionId[], id: ActionId): ActionId[] {
  if (picks.includes(id)) return picks.filter((p) => p !== id);
  const g = ACTION_DEFS[id].group;
  const keep = EXCLUSIVE_GROUPS.includes(g) ? picks.filter((p) => ACTION_DEFS[p].group !== g) : [...picks];
  // lock and unlock exclude each other
  const clean = id === 'lock' ? keep.filter((p) => p !== 'unlock') : id === 'unlock' ? keep.filter((p) => p !== 'lock') : keep;
  return [...clean, id];
}

/** The "None" chip of a group. */
export const clearGroup = (picks: readonly ActionId[], g: ActionGroup): ActionId[] => picks.filter((p) => ACTION_DEFS[p].group !== g);

// ---------------------------------------------------------------------------------------------
// Rules and the reason

export const RULE_CHIPS = ['R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8', 'R9', 'R10', 'S1', 'S2', 'S3'] as const satisfies readonly RuleCode[];

/** The reason a rule starts with (plan 9.4: one template per rule, editable). `{item}` is the noun of the target. */
export const REASON_TEMPLATES: Readonly<Record<string, string>> = {
  R1: 'Your {item} insulted another fan.',
  R2: 'Your {item} spread a dating rumour about a member.',
  R3: 'Your {item} asked where a member is staying.',
  R4: 'Your {item} was sexual about a real person.',
  R5: 'Your {item} put another fandom down.',
  R6: 'Your {item} shared contact details.',
  R7: 'Your {item} posted song lyrics.',
  R8: 'Your {item} spoiled a recent episode without a tag.',
  R9: 'Your {item} repeated the same text.',
  R10: "Your {item} argued with a moderator's call in the chat.",
};

export interface RuleChip { code: RuleCode; on: boolean; disabled: boolean; title: string }

export function ruleChips(draft: DecisionDraft, spaceRules: readonly string[]): RuleChip[] {
  return RULE_CHIPS.map((code) => {
    const n = code.startsWith('S') ? Number(code.slice(1)) : 0;
    const disabled = n > 0 && n > spaceRules.length;
    const title = n > 0 ? (spaceRules[n - 1] ?? 'Not set in this space') : `${code} ${ruleText(code)?.title ?? ''}`.trim();
    return { code, on: draft.rule === code, disabled, title };
  });
}

/** The starting text of the reason for a rule. A space rule uses its own text. */
export function reasonTemplate(rule: RuleCode | null, noun: string, spaceRules: readonly string[]): string {
  if (!rule) return '';
  if (rule.startsWith('S')) {
    const t = spaceRules[Number(rule.slice(1)) - 1];
    if (!t) return '';
    return /[.!?]$/.test(t) ? t : `${t}.`;
  }
  return (REASON_TEMPLATES[rule] ?? '').replace('{item}', noun === 'member' ? 'message' : noun);
}

export const effectiveReason = (d: DecisionDraft, ctx: SheetContext): string => d.reason ?? reasonTemplate(d.rule, ctx.target.noun, ctx.spaceRules);

/** "Template for R2, edit freely." or the line that tells the text was edited. */
export function templateLine(d: DecisionDraft, ctx: SheetContext): string | null {
  if (!d.rule) return null;
  const tpl = reasonTemplate(d.rule, ctx.target.noun, ctx.spaceRules);
  return d.reason !== null && d.reason !== tpl ? `Edited from the ${d.rule} template: "${tpl}"` : `Template for ${d.rule}, edit freely.`;
}

/** "Rule R2: talk about the work, not the private life." for the heading of the rule row. */
export const ruleHeading = (code: RuleCode): string => `${code} ${ruleText(code)?.title ?? ''}`.trim();

// ---------------------------------------------------------------------------------------------
// The decision as the RPC will see it

export function pickedDefs(d: DecisionDraft): ActionDef[] {
  return ACTION_IDS.filter((i) => d.picks.includes(i)).map((i) => ACTION_DEFS[i]);
}

export function decisionActions(d: DecisionDraft): ModActItem[] {
  return pickedDefs(d).map((a): ModActItem => {
    const item: ModActItem = { action: a.action };
    if (a.duration_s !== undefined) item.duration_s = a.duration_s;
    if (a.action === 'move') item.detail = { to_space: d.toSpace ?? 0 };
    if (a.action === 'mark_spoiler' && d.arcOrd) item.detail = { arc_ord: d.arcOrd };
    if (a.action === 'slow_mode') { item.duration_s = d.forSeconds ?? 0; item.detail = { seconds: d.slowSeconds ?? 0 }; }
    if (a.action === 'lockdown') item.duration_s = d.forSeconds ?? 0;
    return item;
  });
}

export type IssueCode =
  | 'no_action' | 'too_many' | 'not_allowed' | 'rule_required' | 'rule_unset' | 'reason_required' | 'reason_too_long' | 'duration_invalid' | 'detail_missing';

export interface Issue { code: IssueCode; message: string; id?: ActionId }

export const MSG = {
  noAction: 'Pick at least one action.',
  tooMany: `Pick at most ${MAX_ACTIONS} actions.`,
  rule: 'Pick a rule.',
  ruleUnset: 'This space rule is not set.',
  reason: 'Write a reason. The fan reads it in the notice.',
  reasonLong: `The reason is limited to ${SIZES.reason} characters.`,
  duration: 'Pick a duration from the list.',
  detail: 'Fill in the missing field.',
} as const;

/** The checks of cm_mod_act that the sheet can run before Confirm (role, count, rule, reason, durations). The target-is-protected check is the server's. */
export function validateDecision(d: DecisionDraft, ctx: SheetContext): Issue[] {
  const out: Issue[] = [];
  const defs = pickedDefs(d);
  if (defs.length < 1) return [{ code: 'no_action', message: MSG.noAction }];
  if (defs.length > MAX_ACTIONS) out.push({ code: 'too_many', message: MSG.tooMany });
  for (const a of defs) {
    const g = roleGate(ctx.role, a.id);
    if (!g.allowed) out.push({ code: 'not_allowed', message: g.why ?? 'You cannot do this.', id: a.id });
    if (a.action === 'mute' || a.action === 'community_mute') {
      if (a.duration_s == null || !(MUTE_SECONDS as readonly number[]).includes(a.duration_s)) out.push({ code: 'duration_invalid', message: MSG.duration, id: a.id });
    }
    if ((a.action === 'ban' || a.action === 'community_ban') && a.duration_s != null && !(BAN_SECONDS as readonly number[]).includes(a.duration_s)) {
      out.push({ code: 'duration_invalid', message: MSG.duration, id: a.id });
    }
    if (a.action === 'slow_mode') {
      const s = d.slowSeconds ?? 0;
      const f = d.forSeconds ?? 0;
      if (s === 0 || !(SLOW_MODE_VALUES as readonly number[]).includes(s) || f < 1 || f > SLOW_TEMP_MAX_SECONDS) out.push({ code: 'duration_invalid', message: MSG.duration, id: a.id });
    }
    if (a.action === 'lockdown') {
      const cap = LOCKDOWN_MAX_SECONDS[ctx.role === 'probation' ? 'moderator' : ctx.role];
      const f = d.forSeconds ?? 0;
      if (f < 1 || f > cap) out.push({ code: 'duration_invalid', message: MSG.duration, id: a.id });
    }
    if (a.action === 'move' && !d.toSpace) out.push({ code: 'detail_missing', message: MSG.detail, id: a.id });
    if (a.action === 'mark_spoiler' && ctx.target.type === 'post' && ctx.target.site === 'anime' && !(d.arcOrd && d.arcOrd >= 1)) {
      out.push({ code: 'detail_missing', message: MSG.detail, id: a.id });
    }
  }
  if (defs.some((a) => a.restricting)) {
    if (!d.rule || !(RULE_CODES as readonly string[]).includes(d.rule)) out.push({ code: 'rule_required', message: MSG.rule });
    else if (d.rule.startsWith('S') && Number(d.rule.slice(1)) > ctx.spaceRules.length) out.push({ code: 'rule_unset', message: MSG.ruleUnset });
    const r = effectiveReason(d, ctx);
    if (!r.trim()) out.push({ code: 'reason_required', message: MSG.reason });
    else if (r.length > SIZES.reason) out.push({ code: 'reason_too_long', message: MSG.reasonLong });
  }
  return out;
}

/** Confirm is on when nothing is wrong. */
export const canConfirm = (d: DecisionDraft, ctx: SheetContext): boolean => validateDecision(d, ctx).length === 0;

/** The body of POST /api/community/mod/actions for the decision. */
export function buildModActBody(d: DecisionDraft, ctx: SheetContext): ModActBody {
  const restricting = pickedDefs(d).some((a) => a.restricting);
  const body: ModActBody = { target_type: ctx.target.type, target_id: ctx.target.id, actions: decisionActions(d) };
  if (ctx.target.spaceId !== null) body.space = ctx.target.spaceId;
  if (restricting && d.rule) body.rule = d.rule;
  if (restricting) body.reason = effectiveReason(d, ctx).trim();
  if (ctx.target.reportId !== null) body.report = ctx.target.reportId;
  return body;
}

/** One request per item for a bulk decision: the first carries every pick, the others only the content actions, so the sanction lands once. */
export function buildBulkBodies(d: DecisionDraft, ctxs: readonly SheetContext[]): ModActBody[] {
  return ctxs.map((c, i) => {
    const own: DecisionDraft = i === 0 ? d : { ...d, picks: d.picks.filter((p) => ACTION_DEFS[p].group === 'content') };
    return own.picks.length ? buildModActBody(own, c) : null;
  }).filter((b): b is ModActBody => b !== null);
}

/** Dismiss: closes the report cluster. No notice, no rule. */
export function dismissBody(t: SheetTarget): ModActBody | null {
  return t.reportId === null ? null : { ...(t.spaceId !== null ? { space: t.spaceId } : {}), target_type: t.type, target_id: t.id, actions: [{ action: 'report_dismiss' }], report: t.reportId };
}

/** Escalate to the owner with the moderator's note (never shown to the fan: nothing restricts). */
export function escalateBody(t: SheetTarget, note: string): ModActBody {
  const n = note.trim();
  return {
    ...(t.spaceId !== null ? { space: t.spaceId } : {}), target_type: t.type, target_id: t.id, actions: [{ action: 'escalate' }],
    ...(n ? { reason: n.slice(0, SIZES.reason) } : {}), ...(t.reportId !== null ? { report: t.reportId } : {}),
  };
}

/** Approve a held item. */
export function approveBody(t: SheetTarget): ModActBody {
  return { ...(t.spaceId !== null ? { space: t.spaceId } : {}), target_type: t.type, target_id: t.id, actions: [{ action: 'approve' }], ...(t.reportId !== null ? { report: t.reportId } : {}) };
}

// ---------------------------------------------------------------------------------------------
// Email and undo

/** The rule of cm_mod_act for `notify_email`: a mute of 24 h or more, any ban, a hidden or deleted post. */
export function notifyEmail(actions: readonly ModActItem[], targetType: AuditTargetType): boolean {
  const restricting = actions.some((a) => (RESTRICTING_ACTIONS as readonly string[]).includes(a.action));
  if (!restricting) return false;
  return actions.some(
    (a) => ((a.action === 'mute' || a.action === 'community_mute') && (a.duration_s ?? 0) >= 86400) || a.action === 'ban' || a.action === 'community_ban' ||
      ((a.action === 'hide' || a.action === 'delete') && targetType === 'post'),
  );
}

export const EMAIL_YES = 'yes, automatic for a mute of 24 h or more and any ban';
export const EMAIL_NO = 'no, in-app notice only';
export const EMAIL_AFTER_UNDO = 'The email goes out after the undo window.';
export const emailLine = (heavy: boolean): string => (heavy ? EMAIL_YES : EMAIL_NO);

export const UNDO_SECONDS = UNDO_WINDOW_SECONDS;
/** Actions that show Undo for 10 s after Confirm (hide, delete, mute, ban, community actions, age hold, lock, warn). */
export const isUndoable = (actions: readonly Pick<ModActItem, 'action'>[]): boolean => actions.some((a) => ACTION_IDS.some((i) => ACTION_DEFS[i].action === a.action && ACTION_DEFS[i].undoable));

export interface ActResult { notice_id: number | null; actions: ModAction[]; undo_seconds: number }
export const DONE_NOTICE = 'Done. The fan got a notice.';
export function doneMessage(r: ActResult, noun = 'message'): string {
  if (r.notice_id !== null) return DONE_NOTICE;
  if (r.actions.includes('hide')) return `${noun.charAt(0).toUpperCase()}${noun.slice(1)} hidden.`;
  return 'Done.';
}
export const undoLabel = (secondsLeft: number): string => `Undo · ${Math.max(0, Math.ceil(secondsLeft))} s`;

// ---------------------------------------------------------------------------------------------
// Preview: exactly what the fan reads

/** The `CmNotice` the RPC would return for this decision, made from the form. null when nothing restricts (no notice is sent). */
export function previewNotice(d: DecisionDraft, ctx: SheetContext): CmNotice | null {
  const defs = pickedDefs(d);
  if (!defs.some((a) => a.restricting)) return null;
  const t = ctx.target;
  const at = ctx.now.toISOString();
  const until = (s: number | null | undefined): string | null => (s == null ? null : new Date(ctx.now.getTime() + s * 1000).toISOString());
  const kind = t.type === 'post' ? 'post' : t.type === 'comment' ? 'comment' : 'message';
  const hasContent = t.type === 'message' || t.type === 'post' || t.type === 'comment';
  return {
    id: 0, at, site_id: t.site,
    space: t.spaceId === null ? null : { id: t.spaceId, slug: t.spaceSlug, name: t.spaceName },
    channel: t.channel,
    what: defs.filter((a) => a.restricting).map((a) => ({ action: a.action, duration_s: a.duration_s ?? null, ends_at: until(a.duration_s) })),
    rule: d.rule, reason: effectiveReason(d, ctx).trim(), how: 'moderator',
    content: hasContent ? { kind, text: t.excerpt, gif: null } : null,
    appeal: { state: 'open', can_appeal: true, until: new Date(ctx.now.getTime() + APPEAL_WINDOW_DAYS * 86400000).toISOString(), appeal_id: null, sent_at: null, decided_at: null, note: null },
    active_until: null, lifted: false, automated: false,
  };
}

/** The statement the fan will read, from `buildStatement` itself. null when the decision sends no notice. */
export function buildPreview(d: DecisionDraft, ctx: SheetContext): Statement | null {
  const n = previewNotice(d, ctx);
  return n ? buildStatement(n) : null;
}
export const NO_NOTICE_LINE = 'This decision sends no notice to the fan.';

// ---------------------------------------------------------------------------------------------
// Errors in the sheet (state 5)

export const REFUSED_TEXT = 'Your role cannot do this here. Sanctions on a staff member go to the owner.';
export function sheetErrorText(code: string, fallback: string): { text: string; offerEscalate: boolean } {
  if (code === 'forbidden' || code === 'target_protected') return { text: REFUSED_TEXT, offerEscalate: true };
  return { text: fallback, offerEscalate: false };
}

// ---------------------------------------------------------------------------------------------
// The inline staff menu

export type MenuItemKind = 'message' | 'post' | 'comment';
export interface StaffMenuItem { id: 'hide' | 'warn' | 'mute' | 'ban' | 'pin' | 'lock' | 'spoiler' | 'move' | 'block_gif'; label: string; opens: 'sheet' | 'pin' | 'gif'; disabled: boolean; why: string | null; picks: ActionId[] }

/** The staff menu of a message, post or comment (6.5): the items a role sees, disabled with the board's words where the role is too low.
 *  `hasGif` adds "Block this GIF everywhere" (moderator and above, never on probation: hidden, as the board says). */
export function staffMenuItems(role: StaffRole, itemKind: MenuItemKind, hasGif = false): StaffMenuItem[] {
  const gate = (id: ActionId): { disabled: boolean; why: string | null } => { const g = roleGate(role, id); return { disabled: !g.allowed, why: g.why }; };
  const items: StaffMenuItem[] = [
    { id: 'hide', label: 'Hide', opens: 'sheet', picks: ['hide'], ...gate('hide') },
    { id: 'warn', label: 'Warn', opens: 'sheet', picks: ['warn'], ...gate('warn') },
    { id: 'mute', label: 'Mute', opens: 'sheet', picks: ['mute_24h'], ...gate('mute_24h') },
    { id: 'ban', label: 'Ban', opens: 'sheet', picks: ['ban_7d'], ...gate('ban_7d') },
  ];
  if (itemKind !== 'comment') {
    const g = can(role, 'pin');
    items.push({ id: 'pin', label: 'Pin', opens: 'pin', picks: [], disabled: !g.allowed, why: g.allowed ? null : role === 'probation' ? PROBATION_TITLE : 'Moderators and above' });
  }
  if (itemKind === 'post') items.push({ id: 'lock', label: 'Lock', opens: 'sheet', picks: ['lock'], ...gate('lock') });
  items.push({ id: 'spoiler', label: 'Spoiler', opens: 'sheet', picks: ['mark_spoiler'], ...gate('mark_spoiler') });
  if (itemKind === 'post') items.push({ id: 'move', label: 'Move', opens: 'sheet', picks: ['move'], ...gate('move') });
  if (hasGif && role !== 'probation' && can(role, 'block_gif').allowed) items.push({ id: 'block_gif', label: 'Block this GIF everywhere', opens: 'gif', picks: [], disabled: false, why: null });
  return items;
}

/** Every role column of the staff matrix, for tests. */
export const STAFF_COLUMNS = ROLES.filter((r): r is StaffRole => ['owner', 'global_admin', 'space_admin', 'moderator', 'probation'].includes(r));

// ---------------------------------------------------------------------------------------------
// Block this GIF everywhere (S40, 17.13)

export const GIF_BLOCK_TEXT = {
  menu: 'Block this GIF everywhere',
  title: 'Block this GIF everywhere?',
  body: 'It disappears from every message, comment and post on the three sites, and nobody can send it again.',
  confirm: 'Block GIF',
  cancel: 'Cancel',
} as const;
export const gifBlockDone = (n: number): string => `GIF blocked. Removed from ${n} places.`;
/** The rules the sheet offers first for a GIF (the board's four), then the rest. */
export const GIF_RULE_ORDER = ['R5', 'R1', 'R4', 'R9', 'R2', 'R3', 'R6', 'R7', 'R8', 'R10'] as const satisfies readonly RuleCode[];

export interface GifBlockDraft { rule: RuleCode | null; reason: string }
export function validateGifBlock(d: GifBlockDraft, spaceRules: readonly string[]): Issue[] {
  const out: Issue[] = [];
  if (!d.rule) out.push({ code: 'rule_required', message: MSG.rule });
  else if (d.rule.startsWith('S') && Number(d.rule.slice(1)) > spaceRules.length) out.push({ code: 'rule_unset', message: MSG.ruleUnset });
  if (!d.reason.trim()) out.push({ code: 'reason_required', message: MSG.reason });
  else if (d.reason.length > SIZES.reason) out.push({ code: 'reason_too_long', message: MSG.reasonLong });
  return out;
}
