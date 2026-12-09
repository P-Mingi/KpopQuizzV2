// INSTA-1 lane C: the pure logic of the calendar and the queue (UTC only, no clock inside: callers pass `now`). Safe in a client component.
import { WEEKDAYS_FR, STATUS_FR } from './labels';

import type { InstaCaps, Lane, PostStatus, PostType } from '@/lib/insta/contract';
import type { InstaPostRow, InstaSlotRow } from '@/lib/insta/rows';

const DAY = 86_400_000;
const HOUR = 3_600_000;

export const startOfWeekUtc = (d: Date): Date => {
  const day = (d.getUTCDay() + 6) % 7; // Monday = 0
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day));
};
export const addDays = (d: Date, n: number): Date => new Date(d.getTime() + n * DAY);
export const isoDay = (d: Date): string => d.toISOString().slice(0, 10);

/** ?week=YYYY-MM-DD gives the Monday of that day's week; anything else, the week of `now`. */
export function parseWeek(param: string | undefined, now: Date): Date {
  if (param && /^\d{4}-\d{2}-\d{2}$/.test(param)) {
    const t = Date.parse(`${param}T00:00:00Z`);
    if (Number.isFinite(t)) return startOfWeekUtc(new Date(t));
  }
  return startOfWeekUtc(now);
}

/** The instant of a slot in the week that starts on `weekStart` (a Monday, UTC). */
export function slotInstant(weekStart: Date, slot: Pick<InstaSlotRow, 'weekday' | 'time_utc'>): Date {
  const [h, m] = slot.time_utc.split(':').map(Number);
  return new Date(weekStart.getTime() + (slot.weekday - 1) * DAY + (h ?? 0) * HOUR + (m ?? 0) * 60_000);
}

export const hhmm = (d: Date): string => d.toISOString().slice(11, 16);

/** "Mardi 12:00 UTC". */
export const instantLabel = (d: Date): string => `${WEEKDAYS_FR[(d.getUTCDay() + 6) % 7]} ${d.getUTCDate()}/${d.getUTCMonth() + 1} ${hhmm(d)} UTC`;

// ---------- cards ----------

export interface CardData {
  readonly id: number;
  readonly title: string;
  readonly type: PostType;
  readonly status: PostStatus;
  readonly lane: Lane;
  readonly at: string | null;
  readonly manual: boolean;
}

export interface SlotCell {
  readonly slotId: number;
  readonly lane: Lane;
  readonly atIso: string;
  readonly time: string;
  readonly label: string;
  readonly postType: PostType | null;
  readonly cards: CardData[];
}

export interface DayColumn {
  readonly iso: string;
  readonly weekday: string;
  readonly dayNumber: string;
  readonly cells: SlotCell[];
  /** Cards on this day that sit in no slot (moved by hand to another hour, or from a deleted slot). */
  readonly loose: CardData[];
}

export function buildWeek(weekStart: Date, slots: readonly InstaSlotRow[], cards: readonly CardData[]): DayColumn[] {
  const cols: DayColumn[] = [];
  for (let i = 0; i < 7; i += 1) {
    const day = addDays(weekStart, i);
    const cells: SlotCell[] = slots
      .filter((s) => s.enabled && s.weekday === i + 1)
      .map((s) => ({ slotId: s.id, lane: s.lane, atIso: slotInstant(weekStart, s).toISOString(), time: hhmm(slotInstant(weekStart, s)), label: s.label ?? '', postType: s.post_type, cards: [] as CardData[] }))
      .sort((a, b) => a.atIso.localeCompare(b.atIso) || a.lane.localeCompare(b.lane));
    cols.push({ iso: isoDay(day), weekday: WEEKDAYS_FR[i]!, dayNumber: `${day.getUTCDate()}/${day.getUTCMonth() + 1}`, cells, loose: [] });
  }
  for (const c of cards) {
    if (!c.at) continue;
    const col = cols.find((d) => d.iso === c.at!.slice(0, 10));
    if (!col) continue;
    const t = Date.parse(c.at);
    const cell = col.cells.find((x) => x.lane === c.lane && Date.parse(x.atIso) === t);
    (cell ? cell.cards : col.loose).push(c);
  }
  return cols;
}

// ---------- placement rules ----------

export interface PlacedPost {
  readonly id: number;
  readonly lane: Lane;
  readonly status: PostStatus;
  readonly scheduled_at: string | null;
}

const COUNTS: readonly PostStatus[] = ['scheduled', 'published', 'published_by_hand'];

/**
 * Why a post cannot go to `at`, in French, or null. The rules of the publisher (lane D) restated for the panel: one post per slot instant, the daily cap of the lane,
 * the minimum gap inside a lane, and never the past. The cap and the gap count the posts that hold a time (scheduled or published); proposals do not.
 */
export function placementError(a: { postId: number; lane: Lane; at: Date; now: Date; others: readonly PlacedPost[]; caps: InstaCaps; allowPast?: boolean }): string | null {
  if (!a.allowPast && a.at.getTime() <= a.now.getTime()) return 'Ce créneau est déjà passé.';
  const mine = a.others.filter((p) => p.id !== a.postId && p.lane === a.lane && p.scheduled_at !== null && COUNTS.includes(p.status));
  if (mine.some((p) => Date.parse(p.scheduled_at!) === a.at.getTime())) return 'Ce créneau est déjà pris par un autre post.';
  const day = isoDay(a.at);
  const cap = a.lane === 'feed' ? a.caps.feed_per_day : a.caps.story_per_day;
  if (mine.filter((p) => p.scheduled_at!.slice(0, 10) === day).length >= cap) return `Plafond du jour atteint (${cap} ${a.lane === 'feed' ? 'posts feed' : 'Stories'} par jour).`;
  const gap = a.caps.min_gap_hours * HOUR;
  if (mine.some((p) => Math.abs(Date.parse(p.scheduled_at!) - a.at.getTime()) < gap)) return `Moins de ${a.caps.min_gap_hours} h avec un autre post du même type de lane.`;
  return null;
}

/** The earliest enabled slot that passes placementError, at least `lead` minutes ahead, within 28 days. A slot whose default type matches the post comes first. */
export function nextFreeSlot(a: { post: { id: number; type: PostType; lane: Lane }; slots: readonly InstaSlotRow[]; others: readonly PlacedPost[]; caps: InstaCaps; now: Date; leadMinutes?: number }): { slotId: number; at: Date } | null {
  const earliest = a.now.getTime() + (a.leadMinutes ?? 30) * 60_000;
  const first = startOfWeekUtc(a.now);
  const found: Array<{ slotId: number; at: Date; typed: boolean }> = [];
  for (let w = 0; w < 4; w += 1) {
    const ws = addDays(first, w * 7);
    for (const s of a.slots) {
      if (!s.enabled || s.lane !== a.post.lane) continue;
      if (s.post_type !== null && s.post_type !== a.post.type) continue;
      const at = slotInstant(ws, s);
      if (at.getTime() < earliest) continue;
      if (placementError({ postId: a.post.id, lane: a.post.lane, at, now: a.now, others: a.others, caps: a.caps }) === null) found.push({ slotId: s.id, at, typed: s.post_type === a.post.type });
    }
  }
  found.sort((x, y) => Number(y.typed) - Number(x.typed) || x.at.getTime() - y.at.getTime());
  const best = found[0];
  return best ? { slotId: best.slotId, at: best.at } : null;
}

// ---------- token ----------

export interface TokenStatus {
  readonly days: number | null;
  readonly level: 'unknown' | 'ok' | 'warn' | 'alert';
  readonly text: string;
}

/** "Jeton : J+N sur 60" with the alert from day 45 (orange) and day 52 (red), I3 6.4. `setOn` is the stored date of insta_settings.token_set_on. */
export function tokenStatus(setOn: string | null, tokenOk: boolean | null, now: Date): TokenStatus {
  if (!setOn) return { days: null, level: 'unknown', text: 'Jeton : date de création non renseignée' };
  const t = Date.parse(`${setOn.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(t)) return { days: null, level: 'unknown', text: 'Jeton : date illisible' };
  const days = Math.max(0, Math.floor((now.getTime() - t) / DAY));
  const level = tokenOk === false || days >= 52 ? 'alert' : days >= 45 ? 'warn' : 'ok';
  const extra = tokenOk === false ? ' (le dernier contrôle a échoué)' : '';
  return { days, level, text: `Jeton : J+${days} sur 60${extra}` };
}

// ---------- titles ----------

export function postTitle(p: Pick<InstaPostRow, 'post_type' | 'payload'>): string {
  const x = p.payload as Record<string, unknown>;
  const s = (k: string): string => (typeof x[k] === 'string' ? (x[k] as string) : '');
  switch (p.post_type) {
    case 'quiz': return s('coverTitle') || 'Quiz';
    case 'kpopdle': return `Kpopdle #${typeof x.gameNo === 'number' ? x.gameNo : '?'}`;
    case 'article': return s('title') || '(article sans titre)';
    case 'explainer': return s('topic') || 'Explainer';
    case 'birthday': return `Anniversaire : ${s('idolName') || '?'}`;
    case 'debate': return s('question') || 'Débat';
  }
}

export const toCard = (p: InstaPostRow): CardData => ({ id: p.id, title: postTitle(p), type: p.post_type, status: p.status, lane: p.lane, at: p.scheduled_at, manual: p.publish_mode === 'manual' });

export const statusText = (s: PostStatus): string => STATUS_FR[s];
