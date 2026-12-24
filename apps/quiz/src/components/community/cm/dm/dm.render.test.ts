// CM-6: Messages as the screen draws it. Static markup of the conversation and the inbox from fixed answers, the plain helpers, and the
// rules of the lot read in the sources (no age anywhere, one Message button for everyone, stickers never in a request).
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push() {}, refresh() {} }), usePathname: () => '/community' }));
vi.mock('@/lib/community/realtime-client', () => ({ openUserSocket: () => ({ close() {} }) }));

import { DM_COPY, SearchPace, convoMode, dmErrorText, filterInbox, previewOf, stickersAllowed } from '@/lib/community/dm-ui';

import { Conversation } from './conversation';
import { MessageButton } from './message-button';
import { MessagesView } from './messages-view';

import type { CmAuthor, CmDmHistory, CmDmInbox, CmDmMessageOut, CmDmState } from '@/lib/community/contract.types';

const OTHER: CmAuthor = { id: '00000000-0000-4000-8000-0000000000b2', handle: 'peer_one', name: 'Peer One', avatar: null, flair: null };
const ME = '00000000-0000-4000-8000-0000000000a1';
const msg = (over: Partial<CmDmMessageOut> = {}): CmDmMessageOut => ({
  id: 1, thread_id: 7, seq: 1, author_id: ME, mine: true, kind: 'text', status: 'visible', body: 'hello there', sticker: null, card: null,
  at: '2026-12-23T12:00:00Z', reply_to: null, reactions: [], ...over,
});
const hist = (over: Partial<CmDmHistory> = {}): CmDmHistory => ({
  thread_id: 7, with: OTHER, status: 'open', can_write: true, friend: true, blocked: false, muted: false, read_seq: 1, seen_seq: null, messages: [msg()], ...over,
});
const state = (over: Partial<CmDmState> = {}): CmDmState => ({ can: 'request', friend: false, thread_id: null, request: 'none', ...over });
const convo = (seed: { h: CmDmHistory | null; s: CmDmState | null; sent?: boolean }): string => renderToStaticMarkup(h(Conversation, { threadId: seed.h?.thread_id ?? null, other: OTHER, seed, onBack: () => {} }));
const AGE_WORDS = /\b(adults?|minors?|teens?|teenagers?|under ?1[0-9]|1[0-9] ?(and|or) (over|under)|years old|age band|your age|their age)\b/i;

describe('a conversation', () => {
  it('before any thread with a member who is not a friend: one text message, no sticker, the request line', () => {
    const out = convo({ h: null, s: state() });
    expect(out).toContain('data-mode="first"');
    expect(out).toContain(DM_COPY.requestFirst);
    expect(out).toContain('placeholder="Write one message"');
    expect(out).toContain('aria-label="Send request"');
    expect(out).not.toContain('aria-label="Stickers"');
    expect(out).not.toMatch(AGE_WORDS);
  });

  it('after the request: the one sentence every sender reads, and the composer waits', () => {
    for (const seed of [{ h: hist({ status: 'sent', can_write: false, friend: false }), s: null }, { h: null, s: state(), sent: true }]) {
      const out = convo(seed);
      expect(out).toContain("Sent as a request. They may not see it unless you&#x27;re friends.");
      expect(out).toContain('placeholder="Waiting for them to accept"');
      expect(out).toContain('disabled=""');
      expect(out).not.toContain('aria-label="Stickers"');
      expect(out).not.toMatch(AGE_WORDS);
    }
  });

  it('a request to answer: Accept, Delete, Block, Report, the callout, and no composer', () => {
    const out = convo({ h: hist({ status: 'received', can_write: false, friend: false, messages: [msg({ mine: false, author_id: OTHER.id, body: 'hi!' })] }), s: null });
    expect(out).toContain('Message request');
    expect(out).toContain('They are not your friend yet');
    expect(out).toContain("They won&#x27;t know you&#x27;ve seen this until you accept. One message until then, no stickers, cards or links.");
    for (const b of ['>Accept<', '>Delete<', 'Block<', 'Report<']) expect(out).toContain(b);
    expect(out).not.toContain('aria-label="Message"');
    expect(out).toContain('href="/u/peer_one"');
  });

  it('friends chat: stickers offered, no photo, the bubble as text', () => {
    const out = convo({ h: hist({ messages: [msg({ body: '<b>not html</b>' })] }), s: null });
    expect(out).toContain('data-mode="chat"');
    expect(out).toContain('aria-label="Stickers"');
    expect(out).toContain("Photos can&#x27;t be sent in Messages.");
    expect(out).toContain('&lt;b&gt;not html&lt;/b&gt;');
    expect(out).not.toContain('type="file"');
  });

  it('a closed chat (blocked, or a member who takes no message) says the same thing in both cases', () => {
    const a = convo({ h: null, s: state({ can: 'cannot_message' }) });
    const b = convo({ h: null, s: state({ can: 'blocked' }) });
    expect(a).toContain(DM_COPY.cannot.replace("'", '&#x27;'));
    expect(a).toBe(b);
    expect(a).not.toContain('aria-label="Message"');
  });
});

describe('the inbox', () => {
  const box = (threads: CmDmInbox['threads']): CmDmInbox => ({ threads, next_cursor: null });
  const view = (main: CmDmInbox, requests: CmDmInbox): string => renderToStaticMarkup(h(MessagesView, { topbar: h('div', { className: 'cms-topbar' }), userId: null, seed: { main, requests }, nowMs: Date.parse('2026-12-23T12:05:00Z') }));
  it('draws the empty state, the tabs and the rule', () => {
    const out = view(box([]), box([]));
    expect(out).toContain('<b>No messages yet</b>Add a friend or start a chat from a passport.');
    expect(out).toContain('>Chats<');
    expect(out).toContain('>Requests<');
    expect(out).toContain(DM_COPY.rule.replace(/'/g, '&#x27;'));
    expect(out.match(/<h1/g)).toHaveLength(1);
  });
  it('draws a row with the name, the last line, the time and the unread count, and the requests badge', () => {
    const out = view(box([{ thread_id: 7, with: OTHER, pending: false, muted: false, at: '2026-12-23T12:00:00Z', unread: 2, last: msg({ mine: false, author_id: OTHER.id, body: 'see you at the show' }) }]),
      box([{ thread_id: 8, with: { ...OTHER, id: '00000000-0000-4000-8000-0000000000c3', handle: 'peer_two', name: 'Peer Two' }, pending: true, muted: false, at: '2026-12-23T11:00:00Z', unread: 1, last: null }]));
    expect(out).toContain('<b>Peer One</b><small>see you at the show</small>');
    expect(out).toContain('aria-label="2 unread"');
    expect(out).toContain('>5m<');
    expect(out).toContain('aria-label="1 requests"');
  });
});

describe('the helpers', () => {
  it('the mode of a conversation comes from the answer only', () => {
    expect(convoMode(null, state({ can: 'friend', friend: true }))).toBe('chat');
    expect(convoMode(null, state())).toBe('first');
    expect(convoMode(null, state({ can: 'blocked' }))).toBe('closed');
    expect(convoMode(hist({ status: 'sent' }), null)).toBe('waiting');
    expect(convoMode(hist({ status: 'received' }), null)).toBe('received');
    expect(convoMode(hist({ blocked: true }), null)).toBe('closed');
    expect(['chat', 'first', 'waiting', 'received', 'closed'].filter((m) => stickersAllowed(m as never))).toEqual(['chat']);
  });
  it('error texts name no age, and the refusals of a request read plainly', () => {
    expect(dmErrorText({ error: 'cannot_message' })).toBe("You can't message this member.");
    expect(dmErrorText({ error: 'forbidden', reason: 'request_text_only' })).toBe('Only one text message until they accept.');
    expect(dmErrorText({ error: 'request_pending' })).toMatch(/accept/);
    expect(dmErrorText({ error: 'blocked_term', message: "This message can't be sent." })).toBe("This message can't be sent.");
    for (const c of ['cannot_message', 'request_pending', 'cannot_add', 'blocked', 'account_too_new', 'under_age'] as const) expect(dmErrorText({ error: c })).not.toMatch(AGE_WORDS);
  });
  it('filters the inbox by name, handle or last line', () => {
    const items = [{ with: OTHER, last: msg({ body: 'Lightstick tonight' }) }, { with: { ...OTHER, handle: 'zed', name: 'Zed' }, last: null }];
    expect(filterInbox(items, '@peer').length).toBe(1);
    expect(filterInbox(items, 'LIGHTSTICK').length).toBe(1);
    expect(filterInbox(items, ' ').length).toBe(2);
    expect(previewOf(msg({ kind: 'sticker', body: null, sticker: 'hi' }))).toBe('You: Sticker');
    expect(previewOf(msg({ status: 'deleted' }))).toBe('You: Message removed');
  });
  it('keeps the search under the server limit of 30 a minute', () => {
    const p = new SearchPace();
    let ok = 0;
    for (let i = 0; i < 60; i++) if (p.ask(1_000 + i * 500)) ok += 1;
    expect(ok).toBeLessThanOrEqual(30);
    expect(ok).toBe(20);
    expect(p.ask(1_000 + 61_000)).toBe(true);
  });
  it('every sentence of the copy is free of age words, dashes and ellipses', () => {
    for (const v of Object.values(DM_COPY)) {
      const t = typeof v === 'string' ? v : `${v.title} ${v.body}`;
      expect(t).not.toMatch(AGE_WORDS);
      expect(t).not.toMatch(/[\u2014\u2013\u2026]/);
    }
    expect(DM_COPY.requestSent).toBe("Sent as a request. They may not see it unless you're friends.");
  });
});

describe('CM-6 sources', () => {
  const root = join(__dirname, '../../../..');
  const files = [...readdirSync(__dirname).filter((f) => /\.tsx?$/.test(f) && !/\.test\.ts$/.test(f)).map((f) => join(__dirname, f)), join(root, 'lib/community/dm-ui.ts'), join(root, 'styles/community/dm.css')];
  const AGE_READ = /age_band|cm_profiles|cm_age\b|birth_ym|ageBand|publicAgeKind|adsAgeOf|adsKnownMinor|age_lock|dmAgeKind/;
  it('reads no age, draws no lock and has no dash, ellipsis or emoji', () => {
    for (const f of files) {
      const t = readFileSync(f, 'utf8');
      expect(t, f).not.toMatch(AGE_READ);
      // The prototype's locked passport ("once they accept your friend request", a lock glyph) is not built (condition 3).
      expect(t.replace(/\/\/.*$/gm, ''), f).not.toMatch(/once they accept your friend request|n="lock"|15 to 17|15-17/i);
      expect(t, f).not.toMatch(/[\u2014\u2013\u2026]/);
      expect(t, f).not.toMatch(/\p{Extended_Pictographic}/u);
    }
  });
  it('the Message button takes nothing but the member and draws nothing on the server', () => {
    const src = readFileSync(join(__dirname, 'message-button.tsx'), 'utf8');
    expect(src).toMatch(/export function MessageButton\(\{ user, className \}: \{ user: CmAuthor; className\?: string \}\)/);
    expect(renderToStaticMarkup(h(MessageButton, { user: OTHER }))).toBe('');
  });
  it('the card and the passport carry the same Message button', () => {
    expect(readFileSync(join(root, 'components/community/cm/people/profile-card.tsx'), 'utf8')).toContain('<MessageButton user={author}');
    const page = readFileSync(join(root, 'app/(site)/u/[username]/page.tsx'), 'utf8');
    expect(page.match(/<MessageButton user=\{\{ id: profile\.id, handle: profile\.username, name: displayName, avatar: profile\.avatar_url, flair: null \}\} \/>/g)).toHaveLength(2);
  });
  it('no photo input, and stickers only behind stickersAllowed', () => {
    const c = readFileSync(join(__dirname, 'conversation.tsx'), 'utf8');
    expect(c).not.toMatch(/type="file"|accept="image/);
    expect(c).toMatch(/\{stickersAllowed\(mode\) \? <StickerSlot/);
  });
});
