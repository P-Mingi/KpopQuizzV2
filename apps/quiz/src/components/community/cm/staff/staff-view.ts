// Pure helpers of the settings, members and staff screens (S27): room rows, slow mode labels, the event room form checks, staff rows and
// the appoint rules. No React. Lane D (CMD), U2.

import { CHANNEL_SLUG_RE, SIZES, SLOW_MODE_VALUES } from '@/lib/community/types';

import type { CmChannelRow, CmSpaceView, CmStaffRowView } from '@/lib/community/contract.types';
import type { MemberRowView } from '@/lib/community/mod-client';
import type { StaffRole } from '@/lib/community/permissions';
import type { EventKind } from '@/lib/community/types';

export const slowLabel = (s: number): string => (s === 0 ? 'Off' : s >= 60 ? `${s / 60} min` : `${s} s`);
export const SLOW_OPTIONS = SLOW_MODE_VALUES.map((v) => ({ value: v, label: slowLabel(v) }));

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "1 Dec" and "1 Dec 00:00" in the reader's zone (a zone can be forced for tests). */
export function dayText(iso: string, timeZone?: string, withTime = false): string {
  const parts = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', ...(timeZone ? { timeZone } : {}) }).formatToParts(new Date(iso));
  const g = (t: string): string => parts.find((p) => p.type === t)?.value ?? '';
  return `${Number(g('day'))} ${MONTHS[Number(g('month')) - 1]}${withTime ? ` ${g('hour')}:${g('minute')}` : ''}`;
}

export interface RoomRow {
  id: number;
  name: string;
  sub: string;
  status: 'Open' | 'Locked' | 'Planned' | 'Archived' | 'Staff only';
  kind: CmChannelRow['kind'];
  /** Can be dragged (the board and the mod room are fixed). */
  movable: boolean;
  slowable: boolean;
  slowNote: string | null;
  lockable: boolean;
  locked: boolean;
  slow: number;
}

export function roomRows(channels: readonly CmChannelRow[], now: Date, timeZone?: string, host = ''): RoomRow[] {
  const order = [...channels].sort((a, b) => (a.kind === 'board' ? -1 : b.kind === 'board' ? 1 : a.kind === 'mod' ? 1 : b.kind === 'mod' ? -1 : a.sort - b.sort || a.id - b.id));
  return order.map((c): RoomRow => {
    const base = { id: c.id, kind: c.kind, slow: c.slow_mode_s, locked: c.status === 'locked' };
    switch (c.kind) {
      case 'board':
        return { ...base, name: 'Posts', sub: 'Board · public read · always first', status: 'Open', movable: false, slowable: false, slowNote: 'Not for boards', lockable: false };
      case 'mod':
        return { ...base, name: 'Mod room', sub: host ? `Staff of every ${host} space · hidden from members · logged` : 'Staff of every space · hidden from members · logged', status: 'Staff only', movable: false, slowable: false, slowNote: 'Staff are exempt', lockable: false };
      case 'event': {
        const planned = c.starts_at !== null && Date.parse(c.starts_at) > now.getTime();
        const sub = c.starts_at && c.ends_at ? `Event room · opens ${dayText(c.starts_at, timeZone, true)}, read-only after ${dayText(c.ends_at, timeZone)}` : 'Event room';
        return { ...base, name: c.name, sub, status: c.status === 'archived' ? 'Archived' : c.status === 'locked' ? 'Locked' : planned ? 'Planned' : 'Open', movable: true, slowable: true, slowNote: null, lockable: c.status !== 'archived' };
      }
      default:
        return {
          ...base, name: `#${c.name || c.slug}`, sub: `Chat · members · ${SIZES.chatBody.toLocaleString('en-US')} characters, ${SIZES.chatLines} lines`,
          status: c.status === 'archived' ? 'Archived' : c.status === 'locked' ? 'Locked' : 'Open', movable: true, slowable: true, slowNote: null, lockable: c.status !== 'archived',
        };
    }
  });
}

/** New order after moving one room up or down: the sort values to write. Only movable rooms swap; returns null when nothing changes. */
export function reorder(rows: readonly RoomRow[], id: number, dir: -1 | 1): number[] | null {
  const mv = rows.filter((r) => r.movable).map((r) => r.id);
  const i = mv.indexOf(id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= mv.length) return null;
  const next = [...mv];
  [next[i], next[j]] = [next[j]!, next[i]!];
  return next;
}

/** The averages behind Create room. `counted: false` is a space with no stats row in the window: no figure is printed and the button stays disabled (below the threshold, as S27 callout a says). */
export interface RoomThreshold { messages: number; posters: number; counted?: boolean }
export const ROOM_THRESHOLD_LINE = `#new-fans and #quiz-talk open when #general averages ${SIZES.extraRoomMessagesPerDay} messages and ${SIZES.extraRoomPostersPerDay} posters a day for ${SIZES.extraRoomWindowDays} days.`;
/** The figures ModPage passes are averages over the whole days of the window ending yesterday (the rule is a window average), so the line says so; the board's "Today:" would label an average as a day. */
export function thresholdToday(t: RoomThreshold): string {
  if (t.counted === false) return '';
  return `Last ${SIZES.extraRoomWindowDays} days: ${t.messages} messages, ${t.posters} posters a day on average.`;
}
export const belowThreshold = (t: RoomThreshold): boolean => t.counted === false || t.messages < SIZES.extraRoomMessagesPerDay || t.posters < SIZES.extraRoomPostersPerDay;

// ---------------------------------------------------------------------------------------------
// Event room form (S27 states 2, 3, 4)

export const EVENT_KIND_CHOICES: ReadonlyArray<{ value: EventKind; label: string }> = [
  { value: 'comeback', label: 'Comeback week' }, { value: 'episode', label: 'Episode night' }, { value: 'office_hours', label: 'Office hours' }, { value: 'quiz_night', label: 'Quiz night' }, { value: 'other', label: 'Other' },
];

export const EVENT_LIMIT_TEXT = 'A space can have 1 open event room.';
export function eventLimit(space: Pick<CmSpaceView, 'open_event_room'>, channels: readonly CmChannelRow[]): { reached: boolean; line: string | null } {
  if (space.open_event_room === null) return { reached: false, line: null };
  const c = channels.find((x) => x.id === space.open_event_room);
  return { reached: true, line: c ? `"${c.name}" is already planned. Archive it or wait until it closes.` : 'An event room is already planned. Archive it or wait until it closes.' };
}

export function slugify(name: string): string {
  return name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, SIZES.channelName);
}

export interface EventForm { title: string; kind: EventKind; name: string; starts: string; ends: string; spoiler: boolean }
export type EventErrors = Partial<Record<'title' | 'name' | 'starts' | 'ends', string>>;

/** The checks of cm_channel_create and cm_event_upsert the form can run: sizes, a free room name, 7 days at most. */
export function validateEvent(f: EventForm, channels: readonly CmChannelRow[], timeZone?: string): EventErrors {
  const e: EventErrors = {};
  if (!f.title.trim()) e.title = 'Write a title.';
  else if (f.title.length > SIZES.eventTitle) e.title = `The title is limited to ${SIZES.eventTitle} characters.`;
  const slug = slugify(f.name);
  if (!f.name.trim() || !CHANNEL_SLUG_RE.test(slug)) e.name = 'Use 2 to 32 letters or digits.';
  else if (f.name.length > SIZES.channelName) e.name = `The room name is limited to ${SIZES.channelName} characters.`;
  else if (channels.some((c) => c.slug === slug)) e.name = 'This room name is taken in this space.';
  const s = Date.parse(f.starts);
  const en = Date.parse(f.ends);
  if (Number.isNaN(s)) e.starts = 'Pick a start.';
  if (Number.isNaN(en)) e.ends = 'Pick an end.';
  else if (!Number.isNaN(s)) {
    if (en <= s) e.ends = 'The end must come after the start.';
    else if (en - s > SIZES.eventRoomMaxDays * 86400000) e.ends = `An event room lasts ${SIZES.eventRoomMaxDays} days at most. Pick ${dayText(new Date(s + SIZES.eventRoomMaxDays * 86400000).toISOString(), timeZone)} or earlier.`;
  }
  return e;
}
export const hasErrors = (e: EventErrors): boolean => Object.keys(e).length > 0;

// ---------------------------------------------------------------------------------------------
// Space rules (S27 state 7)

export interface RuleRow { code: 'S1' | 'S2' | 'S3'; text: string; status: 'Approved' | "Waiting for the owner's approval" | 'Empty'; placeholder: string }
export function ruleRows(space: Pick<CmSpaceView, 'rules_extra' | 'rules_extra_pending'>): RuleRow[] {
  const live = space.rules_extra;
  const src = space.rules_extra_pending ?? live;
  return (['S1', 'S2', 'S3'] as const).map((code, i) => {
    const text = src[i] ?? '';
    const waiting = space.rules_extra_pending !== null && text !== (live[i] ?? '');
    return { code, text, status: !text ? 'Empty' : waiting ? "Waiting for the owner's approval" : 'Approved', placeholder: i === 2 ? 'Add a third rule (optional)' : 'Add a rule' };
  });
}
export const RULE_MAX = 200;

// ---------------------------------------------------------------------------------------------
// Staff and members

const ROLE_WORD: Record<string, string> = { owner: 'Owner', global_admin: 'Admin', space_admin: 'Admin', moderator: 'Mod', probation: 'Mod' };
export const staffRoleWord = (r: string): string => ROLE_WORD[r] ?? r;

export function staffNote(r: Pick<CmStaffRowView, 'probation_until' | 'away' | 'last_staff_action_at' | 'user'>, viewerId: string, now: Date, timeZone?: string): string | null {
  if (r.user.id === viewerId) return 'You';
  if (r.away) {
    const days = r.last_staff_action_at ? Math.floor((now.getTime() - Date.parse(r.last_staff_action_at)) / 86400000) : null;
    return days !== null ? `Away here: no visit or action for ${days} days` : 'Away here';
  }
  if (r.probation_until) return `Probation until ${dayText(r.probation_until, timeZone)}`;
  return null;
}

/** May the viewer remove this staff row: a space admin removes moderators, only the owner removes a space admin, nobody removes the owner or themselves. */
export function canRemove(viewer: { id: string; role: StaffRole }, r: Pick<CmStaffRowView, 'role' | 'user'>): boolean {
  if (r.user.id === viewer.id || r.role === 'owner' || r.role === 'global_admin' || r.role === 'system') return false;
  if (r.role === 'space_admin') return viewer.role === 'owner';
  return viewer.role === 'owner' || viewer.role === 'global_admin' || viewer.role === 'space_admin';
}
export const canAppoint = (role: StaffRole): boolean => role === 'owner' || role === 'global_admin' || role === 'space_admin';

/** "Eligible for staff: yes". The RPC is the judge (account seniority, plays, at most 2 spaces, and its own checks); the screen offers trusted members. */
export const eligibleForStaff = (m: Pick<MemberRowView, 'role' | 'tier'>): boolean => m.role === 'member' && m.tier === 'trusted';
export const APPOINT_CONFIRM = (handle: string): string => `Appoint @${handle} as moderator?`;
export const APPOINT_BODY = '30-day probation. The owner is notified and can veto within 7 days.';

export function sanctionText(s: MemberRowView['sanctions'][number], timeZone?: string): string {
  const kind = s.kind === 'age_hold' ? 'Age hold' : s.kind === 'mute' ? 'Mute' : 'Ban';
  const end = s.ends_at ? `until ${dayText(s.ends_at, timeZone)}` : 'permanent';
  return `${kind} ${end}${s.rule ? ` · ${s.rule}` : ''}`;
}

export const TIER_WORD: Record<MemberRowView['tier'], string> = { new: 'New member', member: 'Member', trusted: 'Trusted', staff: 'Staff' };

export const JOIN_PREVIEW = 'Preview: 3 fans joined today: @jae_newbie, @emi_frieren, @kai_lee';
