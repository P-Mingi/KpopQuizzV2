// COMMUNITY-1, lane C (CMC). The floors of plan 13.3 (CONTRACT.md section 9, "Floors"): under a floor the plan's sentence
// replaces the number, never a zero. Every count a community screen shows goes through here. Never an online counter, never a
// typing indicator, never a typed number.

export const FLOORS = {
  members: 10,
  postedToday: 3,
  liveWriters: 2,
  liveWindowMinutes: 10,
  pollVotes: 5,
  requestVotes: 5,
  eventReminders: 5,
  item: 1,
} as const;

const nf = new Intl.NumberFormat('en-US');

/** "1,240 members" from 10; "New space" below. */
export function memberLabel(count: number): string {
  return count >= FLOORS.members ? `${nf.format(count)} members` : 'New space';
}

/** "8 fans posted today" from 3 posters, else null (the line is dropped). */
export function postedTodayLine(posters: number): string | null {
  return posters >= FLOORS.postedToday ? `${nf.format(posters)} fans posted today` : null;
}

/** "5 min ago", "3 h ago", "2 d ago": the real time since a message. */
export function agoShort(fromMs: number, nowMs: number): string {
  const s = Math.max(0, Math.floor((nowMs - fromMs) / 1000));
  if (s < 60) return 'just now';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.floor(h / 24)} d ago`;
}

export interface PulseInput {
  /** Distinct writers in the last 10 minutes. */
  recentWriters: number;
  /** The time of the last message, ISO, or null when the room never had one. */
  lastMessageAt: string | null;
  nowMs: number;
}

/** "Live now" from 2 different writers in 10 minutes; else "Last message 3 h ago" with the real time; null when there is none. */
export function pulseLabel(i: PulseInput): { live: boolean; text: string } | null {
  if (i.recentWriters >= FLOORS.liveWriters) return { live: true, text: 'Live now' };
  if (!i.lastMessageAt) return null;
  return { live: false, text: `Last message ${agoShort(Date.parse(i.lastMessageAt), i.nowMs)}` };
}

/** Poll results show from 5 votes. */
export const pollResultsShown = (totalVotes: number): boolean => totalVotes >= FLOORS.pollVotes;
export const POLL_FLOOR_TEXT = 'Results show from 5 votes';

/** "62% of 21 votes": always with the denominator. */
export function pollLine(votes: number, total: number): string {
  const pct = total > 0 ? Math.round((votes / total) * 100) : 0;
  return `${pct}% of ${nf.format(total)} ${total === 1 ? 'vote' : 'votes'}`;
}

export const REQUEST_FLOOR_TEXT = 'Fewer than 5 fans asked so far. Be one of them.';

/** "12 of 30 fans asked" from 5 votes; the plan's sentence below. */
export function requestLine(votes: number, goal: number): string {
  return votes >= FLOORS.requestVotes ? `${nf.format(votes)} of ${nf.format(goal)} fans asked` : REQUEST_FLOOR_TEXT;
}
export const requestShowsMeters = (votes: number): boolean => votes >= FLOORS.requestVotes;

/** "12 reminders" from 5, else null. */
export function reminderLabel(count: number): string | null {
  return count >= FLOORS.eventReminders ? `${nf.format(count)} reminders` : null;
}

/** Hearts, comments, reactions on one item: exact from 1, null at 0 (the icon is left out too). */
export function itemCount(n: number): number | null {
  return n >= FLOORS.item ? n : null;
}
export function heartsLabel(n: number): string | null {
  return n >= 1 ? `${nf.format(n)} ${n === 1 ? 'heart' : 'hearts'}` : null;
}
export function commentsLabel(n: number): string | null {
  return n >= 1 ? `${nf.format(n)} ${n === 1 ? 'comment' : 'comments'}` : null;
}

export const TRANSPARENCY_FLOOR_TEXT = 'Numbers appear after the first full month.';
/** Transparency counts exist only for a complete month. */
export const transparencyShown = (completeMonths: number): boolean => completeMonths >= 1;

// ---------------------------------------------------------------------------------------------
// The owner-side floors (13.3) and the view model of the staff Stats tab (request U2 #4 and U3 #13 of lane D). Lane D's `KPI_FLOORS` in
// `kpis.ts` imports `OWNER_FLOORS` from here.

export const OWNER_FLOORS = { d7Joiners: 20, reversalAppeals: 5 } as const;

export const STATS_FLOOR_SENTENCE = 'Numbers will show here when there is enough activity.';

export interface StatsRowIn { day: string; messages: number; posts: number; comments: number; posters: number; new_members: number; reports: number }
export interface StatsViewIn { rows: readonly StatsRowIn[]; memberCount: number; postedToday: number; lastMessageAt: string | null; nowMs: number }
export interface StatsView {
  /** False under the floors: the tab says the plan sentence and shows no number. */
  shown: boolean;
  sentence: string;
  /** The last 7 complete days: exact sums (the daily job counts them), shown only when the space is past its member floor. */
  week: { label: string; value: number }[];
  members: string;
  postedToday: string | null;
  quiet: string | null;
}

/** Messages, Posts, Posters of the last 7 rows, the member line, "N fans posted today" from 3, the real last time when quiet. */
export function statsView(i: StatsViewIn): StatsView {
  const last = [...i.rows].sort((a, b) => (a.day < b.day ? 1 : -1)).slice(0, 7);
  const sum = (k: 'messages' | 'posts' | 'comments' | 'posters' | 'new_members' | 'reports'): number => last.reduce((n, r) => n + r[k], 0);
  const enough = i.memberCount >= FLOORS.members && last.length >= 1 && sum('messages') + sum('posts') + sum('comments') > 0;
  return {
    shown: enough,
    sentence: enough ? '' : STATS_FLOOR_SENTENCE,
    week: enough ? [
      { label: 'Messages', value: sum('messages') }, { label: 'Posts', value: sum('posts') }, { label: 'Comments', value: sum('comments') },
      { label: 'Posters', value: Math.max(...last.map((r) => r.posters)) }, { label: 'New members', value: sum('new_members') }, { label: 'Reports', value: sum('reports') },
    ] : [],
    members: memberLabel(i.memberCount),
    postedToday: postedTodayLine(i.postedToday),
    quiet: i.lastMessageAt && i.nowMs - Date.parse(i.lastMessageAt) > 3 * 3600_000 ? `Last message ${agoShort(Date.parse(i.lastMessageAt), i.nowMs)}` : null,
  };
}
