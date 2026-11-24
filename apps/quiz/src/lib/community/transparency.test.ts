import { describe, expect, it } from 'vitest';

import { completeMonths, daysInMonth, monthBlock, monthLabel, NO_MONTH_YET, reviewDuration, siteTransparency, transparencyOf } from './transparency';

import type { StatsDayRow } from './transparency';
import type { SiteId } from './types';

const NOW = new Date('2026-11-05T10:00:00.000Z');

interface Month {
  site?: SiteId;
  ym: string;
  messages?: number;
  posts?: number;
  /** Put the figures on the first day, the other days carry 0 or the base. */
  actions?: Record<string, unknown>;
  median?: Array<number | null>;
  skip?: number[];
}

/** One whole-site row per day of a month. The month totals sit on day 1 (messages, posts, actions) and the medians on the first days. */
function month(o: Month): StatsDayRow[] {
  const n = daysInMonth(o.ym);
  const rows: StatsDayRow[] = [];
  for (let d = 1; d <= n; d++) {
    if (o.skip?.includes(d)) continue;
    rows.push({
      site_id: o.site ?? 'kpop', space_id: null, day: `${o.ym}-${String(d).padStart(2, '0')}`,
      messages: d === 1 ? (o.messages ?? 0) : 0, posts: d === 1 ? (o.posts ?? 0) : 0, comments: 0,
      actions: d === 1 ? (o.actions ?? {}) : {}, median_review_s: o.median?.[d - 1] ?? null,
    });
  }
  return rows;
}

const OCT = month({
  ym: '2026-10', messages: 2310, posts: 41,
  actions: { removed: { R9: 12, R5: 4, R2: 2 }, mutes: 3, space_bans: 1, appeals: 2, reversed: 1 },
  median: [11400],
});

describe('transparency: the sentence of the board', () => {
  it('writes October 2026 on kpopquiz.org word for word', () => {
    const b = monthBlock(OCT, 'kpop', '2026-10', NOW);
    expect(b?.sentence).toBe(
      'October 2026 on kpopquiz.org: 2,310 messages, 41 posts. 18 items removed (12 spam, 4 fan wars, 2 private-life rumours), 3 mutes, 1 space ban. 2 appeals, 1 reversed. Median time to review a report: 3 h 10 min.',
    );
    expect(b?.monthLabel).toBe('October 2026');
  });
  it('never writes a zero figure: empty parts disappear', () => {
    const b = monthBlock(month({ ym: '2026-10', messages: 5, posts: 0, actions: {} }), 'kpop', '2026-10', NOW);
    expect(b?.sentence).toBe('October 2026 on kpopquiz.org: 5 messages.');
    expect(b?.sentence).not.toMatch(/\b0\b/);
    const some = monthBlock(month({ ym: '2026-10', messages: 40, posts: 1, actions: { removed: { R9: 1 }, mutes: 1, appeals: 1 } }), 'kpop', '2026-10', NOW);
    expect(some?.sentence).toBe('October 2026 on kpopquiz.org: 40 messages, 1 post. 1 item removed (1 spam), 1 mute. 1 appeal, none reversed.');
  });
  it('rules that share a label are added, biggest first', () => {
    const b = monthBlock(month({ ym: '2026-10', messages: 10, actions: { removed: { S1: 1, S2: 2, R5: 2, LAW: 1 } } }), 'kpop', '2026-10', NOW);
    expect(b?.sentence).toContain('6 items removed (3 space rules, 2 fan wars, 1 illegal content)');
  });
  it('the median of the days medians, in the board duration style', () => {
    expect(reviewDuration(11400)).toBe('3 h 10 min');
    expect(reviewDuration(7200)).toBe('2 h');
    expect(reviewDuration(2700)).toBe('45 min');
    expect(reviewDuration(20)).toBe('1 min');
    expect(reviewDuration(90000)).toBe('1 d 1 h');
    const b = monthBlock(month({ ym: '2026-10', messages: 10, median: [600, 3600, 7200] }), 'kpop', '2026-10', NOW);
    expect(b?.sentence).toContain('Median time to review a report: 1 h.');
  });
  it('other sites say their own name; an unknown or garbage actions value reads as nothing', () => {
    expect(monthBlock(month({ site: 'anime', ym: '2026-10', messages: 12 }), 'anime', '2026-10', NOW)?.sentence).toBe('October 2026 on OtakuQuiz: 12 messages.');
    expect(monthBlock(month({ site: 'hub', ym: '2026-10', messages: 12 }), 'hub', '2026-10', NOW)?.sentence).toContain('on bunnyverse.org');
    const junk = monthBlock(month({ ym: '2026-10', messages: 3, actions: { removed: 'x', mutes: -4, appeals: 'many' } }), 'kpop', '2026-10', NOW);
    expect(junk?.sentence).toBe('October 2026 on kpopquiz.org: 3 messages.');
  });
});

describe('transparency: complete months only', () => {
  it('the current month is never shown, even with every day so far', () => {
    expect(monthBlock(month({ ym: '2026-11', messages: 100 }), 'kpop', '2026-11', NOW)).toBeNull();
    expect(monthBlock(month({ ym: '2026-11', messages: 100 }), 'kpop', '2026-11', new Date('2026-11-30T23:59:00.000Z'))).toBeNull();
    expect(monthBlock(month({ ym: '2026-11', messages: 100 }), 'kpop', '2026-11', new Date('2026-12-01T00:00:00.000Z'))).not.toBeNull();
  });
  it('a month with a missing day is not complete (a site that opened in the middle of it)', () => {
    expect(monthBlock(month({ ym: '2026-10', messages: 100, skip: [3] }), 'kpop', '2026-10', NOW)).toBeNull();
    expect(monthBlock(month({ ym: '2026-10', messages: 100 }).slice(10), 'kpop', '2026-10', NOW)).toBeNull();
  });
  it('a month with no message and no post is under the floor', () => {
    expect(monthBlock(month({ ym: '2026-10', messages: 0, posts: 0, actions: { mutes: 4 } }), 'kpop', '2026-10', NOW)).toBeNull();
  });
  it('rows of a space, of another site or of another month are ignored', () => {
    const rows = [...OCT.map((r) => ({ ...r, space_id: 9 })), ...month({ site: 'anime', ym: '2026-10', messages: 9 })];
    expect(monthBlock(rows, 'kpop', '2026-10', NOW)).toBeNull();
    expect(monthBlock([...rows, ...OCT], 'kpop', '2026-10', NOW)?.sentence).toContain('2,310 messages');
  });
  it('a repeated day counts once', () => {
    const dup = [...OCT, ...OCT];
    expect(monthBlock(dup, 'kpop', '2026-10', NOW)?.sentence).toContain('2,310 messages');
  });
  it('lists the complete months newest first, and the site result splits latest and earlier', () => {
    const rows = [...month({ ym: '2026-08', messages: 10 }), ...OCT, ...month({ ym: '2026-09', messages: 20 }), ...month({ ym: '2026-11', messages: 5 })];
    expect(completeMonths(rows, 'kpop', NOW).map((b) => b.month)).toEqual(['2026-10', '2026-09', '2026-08']);
    const s = siteTransparency(rows, 'kpop', NOW);
    expect(s.latest?.month).toBe('2026-10');
    expect(s.earlier.map((b) => b.month)).toEqual(['2026-09', '2026-08']);
    expect(s.label).toBe('kpopquiz.org');
  });
  it('no data at all: latest is null for the three sites, so the page shows the plan sentence', () => {
    const all = transparencyOf([], NOW);
    expect(all.map((s) => s.site)).toEqual(['kpop', 'anime', 'hub']);
    for (const s of all) { expect(s.latest).toBeNull(); expect(s.earlier).toEqual([]); }
    expect(NO_MONTH_YET).toBe('Numbers appear after the first full month.');
  });
  it('one site published, the others under the floor (board state 1)', () => {
    const all = transparencyOf(OCT, NOW);
    expect(all[0]!.latest?.sentence).toContain('October 2026 on kpopquiz.org');
    expect(all[1]!.latest).toBeNull();
    expect(all[2]!.latest).toBeNull();
  });
  it('month helpers, leap years included', () => {
    expect(daysInMonth('2028-02')).toBe(29);
    expect(daysInMonth('2026-02')).toBe(28);
    expect(monthLabel('2026-12')).toBe('December 2026');
  });
  it('no sentence writes a dash, an ellipsis or an emoji', () => {
    const t = monthBlock(OCT, 'kpop', '2026-10', NOW)!.sentence + NO_MONTH_YET;
    expect(t).not.toMatch(/[\u2013\u2014\u2026]|\p{Extended_Pictographic}/u);
  });
});
