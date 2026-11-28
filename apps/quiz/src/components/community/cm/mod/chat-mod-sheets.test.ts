// Item 2 of the COMMUNITY-1 round: the report sheet's context line carries the display name, the handle and the real room (never a fixed "#general").
// There is no DOM in this suite: a small stand-in for `document` answers the four lookups the helpers make.

import { afterEach, describe, expect, it, vi } from 'vitest';

import { reportContext, roomNameOf } from './chat-mod-sheets';

const el = (text: string | null, attr?: string): { textContent: string | null; getAttribute: () => string | null } => ({ textContent: text, getAttribute: () => attr ?? null });

function stubDocument(roomHeader: string | null): void {
  const row = { querySelector: (q: string) => (q === '.cmc-who' ? el('@yuna_dive') : q === 'time' ? el(null, '2026-11-23T18:40:00.000Z') : null) };
  vi.stubGlobal('document', {
    getElementById: (id: string) => (id === 'm88412' ? row : null),
    querySelector: (q: string) => (roomHeader && q.includes('data-room="5"') ? el(`#${roomHeader}`) : null),
  });
}

afterEach(() => vi.unstubAllGlobals());

describe('chat report context', () => {
  it('names the author, the handle and the room that was asked about', () => {
    stubDocument(null);
    const c = reportContext(88412, { name: 'bias-talk' }, 'Yuna');
    expect(c?.name).toBe('Yuna');
    expect(c?.handle).toBe('yuna_dive');
    expect(c?.where).toMatch(/^in #bias-talk · /);
    expect(c?.where).not.toContain('#general');
  });
  it('leaves the name and the room out when they are unknown, never a made-up one', () => {
    stubDocument(null);
    const c = reportContext(88412, null);
    expect(c?.name).toBeUndefined();
    expect(c?.where ?? '').not.toContain('#');
  });
  it('reads the room name from the list first, then from the room header on screen', () => {
    stubDocument('bias-talk');
    expect(roomNameOf(5, [{ id: 5, slug: 'general', name: 'Renamed room' }])).toEqual({ slug: 'general', name: 'Renamed room' });
    expect(roomNameOf(6)).toBeNull();
  });
  it('the screen fallback never copies the name into the slug (act sheet preview must read like the notice)', () => {
    stubDocument('Quiz Talk');
    expect(roomNameOf(5, undefined, '/community/stray-kids/chat/quiz-talk')).toEqual({ slug: 'quiz-talk', name: 'Quiz Talk' });
    // no /chat/{slug} in the address: the slug stays unknown, not 'Quiz Talk'
    expect(roomNameOf(5, undefined, '/community/stray-kids/chat')).toEqual({ slug: null, name: 'Quiz Talk' });
  });
});
