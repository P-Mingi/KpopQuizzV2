// CM-3a: render checks of the V2 chat room parts (bubbles, grouping, replies, reactions, day separator, divider, typing, sticker slot).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { Composer } from './composer';
import { MessageList } from './message-list';
import { MessageRow } from './message-row';
import { ReactionBar } from './reaction-bar';
import { UnreadDivider } from './small';
import { TypingIndicator } from './typing-indicator';

import type { Row } from '@/lib/community/chat-store';
import type { CmMessageView } from '@/lib/community/contract.types';
import type { RowCtx } from './message-row';

const noop = (): void => {};
const ctx: RowCtx = { me: 'u-me', meHandle: 'me', autoplay: true, canReact: true, muted: new Set(), noticeHref: (id) => `/community/notices/${id}`, onReply: noop, onReact: noop, onReactors: noop, onMenu: noop, onJump: noop, onUnmute: noop };
const author = { id: 'u-1', handle: 'sol_moa', name: 'Sol', avatar: null, flair: null };
const msg = (over: Partial<CmMessageView> = {}): CmMessageView => ({ id: 5, channel_id: 1, seq: 5, kind: 'text', author, body: 'hello', entities: null, embed: null, gif: null, reply: null, status: 'visible', reaction_counts: {}, edited_at: null, at: new Date(2026, 11, 23, 18, 4).toISOString(), mine_reactions: [], notice_id: null, rule: null, pinned: false, ...over });
const html = (el: React.ReactElement): string => renderToStaticMarkup(el);

describe('MessageRow bubble', () => {
  it('a first message has an avatar, the name and the time, in a bubble', () => {
    const out = html(h(MessageRow, { m: msg(), ctx, mentioned: false }));
    expect(out).toContain('class="cmc-bub"');
    expect(out).toContain('cmc-avc');
    expect(out).toContain('aria-label="sol_moa profile"');
    expect(out).toContain('>@sol_moa<');
    expect(out).not.toContain('is-grouped');
    expect(out).not.toContain('is-mine');
  });
  it('a grouped message has no avatar and keeps the name for screen readers only', () => {
    const out = html(h(MessageRow, { m: msg(), ctx, mentioned: false, grouped: true }));
    expect(out).toContain('is-grouped');
    expect(out).not.toContain('profile"');
    expect(out).toContain('cmc-head cmc-sr');
    expect(out).toContain('@sol_moa');
  });
  it('my message sits on the right with no avatar and no visible name', () => {
    const out = html(h(MessageRow, { m: msg({ author: { ...author, id: 'u-me', handle: 'me' } }), ctx, mentioned: false }));
    expect(out).toContain('is-mine');
    expect(out).not.toContain('cmc-avc');
    expect(out).toContain('cmc-who cmc-sr');
  });
  it('a reply is quoted inside the bubble, before the text', () => {
    const out = html(h(MessageRow, { m: msg({ reply: { id: 3, handle: 'kai', snippet: 'first words', gif: false } }), ctx, mentioned: false }));
    const bub = out.slice(out.indexOf('class="cmc-bub"'));
    expect(bub.indexOf('cmc-rq')).toBeGreaterThan(-1);
    expect(bub.indexOf('cmc-rq')).toBeLessThan(bub.indexOf('hello'));
    expect(out).toContain('first words');
  });
  it('one Message actions button, reachable by keyboard, no second toolbar', () => {
    const out = html(h(MessageRow, { m: msg(), ctx, mentioned: false }));
    expect(out).toContain('class="cmc-more"');
    expect(out).toContain('aria-label="More actions"');
    expect(out).not.toContain('role="toolbar"');
  });
  it('reactions render after the bubble, as pressable chips with counts', () => {
    const out = html(h(MessageRow, { m: msg({ reaction_counts: { fire: 2 }, mine_reactions: ['fire'] }), ctx, mentioned: false }));
    expect(out.indexOf('cmc-bub')).toBeLessThan(out.indexOf('cmc-rx"'));
    expect(out).toContain('aria-label="Fire, 2, you reacted"');
    expect(out).toContain('aria-pressed="true"');
  });
  it('a message without any bubble content (a card or a GIF alone) draws no empty bubble', () => {
    const out = html(h(MessageRow, { m: msg({ body: null, gif: { p: 'fixture', id: 'a', w: 4, h: 4 } }), ctx, mentioned: false }));
    expect(out).not.toContain('class="cmc-bub"');
  });
  it('shows nothing for a reaction count of zero', () => {
    expect(html(h(ReactionBar, { m: { reaction_counts: { fire: 0 }, mine_reactions: [] }, onToggle: noop, onReactors: noop }))).toBe('');
  });
});

describe('MessageList', () => {
  const rows: Row[] = [
    { kind: 'message', key: 'a', m: msg({ id: 1, seq: 1 }) },
    { kind: 'message', key: 'b', m: msg({ id: 2, seq: 2, at: new Date(2026, 11, 23, 18, 5).toISOString() }) },
    { kind: 'message', key: 'c', m: msg({ id: 3, seq: 3, at: new Date(2026, 11, 23, 18, 6).toISOString(), author: { ...author, id: 'u-2', handle: 'kai' } }) },
  ];
  const base = { rows, ctx, me: { name: 'Me', avatar: null, handle: 'me' }, unreadFromSeq: null, hasMoreBefore: false, onLoadOlder: noop, onAtBottom: noop, onRetry: noop, onDiscard: noop, label: 'Messages' };
  it('groups the second message of a run, with one day separator and no divider without unread', () => {
    const out = html(h(MessageList, base));
    expect(out.match(/is-grouped/g)?.length).toBe(1);
    expect(out.match(/role="separator"/g)?.length).toBe(1);
    expect(out).not.toContain('New messages');
  });
  it('puts the New messages divider above the first unread message only', () => {
    const out = html(h(MessageList, { ...base, unreadFromSeq: 3 }));
    expect(out.match(/New messages/g)?.length).toBe(2); // aria-label and text of one divider
    expect(out.indexOf('New messages')).toBeGreaterThan(out.indexOf('id="m2"'));
    expect(out.indexOf('New messages')).toBeLessThan(out.indexOf('id="m3"'));
  });
  it('renders the typing line only when it has names', () => {
    expect(html(h(MessageList, base))).not.toContain('is typing');
    expect(html(h(MessageList, { ...base, typing: ['Kai'] }))).toContain('Kai is typing');
  });
  it('an empty list renders no message and no separator', () => {
    const out = html(h(MessageList, { ...base, rows: [] }));
    expect(out).not.toContain('cmc-bub');
    expect(out).not.toContain('separator');
  });
});

describe('small parts', () => {
  it('the divider is a labelled separator', () => {
    const out = html(h(UnreadDivider));
    expect(out).toContain('role="separator"');
    expect(out).toContain('aria-label="New messages"');
  });
  it('the typing indicator is silent for nobody and polite for somebody', () => {
    expect(html(h(TypingIndicator, { names: [] }))).toBe('');
    const out = html(h(TypingIndicator, { names: ['Sol', 'Kai'] }));
    expect(out).toContain('aria-live="polite"');
    expect(out).toContain('Sol and Kai are typing');
    expect(out).toContain('aria-hidden="true"');
  });
});

describe('composer sticker slot', () => {
  const store = { send: async () => ({ ok: false, offline: true, nonce: 'n' }), retry: async () => {} } as never;
  const props = { store, roomName: 'general', spaceId: 1, spaceName: 'STAY', roomKind: 'chat' as const, channel: null, tier: 'member' as const, empty: false, waiting: [], replyTo: null, onCancelReply: noop, editing: null, onCancelEdit: noop, onEdited: noop, gifs: null, onJump: noop, focusKey: 0 };
  it('mounts what it is given, before Send, and nothing when absent', () => {
    const withSlot = html(h(Composer, { ...props, stickerSlot: h('button', { type: 'button', id: 'stk' }, 'S') }));
    expect(withSlot).toContain('data-slot="sticker-picker"');
    expect(withSlot.indexOf('id="stk"')).toBeLessThan(withSlot.indexOf('cmc-send'));
    expect(html(h(Composer, props))).not.toContain('sticker-picker');
  });
});

describe('V2 css', () => {
  const css = readFileSync(join(__dirname, '../../../../styles/community/chat.css'), 'utf8');
  it('uses the prototype radii and respects reduced motion', () => {
    expect(css).toContain('border-radius: 6px 18px 18px 18px');
    expect(css).toContain('border-radius: 18px 6px 18px 18px');
    expect(css).toMatch(/prefers-reduced-motion: reduce[\s\S]*cmc-typ i b \{ animation: none/);
  });
});
