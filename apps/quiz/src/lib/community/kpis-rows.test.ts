import { describe, expect, it } from 'vitest';

import { buildKpis, extrasFromRows } from './kpis';

import type { CmStatsRow } from './contract.types';

const day = (n: number, kpi: Partial<NonNullable<CmStatsRow['kpi']>>, over: Partial<CmStatsRow> = {}): CmStatsRow => ({
  site_id: 'kpop', space_id: null, day: `2026-11-${String(10 + n).padStart(2, '0')}`, messages: 50, posts: 2, comments: 5, posters: 8, new_members: 2, reports: 1,
  actions: { removed: { R2: 1, R9: 2 }, mutes: 0 }, median_review_s: 3600,
  kpi: { first_reply_s: 1800, first_reply_n: 4, d7_joiners: 3, d7_again: 1, wap_7d: 20, wap_players_7d: 14, reports_closed: 2, p0_closed: 1, p0_fast: 1, ...kpi }, ...over,
});

const rows = [0, 1, 2, 3, 4, 5, 6].map((n) => day(n, {}));
const base = { scale: 'kpop' as const, week: 4 as const, wapLastWeek: 27, rows7: rows, rows30: rows, appeals: { decided: 6, reversed: 1 }, spaces: [] };

describe('KPIs from the daily rows (CONTRACT.md decision 29)', () => {
  it('derives first reply, D7, quiz loop, report handling and removals', () => {
    const x = extrasFromRows(rows, rows);
    expect(x.firstReply).toEqual({ medianMinutes: 30, firstMessages: 28 });
    expect(x.d7).toEqual({ joiners: 21, postedAgain: 7 });
    expect(x.quizLoop).toEqual({ players: 14, wap: 20 });
    expect(x.reportHandling).toEqual({ medianMinutes: 60, closed: 14, p0Total: 7, p0Fast: 7 });
    expect(x.removals30).toBe(21);
    expect(x.realtimePeak).toBeUndefined();
  });
  it('fills the console rows, and only the realtime headroom reads Not measured yet', () => {
    const k = buildKpis({ ...base, extras: extrasFromRows(rows, rows) });
    const by = Object.fromEntries(k.map((r) => [r.id, r]));
    expect(by.first_reply!.value).toBe('30 min');
    expect(by.d7!.value).toBe('33%');
    expect(by.quiz_loop!.value).toBe('70%');
    expect(by.report_handling!.value).toBe('1 h 0 min');
    expect(by.safety!.value).toMatch(/^\d+\.\d · \d+\.\d$/);
    expect(k.filter((r) => r.value === 'Not measured yet').map((r) => r.id)).toEqual(['realtime']);
  });
  it('under 20 joiners the wording replaces the D7 number, and weighted medians follow the counts', () => {
    const few = rows.map((r) => ({ ...r, kpi: { ...r.kpi!, d7_joiners: 1, d7_again: 1 } }));
    expect(buildKpis({ ...base, rows7: few, rows30: few, extras: extrasFromRows(few, few) }).find((r) => r.id === 'd7')!.value).toBe('Shown from 20 joiners');
    const skew = [day(0, { first_reply_s: 600, first_reply_n: 1 }), day(1, { first_reply_s: 7200, first_reply_n: 9 })];
    expect(extrasFromRows(skew, skew).firstReply!.medianMinutes).toBe(120);
  });
  it('no kpi on the rows: nothing is invented', () => {
    const none = rows.map((r) => ({ ...r, kpi: null }));
    expect(extrasFromRows(none, none).firstReply).toBeUndefined();
  });
});
