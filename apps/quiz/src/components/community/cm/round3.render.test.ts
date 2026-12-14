// COMMUNITY-1, lane C (CMC): the fidelity round after review 520261d. Event editor and cards (S33), the staff menu of a post (S09), the entry points (S35), the gone page label (S09).
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { copyFor } from './copy';
import { askArticle } from './entry/hub-blocks';
import { CommentsChatLine } from './entry/quiz-talk-entry';
import { EventCard, cancelInfo, cancelledLine, eventMeta, eventRoomHref, orderEvents } from './events/event-card';
import { EventEditor, limitMessage } from './events/event-editor';
import { overviewEvent } from './space/space-overview';
import { GoneProvider, PostGone } from './pages/post-gone';
import { POST_STAFF_ORDER } from './post/post-menu';

import type { ReactElement } from 'react';
import type { CmEventOut } from '@/lib/community/contract.types';
import type { CommunityEntry } from '@/lib/community/server/entry';

const html = (el: ReactElement): string => renderToStaticMarkup(el);
const NOW = Date.parse('2026-11-27T12:00:00Z');
const ev = (o: Partial<CmEventOut> = {}): CmEventOut => ({
  id: 1, space_id: 1, channel_id: null, kind: 'quiz_night', title: 'Quiz night in the K-pop Lounge', body: null, starts_at: new Date(NOW + 86_400_000).toISOString(), ends_at: new Date(NOW + 2 * 86_400_000).toISOString(),
  live_room_code: 'KQ7F2', status: 'scheduled', created_by: 'u1', created_at: new Date(NOW).toISOString(), reminder_count: 12, reminded: false, live: false, ...o,
});

describe('EventEditor (S33)', () => {
  const form = html(h(EventEditor, { spaceId: 1, generalChannelId: 5, aal: 2 }));
  it('the kinds are a radio group with aria-checked and no aria-pressed (axe critical)', () => {
    expect((form.match(/role="radio"/g) ?? []).length).toBe(4);
    expect(form).toContain('role="radiogroup"');
    expect(form).toContain('aria-checked="true"');
    expect(form).not.toContain('aria-pressed');
  });
  it('Save event with Cancel beside it, the spoiler option only for a room kind', () => {
    expect(form).toContain('>Save event<');
    expect(form).toContain('>Cancel<');
    expect(form).not.toContain('Spoiler room');
  });
  it('at aal1 the form is not drawn: two-step sign-in is needed', () => {
    const out = html(h(EventEditor, { spaceId: 1, generalChannelId: 5, aal: 1 }));
    expect(out).toContain('Two-step sign-in is needed');
    expect(out).not.toContain('Save event');
    expect(out).not.toContain('<form');
  });
  it('the limit error names the open room from data', () => {
    const iso = '2026-12-07T12:00:00Z';
    const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(new Date(iso));
    const m = limitMessage({ slug: 'comeback-week', endsAt: iso });
    expect(m.title).toBe('A space can have 1 open event room.');
    expect(m.detail).toBe(`#comeback-week is open until ${day}. Pick #general, or end that room first. Event rooms last 7 days at most.`);
    expect(limitMessage(null).detail).toBe('Pick #general, or end that room first. Event rooms last 7 days at most.');
  });
});

describe('Event cards (S33, S04, S02, S01)', () => {
  const quiz = ev();
  it('the meta line follows each board and never repeats the space label of the title', () => {
    expect(eventMeta(quiz, { context: 'editor', hostHandle: 'dawoon' })).toEqual(['with @dawoon', 'Quiz night', 'Live room']);
    const office = ev({ kind: 'office_hours', live_room_code: null, title: 'Office hours with @lucie_stay' });
    expect(eventMeta(office, { context: 'space' })).toEqual(['#general', 'Office hours']);
    expect(eventMeta(office, { context: 'home', spaceName: 'STAY space', hostHandle: 'lucie_stay' })).toEqual(['STAY space', '#general']);
    expect(eventMeta(quiz, { context: 'home', spaceName: 'K-pop Lounge', hostHandle: 'dawoon', countText: '12 reminders' })).toEqual(['with @dawoon', 'Live room', '12 reminders']);
    expect(eventMeta(quiz, { context: 'hub', hostHandle: 'dawoon', siteOn: 'on kpopquiz.org' })).toEqual(['with @dawoon', 'on kpopquiz.org']);
  });
  it('an ended event has Read the room, a cancelled one says by whom and why', () => {
    const ended = html(h(EventCard, { event: ev({ starts_at: new Date(NOW - 3 * 3600_000).toISOString(), ends_at: new Date(NOW - 3600_000).toISOString() }), nowMs: NOW, hostHandle: 'dawoon', roomHref: '/community/stray-kids/chat/general' }));
    expect(ended).toContain('Ended');
    expect(ended).toContain('Read the room');
    expect(ended).toContain('href="/community/stray-kids/chat/general"');
    const off = html(h(EventCard, { event: ev({ status: 'cancelled', body: 'Ten questions, live.' }), nowMs: NOW, hostHandle: 'dawoon', cancelledByHandle: 'lucie_stay', cancelNote: 'See you next Friday.' }));
    expect(off).toContain('Cancelled by @lucie_stay. See you next Friday.');
    // the description is never the note, and an unknown canceller is never invented
    const bare = html(h(EventCard, { event: ev({ status: 'cancelled', body: 'Ten questions, live.' }), nowMs: NOW, hostHandle: 'dawoon' }));
    expect(bare).not.toContain('Ten questions');
    expect(bare).not.toContain('@dawoon.');
    expect(bare).toContain('>Cancelled.<');
    expect(cancelledLine('lucie_stay', null)).toBe('Cancelled by @lucie_stay.');
    expect(cancelInfo({ ...ev(), cancelled_by: 'x', cancel_note: 'n' } as CmEventOut)).toEqual({ by: 'x', note: 'n' });
    expect(cancelInfo(ev())).toEqual({ by: null, note: null });
  });
  it('the overview keeps an event that ended in the last 24 hours and a cancelled one not yet past its end', () => {
    const up = ev({ id: 1 });
    const ended = ev({ id: 2, starts_at: new Date(NOW - 3 * 3600_000).toISOString(), ends_at: new Date(NOW - 3600_000).toISOString() });
    const old = ev({ id: 3, starts_at: new Date(NOW - 50 * 3600_000).toISOString(), ends_at: new Date(NOW - 48 * 3600_000).toISOString() });
    const off = ev({ id: 4, status: 'cancelled' });
    expect(overviewEvent([ended, up], NOW)?.id).toBe(1);
    expect(overviewEvent([ended, old], NOW)?.id).toBe(2);
    expect(overviewEvent([old], NOW)).toBeUndefined();
    expect(overviewEvent([off, old], NOW)?.id).toBe(4);
  });
  it('R-C-22 and R-C-23 end to end: the card reads cancelled_by (a handle), cancel_note and spoiler_room from the row', () => {
    const row = ev({ status: 'cancelled', cancelled_by: 'mingi', cancel_note: 'See you next Friday.', spoiler_room: true });
    expect(cancelInfo(row)).toEqual({ by: 'mingi', note: 'See you next Friday.' });
    const out = html(h(EventCard, { event: row, nowMs: NOW, cancelledByHandle: cancelInfo(row).by, cancelNote: cancelInfo(row).note }));
    expect(out).toContain('Cancelled by @mingi. See you next Friday.');
    expect(out).toContain('data-spoiler-room="true"');
    expect(html(h(EventCard, { event: ev({ spoiler_room: false }), nowMs: NOW }))).not.toContain('data-spoiler-room');
  });
  it('a list page orders live and upcoming first, then what ended in the last 24 hours; a done event is an ended one, an old one is dropped', () => {
    const H = 3600_000;
    const at = (id: number, startH: number, endH: number, status: CmEventOut['status'] = 'scheduled'): CmEventOut => ev({ id, status, starts_at: new Date(NOW + startH * H).toISOString(), ends_at: new Date(NOW + endH * H).toISOString() });
    const list = [at(1, -3, -2), at(2, 5, 6), at(3, -1, 1), at(4, -30, -26, 'done'), at(5, -4, -3, 'done'), at(6, 2, 3, 'cancelled'), at(7, -2, -1, 'cancelled')];
    expect(orderEvents(list, NOW).map((e) => e.id)).toEqual([3, 6, 2, 1, 5]);
  });
  it('the overview treats a done event like an ended one for 24 hours', () => {
    const done = ev({ id: 9, status: 'done', starts_at: new Date(NOW - 3 * 3600_000).toISOString(), ends_at: new Date(NOW - 3600_000).toISOString() });
    expect(overviewEvent([done], NOW)?.id).toBe(9);
  });
  it('the room of an event: its channel, else #general for the kinds that happen there, else none', () => {
    expect(eventRoomHref(ev({ kind: 'comeback', channel_id: 9 }), 'stray-kids', [{ id: 9, slug: 'comeback-week' }])).toBe('/community/stray-kids/chat/comeback-week');
    expect(eventRoomHref(ev({ kind: 'office_hours', channel_id: null }), 'stray-kids')).toBe('/community/stray-kids/chat/general');
    expect(eventRoomHref(ev({ kind: 'episode', channel_id: null }), 'stray-kids')).toBeNull();
  });
});

describe('the space label, not the group name (S35, S17, S09)', () => {
  const entry = (lounge: boolean): CommunityEntry => ({ space: { id: 1, slug: lounge ? 'lounge' : 'stray-kids', name: lounge ? 'K-pop Lounge' : 'Stray Kids', label: lounge ? 'K-pop Lounge' : 'STAY space', word: lounge ? null : 'STAY', lounge, members: '1,240 members' }, chat: true, request: null });
  it('the comments line says Join the STAY space, or the K-pop Lounge', () => {
    expect(html(h(CommentsChatLine, { entry: entry(false) }))).toContain('>Join the STAY space</a>');
    expect(html(h(CommentsChatLine, { entry: entry(true) }))).toContain('>Join the K-pop Lounge</a>');
  });
  it('the request card reads Ask for a BLACKPINK space, an ATEEZ space', () => {
    expect(askArticle('BLACKPINK')).toBe('a');
    expect(askArticle('ATEEZ')).toBe('an');
    expect(askArticle('One Piece')).toBe('a');
  });
  it('the Lounge line of onboarding uses the site fan noun', () => {
    expect(copyFor('kpop').fanNoun).toBe('K-pop fan');
    expect(copyFor('anime').fanNoun).toBe('anime fan');
  });
  it('the gone page renders inside the label provider', () => {
    // usePathname is empty outside the router, so the plain 404 shows here: the label shows on a post address only (e2e fidelity.spec).
    expect(html(h(GoneProvider, { label: 'STAY space', children: h(PostGone) }))).toContain('Page not found');
  });
});

describe('the staff menu of a post (S09 crop 9)', () => {
  it('six items, in the board order: no Warn, Mute or Ban, no Mod tools', () => {
    expect([...POST_STAFF_ORDER]).toEqual(['hide', 'lock', 'pin', 'feature', 'move', 'spoiler']);
  });
});
