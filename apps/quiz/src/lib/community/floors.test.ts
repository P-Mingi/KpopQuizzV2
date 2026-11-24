import { describe, expect, it } from 'vitest';

import { REQUEST_FLOOR_TEXT, agoShort, commentsLabel, heartsLabel, itemCount, memberLabel, pollLine, pollResultsShown, postedTodayLine, pulseLabel, reminderLabel, requestLine, requestShowsMeters, transparencyShown } from './floors';

const NOW = Date.parse('2026-11-24T12:00:00Z');

describe('floors (plan 13.3)', () => {
  it('members: a number from 10, the sentence below', () => {
    expect(memberLabel(1240)).toBe('1,240 members');
    expect(memberLabel(10)).toBe('10 members');
    expect(memberLabel(9)).toBe('New space');
    expect(memberLabel(0)).toBe('New space');
  });
  it('fans posted today: from 3, else nothing', () => {
    expect(postedTodayLine(8)).toBe('8 fans posted today');
    expect(postedTodayLine(3)).toBe('3 fans posted today');
    expect(postedTodayLine(2)).toBeNull();
    expect(postedTodayLine(0)).toBeNull();
  });
  it('live now: 2 writers in 10 minutes, else the real last time', () => {
    expect(pulseLabel({ recentWriters: 2, lastMessageAt: null, nowMs: NOW })).toEqual({ live: true, text: 'Live now' });
    expect(pulseLabel({ recentWriters: 1, lastMessageAt: new Date(NOW - 3 * 3600_000).toISOString(), nowMs: NOW })).toEqual({ live: false, text: 'Last message 3 h ago' });
    expect(pulseLabel({ recentWriters: 0, lastMessageAt: null, nowMs: NOW })).toBeNull();
  });
  it('poll results: from 5 votes, always with the denominator', () => {
    expect(pollResultsShown(4)).toBe(false);
    expect(pollResultsShown(5)).toBe(true);
    expect(pollLine(13, 21)).toBe('62% of 21 votes');
    expect(pollLine(1, 1)).toBe('100% of 1 vote');
  });
  it('request votes: from 5, the plan sentence below, no meters', () => {
    expect(requestLine(4, 30)).toBe(REQUEST_FLOOR_TEXT);
    expect(requestLine(12, 20)).toBe('12 of 20 fans asked');
    expect(requestShowsMeters(4)).toBe(false);
    expect(requestShowsMeters(5)).toBe(true);
  });
  it('event reminders: from 5, else nothing', () => {
    expect(reminderLabel(12)).toBe('12 reminders');
    expect(reminderLabel(4)).toBeNull();
    expect(reminderLabel(0)).toBeNull();
  });
  it('hearts and comments: exact from 1, never a zero', () => {
    expect(itemCount(0)).toBeNull();
    expect(itemCount(1)).toBe(1);
    expect(heartsLabel(0)).toBeNull();
    expect(heartsLabel(1)).toBe('1 heart');
    expect(heartsLabel(48)).toBe('48 hearts');
    expect(commentsLabel(0)).toBeNull();
    expect(commentsLabel(23)).toBe('23 comments');
  });
  it('relative times and transparency', () => {
    expect(agoShort(NOW - 30_000, NOW)).toBe('just now');
    expect(agoShort(NOW - 14 * 60_000, NOW)).toBe('14 min ago');
    expect(agoShort(NOW - 2 * 86400_000, NOW)).toBe('2 d ago');
    expect(transparencyShown(0)).toBe(false);
    expect(transparencyShown(1)).toBe(true);
  });
});

import { OWNER_FLOORS, STATS_FLOOR_SENTENCE, statsView } from './floors';

describe('the owner floors and the staff stats view', () => {
  const rows = Array.from({ length: 8 }, (_, i) => ({ day: `2026-11-${String(10 + i).padStart(2, '0')}`, messages: 10, posts: 2, comments: 3, posters: 4 + i, new_members: 1, reports: 0 }));
  it('the two owner floors', () => { expect(OWNER_FLOORS).toEqual({ d7Joiners: 20, reversalAppeals: 5 }); });
  it('under the floors: the plan sentence and no number', () => {
    const v = statsView({ rows: [], memberCount: 4, postedToday: 1, lastMessageAt: null, nowMs: NOW });
    expect(v).toMatchObject({ shown: false, sentence: STATS_FLOOR_SENTENCE, week: [], members: 'New space', postedToday: null });
  });
  it('past them: the sums of the last 7 days, the biggest poster day, never a zero line sentence', () => {
    const v = statsView({ rows, memberCount: 120, postedToday: 5, lastMessageAt: new Date(NOW - 5 * 3600_000).toISOString(), nowMs: NOW });
    expect(v.shown).toBe(true);
    expect(v.week.find((w) => w.label === 'Messages')?.value).toBe(70);
    expect(v.week.find((w) => w.label === 'Posters')?.value).toBe(11);
    expect(v.postedToday).toBe('5 fans posted today');
    expect(v.quiet).toBe('Last message 5 h ago');
  });
});
