// COMMUNITY-V2 CM-3a: the layout of the chat room as pure functions, so a test drives them without a DOM. Three questions:
//   1. which rows group under the one above (same author, close in time, nothing between);
//   2. where a day separator goes (the first row of each local day);
//   3. which row opens the "New messages" divider (the first unread message).
// Nothing here reads a clock but the `now` it is given, and nothing is invented: a row with no author never groups.

import type { Row } from './chat-store';

/** A message groups under the previous one when it follows within this many minutes. */
export const GROUP_WITHIN_MINUTES = 5;

export interface RowLayout {
  /** Same author as the row above, within the window, same day, nothing between: no avatar, no name, a tighter gap. */
  grouped: boolean;
  /** The label of the day this row starts ("Today", "Yesterday", "12 Dec"), or null when the day did not change. */
  day: string | null;
  /** The "New messages" divider sits above this row. */
  divider: boolean;
}

export interface LayoutOptions {
  me: string;
  unreadFromSeq: number | null;
  now: number;
  /** Test hook: the minutes east of UTC are taken from the Date itself by default (local time). */
  locale?: string | undefined;
}

const pad = (n: number): string => String(n).padStart(2, '0');
/** The local calendar day of an instant, "2026-12-23". */
export function dayKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** "Today", "Yesterday", else "23 Dec" (with the year when it is not this year). */
export function dayLabel(ms: number, now: number, locale?: string): string {
  const k = dayKey(ms);
  if (k === dayKey(now)) return 'Today';
  if (k === yesterdayKey(now)) return 'Yesterday';
  const d = new Date(ms);
  const sameYear = d.getFullYear() === new Date(now).getFullYear();
  return d.toLocaleDateString(locale ?? 'en-GB', { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) });
}
function yesterdayKey(now: number): string {
  const d = new Date(now); d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

interface Who { author: string | null; at: number; groupable: boolean }

function whoOf(r: Row, me: string): Who | null {
  if (r.kind === 'join') return null;
  if (r.kind === 'pending') return { author: me, at: Date.parse(r.at), groupable: true };
  const m = r.m;
  // A tombstone, a hidden message and a row with no author stand alone.
  const groupable = (m.status === 'visible' || m.status === 'held') && m.author !== null && m.kind !== 'system';
  return { author: m.author?.id ?? null, at: Date.parse(m.at), groupable };
}

/** One entry per row key. Rows are in display order. */
export function layoutRows(rows: readonly Row[], o: LayoutOptions): Map<string, RowLayout> {
  const out = new Map<string, RowLayout>();
  let prev: Who | null = null;
  let prevDay: string | null = null;
  let dividerDone = false;
  for (const r of rows) {
    const w = whoOf(r, o.me);
    if (!w || Number.isNaN(w.at)) { out.set(r.key, { grouped: false, day: null, divider: false }); prev = null; continue; }
    const k = dayKey(w.at);
    const day = k !== prevDay ? dayLabel(w.at, o.now, o.locale) : null;
    const divider = !dividerDone && o.unreadFromSeq !== null && r.kind === 'message' && r.m.seq === o.unreadFromSeq;
    if (divider) dividerDone = true;
    const grouped = !!prev && prev.groupable && w.groupable && day === null && !divider && prev.author !== null && prev.author === w.author && w.at - prev.at >= 0 && w.at - prev.at <= GROUP_WITHIN_MINUTES * 60_000;
    out.set(r.key, { grouped, day, divider });
    prev = w; prevDay = k;
  }
  return out;
}

/** Who is typing, in words: "Sol is typing", "Sol and Kai are typing", "Several people are typing". Empty list: null. */
export function typingText(names: readonly string[]): string | null {
  const n = names.filter(Boolean);
  if (n.length === 0) return null;
  if (n.length === 1) return `${n[0]} is typing`;
  if (n.length === 2) return `${n[0]} and ${n[1]} are typing`;
  return 'Several people are typing';
}
