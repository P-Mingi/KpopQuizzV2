// The KPIs of plan 13.3 for the owner console Stats tab (board S32 state 4). Pure: rows of `cm_stats` and the site facts go in, the table
// rows come out, each with its denominator and window, both targets and a status. A number never shows under its floor: the plan's
// wording replaces it ("Shown from 20 joiners"), and a KPI whose source is not wired to the route yet reads "Not measured yet" instead of
// a zero. Targets and floors are the plan's exact numbers. Lane D (CMD).

import { OWNER_FLOORS } from './floors';
import { formatCount } from './console-view';

import type { CmAdminSpace, CmSiteFacts, CmStatsRow } from './contract.types';

export type KpiScale = 'kpop' | 'anime';
export type KpiStatus = 'on_track' | 'below' | 'not_enough';

export const KPI_STATUS_LABEL: Readonly<Record<KpiStatus, string>> = {
  on_track: 'On track',
  below: 'Below target',
  not_enough: 'Not enough data',
};

/** Plan 13.3: exact thresholds. WAP differs by site (20 and 50 on kpop, 5 and 15 on anime), the others are the same everywhere. */
export const KPI_TARGETS = {
  wap: { kpop: { w4: 20, w12: 50 }, anime: { w4: 5, w12: 15 } },
  messages: { w4: 300, w12: 1200 },
  posts: { w4: 10, w12: 40 },
  firstReplyMinutes: { w4: 60, w12: 30 },
  d7Share: { w4: 0.25, w12: 0.3 },
  quizLoopShare: { w4: 0.6, w12: 0.6 },
  p0Share: { w4: 1, w12: 1 },
  reportsPer1000: 10,
  removalsPer1000: 30,
  reversalShare: 0.2,
  ghostW4: 0,
  ghostW12: 1,
  realtimePeak: 350,
} as const;

/** Plan 13.3 floors: under these the wording replaces the number (lane C's floors.ts holds the numbers). */
export const KPI_FLOORS = OWNER_FLOORS;

export const KPI_WORDING = {
  d7: `Shown from ${KPI_FLOORS.d7Joiners} joiners`,
  reversal: `Shown from ${KPI_FLOORS.reversalAppeals} appeals`,
  notMeasured: 'Not measured yet',
} as const;

/** Sources the stats route does not return yet. A field left out reads "Not measured yet". */
export interface KpiExtras {
  /** Median minutes from a member's first message or post to a human reply, and how many first messages it covers. */
  firstReply?: { medianMinutes: number; firstMessages: number } | null;
  /** Of the joiners of the D7 window, how many posted again 2 to 7 days after their first post. */
  d7?: { joiners: number; postedAgain: number } | null;
  /** WAP who played a quiz in the same week. */
  quizLoop?: { players: number; wap: number } | null;
  /** Median hours to close a report, reports closed in 30 days, and P0 reports closed under an hour in active hours. */
  reportHandling?: { medianMinutes: number; closed: number; p0Total: number; p0Fast: number } | null;
  /** Removals in the 30-day window. */
  removals30?: number | null;
  /** Peak concurrent Realtime connections over 7 days (Supabase report). */
  realtimePeak?: number | null;
}

export interface KpiInput {
  scale: KpiScale;
  /** 4 or 12: the week the status compares to. */
  week: 4 | 12;
  /** The site facts (`wap_last_week`), or for the network the sum of both sites. */
  wapLastWeek: number;
  /** Rows of `cm_stats` for the 7-day window and for the 30-day window, whole-site rows only (space_id null). */
  rows7: readonly CmStatsRow[];
  rows30: readonly CmStatsRow[];
  /** Appeals decided and reversed in 30 days (sum of the staff rows). */
  appeals: { decided: number; reversed: number };
  /** Open fandom spaces of the site: the ghost check counts the quiet ones. */
  spaces: readonly Pick<CmAdminSpace, 'name' | 'kind' | 'status' | 'quiet_windows'>[];
  extras?: KpiExtras;
}

export interface KpiRow {
  id: 'wap' | 'messages' | 'posts' | 'first_reply' | 'd7' | 'quiz_loop' | 'report_handling' | 'safety' | 'reversals' | 'ghost' | 'realtime';
  name: string;
  /** The number or the wording that replaces it. */
  value: string;
  /** True when the wording replaces the number (under a floor or not measured). */
  replaced: boolean;
  denominator: string;
  week4: string;
  week12: string;
  status: KpiStatus;
  statusLabel: string;
}

const sum = (rows: readonly CmStatsRow[], k: 'messages' | 'posts' | 'comments' | 'reports' | 'new_members'): number => rows.reduce((a, r) => a + r[k], 0);
const siteRows = (rows: readonly CmStatsRow[]): CmStatsRow[] => rows.filter((r) => r.space_id === null);
const pct = (x: number): string => `${Math.round(x * 100)}%`;
const one = (x: number): string => (Math.round(x * 10) / 10).toFixed(1);
const row = (r: Omit<KpiRow, 'statusLabel'>): KpiRow => ({ ...r, statusLabel: KPI_STATUS_LABEL[r.status] });

/** Window text: "17 to 23 Nov" for a 7-day window that ends on `to` (ISO date). */
export function windowLabel(from: string, to: string): string {
  const f = new Date(`${from}T00:00:00Z`);
  const t = new Date(`${to}T00:00:00Z`);
  const mon = (d: Date): string => d.toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' });
  return f.getUTCMonth() === t.getUTCMonth() ? `${f.getUTCDate()} to ${t.getUTCDate()} ${mon(t)}` : `${f.getUTCDate()} ${mon(f)} to ${t.getUTCDate()} ${mon(t)}`;
}

/** n-weighted median of values (CONTRACT.md decision 29: each day gives its own median and its count). */
function weightedMedian(items: ReadonlyArray<{ v: number; n: number }>): number | null {
  const xs = items.filter((i) => i.n > 0).sort((a, b) => a.v - b.v);
  const total = xs.reduce((a, i) => a + i.n, 0);
  if (!total) return null;
  let acc = 0;
  for (const i of xs) {
    acc += i.n;
    if (acc * 2 >= total) return i.v;
  }
  return xs[xs.length - 1]!.v;
}

/** The KPIs `cm_daily` derives (`kpi` of the whole-site daily rows, decision 29) as the extras of `buildKpis`. The realtime peak is never in the rows
 *  (the owner's Supabase report, K-12): it stays "Not measured yet". */
export function extrasFromRows(rows7: readonly CmStatsRow[], rows30: readonly CmStatsRow[]): KpiExtras {
  const k7 = siteRows(rows7).filter((r) => r.kpi);
  const k30 = siteRows(rows30).filter((r) => r.kpi);
  const out: KpiExtras = {};
  const fr = weightedMedian(k7.map((r) => ({ v: r.kpi!.first_reply_s ?? 0, n: r.kpi!.first_reply_s === null ? 0 : r.kpi!.first_reply_n })));
  const frN = k7.reduce((a, r) => a + (r.kpi!.first_reply_s === null ? 0 : r.kpi!.first_reply_n), 0);
  if (fr !== null) out.firstReply = { medianMinutes: Math.max(1, Math.round(fr / 60)), firstMessages: frN };
  const joiners = k30.reduce((a, r) => a + r.kpi!.d7_joiners, 0);
  if (joiners > 0) out.d7 = { joiners, postedAgain: k30.reduce((a, r) => a + r.kpi!.d7_again, 0) };
  const last = [...k7].sort((a, b) => (a.day < b.day ? 1 : -1))[0];
  if (last && last.kpi!.wap_7d > 0) out.quizLoop = { players: last.kpi!.wap_players_7d, wap: last.kpi!.wap_7d };
  const closed = k30.reduce((a, r) => a + r.kpi!.reports_closed, 0);
  const rv = weightedMedian(siteRows(rows30).filter((r) => r.median_review_s != null && r.kpi).map((r) => ({ v: r.median_review_s!, n: r.kpi!.reports_closed })));
  if (closed > 0 && rv !== null) out.reportHandling = { medianMinutes: Math.round(rv / 60), closed, p0Total: k30.reduce((a, r) => a + r.kpi!.p0_closed, 0), p0Fast: k30.reduce((a, r) => a + r.kpi!.p0_fast, 0) };
  const removed = siteRows(rows30).reduce((a, r) => {
    const m = r.actions?.removed;
    return m && typeof m === 'object' ? a + Object.values(m).reduce((b, v) => b + (typeof v === 'number' ? v : 0), 0) : a;
  }, 0);
  if (siteRows(rows30).some((r) => r.actions && 'removed' in r.actions)) out.removals30 = removed;
  return out;
}

/** The 11 rows of plan 13.3, in the board's order. */
export function buildKpis(i: KpiInput): KpiRow[] {
  const x = i.extras ?? {};
  const w = i.week;
  const tg = KPI_TARGETS;
  const wapT = tg.wap[i.scale];
  const r7 = siteRows(i.rows7);
  const r30 = siteRows(i.rows30);
  const messages7 = sum(r7, 'messages');
  const posts7 = sum(r7, 'posts');
  const messages30 = sum(r30, 'messages');
  const reports30 = sum(r30, 'reports');
  const out: KpiRow[] = [];

  out.push(row({ id: 'wap', name: 'Weekly active posters (WAP)', value: formatCount(i.wapLastWeek), replaced: false, denominator: 'distinct members with 1+ visible message, post or comment, last 7 days', week4: formatCount(wapT.w4), week12: formatCount(wapT.w12), status: i.wapLastWeek >= (w === 4 ? wapT.w4 : wapT.w12) ? 'on_track' : 'below' }));
  out.push(row({ id: 'messages', name: 'Messages a week', value: formatCount(messages7), replaced: false, denominator: 'visible chat messages, last 7 days', week4: formatCount(tg.messages.w4), week12: formatCount(tg.messages.w12), status: messages7 >= (w === 4 ? tg.messages.w4 : tg.messages.w12) ? 'on_track' : 'below' }));
  out.push(row({ id: 'posts', name: 'Posts a week', value: formatCount(posts7), replaced: false, denominator: 'visible board posts, last 7 days', week4: formatCount(tg.posts.w4), week12: formatCount(tg.posts.w12), status: posts7 >= (w === 4 ? tg.posts.w4 : tg.posts.w12) ? 'on_track' : 'below' }));

  const fr = x.firstReply ?? null;
  out.push(
    fr
      ? row({ id: 'first_reply', name: 'First-reply time', value: `${fr.medianMinutes} min`, replaced: false, denominator: `median over ${formatCount(fr.firstMessages)} first messages or posts, active hours, 7 days`, week4: 'under 1 h', week12: 'under 30 min', status: fr.medianMinutes < (w === 4 ? tg.firstReplyMinutes.w4 : tg.firstReplyMinutes.w12) ? 'on_track' : 'below' })
      : row({ id: 'first_reply', name: 'First-reply time', value: KPI_WORDING.notMeasured, replaced: true, denominator: 'median time from a first message or post to a human reply, active hours, 7 days', week4: 'under 1 h', week12: 'under 30 min', status: 'not_enough' }),
  );

  const joiners = x.d7?.joiners ?? sum(r7, 'new_members');
  if (joiners < KPI_FLOORS.d7Joiners || !x.d7) {
    const under = joiners < KPI_FLOORS.d7Joiners;
    out.push(row({ id: 'd7', name: 'New member D7', value: under ? KPI_WORDING.d7 : KPI_WORDING.notMeasured, replaced: true, denominator: `${formatCount(joiners)} joiners so far; posted again 2 to 7 days after their first post`, week4: '25%', week12: '30%', status: 'not_enough' }));
  } else {
    const share = x.d7.postedAgain / x.d7.joiners;
    out.push(row({ id: 'd7', name: 'New member D7', value: pct(share), replaced: false, denominator: `${formatCount(x.d7.postedAgain)} of ${formatCount(x.d7.joiners)} joiners posted again 2 to 7 days after their first post`, week4: '25%', week12: '30%', status: share >= (w === 4 ? tg.d7Share.w4 : tg.d7Share.w12) ? 'on_track' : 'below' }));
  }

  const ql = x.quizLoop ?? null;
  out.push(
    ql && ql.wap > 0
      ? row({ id: 'quiz_loop', name: 'Quiz loop', value: pct(ql.players / ql.wap), replaced: false, denominator: `${formatCount(ql.players)} of ${formatCount(ql.wap)} WAP played a quiz the same week`, week4: '60%', week12: '60%', status: ql.players / ql.wap >= tg.quizLoopShare.w4 ? 'on_track' : 'below' })
      : row({ id: 'quiz_loop', name: 'Quiz loop', value: KPI_WORDING.notMeasured, replaced: true, denominator: 'share of WAP who played a quiz in the same week', week4: '60%', week12: '60%', status: 'not_enough' }),
  );

  const rh = x.reportHandling ?? null;
  if (rh && rh.closed > 0) {
    const h = Math.floor(rh.medianMinutes / 60);
    const m = Math.round(rh.medianMinutes % 60);
    const p0ok = rh.p0Total === 0 || rh.p0Fast === rh.p0Total;
    out.push(row({ id: 'report_handling', name: 'Report handling', value: h > 0 ? `${h} h ${m} min` : `${m} min`, replaced: false, denominator: `median of ${formatCount(rh.closed)} reports closed in 30 days; P0: ${rh.p0Fast} of ${rh.p0Total} under 1 h in active hours`, week4: 'P0 100% under 1 h', week12: 'same', status: p0ok ? 'on_track' : 'below' }));
  } else {
    out.push(row({ id: 'report_handling', name: 'Report handling', value: KPI_WORDING.notMeasured, replaced: true, denominator: 'median time to resolve; P0 under 1 h in active hours; 30 days', week4: 'P0 100% under 1 h', week12: 'same', status: 'not_enough' }));
  }

  if (messages30 > 0) {
    const rep = (reports30 / messages30) * 1000;
    const rem = x.removals30 == null ? null : (x.removals30 / messages30) * 1000;
    const ok = rep < tg.reportsPer1000 && (rem === null || rem < tg.removalsPer1000);
    out.push(row({ id: 'safety', name: 'Safety rate', value: rem === null ? `${one(rep)} · ${KPI_WORDING.notMeasured.toLowerCase()}` : `${one(rep)} · ${one(rem)}`, replaced: false, denominator: `reports, then removals, per 1,000 messages; ${formatCount(messages30)} messages in 30 days`, week4: 'under 10; under 30', week12: 'same', status: ok ? 'on_track' : 'below' }));
  } else {
    out.push(row({ id: 'safety', name: 'Safety rate', value: KPI_WORDING.notMeasured, replaced: true, denominator: 'reports, then removals, per 1,000 messages; no message in 30 days yet', week4: 'under 10; under 30', week12: 'same', status: 'not_enough' }));
  }

  if (i.appeals.decided < KPI_FLOORS.reversalAppeals) {
    out.push(row({ id: 'reversals', name: 'Appeal reversals', value: KPI_WORDING.reversal, replaced: true, denominator: `${i.appeals.reversed} reversed of ${i.appeals.decided} decided, 30 days`, week4: 'under 20%', week12: 'same', status: 'not_enough' }));
  } else {
    const share = i.appeals.reversed / i.appeals.decided;
    out.push(row({ id: 'reversals', name: 'Appeal reversals', value: pct(share), replaced: false, denominator: `${i.appeals.reversed} reversed of ${i.appeals.decided} decided, 30 days (shown from ${KPI_FLOORS.reversalAppeals} appeals)`, week4: 'under 20%', week12: 'same', status: share < tg.reversalShare ? 'on_track' : 'below' }));
  }

  const quiet = i.spaces.filter((s) => s.kind === 'fandom' && s.status === 'open' && s.quiet_windows >= 1);
  const ghostMax = w === 4 ? tg.ghostW4 : tg.ghostW12;
  out.push(row({ id: 'ghost', name: 'Ghost check', value: String(quiet.length), replaced: false, denominator: quiet.length ? `open fandom spaces that are quiet: ${quiet.map((s) => s.name).join(', ')}` : 'open fandom spaces that are quiet: none', week4: '0', week12: 'at most 1', status: quiet.length <= ghostMax ? 'on_track' : 'below' }));

  const rt = x.realtimePeak ?? null;
  out.push(
    rt === null
      ? row({ id: 'realtime', name: 'Realtime headroom', value: KPI_WORDING.notMeasured, replaced: true, denominator: 'peak concurrent connections, Supabase report, 7 days', week4: 'under 350', week12: 'under 350', status: 'not_enough' })
      : row({ id: 'realtime', name: 'Realtime headroom', value: formatCount(rt), replaced: false, denominator: 'peak concurrent connections, Supabase report, 7 days', week4: 'under 350', week12: 'under 350', status: rt < tg.realtimePeak ? 'on_track' : 'below' }),
  );
  return out;
}

export type { CmSiteFacts };
