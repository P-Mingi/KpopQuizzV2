import { describe, expect, it } from 'vitest';

import { buildWeek, nextFreeSlot, parseWeek, placementError, postTitle, slotInstant, startOfWeekUtc, tokenStatus } from './week';

import type { InstaCaps } from '@/lib/insta/contract';
import type { InstaPostRow, InstaSlotRow } from '@/lib/insta/rows';
import type { CardData, PlacedPost } from './week';

const slot = (id: number, weekday: number, time_utc: string, lane: 'feed' | 'story', post_type: InstaSlotRow['post_type'] = null, enabled = true): InstaSlotRow => ({ id, weekday, time_utc, lane, post_type, label: null, enabled });
const CAPS: InstaCaps = { feed_per_day: 2, story_per_day: 5, min_gap_hours: 3 };
const NOW = new Date('2026-12-09T10:00:00Z'); // a Wednesday
const SLOTS = [slot(1, 1, '12:00:00', 'feed', 'article'), slot(2, 2, '12:00', 'feed', 'quiz'), slot(3, 3, '12:00', 'feed', 'kpopdle'), slot(4, 3, '19:00', 'feed', null), slot(5, 3, '09:00', 'story', 'birthday'), slot(6, 4, '12:00', 'feed', 'quiz', false)];

describe('week maths (UTC)', () => {
  it('the week starts on Monday, also from a Sunday and from a Monday', () => {
    expect(startOfWeekUtc(NOW).toISOString()).toBe('2026-12-07T00:00:00.000Z');
    expect(startOfWeekUtc(new Date('2026-12-13T23:59:00Z')).toISOString()).toBe('2026-12-07T00:00:00.000Z');
    expect(startOfWeekUtc(new Date('2026-12-14T00:00:00Z')).toISOString()).toBe('2026-12-14T00:00:00.000Z');
  });
  it('parseWeek: a good date gives its Monday, junk gives this week', () => {
    expect(parseWeek('2026-12-17', NOW).toISOString()).toBe('2026-12-14T00:00:00.000Z');
    expect(parseWeek('nope', NOW).toISOString()).toBe('2026-12-07T00:00:00.000Z');
    expect(parseWeek(undefined, NOW).toISOString()).toBe('2026-12-07T00:00:00.000Z');
  });
  it('slotInstant', () => {
    expect(slotInstant(new Date('2026-12-07T00:00:00Z'), SLOTS[2]!).toISOString()).toBe('2026-12-09T12:00:00.000Z');
  });
  it('buildWeek puts a card in its slot, off-slot cards as loose, skips disabled slots', () => {
    const card = (id: number, at: string | null, lane: 'feed' | 'story' = 'feed'): CardData => ({ id, title: 't', type: 'quiz', status: 'scheduled', lane, at, manual: false });
    const cols = buildWeek(new Date('2026-12-07T00:00:00Z'), SLOTS, [card(1, '2026-12-09T12:00:00.000Z'), card(2, '2026-12-09T15:30:00.000Z'), card(3, '2026-12-09T12:00:00.000Z', 'story'), card(4, null)]);
    expect(cols).toHaveLength(7);
    expect(cols[3]!.cells).toHaveLength(0);
    const wed = cols[2]!;
    expect(wed.cells.map((c) => `${c.time}/${c.lane}`)).toEqual(['09:00/story', '12:00/feed', '19:00/feed']);
    expect(wed.cells[1]!.cards.map((c) => c.id)).toEqual([1]);
    expect(wed.loose.map((c) => c.id).sort()).toEqual([2, 3]);
  });
});

describe('placement rules', () => {
  const sched = (id: number, at: string, lane: 'feed' | 'story' = 'feed', status: PlacedPost['status'] = 'scheduled'): PlacedPost => ({ id, lane, status, scheduled_at: at });
  const base = { postId: 9, lane: 'feed' as const, caps: CAPS, now: NOW };
  const at = (s: string): Date => new Date(s);

  it('the past is refused, the future is free', () => {
    expect(placementError({ ...base, at: at('2026-12-09T09:00:00Z'), others: [] })).toContain('passé');
    expect(placementError({ ...base, at: at('2026-12-10T12:00:00Z'), others: [] })).toBeNull();
    expect(placementError({ ...base, at: at('2026-12-09T09:00:00Z'), others: [], allowPast: true })).toBeNull();
  });
  it('an occupied slot, the daily cap and the gap', () => {
    const others = [sched(1, '2026-12-10T12:00:00Z')];
    expect(placementError({ ...base, at: at('2026-12-10T12:00:00Z'), others })).toContain('déjà pris');
    expect(placementError({ ...base, at: at('2026-12-10T13:00:00Z'), others })).toContain('3 h');
    expect(placementError({ ...base, at: at('2026-12-10T19:00:00Z'), others })).toBeNull();
    const two = [sched(1, '2026-12-10T08:00:00Z'), sched(2, '2026-12-10T12:00:00Z', 'feed', 'published')];
    expect(placementError({ ...base, at: at('2026-12-10T19:00:00Z'), others: two })).toContain('Plafond du jour');
  });
  it('the post itself, other lanes, and proposals do not count', () => {
    expect(placementError({ ...base, at: at('2026-12-10T12:00:00Z'), others: [sched(9, '2026-12-10T12:00:00Z')] })).toBeNull();
    expect(placementError({ ...base, at: at('2026-12-10T12:00:00Z'), others: [sched(1, '2026-12-10T12:00:00Z', 'story')] })).toBeNull();
    expect(placementError({ ...base, at: at('2026-12-10T12:00:00Z'), others: [sched(1, '2026-12-10T12:00:00Z', 'feed', 'to_approve')] })).toBeNull();
  });
  it('UTC midnight: the cap of one day does not leak into the next', () => {
    const others = [sched(1, '2026-12-10T22:00:00Z'), sched(2, '2026-12-10T18:00:00Z')];
    expect(placementError({ ...base, caps: { ...CAPS, min_gap_hours: 1 }, at: at('2026-12-11T00:30:00Z'), others })).toBeNull();
  });
});

describe('nextFreeSlot', () => {
  it('prefers a slot of the right type, skips taken, disabled and past ones', () => {
    const r = nextFreeSlot({ post: { id: 9, type: 'quiz', lane: 'feed' }, slots: SLOTS, others: [], caps: CAPS, now: NOW });
    expect(r?.slotId).toBe(2);
    expect(r?.at.toISOString()).toBe('2026-12-15T12:00:00.000Z');
    const taken = nextFreeSlot({ post: { id: 9, type: 'quiz', lane: 'feed' }, slots: SLOTS, others: [{ id: 1, lane: 'feed', status: 'scheduled', scheduled_at: '2026-12-15T12:00:00.000Z' }], caps: CAPS, now: NOW });
    expect(taken?.at.toISOString()).toBe('2026-12-22T12:00:00.000Z');
  });
  it('nothing when no slot of the lane exists', () => {
    expect(nextFreeSlot({ post: { id: 9, type: 'debate', lane: 'story' }, slots: [slot(1, 1, '12:00', 'feed')], others: [], caps: CAPS, now: NOW })).toBeNull();
  });
});

describe('token status', () => {
  it('J+N, orange from 45, red from 52 and when the check failed', () => {
    const at = (d: string) => tokenStatus(d, true, new Date('2026-12-09T08:00:00Z'));
    expect(at('2026-12-01')).toMatchObject({ days: 8, level: 'ok', text: 'Jeton : J+8 sur 60' });
    expect(at('2026-10-25')).toMatchObject({ days: 45, level: 'warn' });
    expect(at('2026-10-18')).toMatchObject({ days: 52, level: 'alert' });
    expect(tokenStatus('2026-12-08', false, NOW).level).toBe('alert');
    expect(tokenStatus(null, null, NOW).level).toBe('unknown');
    expect(tokenStatus('zz', null, NOW).level).toBe('unknown');
  });
});

describe('titles', () => {
  it('never throws on an empty payload', () => {
    const p = (post_type: InstaPostRow['post_type'], payload: unknown): Pick<InstaPostRow, 'post_type' | 'payload'> => ({ post_type, payload: payload as never });
    expect(postTitle(p('article', {}))).toBe('(article sans titre)');
    expect(postTitle(p('kpopdle', { gameNo: 3 }))).toBe('Kpopdle #3');
    expect(postTitle(p('birthday', { idolName: 'Seora' }))).toBe('Anniversaire : Seora');
  });
});
