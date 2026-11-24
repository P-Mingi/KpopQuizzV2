// COMMUNITY-1 lane B: server-rendered checks of the chat components (no DOM library in this repo: renderToStaticMarkup) and the
// static laws: no dangerouslySetInnerHTML, no dash, no ellipsis character, no emoji in the copy and the components.

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { CHAT, refusalText } from './copy';
import { ChatError } from '@/lib/community/chat-store';
import { GifTile } from '../gifs/gif-tile';
import { GifAttribution } from '../gifs/gif-attribution';
import { GifButton } from '../gifs/gif-button';
import { GuestChatWall } from './guest-chat-wall';
import { MessageBody } from './message-body';
import { MessageRow } from './message-row';
import { ReactionBar, ReactionPicker } from './reaction-bar';
import { ReplyQuote } from './reply-quote';
import { menuItems } from './message-menu';
import { ConnectionState, JoinLine, LiveBadge, SystemLine } from './small';

import type { CmMessageView } from '@/lib/community/contract.types';
import type { RowCtx } from './message-row';

const noop = (): void => {};
const ctx: RowCtx = { me: 'u-me', meHandle: 'me', autoplay: true, canReact: true, muted: new Set(['u-muted']), noticeHref: (id) => `/community/notices/${id}`, onReply: noop, onReact: noop, onReactors: noop, onMenu: noop, onJump: noop, onUnmute: noop };
const author = { id: 'u-1', handle: 'sol_moa', name: 'Sol', avatar: null, flair: null };
const msg = (over: Partial<CmMessageView> = {}): CmMessageView => ({ id: 5, channel_id: 1, seq: 5, kind: 'text', author, body: 'hello', entities: null, embed: null, gif: null, reply: null, status: 'visible', reaction_counts: {}, edited_at: null, at: '2026-11-24T18:04:00.000Z', mine_reactions: [], notice_id: null, rule: null, pinned: false, ...over });
const html = (el: React.ReactElement): string => renderToStaticMarkup(el);

describe('MessageBody', () => {
  it('renders text as text: a payload is escaped, never a tag', () => {
    const out = html(h(MessageBody, { body: '<img src=x onerror=alert(1)> <script>alert(1)</script>', entities: null }));
    expect(out).not.toContain('<img');
    expect(out).not.toContain('<script');
    expect(out).toContain('&lt;img');
  });
  it('links carry rel ugc nofollow noopener and only come from the stored entity', () => {
    const body = 'see https://kpopquiz.org/q/x and https://evil.example/y';
    const out = html(h(MessageBody, { body, entities: { mentions: [], spoilers: [], links: [{ start: 4, end: 29, url: 'https://kpopquiz.org/q/x' }] } }));
    expect(out).toContain('rel="ugc nofollow noopener"');
    expect(out).toContain('href="https://kpopquiz.org/q/x"');
    expect(out).not.toContain('href="https://evil.example');
  });
  it('a spoiler is a button with the board aria text', () => {
    const out = html(h(MessageBody, { body: 'Hint: ||it is the MIROH era||', entities: null }));
    expect(out).toContain('aria-label="Spoiler, hidden. Tap to reveal"');
  });
  it('a mention only where the server stored it, quote lines in a blockquote', () => {
    const out = html(h(MessageBody, { body: '> quoted\n@sol_moa hi', entities: { mentions: [{ user_id: 'u-1', handle: 'sol_moa', start: 9, end: 17 }], spoilers: [], links: [] } }));
    expect(out).toContain('<blockquote');
    expect(out).toContain('class="cmc-mention"');
  });
});

describe('MessageRow', () => {
  it('shows the tombstones of the board, and the notice for a hidden message of the author', () => {
    expect(html(h(MessageRow, { m: msg({ status: 'deleted', body: null, author: null }), ctx, mentioned: false }))).toContain('Message deleted');
    const hidden = html(h(MessageRow, { m: msg({ status: 'hidden', body: null, author: null, notice_id: 9, rule: 'R5' }), ctx, mentioned: false }));
    expect(hidden).toContain('Removed by a moderator');
    expect(hidden).toContain('href="/community/notices/9"');
    expect(hidden).not.toContain('hello');
  });
  it('collapses the message of a muted fan', () => {
    const out = html(h(MessageRow, { m: msg({ author: { ...author, id: 'u-muted' } }), ctx, mentioned: false }));
    expect(out).toContain('Message from a fan you muted.');
    expect(out).not.toContain('hello');
  });
  it('a held message carries its note for the author; an edited one says edited', () => {
    expect(html(h(MessageRow, { m: msg({ status: 'held' }), ctx, mentioned: false }))).toContain('Waiting for a moderator. Only you can see this message.');
    expect(html(h(MessageRow, { m: msg({ edited_at: '2026-11-24T18:05:00.000Z' }), ctx, mentioned: false }))).toContain('edited');
  });
  it('renders a GIF as an img still with its stored box, never a video, never a provider URL', () => {
    const gif = { p: 'fixture' as const, id: 'fx-happy-dance', w: 480, h: 270, alt: 'Happy dance' };
    const out = html(h(MessageRow, { m: msg({ gif }), ctx, mentioned: false }));
    expect(out).toContain('src="/api/community/gifs/m/fixture/fx-happy-dance/still"');
    expect(out).toContain('width="480"');
    expect(out).toContain('height="270"');
    expect(out).toContain('aspect-ratio:480 / 270');
    expect(out).toContain('alt="GIF: Happy dance"');
    expect(out).not.toContain('<video');
    expect(out).not.toMatch(/https?:\/\//);
  });
  it('the staff and own menus follow the board', () => {
    const v = { me: 'u-me', role: null, canReact: true, editWindowMs: 900000, now: Date.parse('2026-11-24T18:10:00.000Z'), pinned: false, pinCount: 2 };
    const hd = { onReply: noop, onReact: noop, onCopy: noop, onEdit: noop, onDelete: noop, onReport: noop, onMute: noop, onPin: noop };
    expect(menuItems(msg(), v, hd).main.map((i) => i.label)).toEqual(['Reply', 'React', 'Copy', 'Report', 'Mute this fan']);
    expect(menuItems(msg({ author: { ...author, id: 'u-me' } }), v, hd).main.map((i) => i.label)).toEqual(['Reply', 'React', 'Copy', 'Edit', 'Delete']);
    expect(menuItems(msg({ author: { ...author, id: 'u-me' }, at: '2026-11-24T17:00:00.000Z' }), v, hd).main.map((i) => i.label)).not.toContain('Edit');
    const staff = menuItems(msg({ gif: { p: 'klipy', id: 'a', w: 4, h: 4 } }), { ...v, role: 'moderator' as const }, { ...hd, onStaff: noop, onBlockGif: noop }).staff.map((i) => i.label);
    expect(staff).toEqual(['Hide', 'Warn', 'Mute', 'Ban', 'Pin', 'Spoiler', 'Block this GIF everywhere']);
    // each sheet item hands its action and the sheet picks of lane D's menu to onStaffAction
    const calls: Array<[string, string[]]> = [];
    const items = menuItems(msg(), { ...v, role: 'moderator' as const }, { ...hd, onStaff: (a: string, p: string[]) => calls.push([a, p]) } as never).staff;
    for (const i of items) if (!['pin'].includes(i.key)) i.run();
    expect(calls).toEqual([['hide', ['hide']], ['warn', ['warn']], ['mute', ['mute_24h']], ['ban', ['ban_7d']], ['spoiler', ['mark_spoiler']]]);
    expect(menuItems(msg({ gif: { p: 'klipy', id: 'a', w: 4, h: 4 } }), { ...v, role: 'probation' as const }, { ...hd, onStaff: noop, onBlockGif: noop }).staff.map((i) => i.label)).not.toContain('Block this GIF everywhere');
  });
});

describe('GifTile', () => {
  it('a tombstone is a 48 px line, a spoiler is covered', () => {
    expect(html(h(GifTile, { gif: { removed: true, p: 'klipy', id: 'a' }, autoplay: true }))).toContain('GIF removed');
    const sp = html(h(GifTile, { gif: { p: 'fixture', id: 'a', w: 400, h: 400, spoiler: true }, autoplay: true }));
    expect(sp).toContain('Spoiler GIF. Tap to show.');
    expect(sp).not.toContain('<img');
  });
  it('the box never exceeds 320 px in a chat and the alt falls back to GIF', () => {
    const out = html(h(GifTile, { gif: { p: 'fixture', id: 'a', w: 1000, h: 500 }, autoplay: false }));
    expect(out).toContain('width:min(320px, 100%)');
    expect(out).toContain('alt="GIF: GIF"');
    expect(out).toContain('aria-label="Play GIF: GIF"');
  });
});

describe('the room parts', () => {
  it('the guest wall has no message text and drops the number under the floor', () => {
    const base = { mode: 'guest' as const, roomName: 'general', topic: 'Everything Stray Kids', spaceName: 'STAY space', onSignIn: noop, onJoin: noop };
    const a = html(h(GuestChatWall, { ...base, postedToday: 8 }));
    expect(a).toContain('Sign in and join STAY space to read and chat.');
    expect(a).toContain('8 fans posted today');
    expect(html(h(GuestChatWall, { ...base, postedToday: 2 }))).not.toContain('posted today');
    expect(html(h(GuestChatWall, { ...base, postedToday: 0 })).replace(/<[^>]*>/g, ' ')).not.toMatch(/\b0\b/);
    expect(html(h(GuestChatWall, { ...base, mode: 'not_joined', postedToday: null }))).toContain('Join to read the chat');
    expect(html(h(GuestChatWall, { ...base, mode: 'invite', postedToday: null }))).toContain('This space is in beta. Have an invite code?');
  });
  it('LiveBadge never shows an online counter; ConnectionState words; join line and system line', () => {
    expect(html(h(LiveBadge, { live: true, lastAt: null }))).toContain('Live now');
    expect(html(h(LiveBadge, { live: false, lastAt: null }))).toContain('No messages yet');
    expect(html(h(ConnectionState, { connection: 'reconnecting' }))).toContain('Reconnecting...');
    expect(html(h(ConnectionState, { connection: 'polling' }))).toContain('Updates every few seconds');
    expect(html(h(ConnectionState, { connection: 'live' }))).toBe('');
    expect(html(h(JoinLine, { line: { kind: 'join_line', id: 'j', day: '2026-11-24', at: '2026-11-24T10:00:00.000Z', after_seq: 0, handles: ['jae_newbie', 'noor_once', 'kai_lee'], more: 0, count: 3 } }))).toContain('3 fans joined today: @jae_newbie, @noor_once, @kai_lee');
    expect(CHAT.joinLine(['a_a', 'b_b', 'c_c'], 2)).toBe('5 fans joined today: @a_a, @b_b, @c_c and 2 more');
    expect(html(h(SystemLine, { text: 'Slow mode is on.' }))).toContain('role="status"');
  });
  it('the reply quote, the six reactions and the GIF button states', () => {
    expect(html(h(ReplyQuote, { reply: { id: 3, handle: 'sol_moa', snippet: 'Happy dance', gif: true }, onJump: noop }))).toContain('GIF</i>Happy dance');
    const bar = html(h(ReactionBar, { m: { reaction_counts: { fire: 3, haha: 1 }, mine_reactions: ['fire'] }, onToggle: noop, onReactors: noop }));
    expect(bar).toContain('aria-label="Fire, 3, you reacted"');
    expect(bar).toContain('aria-pressed="true"');
    const pick = html(h(ReactionPicker, { mine: [], onPick: noop }));
    for (const n of ['Love', 'Haha', 'Shook', 'Crying', 'Fire', 'Cheer']) expect(pick).toContain(`aria-label="${n}"`);
    expect(pick).toContain('<svg');
    expect(html(h(GifButton, { open: false, locked: true, full: false, onClick: noop }))).toContain('Add a GIF, locked');
    expect(html(h(GifButton, { open: false, locked: false, full: true, onClick: noop }))).toContain('aria-disabled="true"');
    expect(html(h(GifAttribution, { provider: 'fixture' }))).toContain('Powered by');
  });
});

describe('copy and static laws', () => {
  const DIR = join(__dirname, '..');
  const files = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(d, e.name)) : [join(d, e.name)]));
  const mine = [...files(join(DIR, 'chat')), ...files(join(DIR, 'gifs')), ...files(join(__dirname, '../../../../lib/community/gifs')), join(__dirname, '../../../../lib/community/chat-format.ts'), join(__dirname, '../../../../lib/community/chat-store.ts')].filter((f) => /\.(tsx?|css)$/.test(f) && !f.endsWith('.test.ts'));
  it('has no dangerouslySetInnerHTML anywhere in the chat or GIF code', () => {
    for (const f of mine) expect(readFileSync(f, 'utf8'), f).not.toMatch(/dangerouslySetInnerHTML/);
  });
  it('no em dash, en dash, ellipsis character or emoji in any visible string', () => {
    const bad = /[\u2013\u2014\u2026]|[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u;
    for (const f of [...mine, ...files(join(__dirname, '../../../../app/api/community'))].filter((x) => !x.endsWith('.test.ts'))) expect(readFileSync(f, 'utf8'), f).not.toMatch(bad);
  });
  it('the refusal texts are the board texts', () => {
    expect(refusalText(new ChatError('link_blocked', 422, { error: 'link_blocked' }))).toBe('This link is not on our list. Ask a moderator to add it.');
    expect(refusalText(new ChatError('contact_blocked', 422, { error: 'contact_blocked' }))).toBe('Sharing contact details is not allowed here. Keep the chat on Bunnyverse.');
    expect(refusalText(new ChatError('blocked_term', 422, { error: 'blocked_term' }))).toBe('This has words that are not allowed here. Edit it and try again. Nothing was sent.');
    expect(refusalText(new ChatError('too_long', 422, { error: 'too_long', limit: 1000 }), { length: 1120 })).toBe('1,000 characters max. 1,120 now.');
    expect(refusalText(new ChatError('rate_limited', 429, { error: 'rate_limited', retry_after: 10 }))).toBe('Slow down a little. Try again in 10 seconds.');
    expect(refusalText(new ChatError('slow_mode', 429, { error: 'slow_mode', retry_after: 18 }))).toBe('Slow mode is on: one message every 18 seconds.');
    expect(CHAT.slowCountdown(0, 18)).toBe('You can send again in 0:18');
  });
});
