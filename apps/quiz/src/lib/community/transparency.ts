// The transparency block of /community/rules (plan 9.8, 13.3, board S38): one block per site, from the daily stats, complete months only,
// real numbers, never a zero figure. Pure: rows in, sentences out. The loader that reads the table is server/transparency.ts.
//
// Rows are `cm_stats_daily` rows of a whole site (`space_id` null), one per site per day. What the daily job (`cm_daily`, lane A) writes
// into `actions jsonb` and `median_review_s` is requested in docs/o1/requests/CMD-ui.md (section U1) and read here exactly so:
//
//   actions = {
//     "removed":        { "R2": 2, "R5": 4, "R9": 12 },  items hidden or deleted that day (a GIF block counts its places), by rule code of the
//                                                         decision (R1 to R10, S1 to S3, LAW); a decision undone the same day is not counted
//     "mutes":          n,   mute actions of the day, space and community scope, not undone
//     "space_bans":     n,   ban actions with a space scope, not undone
//     "community_bans": n,   ban actions with the community scope, not undone
//     "appeals":        n,   appeals received that day
//     "reversed":       n    appeals decided "reversed" that day
//   }
//   median_review_s: the median, in seconds, from the creation of a report to its resolution, over the reports resolved that day; null on
//                    a day with none. A month shows the median of its days' medians (a daily job cannot keep every report).
//
// A month is complete when it ended before the current UTC month AND the site has a row for every day of it (so a site that opened in the
// middle of a month shows that month never) AND the month holds at least one message or post. Anything else shows the plan's sentence.

import { siteConfig } from '@/lib/site/registry';

import type { SiteId } from './types';

export const NO_MONTH_YET = 'Numbers appear after the first full month.';
/** Floor of the transparency counts (13.3): a month with fewer messages and posts than this has no block. */
export const TRANSPARENCY_MIN_ACTIVITY = 1;

export interface StatsDayRow {
  site_id: SiteId;
  space_id: number | null;
  /** `YYYY-MM-DD`, a UTC day. */
  day: string;
  messages: number;
  posts: number;
  comments?: number;
  actions: unknown;
  median_review_s: number | null;
}

export interface MonthBlock {
  site: SiteId;
  /** `2026-10` */
  month: string;
  /** "October 2026" */
  monthLabel: string;
  sentence: string;
}

export interface SiteTransparency {
  site: SiteId;
  /** "kpopquiz.org", "OtakuQuiz", "bunnyverse.org" */
  label: string;
  /** The last complete month, or null: the page then shows `NO_MONTH_YET`. */
  latest: MonthBlock | null;
  /** The complete months before it, newest first. */
  earlier: MonthBlock[];
}

export const SITE_LABEL: Readonly<Record<SiteId, string>> = { kpop: siteConfig('kpop').domain, anime: siteConfig('anime').brand.name, hub: siteConfig('hub').domain };

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] as const;

/** How the items removed under a rule read in the sentence ("12 spam, 4 fan wars"). */
export const REMOVED_LABEL: Readonly<Record<string, string>> = {
  R1: 'unkind messages',
  R2: 'private-life rumours',
  R3: 'sasaeng information',
  R4: 'sexual content',
  R5: 'fan wars',
  R6: 'contact details',
  R7: 'shared content',
  R8: 'untagged spoilers',
  R9: 'spam',
  R10: 'moderator disputes',
  S1: 'space rules',
  S2: 'space rules',
  S3: 'space rules',
  LAW: 'illegal content',
};

const RULE_ORDER = ['R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8', 'R9', 'R10', 'S1', 'S2', 'S3', 'LAW'];

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
const int = (n: number): string => n.toLocaleString('en-US');
const noun = (n: number, one: string, many: string): string => `${int(n)} ${n === 1 ? one : many}`;

interface Actions { removed: Array<[string, number]>; mutes: number; spaceBans: number; communityBans: number; appeals: number; reversed: number }

function readActions(raw: unknown): Actions {
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const rem = o.removed && typeof o.removed === 'object' && !Array.isArray(o.removed) ? (o.removed as Record<string, unknown>) : {};
  return {
    removed: Object.entries(rem).map(([k, v]): [string, number] => [k, num(v)]).filter(([, n]) => n > 0),
    mutes: num(o.mutes), spaceBans: num(o.space_bans), communityBans: num(o.community_bans), appeals: num(o.appeals), reversed: num(o.reversed),
  };
}

/** 11400 -> "3 h 10 min", 2700 -> "45 min", 90000 -> "1 d 1 h". */
export function reviewDuration(seconds: number): string {
  const min = Math.max(1, Math.round(seconds / 60));
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h < 24) return m ? `${h} h ${m} min` : `${h} h`;
  const d = Math.floor(h / 24);
  const hh = h % 24;
  return hh ? `${d} d ${hh} h` : `${d} d`;
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : Math.round((s[mid - 1]! + s[mid]!) / 2);
}

export const daysInMonth = (ym: string): number => {
  const [y, m] = ym.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};

export function monthLabel(ym: string): string {
  const [y, m] = ym.split('-').map(Number) as [number, number];
  return `${MONTH_NAMES[m - 1]} ${y}`;
}

/** The month of a UTC instant: `2026-11`. */
export const monthOf = (d: Date): string => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;

/** The rows of one site and one month: whole-site rows only, one per day (the last one wins on a repeat). */
function monthRows(rows: readonly StatsDayRow[], site: SiteId, ym: string): StatsDayRow[] {
  const byDay = new Map<string, StatsDayRow>();
  for (const r of rows) if (r.site_id === site && r.space_id === null && r.day.startsWith(`${ym}-`)) byDay.set(r.day, r);
  return [...byDay.values()].sort((a, b) => (a.day < b.day ? -1 : 1));
}

/** The sentence of a complete month, or null (incomplete, or under the floor). */
export function monthBlock(rows: readonly StatsDayRow[], site: SiteId, ym: string, now: Date): MonthBlock | null {
  if (ym >= monthOf(now)) return null;
  const mr = monthRows(rows, site, ym);
  if (mr.length !== daysInMonth(ym)) return null;
  const messages = mr.reduce((a, r) => a + num(r.messages), 0);
  const posts = mr.reduce((a, r) => a + num(r.posts), 0);
  if (messages + posts < TRANSPARENCY_MIN_ACTIVITY) return null;

  const acts = mr.map((r) => readActions(r.actions));
  const byRule = new Map<string, number>();
  for (const a of acts) for (const [k, n] of a.removed) byRule.set(k, (byRule.get(k) ?? 0) + n);
  const sum = (f: (a: Actions) => number): number => acts.reduce((t, a) => t + f(a), 0);
  const removed = [...byRule.values()].reduce((t, n) => t + n, 0);
  const mutes = sum((a) => a.mutes);
  const spaceBans = sum((a) => a.spaceBans);
  const communityBans = sum((a) => a.communityBans);
  const appeals = sum((a) => a.appeals);
  const reversed = sum((a) => a.reversed);
  const med = median(mr.map((r) => r.median_review_s).filter((v): v is number => typeof v === 'number' && v > 0));

  // "12 spam, 4 fan wars, 2 private-life rumours": rules that share a label are added, biggest first, then the order of the rules.
  const byLabel = new Map<string, number>();
  for (const k of [...byRule.keys()].sort((a, b) => RULE_ORDER.indexOf(a) - RULE_ORDER.indexOf(b))) {
    const label = REMOVED_LABEL[k] ?? k;
    byLabel.set(label, (byLabel.get(label) ?? 0) + (byRule.get(k) ?? 0));
  }
  const breakdown = [...byLabel.entries()].sort((a, b) => b[1] - a[1]).map(([l, n]) => `${int(n)} ${l}`).join(', ');

  const s1 = [messages > 0 ? noun(messages, 'message', 'messages') : '', posts > 0 ? noun(posts, 'post', 'posts') : ''].filter(Boolean).join(', ');
  const acted = [
    removed > 0 ? `${noun(removed, 'item', 'items')} removed (${breakdown})` : '',
    mutes > 0 ? noun(mutes, 'mute', 'mutes') : '',
    spaceBans > 0 ? noun(spaceBans, 'space ban', 'space bans') : '',
    communityBans > 0 ? noun(communityBans, 'community ban', 'community bans') : '',
  ].filter(Boolean).join(', ');
  const appealPart = appeals > 0 ? `${noun(appeals, 'appeal', 'appeals')}, ${reversed > 0 ? `${int(Math.min(reversed, appeals))} reversed` : 'none reversed'}` : '';
  const review = med !== null ? `Median time to review a report: ${reviewDuration(med)}.` : '';

  const head = `${monthLabel(ym)} on ${SITE_LABEL[site]}:`;
  const sentence = [`${head} ${s1}.`, acted ? `${acted}.` : '', appealPart ? `${appealPart}.` : '', review].filter(Boolean).join(' ');
  return { site, month: ym, monthLabel: monthLabel(ym), sentence };
}

/** Every complete month the rows hold for a site, newest first. */
export function completeMonths(rows: readonly StatsDayRow[], site: SiteId, now: Date): MonthBlock[] {
  const months = new Set<string>();
  for (const r of rows) if (r.site_id === site && r.space_id === null) months.add(r.day.slice(0, 7));
  return [...months].sort().reverse().map((m) => monthBlock(rows, site, m, now)).filter((b): b is MonthBlock => b !== null);
}

export function siteTransparency(rows: readonly StatsDayRow[], site: SiteId, now: Date): SiteTransparency {
  const all = completeMonths(rows, site, now);
  return { site, label: SITE_LABEL[site], latest: all[0] ?? null, earlier: all.slice(1) };
}

export const SITES_IN_ORDER: readonly SiteId[] = ['kpop', 'anime', 'hub'];

export function transparencyOf(rows: readonly StatsDayRow[], now: Date, sites: readonly SiteId[] = SITES_IN_ORDER): SiteTransparency[] {
  return sites.map((s) => siteTransparency(rows, s, now));
}
