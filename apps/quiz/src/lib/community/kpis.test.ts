import { describe, expect, it } from 'vitest';

import { KPI_FLOORS, KPI_STATUS_LABEL, KPI_TARGETS, buildKpis, windowLabel } from './kpis';

import type { KpiInput } from './kpis';
import type { CmStatsRow } from './contract.types';

const day = (d: number, o: Partial<CmStatsRow> = {}): CmStatsRow => ({ site_id: 'kpop', space_id: null, day: `2026-11-${String(d).padStart(2, '0')}`, messages: 0, posts: 0, comments: 0, posters: 0, new_members: 0, reports: 0, ...o });
// 7 days: 412 messages, 9 posts, 18 joiners (the board's week of 17 to 23 Nov)
const week = (): CmStatsRow[] => [17, 18, 19, 20, 21, 22, 23].map((d, i) => day(d, { messages: [60, 61, 59, 58, 57, 60, 57][i]!, posts: [2, 1, 1, 1, 1, 2, 1][i]!, new_members: [3, 3, 3, 3, 2, 2, 2][i]! }));
const base = (o: Partial<KpiInput> = {}): KpiInput => ({
  scale: 'kpop', week: 4, wapLastWeek: 27, rows7: week(), rows30: [day(1, { messages: 1780, reports: 11 })], appeals: { decided: 6, reversed: 1 },
  spaces: [{ name: 'BTS', kind: 'fandom', status: 'open', quiet_windows: 2 }, { name: 'Stray Kids', kind: 'fandom', status: 'open', quiet_windows: 0 }, { name: 'K-pop Lounge', kind: 'lounge', status: 'open', quiet_windows: 0 }],
  ...o,
});
const row = (i: KpiInput, id: string) => buildKpis(i).find((r) => r.id === id)!;

describe('KPIs of plan 13.3', () => {
  it('has the 11 rows of the table, in order', () => {
    expect(buildKpis(base()).map((r) => r.id)).toEqual(['wap', 'messages', 'posts', 'first_reply', 'd7', 'quiz_loop', 'report_handling', 'safety', 'reversals', 'ghost', 'realtime']);
  });
  it('target constants are the plan numbers', () => {
    expect(KPI_TARGETS.wap).toEqual({ kpop: { w4: 20, w12: 50 }, anime: { w4: 5, w12: 15 } });
    expect(KPI_TARGETS.messages).toEqual({ w4: 300, w12: 1200 });
    expect(KPI_TARGETS.posts).toEqual({ w4: 10, w12: 40 });
    expect(KPI_TARGETS.reversalShare).toBe(0.2);
    expect(KPI_FLOORS).toEqual({ d7Joiners: 20, reversalAppeals: 5 });
  });
  it('WAP 27 on kpop is on track at week 4 (20) and below at week 12 (50)', () => {
    expect(row(base(), 'wap')).toMatchObject({ value: '27', week4: '20', week12: '50', status: 'on_track', statusLabel: 'On track' });
    expect(row(base({ week: 12 }), 'wap').status).toBe('below');
  });
  it('WAP on anime uses 5 and 15', () => {
    expect(row(base({ scale: 'anime', wapLastWeek: 5 }), 'wap')).toMatchObject({ week4: '5', week12: '15', status: 'on_track' });
    expect(row(base({ scale: 'anime', wapLastWeek: 4 }), 'wap').status).toBe('below');
  });
  it('messages and posts sum the whole-site rows only and compare to 300 and 10', () => {
    const r = base();
    expect(row(r, 'messages')).toMatchObject({ value: '412', status: 'on_track' });
    expect(row(r, 'posts')).toMatchObject({ value: '9', status: 'below', statusLabel: 'Below target' });
    const withSpace = base({ rows7: [...week(), day(23, { space_id: 5, messages: 999, posts: 99 })] });
    expect(row(withSpace, 'messages').value).toBe('412');
    expect(row(base({ rows7: [day(23, { posts: 10 })] }), 'posts').status).toBe('on_track');
  });
  it('D7 floor: 18 joiners reads "Shown from 20 joiners", never a number', () => {
    const r = row(base(), 'd7');
    expect(r).toMatchObject({ value: 'Shown from 20 joiners', replaced: true, status: 'not_enough', statusLabel: 'Not enough data' });
    expect(r.denominator).toContain('18 joiners');
  });
  it('D7 at exactly 20 joiners shows the share and compares to 25%', () => {
    const r = row(base({ extras: { d7: { joiners: 20, postedAgain: 5 } } }), 'd7');
    expect(r).toMatchObject({ value: '25%', replaced: false, status: 'on_track' });
    expect(row(base({ extras: { d7: { joiners: 20, postedAgain: 4 } } }), 'd7')).toMatchObject({ value: '20%', status: 'below' });
    expect(row(base({ extras: { d7: { joiners: 19, postedAgain: 19 } } }), 'd7').value).toBe('Shown from 20 joiners');
  });
  it('D7 above the floor without its source says Not measured yet', () => {
    const many = Array.from({ length: 7 }, (_, i) => day(17 + i, { new_members: 3 }));
    expect(row(base({ rows7: many }), 'd7')).toMatchObject({ value: 'Not measured yet', status: 'not_enough' });
  });
  it('appeal reversals floor: 4 decided is wording, 5 decided is a number', () => {
    expect(row(base({ appeals: { decided: 4, reversed: 1 } }), 'reversals')).toMatchObject({ value: 'Shown from 5 appeals', status: 'not_enough' });
    expect(row(base({ appeals: { decided: 5, reversed: 1 } }), 'reversals')).toMatchObject({ value: '20%', status: 'below' });
    expect(row(base({ appeals: { decided: 6, reversed: 1 } }), 'reversals')).toMatchObject({ value: '17%', status: 'on_track' });
  });
  it('safety rate: 11 reports per 1,780 messages is 6.2 per 1,000', () => {
    const r = row(base(), 'safety');
    expect(r.value.startsWith('6.2')).toBe(true);
    expect(r.denominator).toContain('1,780 messages in 30 days');
    expect(row(base({ extras: { removals30: 16 } }), 'safety')).toMatchObject({ value: '6.2 · 9.0', status: 'on_track' });
    expect(row(base({ extras: { removals30: 60 } }), 'safety').status).toBe('below');
    expect(row(base({ rows30: [day(1, { messages: 1000, reports: 10 })] }), 'safety').status).toBe('below');
  });
  it('safety rate with no message in 30 days is not a zero', () => {
    expect(row(base({ rows30: [] }), 'safety')).toMatchObject({ value: 'Not measured yet', status: 'not_enough' });
  });
  it('ghost check counts quiet open fandom spaces, not Lounges: 1 is above the week 4 target of 0', () => {
    expect(row(base(), 'ghost')).toMatchObject({ value: '1', status: 'below', week4: '0', week12: 'at most 1' });
    expect(row(base({ week: 12 }), 'ghost').status).toBe('on_track');
    expect(row(base(), 'ghost').denominator).toContain('BTS');
    expect(row(base({ spaces: [] }), 'ghost')).toMatchObject({ value: '0', status: 'on_track' });
  });
  it('first reply, quiz loop, report handling and realtime read Not measured yet until their source is given', () => {
    for (const id of ['first_reply', 'quiz_loop', 'report_handling', 'realtime']) expect(row(base(), id)).toMatchObject({ value: 'Not measured yet', status: 'not_enough' });
  });
  it('first reply under 1 h is on track, 70 min is below', () => {
    expect(row(base({ extras: { firstReply: { medianMinutes: 38, firstMessages: 14 } } }), 'first_reply')).toMatchObject({ value: '38 min', status: 'on_track' });
    expect(row(base({ extras: { firstReply: { medianMinutes: 70, firstMessages: 14 } } }), 'first_reply').status).toBe('below');
    expect(row(base({ week: 12, extras: { firstReply: { medianMinutes: 38, firstMessages: 14 } } }), 'first_reply').status).toBe('below');
  });
  it('quiz loop: 19 of 27 WAP is 70%, 15 of 27 is 56% below 60%', () => {
    expect(row(base({ extras: { quizLoop: { players: 19, wap: 27 } } }), 'quiz_loop')).toMatchObject({ value: '70%', status: 'on_track' });
    expect(row(base({ extras: { quizLoop: { players: 15, wap: 27 } } }), 'quiz_loop')).toMatchObject({ value: '56%', status: 'below' });
  });
  it('report handling: P0 must all be under 1 h', () => {
    const ok = row(base({ extras: { reportHandling: { medianMinutes: 190, closed: 41, p0Total: 3, p0Fast: 3 } } }), 'report_handling');
    expect(ok).toMatchObject({ value: '3 h 10 min', status: 'on_track' });
    expect(row(base({ extras: { reportHandling: { medianMinutes: 190, closed: 41, p0Total: 3, p0Fast: 2 } } }), 'report_handling').status).toBe('below');
  });
  it('realtime headroom: 46 is under 350, 350 is not', () => {
    expect(row(base({ extras: { realtimePeak: 46 } }), 'realtime')).toMatchObject({ value: '46', status: 'on_track' });
    expect(row(base({ extras: { realtimePeak: 350 } }), 'realtime').status).toBe('below');
  });
  it('status labels', () => {
    expect(KPI_STATUS_LABEL).toEqual({ on_track: 'On track', below: 'Below target', not_enough: 'Not enough data' });
  });
  it('no row carries a dash or ellipsis character', () => {
    expect(JSON.stringify(buildKpis(base()))).not.toMatch(/[\u2013\u2014\u2026]/);
  });
  it('windowLabel', () => {
    expect(windowLabel('2026-11-17', '2026-11-23')).toBe('17 to 23 Nov');
    expect(windowLabel('2026-10-28', '2026-11-03')).toBe('28 Oct to 3 Nov');
  });
});
