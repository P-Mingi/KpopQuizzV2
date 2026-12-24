// CM-6: the plain parts of Messages (prototype V2, screens msgs, convo, msgreq, reqsend, newmsg). Copy, the error texts, the inbox filter, the
// search pace and the mode of a conversation. Nothing here reads or names an age: the routes answer the same thing to everyone, and so does this.

import { errorText } from './client';
import { stampTime } from './spaces-hub';

import type { CmAuthor, CmDmCard, CmDmHistory, CmDmInboxItem, CmDmMessageOut, CmDmState, CmErrorBody } from './contract.types';

/** The copy of the lot. The request line is the one sentence the sender reads after any request, whoever the other member is (condition 2). */
export const DM_COPY = {
  requestSent: "Sent as a request. They may not see it unless you're friends.",
  requestFirst: 'This will be a message request. You can send one message until they accept.',
  received: "They won't know you've seen this until you accept. One message until then, no stickers, cards or links.",
  waiting: 'Waiting for them to accept',
  writeOne: 'Write one message',
  rule: "People who aren't your friends start in Requests. Messages are checked for contact details, threats and grooming before they send. Block and report from any chat.",
  noPhotos: "Photos can't be sent in Messages.",
  newMessageSub: 'Friends first, then other members',
  newMessageRule: "Members who aren't your friends get a message request.",
  emptyChats: { title: 'No messages yet', body: 'Add a friend or start a chat from a passport.' },
  emptyRequests: { title: 'No requests', body: "Messages from people who aren't your friends land here." },
  cannot: "You can't message this member.",
  tips: 'Add friends from their passport. Requests from others wait in Requests.',
  checked: 'No photos in Messages. Messages are checked for contact details, threats and grooming before they send.',
  reportSub: 'The team sees this message and the 20 before it',
  unsendSub: 'Removed for everyone',
} as const;

/** What the fan reads for an error of the DM routes. The filter's own sentence wins (the route sends it as `message`). */
export function dmErrorText(e: CmErrorBody & { message?: string | null }): string {
  if (e.message) return e.message;
  switch (e.error) {
    case 'cannot_message':
    case 'blocked': return DM_COPY.cannot;
    case 'request_pending': return 'Wait for them to accept before you send another message.';
    case 'cannot_add': return "You can't add this member as a friend.";
    // The viewer's own lock: Messages says it without the community's age line (condition 2: no text of Messages names an age).
    case 'under_age': return 'Messages are not open to you.';
    case 'account_too_new': return 'Your account is too new to send messages. Try again later.';
    case 'reply_invalid': return 'That message is gone. Send yours without the reply.';
    case 'body_invalid': return e.reason === 'card' ? 'This card cannot be sent.' : 'Write a message first.';
    case 'too_long': return `Messages can be ${e.limit ?? 1000} characters long.`;
    case 'already_reported': return 'You already reported this message.';
    case 'not_found': return 'This conversation is gone.';
    case 'forbidden':
      if (e.reason === 'request_text_only') return 'Only one text message until they accept.';
      if (e.reason === 'sticker_locked') return 'This sticker is still locked.';
      return 'You cannot do this here.';
    default: return errorText(e);
  }
}

/** The live filter of the inbox: a name, a handle or the last line. Case does not matter; an empty query keeps everything. */
export function filterInbox<T extends Pick<CmDmInboxItem, 'with' | 'last'>>(items: readonly T[], q: string): T[] {
  const s = q.trim().replace(/^@/, '').toLowerCase();
  if (s === '') return [...items];
  return items.filter((t) => [t.with?.handle, t.with?.name, t.last?.body].some((x) => typeof x === 'string' && x.toLowerCase().includes(s)));
}

/** The line a card draws: the game or the share, never a free text. */
export function cardLabel(c: CmDmCard): string {
  switch (c.t) {
    case 'duel': return `Duel · ${c.n} questions`;
    case 'duel_result': return `Duel result · ${c.a_score} to ${c.b_score}`;
    case 'beat': return `Beat my score · ${c.score}/${c.n}`;
    case 'dle': return c.won ? `Kpopdle · solved in ${c.guesses}` : 'Kpopdle · not solved';
    case 'quiz': return 'Shared a quiz';
    case 'post': return 'Shared a post';
  }
}

/** The last line of an inbox row. */
export function previewOf(m: CmDmMessageOut | null): string {
  if (!m) return '';
  const who = m.mine ? 'You: ' : '';
  if (m.status === 'deleted' || m.status === 'hidden') return `${who}Message removed`;
  if (m.kind === 'sticker') return `${who}Sticker`;
  if (m.kind === 'card' && m.card) return `${who}${cardLabel(m.card)}`;
  return `${who}${m.body ?? ''}`;
}

export const inboxTime = (iso: string | null, nowMs: number): string => stampTime(iso, nowMs) ?? '';

/** The name a row shows: the display name, else the handle; a member who left reads "Former member". */
export const nameOf = (a: CmAuthor | null): string => (a ? a.name || a.handle : 'Former member');

/**
 * The pace of the member search (condition 6): the server allows 30 a minute, the box asks at most 20, and only after the fan stopped typing
 * for `waitMs`. `ask(now)` answers whether a request may leave now; a refused ask leaves the last answer on screen.
 */
export class SearchPace {
  private at: number[] = [];
  constructor(readonly perMinute = 20, readonly waitMs = 400) {}
  ask(now: number): boolean {
    this.at = this.at.filter((t) => now - t < 60_000);
    if (this.at.length >= this.perMinute) return false;
    this.at.push(now);
    return true;
  }
}

/**
 * What a conversation lets the viewer do, from the thread (cm_dm_history) or, before any thread, from cm_dm_state.
 *  - chat: friends, or a request that was accepted: text, stickers, cards;
 *  - first: no thread yet and the gate says request: one text message;
 *  - waiting: the viewer's request is out: nothing more until they accept;
 *  - received: a request to answer: Accept, Delete, Block, Report;
 *  - closed: blocked or cannot_message: nothing to write.
 */
export type ConvoMode = 'chat' | 'first' | 'waiting' | 'received' | 'closed';
export function convoMode(h: Pick<CmDmHistory, 'status' | 'can_write' | 'friend' | 'blocked'> | null, s: Pick<CmDmState, 'can' | 'friend'> | null): ConvoMode {
  if (h) {
    if (h.blocked) return 'closed';
    if (h.status === 'received') return 'received';
    if (h.status === 'sent') return 'waiting';
    return h.can_write ? 'chat' : 'closed';
  }
  if (!s) return 'closed';
  if (s.can === 'friend') return 'chat';
  if (s.can === 'request') return 'first';
  return 'closed';
}

/** Stickers and cards: only in a conversation that is open (condition 4), never in a request. */
export const stickersAllowed = (mode: ConvoMode): boolean => mode === 'chat';

/** Two messages of one author less than 5 minutes apart draw as one group (the prototype's `.m.g`). */
export function grouped(prev: CmDmMessageOut | undefined, m: CmDmMessageOut): boolean {
  if (!prev || prev.mine !== m.mine || prev.author_id !== m.author_id) return false;
  return Date.parse(m.at) - Date.parse(prev.at) < 5 * 60_000;
}

/** A random v4 id for client_nonce (the routes refuse anything else). */
export function nonce(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  const b = new Uint8Array(16);
  if (c) c.getRandomValues(b); else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
  b[6] = (b[6]! & 0x0f) | 0x40; b[8] = (b[8]! & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
