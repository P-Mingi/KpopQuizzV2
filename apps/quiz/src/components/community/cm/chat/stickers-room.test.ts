// CM-3e: the stickers in the real room: the slot in the composer, the send path, the picture row without a bubble, no Edit, the reply label.

import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { ChatError } from '@/lib/community/chat-store';
import { RoomStickerSlot, sendSticker } from '../stickers/room-sticker-slot';
import { ChatRoom } from './chat-room';
import { MessageRow } from './message-row';
import { menuItems } from './message-menu';
import { ReplyQuote } from './reply-quote';

import type { CmMessageView } from '@/lib/community/contract.types';
import type { RowCtx } from './message-row';
import type { MenuHandlers, MenuViewer } from './message-menu';

const noop = (): void => {};
const html = (el: React.ReactElement): string => renderToStaticMarkup(el);
const ctx: RowCtx = { me: 'u-me', meHandle: 'me', autoplay: true, canReact: true, muted: new Set(), noticeHref: (id) => `/community/notices/${id}`, onReply: noop, onReact: noop, onReactors: noop, onMenu: noop, onJump: noop, onUnmute: noop };
const author = { id: 'u-1', handle: 'sol_moa', name: 'Sol', avatar: null, flair: null };
const msg = (over: Partial<CmMessageView> = {}): CmMessageView => ({ id: 5, channel_id: 1, seq: 5, kind: 'text', author, body: 'hello', entities: null, embed: null, gif: null, reply: null, status: 'visible', reaction_counts: {}, edited_at: null, at: new Date(2026, 11, 23, 18, 4).toISOString(), mine_reactions: [], notice_id: null, rule: null, pinned: false, ...over });
const sticker = (over: Partial<CmMessageView> = {}): CmMessageView => msg({ kind: 'sticker', body: null, embed: { kind: 'sticker', id: 'hi' }, ...over });

describe('the room mounts the sticker slot', () => {
  const room = { id: 1, slug: 'general', name: 'general', kind: 'chat' as const, href: '/community/stay/chat/general' };
  const space = { id: 1, name: 'STAY', displayName: 'STAY space', fandomName: 'STAY', slug: 'stay', kind: 'fandom' as const, siteId: 'kpop' as const, initials: 'ST', color: null, textColor: null, status: 'open' as const, overviewHref: '/community/stay', postsHref: '/community/stay/posts', rulesHref: '/community/stay/rules', rules: [], openedLabel: null };
  const viewer = { id: 'u-me', handle: 'me', name: 'Me', avatar: null, tier: 'member' as const, staffRole: null, signedIn: true, gifAutoplay: true, gifs: null, muted: [] };
  it('puts the Stickers button in the composer, before Send', () => {
    const out = html(h(ChatRoom, { room, rooms: [room], space, viewer, mods: [] }));
    expect(out).toContain('data-slot="sticker-picker"');
    expect(out).toContain('aria-label="Stickers"');
    expect(out.indexOf('aria-label="Stickers"')).toBeLessThan(out.indexOf('cmc-send'));
  });
  it('the button is 36 px on a desktop and 44 px on a phone', () => {
    const tr = { list: async () => [], sync: async () => ({ unlocked: [], progress: {} }), seen: async () => {} } as never;
    const store = { send: async () => ({ ok: true }) } as never;
    expect(html(h(RoomStickerSlot, { store, replyTo: null, phone: false, transport: tr }))).toContain('cms-btn-sm');
    expect(html(h(RoomStickerSlot, { store, replyTo: null, phone: true, transport: tr }))).toContain('cms-btn-lg');
  });
});

describe('sendSticker goes through the store send path', () => {
  it('sends the embed of the sticker with no text, and the reply target', async () => {
    const calls: unknown[] = [];
    const store = { send: async (i: unknown) => { calls.push(i); return { ok: true as const, message: {} as never, held: false, care: false }; } };
    expect(await sendSticker(store as never, 'hi', 42)).toEqual({ ok: true });
    expect(calls).toEqual([{ body: '', reply_to: 42, embed: { kind: 'sticker', id: 'hi' } }]);
  });
  it('a lost connection leaves the waiting row and counts as sent', async () => {
    expect(await sendSticker({ send: async () => ({ ok: false as const, offline: true as const, nonce: 'n' }) } as never, 'hi', null)).toEqual({ ok: true });
  });
  it('maps refusals to plain text: locked, rate limit and a lock of the room', async () => {
    const fail = (e: ChatError) => ({ send: async () => ({ ok: false as const, offline: false as const, error: e }) }) as never;
    expect(await sendSticker(fail(new ChatError('forbidden', 403, { error: 'forbidden', reason: 'sticker_locked' } as never)), 'champion', null)).toEqual({ ok: false, message: 'This sticker is still locked.' });
    const rate = await sendSticker(fail(new ChatError('rate_limited', 429, { error: 'rate_limited', retry_after: 20 } as never)), 'hi', null);
    expect(rate.ok).toBe(false);
    expect((rate as { message: string }).message).toContain('20');
    expect(await sendSticker(fail(new ChatError('channel_closed', 403)), 'hi', null)).toEqual({ ok: false, message: 'This room is locked by a moderator.' });
  });
});

describe('the sticker row', () => {
  it('draws the picture with no bubble, keeping the author line and the reactions', () => {
    const out = html(h(MessageRow, { m: sticker({ reaction_counts: { fire: 1 } }), ctx, mentioned: false }));
    expect(out).toContain('data-testid="sticker-message"');
    expect(out).not.toContain('class="cmc-bub"');
    expect(out).toContain('>@sol_moa<');
    expect(out).toContain('cmc-rx');
  });
  it('a reply to a sticker keeps the quote above the picture, with the plain label', () => {
    const out = html(h(MessageRow, { m: sticker({ reply: { id: 3, handle: 'jin', snippet: '', gif: false } }), ctx, mentioned: false }));
    expect(out).toContain('cmc-rq');
    expect(out.indexOf('cmc-rq')).toBeLessThan(out.indexOf('sticker-message'));
    expect(out).toContain('>Sticker<');
  });
  it('the quote label names no character', () => {
    const out = html(h(ReplyQuote, { reply: { id: 3, handle: 'jin', snippet: 'Love', gif: false, sticker: true }, onJump: noop }));
    expect(out).toContain('>Sticker<');
    expect(out).not.toContain('Love');
  });
  it('an unknown id draws nothing, not a broken image', () => {
    expect(html(h(MessageRow, { m: sticker({ embed: { kind: 'sticker', id: 'nope' } }), ctx, mentioned: false }))).not.toContain('<img');
  });
});

describe('the message menu', () => {
  const v: MenuViewer = { me: 'u-1', role: null, canReact: true, editWindowMs: 15 * 60_000, now: Date.now(), pinned: false, pinCount: 0 };
  const hd: MenuHandlers = { onReply: noop, onReact: noop, onCopy: noop, onEdit: noop, onDelete: noop, onMute: noop, onPin: noop };
  const own = { at: new Date(v.now - 60_000).toISOString() };
  it('hides Edit on my own sticker and keeps Delete', () => {
    const keys = menuItems(sticker(own), v, hd).main.map((i) => i.key);
    expect(keys).not.toContain('edit');
    expect(keys).toContain('delete');
  });
  it('still offers Edit on my own text message', () => {
    expect(menuItems(msg(own), v, hd).main.map((i) => i.key)).toContain('edit');
  });
});
