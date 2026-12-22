// Item 2 of the COMMUNITY-1 round: the report sheet's context line carries the display name, the handle and the real room (never a fixed "#general").
// There is no DOM in this suite: a small stand-in for `document` answers the four lookups the helpers make.

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { reportArgs } from '../chat/chat-room';
import { INITIAL_REPORT } from '../safety/report-model';
import { ReportPanel } from '../safety/report-sheet';
import { reportContext, roomNameOf } from './chat-mod-sheets';

import type { ReportContext } from '../safety/report-sheet';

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

describe('R-D-30: the heading of the S20 report sheet opened from the chat', () => {
  const noop = (): void => {};
  const heading = (context: ReportContext | undefined): string => {
    const m = renderToStaticMarkup(createElement(ReportPanel, { state: INITIAL_REPORT, target: 'message', context, idPrefix: 'rp', onReason: noop, onDetails: noop, onSend: noop, onClose: noop }));
    return m.slice(0, m.indexOf('data-redacted'));
  };
  const yuna = { id: 'u-9', handle: 'yuna_dive', name: 'Yuna', avatar: null, flair: null };
  // what useChatModHooks does with the arguments of onReport: the room from the space's room list, the name the chat passed
  const open = (a: ReturnType<typeof reportArgs>, rooms: { id: number; slug: string; name: string }[]): ReportContext | undefined => reportContext(a.messageId, roomNameOf(a.channelId, rooms), a.authorName);

  it('chat-room passes the author display name, and the sheet heading shows it in bold before the handle and the real room', () => {
    stubDocument(null);
    const a = reportArgs({ id: 88412, author: yuna }, 5);
    expect(a).toEqual({ messageId: 88412, channelId: 5, authorName: 'Yuna' });
    const h = heading(open(a, [{ id: 5, slug: 'bias-talk', name: 'Bias talk' }]));
    expect(h).toContain('<b class="font-semibold">Yuna</b>');
    expect(h).toMatch(/<b class="font-semibold">Yuna<\/b> <span[^>]*>@yuna_dive in #Bias talk · /);
    expect(h).not.toContain('#general');
  });
  it('when chat-room has no display name to pass (null), no bold name is invented: the heading is the handle and the room', () => {
    stubDocument(null);
    const a = reportArgs({ id: 88412, author: null }, 5);
    expect(a.authorName).toBeNull();
    const h = heading(open(a, [{ id: 5, slug: 'bias-talk', name: 'Bias talk' }]));
    expect(h).not.toContain('<b');
    expect(h).toContain('@yuna_dive in #Bias talk');
  });
});
