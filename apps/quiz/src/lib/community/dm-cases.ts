// CM-6: the shared cases of the direct messages. Each case is a script of RPC calls; its trace (every answer, ids and times made neutral) must be the
// same on the fake store (fake-dm.ts) and on the SQL (CM-DM01 then CM-DM02 on PGlite, sql/dm-cases.test.ts, when the private files are there).
// The checks inside a case hold on both: the same visible answer whatever the ages, a request is text only, a ghost reaches nobody.
// Tests only: nothing here is imported by a page or a route.

import { expect } from 'vitest';

import { FakeCommunity } from './fake-store';
import { CmError } from './types';

import type { AnyRpcName, CmProfileRow, Uuid } from './contract.types';

export type DmBand = '18p' | '15_17';
export type DmWho = 'service' | string;

export interface DmDriver {
  /** A member, onboarded 100 days ago on a 400 day old account. */
  user(handle: string, band: DmBand): Promise<Uuid>;
  /** Friends the way a reusable invite link makes them (no consent of its own). */
  linkFriends(a: Uuid, b: Uuid): Promise<void>;
  /** A call as the service role (`service`) or as the browser of a member (its handle). The answer, or `{ error, ...detail }`. */
  call(who: DmWho, name: AnyRpcName, args: Record<string, unknown>): Promise<unknown>;
}

export const DM_UUID = (n: number): Uuid => `50000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

/** The fake store as a DmDriver. The clock moves one second per call, like statements in a row on the SQL. */
export function fakeDmDriver(): DmDriver & { store: FakeCommunity } {
  const store = new FakeCommunity();
  const ids = new Map<string, Uuid>();
  let n = 0;
  return {
    store,
    async user(handle, band) {
      const id = DM_UUID(++n);
      ids.set(handle, id);
      store.addUser({ id, handle, created_at: new Date(store.now() - 400 * 86_400_000).toISOString() });
      const at = new Date(store.now() - 100 * 86_400_000).toISOString();
      const row: CmProfileRow = {
        user_id: id, rules_version: 1, rules_accepted_at: at, age_band: band, onboarded_at: at, digest_weekly: false, bell_mentions: true, gif_autoplay: true,
        reports_paused_until: null, created_at: at, updated_at: at,
      };
      store.cmProfiles.set(id, row);
      return id;
    },
    async linkFriends(a, b) { store.dm.linkFriends(a, b); },
    async call(who, name, args) {
      store.advance(1000);
      const c = who === 'service' ? store.asService() : store.as(ids.get(who)!);
      try { return await c.call(name, args as never); } catch (e) {
        if (e instanceof CmError) return { error: e.code, ...e.fields };
        throw e;
      }
    },
  };
}

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:?\d{2})$/;
const THREAD_KEYS = new Set(['thread_id', 'next_cursor']);
const MESSAGE_KEYS = new Set(['id', 'message_id']);
const OTHER_ID_KEYS = new Set(['report_id', 'bundle_id', 'notice_id']);

/** A trace made neutral: uuids by handle, ids by order of first sight, times as T, references as N-ref, keys sorted. */
export function neutral(v: unknown, handles: Map<string, string>): unknown {
  const maps = new Map<string, Map<number, string>>();
  const tag = (family: string, x: number): string => {
    const m = maps.get(family) ?? new Map<number, string>(); maps.set(family, m);
    if (!m.has(x)) m.set(x, `${family}${m.size + 1}`);
    return m.get(x)!;
  };
  const walk = (x: unknown, key: string | null): unknown => {
    if (x === null || x === undefined) return x ?? null;
    if (typeof x === 'string') {
      if (handles.has(x)) return `@${handles.get(x)}`;
      if (ISO.test(x)) return 'T';
      if (/^N-\d{4}-\d+$/.test(x)) return 'N-ref';
      if (key !== null && /^\d+$/.test(x) && (THREAD_KEYS.has(key) || MESSAGE_KEYS.has(key))) return walk(Number(x), key);
      return x;
    }
    if (typeof x === 'number' && key !== null) {
      if (THREAD_KEYS.has(key)) return tag('t', x);
      if (MESSAGE_KEYS.has(key)) return tag('m', x);
      if (OTHER_ID_KEYS.has(key)) return tag(key[0]!, x);
      if (key === 'retry_after') return 'R';
    }
    if (Array.isArray(x)) return x.map((e) => walk(e, key));
    if (typeof x === 'object') {
      const o = x as Record<string, unknown>;
      return Object.fromEntries(Object.keys(o).sort().map((k) => [k, walk(o[k], k)]));
    }
    return x;
  };
  return walk(v, null);
}

export interface DmCtx {
  d: DmDriver;
  u: Record<string, Uuid>;
  trace: unknown[];
  /** A call whose answer goes into the trace. */
  c(who: DmWho, name: AnyRpcName, args: Record<string, unknown>): Promise<any>;
}
export interface DmCase { id: string; title: string; cast: Array<[string, DmBand]>; run(x: DmCtx): Promise<void> }

let nonceN = 0;
export const dmNonce = (): Uuid => `60000000-0000-4000-8000-${String(++nonceN).padStart(12, '0')}`;

export async function runDmCase(d: DmDriver, k: DmCase): Promise<{ trace: unknown[]; handles: Map<string, string> }> {
  const u: Record<string, Uuid> = {};
  const handles = new Map<string, string>();
  for (const [h, band] of k.cast) { u[h] = await d.user(h, band); handles.set(u[h]!, h); }
  const trace: unknown[] = [];
  const x: DmCtx = {
    d, u, trace,
    async c(who, name, args) { const r = await d.call(who, name, args); trace.push({ call: name, who, r }); return r; },
  };
  await k.run(x);
  return { trace: neutral(trace, handles) as unknown[], handles };
}

const text = (x: DmCtx, from: string, to: string, body: string, extra: Record<string, unknown> = {}): Promise<any> =>
  x.c('service', 'cm_dm_send', { p_actor: x.u[from], p_to: x.u[to], p_kind: 'text', p_nonce: dmNonce(), p_body: body, ...extra });
const befriend = async (x: DmCtx, a: string, b: string): Promise<void> => {
  expect(await x.c('service', 'cm_friend_request', { p_actor: x.u[a], p_to: x.u[b] })).toMatchObject({ ok: true, friend: false });
  expect(await x.c('service', 'cm_friend_answer', { p_actor: x.u[b], p_from: x.u[a], p_accept: true })).toMatchObject({ ok: true, friend: true });
};
/** What a sender sees of its own send: the answer without the effects (the route never returns them). */
const seen = (r: Record<string, unknown>): Record<string, unknown> => { const { effects: _e, ...rest } = r; return rest; };

export const DM_CASES: DmCase[] = [
  {
    id: 'dm.friends-chat', title: 'two friends with consent chat: send, history, inbox, unread, read and seen, react, unsend, typing, mute',
    cast: [['yuna', '18p'], ['minho', '18p']],
    async run(x) {
      await befriend(x, 'yuna', 'minho');
      expect(await x.c('minho', 'cm_dm_state', { p_other: x.u.yuna })).toMatchObject({ can: 'friend', friend: true, thread_id: null, request: 'none' });
      const s = await text(x, 'yuna', 'minho', 'hello from the stage');
      expect(s).toMatchObject({ created: true, held: false, request: false, new_thread: true });
      expect(s.effects.dm).toEqual([expect.objectContaining({ user_id: x.u.minho, event: 'dm' })]);
      const again = await x.c('service', 'cm_dm_send', { p_actor: x.u.yuna, p_to: x.u.minho, p_kind: 'text', p_nonce: dmNonce(), p_body: 'second line here' });
      expect(again.request).toBe(false);
      await x.c('minho', 'cm_dm_unread', {});
      await x.c('minho', 'cm_dm_inbox', { p_box: 'main' });
      const h = await x.c('minho', 'cm_dm_history', { p_thread: s.thread_id });
      expect(h).toMatchObject({ status: 'open', can_write: true, friend: true, blocked: false });
      await x.c('service', 'cm_dm_read', { p_actor: x.u.minho, p_thread: s.thread_id, p_seq: 2 });
      await x.c('yuna', 'cm_dm_history', { p_thread: s.thread_id });
      await x.c('service', 'cm_dm_react', { p_actor: x.u.minho, p_message: s.message.id, p_reaction: 'love', p_on: true });
      await x.c('service', 'cm_dm_typing', { p_actor: x.u.minho, p_thread: s.thread_id });
      await x.c('service', 'cm_dm_unsend', { p_actor: x.u.yuna, p_message: again.message.id });
      await x.c('service', 'cm_dm_thread_set', { p_actor: x.u.minho, p_thread: s.thread_id, p_muted: true });
      await x.c('minho', 'cm_dm_inbox', { p_box: 'main' });
      await x.c('minho', 'cm_dm_history', { p_thread: s.thread_id });
      await x.c('minho', 'cm_dm_unread', {});
      await x.c('minho', 'cm_friend_list', {});
      await x.c('service', 'cm_dm_export', { p_actor: x.u.yuna });
    },
  },
  {
    id: 'dm.request-same-band', title: 'a request between two members of one band: one text, no sticker, pending, then accepted',
    cast: [['yuna', '18p'], ['sora', '18p']],
    async run(x) {
      const sticker = await x.c('service', 'cm_dm_send', { p_actor: x.u.yuna, p_to: x.u.sora, p_kind: 'sticker', p_nonce: dmNonce(), p_sticker: 'hi' });
      expect(sticker).toMatchObject({ error: expect.stringMatching(/^(forbidden|body_invalid)$/) });
      const s = await text(x, 'yuna', 'sora', 'hi, loved your quiz on the comeback');
      expect(s).toMatchObject({ created: true, held: false, request: true, new_thread: true });
      expect(await text(x, 'yuna', 'sora', 'are you there')).toMatchObject({ error: 'request_pending' });
      await x.c('yuna', 'cm_dm_state', { p_other: x.u.sora });
      await x.c('yuna', 'cm_dm_inbox', { p_box: 'main' });
      await x.c('yuna', 'cm_dm_history', { p_thread: s.thread_id });
      await x.c('sora', 'cm_dm_unread', {});
      await x.c('sora', 'cm_dm_inbox', { p_box: 'requests' });
      await x.c('sora', 'cm_dm_history', { p_thread: s.thread_id });
      await x.c('service', 'cm_dm_typing', { p_actor: x.u.sora, p_thread: s.thread_id });
      await x.c('service', 'cm_dm_request_answer', { p_actor: x.u.sora, p_thread: s.thread_id, p_answer: 'accept' });
      await text(x, 'sora', 'yuna', 'thank you so much');
      await x.c('yuna', 'cm_dm_history', { p_thread: s.thread_id });
      await x.c('yuna', 'cm_dm_inbox', { p_box: 'main' });
    },
  },
  {
    id: 'dm.request-two-bands', title: 'a request between two bands: the sender sees the same answer, the recipient sees nothing until a friend request is accepted',
    cast: [['ari', '18p'], ['tae', '15_17'], ['peer', '18p'], ['other', '18p']],
    async run(x) {
      // Two senders in the same state, one writing to a member of their band, one to a member of another band: the same answer, word for word.
      const same = await text(x, 'other', 'peer', 'hi, loved your quiz on the comeback');
      const cross = await text(x, 'ari', 'tae', 'hi, loved your quiz on the comeback');
      const roles = new Map([[x.u.other!, 'sender'], [x.u.ari!, 'sender'], [x.u.peer!, 'to'], [x.u.tae!, 'to']]);
      expect(neutral(seen(cross), roles)).toEqual(neutral(seen(same), roles));
      expect(cross.effects).toEqual({});
      expect(await text(x, 'ari', 'tae', 'are you there')).toMatchObject({ error: 'request_pending' });
      await x.c('ari', 'cm_dm_state', { p_other: x.u.tae });
      await x.c('ari', 'cm_dm_inbox', { p_box: 'main' });
      await x.c('ari', 'cm_dm_history', { p_thread: cross.thread_id });
      expect(await x.c('tae', 'cm_dm_unread', {})).toEqual({ messages: 0, requests: 0, friend_requests: 0 });
      expect(await x.c('tae', 'cm_dm_inbox', { p_box: 'requests' })).toEqual({ threads: [], next_cursor: null });
      await x.c('tae', 'cm_dm_state', { p_other: x.u.ari });
      await befriend(x, 'ari', 'tae');
      await x.c('tae', 'cm_dm_inbox', { p_box: 'main' });
      await x.c('ari', 'cm_dm_inbox', { p_box: 'main' });
      await x.c('tae', 'cm_dm_state', { p_other: x.u.ari });
    },
  },
  {
    id: 'dm.block-and-prefs', title: 'blocks and the message request setting give one neutral refusal',
    cast: [['yuna', '18p'], ['minho', '18p'], ['sora', '18p']],
    async run(x) {
      await x.c('service', 'cm_block', { p_actor: x.u.minho, p_other: x.u.yuna, p_kind: 'block', p_on: true });
      expect(await text(x, 'yuna', 'minho', 'hello there friend')).toMatchObject({ error: 'cannot_message' });
      expect(await text(x, 'minho', 'yuna', 'hello there friend')).toMatchObject({ error: 'blocked' });
      await x.c('yuna', 'cm_dm_state', { p_other: x.u.minho });
      await x.c('service', 'cm_dm_set_prefs', { p_actor: x.u.sora, p_message_requests: false });
      expect(await text(x, 'yuna', 'sora', 'hello there friend')).toMatchObject({ error: 'cannot_message' });
      await x.c('yuna', 'cm_dm_state', { p_other: x.u.sora });
      await x.c('service', 'cm_dm_search', { p_actor: x.u.yuna, p_q: 'mi' });
      await x.c('service', 'cm_dm_search', { p_actor: x.u.yuna, p_q: 'so' });
    },
  },
  {
    id: 'dm.request-decline-report', title: 'a request deleted, a request blocked, a message reported',
    cast: [['yuna', '18p'], ['sora', '18p'], ['jin', '18p']],
    async run(x) {
      const a = await text(x, 'yuna', 'sora', 'first message to sora here');
      await x.c('service', 'cm_dm_request_answer', { p_actor: x.u.sora, p_thread: a.thread_id, p_answer: 'delete' });
      await x.c('sora', 'cm_dm_inbox', { p_box: 'requests' });
      await x.c('yuna', 'cm_dm_history', { p_thread: a.thread_id });
      const b = await text(x, 'jin', 'sora', 'first message to sora from jin');
      expect(await x.c('service', 'cm_dm_report', { p_actor: x.u.jin, p_message: b.message.id, p_reason: 'insult' })).toMatchObject({ error: 'cannot_report_self' });
      await x.c('service', 'cm_dm_report', { p_actor: x.u.sora, p_message: b.message.id, p_reason: 'spam', p_block: true });
      expect(await x.c('service', 'cm_dm_report', { p_actor: x.u.sora, p_message: b.message.id, p_reason: 'spam' })).toMatchObject({ error: 'already_reported' });
      await x.c('sora', 'cm_dm_unread', {});
      await x.c('service', 'cm_dm_purge', {});
    },
  },
];
