// CM-4: the model of the Spaces screen. A number that is not given is not drawn; a message that cannot be read is skipped.
import { describe, expect, it } from 'vitest';

import { activityOf, circleOf, fansOnline, shownActive, unreadLabel, dayOneOf, emptyRoomLine, hotPosts, lastLineOfMessages, lastLineOfPost, lookOf, orderSpaces, stampDate, stampTime } from './spaces-hub';

import type { CmHistoryItem, CmPostCard } from './contract.types';

const NOW = Date.parse('2026-12-23T12:00:00Z');
const ago = (m: number): string => new Date(NOW - m * 60_000).toISOString();
const msg = (seq: number, over: Record<string, unknown> = {}): CmHistoryItem => ({ id: seq, channel_id: 1, seq, kind: 'text', author: { id: 'u', handle: 'mint_stay', name: 'mint_stay', avatar: null, flair: null }, body: 'hello there', entities: null, embed: null, gif: null, reply: null, status: 'visible', reaction_counts: {}, edited_at: null, at: ago(1), mine_reactions: [], notice_id: null, rule: null, pinned: false, ...over }) as never;
const post = (id: number, over: Partial<CmPostCard> = {}): CmPostCard => ({ id, space_id: 1, slug: `p${id}`, title: `Post ${id}`, flair: 'Meta', author: { id: 'u', handle: 'a', name: 'a', avatar: null, flair: null }, author_kind: 'fan', excerpt: '', cover: null, status: 'visible', held_for_viewer: false, locked: false, pinned: false, featured: false, heart_count: 0, comment_count: 0, spoiler_arc_ord: null, created_at: ago(60), last_activity_at: ago(60), hearted: false, ...over });

describe('spaces order and look', () => {
  it('puts the Lounge, Today, News and Announcements first, then by id', () => {
    const o = orderSpaces([{ id: 7, slug: 'dance-covers' }, { id: 5, slug: 'bts' }, { id: 4, slug: 'today' }, { id: 2, slug: 'news' }, { id: 1, slug: 'lounge' }, { id: 3, slug: 'announcements' }]);
    expect(o.map((s) => s.slug)).toEqual(['lounge', 'today', 'news', 'announcements', 'bts', 'dance-covers']);
  });
  it('gives a glyph to the seeded rooms and initials to a fandom space', () => {
    expect(lookOf({ slug: 'today', kind: 'lounge', name: "Today's board" })).toMatchObject({ icon: 'board', tone: 'y' });
    expect(lookOf({ slug: 'bts', kind: 'fandom', name: 'BTS' })).toEqual({ icon: null, initials: 'BTS', tone: 'k' });
  });
});

describe('stampTime', () => {
  it('reads Now, minutes, hours, weekday, date', () => {
    expect(stampTime(ago(0.2), NOW)).toBe('Now');
    expect(stampTime(ago(12), NOW)).toBe('12m');
    expect(stampTime(ago(180), NOW)).toBe('3h');
    expect(stampTime(ago(60 * 24 * 3), NOW)).toBe('Sun');
    expect(stampTime(ago(60 * 24 * 20), NOW)).toBe('3 Dec');
  });
  it('is null without a date and never a zero', () => {
    expect(stampTime(null, NOW)).toBeNull();
    expect(stampTime('not a date', NOW)).toBeNull();
    expect(stampDate(NOW)).toBe('Wed 23 Dec');
  });
});

describe('last line of a room', () => {
  it('takes the newest visible message', () => {
    expect(lastLineOfMessages([msg(1, { body: 'old' }), msg(3, { body: 'newest' }), msg(2)])).toEqual({ who: 'mint_stay', text: 'newest', mode: 'said' });
  });
  it('skips hidden, held, deleted, system and join lines', () => {
    const items = [msg(1, { body: 'kept' }), msg(2, { status: 'hidden' }), msg(3, { status: 'held' }), msg(4, { status: 'deleted' }), msg(5, { kind: 'system', author: null }), { kind: 'join_line', id: 'j', day: 'd', at: ago(1), after_seq: 5, handles: [], more: 0, count: 0 } as CmHistoryItem];
    expect(lastLineOfMessages(items)?.text).toBe('kept');
    expect(lastLineOfMessages([msg(2, { status: 'hidden' })])).toBeNull();
    expect(lastLineOfMessages([])).toBeNull();
  });
  it('says what a sticker, a card or a GIF is, never its content', () => {
    expect(lastLineOfMessages([msg(1, { kind: 'sticker', body: null })])).toEqual({ who: 'mint_stay', text: 'sent a sticker', mode: 'did' });
    expect(lastLineOfMessages([msg(1, { kind: 'result_card', body: null })])?.text).toBe('shared a result');
    expect(lastLineOfMessages([msg(1, { gif: { p: 'x' }, body: null })])?.text).toBe('sent a GIF');
  });
  it('turns a mention and a spoiler into plain text and keeps one line', () => {
    const l = lastLineOfMessages([msg(1, { body: 'hi @bob\n||secret|| more', entities: { mentions: [{ user_id: 'b', handle: 'bob', start: 3, end: 7 }], spoilers: [{ start: 8, end: 18 }], links: [] } })]);
    expect(l?.text).not.toContain('\n');
    expect(l?.text).toContain('@bob');
  });
  it('reads a post of the site as Team and a held post as nothing', () => {
    expect(lastLineOfPost(post(1, { author_kind: 'system', author: null }))).toEqual({ who: null, text: 'Post 1', mode: 'team' });
    expect(lastLineOfPost(post(1, { held_for_viewer: true }))).toBeNull();
    expect(lastLineOfPost(post(1, { status: 'hidden' }))).toBeNull();
  });
});

describe('hot posts', () => {
  const space = { slug: 'lounge', name: 'K-pop Lounge' };
  it('keeps posts of the week with a reply or a heart, best first', () => {
    const rows = hotPosts([{ space, posts: [post(1), post(2, { comment_count: 2, heart_count: 1 }), post(3, { heart_count: 9 }), post(4, { heart_count: 9, created_at: ago(60 * 24 * 9) }), post(5, { comment_count: 5, status: 'hidden' })] }], NOW);
    expect(rows.map((r) => r.id)).toEqual([3, 2]);
  });
  it('is empty when nothing has a reaction: no invented ranking', () => {
    expect(hotPosts([{ space, posts: [post(1), post(2)] }], NOW)).toEqual([]);
  });
  it('caps the list', () => {
    expect(hotPosts([{ space, posts: [1, 2, 3, 4, 5].map((i) => post(i, { heart_count: i })) }], NOW)).toHaveLength(3);
  });
});

describe('day one boundary', () => {
  const lounge = (opened_at: string | null) => ({ slug: 'lounge', kind: 'lounge' as const, status: 'open' as const, opened_at });
  it('is on up to the last second of the 48 hours and off at 48 hours exactly', () => {
    const at = (ms: number) => new Date(NOW - ms).toISOString();
    expect(dayOneOf([lounge(at(47 * 3600_000 + 59 * 60_000 + 59_000))], NOW).on).toBe(true);
    expect(dayOneOf([lounge(at(48 * 3600_000))], NOW).on).toBe(false);
    expect(dayOneOf([lounge(at(48 * 3600_000 + 1000))], NOW).on).toBe(false);
    expect(dayOneOf([lounge(at(-1000))], NOW).on).toBe(false);
  });
});

describe('pulse helpers', () => {
  it('labels unread: number, 99+, nothing for zero or junk', () => {
    expect(unreadLabel(1)).toBe('1'); expect(unreadLabel(99)).toBe('99'); expect(unreadLabel(100)).toBe('99+'); expect(unreadLabel(5000)).toBe('99+');
    for (const v of [0, -3, NaN, null, undefined]) expect(unreadLabel(v as number | null)).toBeNull();
  });
  it('shows an active count from 3', () => {
    expect([null, 0, 1, 2].map((n) => shownActive(n))).toEqual([null, null, null, null]);
    expect(shownActive(3)).toBe(3); expect(shownActive(40)).toBe(40);
  });
  it('takes fans online from pulse.online (distinct people across spaces), never from one space or a sum', () => {
    const p = { online: 11, circle: [], spaces: [{ space_id: 1, unread: 0, mention: false, active: 9 }, { space_id: 2, unread: 0, mention: false, active: 4 }, { space_id: 3, unread: 0, mention: false, active: 2 }] };
    expect(fansOnline(p)).toBe(11);
    expect(fansOnline({ ...p, online: 3 })).toBe(3);
    expect(fansOnline({ ...p, online: 2 })).toBeNull();
    expect(fansOnline({ ...p, online: null })).toBeNull();
    expect(fansOnline({ online: null, circle: [], spaces: [{ space_id: 3, unread: 0, mention: false, active: 2 }] })).toBeNull();
    expect(fansOnline(null)).toBeNull();
  });
  it('finds the row of a space and nothing for a missing one', () => {
    const p = { online: null, circle: [], spaces: [{ space_id: 1, unread: 0, mention: true, active: 5 }] };
    expect(activityOf(p, 1)).toEqual({ unreadCount: null, mention: true, online: 5 });
    expect(activityOf(p, 2)).toBeNull(); expect(activityOf(null, 1)).toBeNull();
  });
  it('drops a circle entry with no id or no name', () => {
    const c = [{ user_id: '', name: 'x', avatar_url: null, team: false }, { user_id: 'a', name: ' ', avatar_url: null, team: false }, { user_id: 'b', name: 'Bo', avatar_url: null, team: false }];
    expect(circleOf({ online: null, spaces: [], circle: c }).map((x) => x.user_id)).toEqual(['b']);
  });
});

describe('day one', () => {
  const lounge = (opened_at: string | null, status = 'open') => ({ slug: 'lounge', kind: 'lounge' as const, status: status as 'open', opened_at });
  it('is on for 48 hours after the Lounge opened, from the database date', () => {
    expect(dayOneOf([lounge(ago(60 * 5))], NOW).on).toBe(true);
    expect(dayOneOf([lounge(ago(60 * 49))], NOW).on).toBe(false);
    expect(dayOneOf([lounge(null)], NOW).on).toBe(false);
    expect(dayOneOf([lounge(ago(5), 'planned')], NOW).on).toBe(false);
    expect(dayOneOf([], NOW).on).toBe(false);
  });
  it('words a room nobody wrote in yet', () => {
    expect(emptyRoomLine({ slug: 'bts', kind: 'fandom', chat_channel_id: 5 })).toBe('No messages yet. Say hi first');
    expect(emptyRoomLine({ slug: 'news', kind: 'lounge', chat_channel_id: null })).toBe('Nothing posted yet');
  });
});
