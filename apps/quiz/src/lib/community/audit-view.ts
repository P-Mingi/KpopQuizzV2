// View-model of the audit log (board S28, plan 6.2 and 6.6): what each role may read, the filters, the rows, the empty and end states,
// the CSV export (owner only). Pure. Lane D (CMD), sub-agent U2.

import { MATRIX } from './permissions';
import { actionLabel as rowActionLabel, durationShort } from './mod-view';
import { ACTIONS } from './types';

import type { StaffRole } from './permissions';
import type { CmAuditRow } from './contract.types';
import type { ActorRole, ModAction } from './types';

export type AuditScope = 'all' | 'space' | 'space_30d' | 'own';

/** Plan 6.2 "Read the audit log": owner and global admin all, space admin their space, moderator their space 30 days, probation their own. */
export function auditScope(role: StaffRole): AuditScope {
  const note = MATRIX.read_audit[role].note;
  return note === 'all' || note === 'space' || note === 'space_30d' || note === 'own' ? note : 'own';
}

export interface ScopeNote { title: string; body: string }
/** The line over the log for a role that does not read everything (board crops 2 and 3). */
export function scopeNote(role: StaffRole): ScopeNote | null {
  switch (auditScope(role)) {
    case 'space_30d':
      return { title: 'You see the last 30 days of this space.', body: 'Space admins see all of it; the owner can export.' };
    case 'own':
      return { title: 'You see your own actions.', body: 'The owner reads them every week during your 30 days of probation.' };
    default:
      return null;
  }
}

export const canExportCsv = (role: StaffRole): boolean => role === 'owner';

export const FORBIDDEN_LOG = { title: 'The log is not open to you.', body: 'Ask a space admin or the owner.' } as const;
export const EMPTY_LOG = { title: 'No actions match these filters.', body: 'Try another staff member, action or date range.', button: 'Clear filters' } as const;
export const END_LOG = { title: 'This is the start of the log.', body: 'We keep 24 months of actions. Older rows were deleted by the retention purge.' } as const;

// ---------------------------------------------------------------------------------------------
// Filters

export const DATE_RANGES = [
  { id: '30d', label: 'Last 30 days', days: 30 },
  { id: '90d', label: 'Last 90 days', days: 90 },
  { id: '24m', label: 'Last 24 months', days: 730 },
] as const;
export type DateRangeId = (typeof DATE_RANGES)[number]['id'];

/** The 11 actions of the board first, then the rest of the closed list of 11.4. */
const FIRST: readonly ModAction[] = ['hide', 'restore', 'warn', 'mute', 'ban', 'mark_spoiler', 'slow_mode', 'pin', 'escalate', 'appeal_decide', 'space_open'];
export const ACTION_FILTER_OPTIONS: readonly ModAction[] = [...FIRST, ...ACTIONS.filter((a) => !FIRST.includes(a))];

export interface AuditFilters { staff: string; action: ModAction | 'all'; range: DateRangeId }
export const DEFAULT_FILTERS: AuditFilters = { staff: 'all', action: 'all', range: '30d' };
export const isDefaultFilters = (f: AuditFilters): boolean => f.staff === 'all' && f.action === 'all' && f.range === DEFAULT_FILTERS.range;

/** The `from` of GET /mod/log for a range. A probation or moderator scope is capped by the server; the owner picks. */
export function rangeFrom(range: DateRangeId, now: Date): string {
  const d = DATE_RANGES.find((r) => r.id === range)!.days;
  return new Date(now.getTime() - d * 86400000).toISOString();
}

export interface StaffOption { value: string; label: string }
export const SYSTEM_VALUE = 'system';
/** "All staff", each staff member, "System". The value is the user id the route filters on; System is filtered here. */
export function staffOptions(staff: ReadonlyArray<{ id: string; handle: string }>): StaffOption[] {
  return [{ value: 'all', label: 'All staff' }, ...staff.map((s) => ({ value: s.id, label: `@${s.handle}` })), { value: SYSTEM_VALUE, label: 'System' }];
}

/** The part of the filters the route cannot do (System has no user id). */
export function applyLocalFilters(rows: readonly CmAuditRow[], f: AuditFilters): CmAuditRow[] {
  return rows.filter((r) => (f.staff === SYSTEM_VALUE ? r.actor === null : true) && (f.action === 'all' || r.action === f.action));
}

// ---------------------------------------------------------------------------------------------
// Rows

export const AUDIT_COLUMNS = ['Time', 'Staff', 'Action', 'Target', 'Rule', 'Reason shown to the fan', 'Automated', 'Duration', 'Linked'] as const;

const ROLE_WORD: Record<ActorRole, string> = {
  owner: 'Owner', global_admin: 'Global admin', space_admin: 'Space admin', moderator: 'Moderator', probation: 'Moderator on probation', system: 'Automated',
};
export const actorRoleWord = (r: ActorRole): string => ROLE_WORD[r];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "23 Nov 18:41" in the reader's time zone (a zone can be forced for tests). */
export function stamp(iso: string, timeZone?: string): string {
  const d = new Date(iso);
  try {
    const parts = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', ...(timeZone ? { timeZone } : {}) }).formatToParts(d);
    const g = (t: string): string => parts.find((p) => p.type === t)?.value ?? '';
    return `${Number(g('day'))} ${MONTHS[Number(g('month')) - 1]} ${g('hour')}:${g('minute')}`;
  } catch {
    return iso;
  }
}

const TYPE_WORD: Record<string, string> = { message: 'Message', post: 'Post', comment: 'Comment', member: 'Member', channel: 'Room', space: 'Space', gif: 'GIF', report: 'Report', appeal: 'Appeal', filter: 'Filter', link: 'Link' };

export interface AuditLine {
  key: string;
  at: string;
  who: string;
  role: string;
  action: string;
  actionId: ModAction;
  /** "Message 88412", "@yuna_dive". */
  target: string;
  /** The fan the action was about, when the target is not the fan. */
  targetUser: string | null;
  /** Where the target opens: a post, or the fan's sanctions in the Members tab (a relative path under the space), else null. */
  targetPath: string | null;
  rule: string;
  reason: string;
  automated: boolean;
  duration: string;
  linked: string;
  tone: 'restrict' | 'restore' | 'neutral';
}

const DOT = '·';
const RESTRICT: readonly ModAction[] = ['hide', 'delete', 'warn', 'mute', 'ban', 'community_mute', 'community_ban', 'age_hold', 'gif_block'];
const RESTORE: readonly ModAction[] = ['restore', 'approve', 'unmute', 'unban', 'lift', 'appeal_decide', 'gif_unblock'];

export function auditLine(r: CmAuditRow, timeZone?: string): AuditLine {
  const target = r.target_type === 'member' && r.target_user ? `@${r.target_user.handle}` : `${TYPE_WORD[r.target_type] ?? r.target_type}${r.target_id ? ` ${r.target_id}` : ''}`;
  const linked = [r.report_id !== null ? `Report ${r.report_id}` : '', r.appeal_id !== null ? `Appeal ${r.appeal_id}` : ''].filter(Boolean).join(` ${DOT} `);
  return {
    key: String(r.id),
    at: stamp(r.at, timeZone),
    who: r.actor ? `@${r.actor.handle}` : 'System',
    role: ROLE_WORD[r.actor_role],
    action: r.action,
    actionId: r.action,
    target,
    targetUser: r.target_type !== 'member' && r.target_user ? `@${r.target_user.handle}` : null,
    targetPath: r.target_type === 'member' && r.target_user ? `members?q=${encodeURIComponent(r.target_user.handle)}` : r.target_type === 'post' && r.target_id ? `p/${r.target_id}` : null,
    rule: r.rule ?? DOT,
    reason: r.reason?.trim() ? r.reason : DOT,
    automated: r.automated,
    duration: durationShort(r.duration_s) || DOT,
    linked: linked || DOT,
    tone: RESTRICT.includes(r.action) ? 'restrict' : RESTORE.includes(r.action) ? 'restore' : 'neutral',
  };
}

/** The text of an action in the log's own words ("mute 24 h"), for the aria label of a row. */
export const rowSummary = (r: CmAuditRow): string => rowActionLabel(r.action, r.duration_s);

// ---------------------------------------------------------------------------------------------
// CSV export (owner only, the filtered rows)

const csvCell = (v: string): string => {
  // A cell that starts with a formula character is prefixed so a spreadsheet never runs it.
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export const CSV_HEADER = ['time_utc', 'staff', 'role', 'action', 'target', 'rule', 'reason', 'automated', 'duration_s', 'report', 'appeal'] as const;

export function auditCsv(rows: readonly CmAuditRow[]): string {
  const lines = rows.map((r) =>
    [
      r.at, r.actor ? `@${r.actor.handle}` : 'System', r.actor_role, r.action, r.target_type === 'member' && r.target_user ? `@${r.target_user.handle}` : `${r.target_type}${r.target_id ? ` ${r.target_id}` : ''}`,
      r.rule ?? '', r.reason ?? '', r.automated ? 'yes' : 'no', r.duration_s === null ? '' : String(r.duration_s), r.report_id === null ? '' : String(r.report_id), r.appeal_id === null ? '' : String(r.appeal_id),
    ].map(csvCell).join(','),
  );
  return [CSV_HEADER.join(','), ...lines].join('\n');
}
