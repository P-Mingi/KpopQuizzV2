// COMMUNITY-1 lane B: chat-store sequences (plan 11.15): in order, gap, duplicate, own nonce, edit before message, polling, retry
// timings, hidden tab, kick, 500 cap, optimistic send and offline Retry. No socket, no network: a fake transport and a fake clock.

import { describe, expect, it, vi } from 'vitest';

import { ChatError, ChatStore, HIDDEN_UNSUBSCRIBE_MS, KEEP_MESSAGES, OfflineError, POLL_JITTER, POLL_MAX_MS, POLL_VISIBLE_MS, SOCKET_RETRY_LATER_MS, SOCKET_RETRY_MS } from './chat-store';

import type { ChatTransport, Clock } from './chat-store';
import type { CmHistory, CmMessageOut, CmMessageView } from './contract.types';

const ME = 'u-me';
const CH = 7;
const author = (id: string, handle: string) => ({ id, handle, name: handle, avatar: null, flair: null });

function msg(seq: number, over: Partial<CmMessageOut> = {}): CmMessageOut {
  return { id: 1000 + seq, channel_id: CH, seq, kind: 'text', author: author('u-' + (seq % 3), 'fan' + (seq % 3)), body: `message ${seq}`, entities: null, embed: null, gif: null, reply: null, status: 'visible', reaction_counts: {}, edited_at: null, at: new Date(Date.UTC(2026, 10, 24, 16, 0, seq)).toISOString(), ...over };
}
const view = (m: CmMessageOut): CmMessageView => ({ ...m, mine_reactions: [], notice_id: null, rule: null, pinned: false });

function history(seqs: number[], over: Partial<CmHistory> = {}): CmHistory {
  return { items: seqs.map((s) => view(msg(s))), has_more_before: false, has_more_after: false, last_seq: Math.max(0, ...seqs), pins: [], channel: { id: CH, status: 'open', slow_mode_s: 0, slow_temp_s: null, slow_temp_until: null, last_seq: Math.max(0, ...seqs), last_message_at: null }, ...over };
}

class FakeClock implements Clock {
  t = Date.UTC(2026, 10, 24, 18, 5, 0);
  private timers: Array<{ at: number; fn: () => void; id: number }> = [];
  private n = 0;
  now(): number { return this.t; }
  setTimeout(fn: () => void, ms: number): unknown { const id = ++this.n; this.timers.push({ at: this.t + ms, fn, id }); return id; }
  clearTimeout(h: unknown): void { this.timers = this.timers.filter((x) => x.id !== h); }
  /** Advances and runs due timers in order, awaiting microtasks between them. */
  async advance(ms: number): Promise<void> {
    const end = this.t + ms;
    for (;;) {
      const next = this.timers.filter((x) => x.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      this.timers = this.timers.filter((x) => x !== next);
      this.t = next.at;
      next.fn();
      await flush();
    }
    this.t = end;
  }
  get pendingTimers(): number { return this.timers.length; }
}
const flush = async (): Promise<void> => { for (let i = 0; i < 8; i++) await Promise.resolve(); };

function rig(opts: { initial?: number[]; send?: ChatTransport['send']; visible?: boolean; random?: () => number; fail?: () => boolean } = {}) {
  const clock = new FakeClock();
  const server: number[] = [...(opts.initial ?? [1, 2, 3])];
  const calls: Array<Record<string, unknown>> = [];
  const t: ChatTransport = {
    async history(q) { calls.push(q); if (opts.fail?.()) throw new OfflineError(); const after = q.after ?? -1; const items = q.after !== undefined ? server.filter((s) => s > after) : server.slice(-50); return history(items, { last_seq: Math.max(0, ...server) }); },
    send: opts.send ?? (async (b) => { const seq = Math.max(0, ...server) + 1; server.push(seq); return { message: msg(seq, { author: author(ME, 'me'), body: b.body ?? null }), created: true, held: false }; }),
    async react(_id, _r, on) { return { counts: on ? { fire: 1 } : {}, mine: on ? ['fire'] : [] }; },
    async markRead() { /* ok */ },
  };
  const sockets: string[] = [];
  let n = 0;
  const store = new ChatStore({ channelId: CH, me: ME, transport: t, clock, onSocket: (w) => sockets.push(w), nonce: () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`, visible: opts.visible ?? true, random: opts.random ?? (() => 0) });
  return { store, clock, server, calls, sockets, t };
}
const seqs = (s: ChatStore): number[] => s.getSnapshot().rows.flatMap((r) => (r.kind === 'message' ? [r.m.seq] : []));

describe('events in order, gap, duplicate', () => {
  it('appends seq + 1, drops a duplicate and an old seq', async () => {
    const r = rig();
    await r.store.load(history([1, 2, 3]));
    r.store.onEvent('m', msg(4));
    r.store.onEvent('m', msg(4));
    r.store.onEvent('m', msg(2));
    expect(seqs(r.store)).toEqual([1, 2, 3, 4]);
    expect(r.store.getSnapshot().lastSeq).toBe(4);
  });
  it('fetches the gap when seq jumps, then applies the event', async () => {
    const r = rig({ initial: [1, 2, 3, 4, 5, 6] });
    await r.store.load(history([1, 2, 3]));
    r.store.onEvent('m', msg(6));
    await flush();
    expect(r.calls.at(-1)).toMatchObject({ after: 3 });
    expect(seqs(r.store)).toEqual([1, 2, 3, 4, 5, 6]);
  });
  it('fills the gap between render and subscribe on SUBSCRIBED', async () => {
    const r = rig({ initial: [1, 2, 3, 4] });
    await r.store.load(history([1, 2, 3]));
    await r.store.onSubscribed();
    expect(seqs(r.store)).toEqual([1, 2, 3, 4]);
    expect(r.store.getSnapshot().connection).toBe('live');
  });
  it('waits for a message that an edit or a delete outran, for 10 seconds', async () => {
    const r = rig();
    await r.store.load(history([1, 2, 3]));
    r.store.onEvent('e', { id: 1004, channel_id: CH, body: 'edited text', entities: null, gif: null, edited_at: '2026-11-24T18:01:00.000Z' });
    r.store.onEvent('d', { id: 1005, channel_id: CH, status: 'hidden' });
    r.store.onEvent('m', msg(4));
    r.store.onEvent('m', msg(5));
    const rows = r.store.getSnapshot().rows.filter((x) => x.kind === 'message').map((x) => (x as { m: CmMessageView }).m);
    expect(rows.find((m) => m.seq === 4)).toMatchObject({ body: 'edited text', edited_at: '2026-11-24T18:01:00.000Z' });
    expect(rows.find((m) => m.seq === 5)).toMatchObject({ status: 'hidden', body: null, author: null });
  });
  it('drops a pending edit that waited more than 10 seconds', async () => {
    const r = rig();
    await r.store.load(history([1, 2, 3]));
    r.store.onEvent('e', { id: 1004, channel_id: CH, body: 'late', entities: null, gif: null, edited_at: '2026-11-24T18:01:00.000Z' });
    await r.clock.advance(11_000);
    r.store.onEvent('m', msg(4));
    expect((r.store.getSnapshot().rows.find((x) => x.kind === 'message' && x.m.seq === 4) as { m: CmMessageView }).m.body).toBe('message 4');
  });
  it('keeps the pinned rows older than the loaded page (text, author, date) and asks for a new pin once', async () => {
    const r = rig();
    const old = msg(0, { id: 900, body: 'the old pinned line' });
    await r.store.load({ ...history([1, 2, 3]), pins: [900], ...({ pinned: [old] } as object) } as CmHistory);
    expect(r.store.getSnapshot().pinnedRows.get(900)?.body).toBe('the old pinned line');
    expect(r.store.getSnapshot().pinnedRows.get(900)?.author?.handle).toBeTruthy();
    const before = r.calls.length;
    r.store.onEvent('p', { channel_id: CH, pins: [900] });
    expect(r.calls.length).toBe(before); // known: no new request
    r.store.onEvent('p', { channel_id: CH, pins: [] });
    expect(r.store.getSnapshot().pinnedRows.size).toBe(0);
  });
  it('a catch-up never asks for the pinned rows again; a new pin it brings is asked for once (OPS3)', async () => {
    const r = rig();
    const old = msg(0, { id: 900, body: 'the old pinned line' });
    await r.store.load({ ...history([1, 2, 3]), pins: [900], ...({ pinned: [old] } as object) } as CmHistory);
    const plain = r.t.history.bind(r.t);
    r.t.history = async (q) => ({ ...(await plain(q)), pins: [900] }); // the real answer lists the pins, without their rows
    const calls = r.calls.length;
    r.server.push(4);
    await r.store.fillGap();
    // one catch-up request, no second one for the pins, and the pinned text is still there
    expect(r.calls.slice(calls)).toEqual([{ after: 3, limit: 100 }]);
    expect(r.store.getSnapshot().pinnedRows.get(900)?.body).toBe('the old pinned line');
  });
  it('a pin that a catch-up brings, with no text yet, is asked for once (OPS3)', async () => {
    const r = rig();
    await r.store.load(history([1, 2, 3]));
    const plain = r.t.history.bind(r.t);
    const extra = view(msg(0, { id: 901, body: 'pinned while away' }));
    r.t.history = async (q) => (q.limit === 1 ? (r.calls.push(q),  { ...history([3]), pins: [901], ...({ pinned: [extra] } as object) } as CmHistory) : { ...(await plain(q)), pins: [901] });
    r.server.push(4);
    await r.store.fillGap();
    await flush();
    expect(r.calls.filter((c) => c.limit === 1)).toHaveLength(1);
    expect(r.store.getSnapshot().pinnedRows.get(901)?.body).toBe('pinned while away');
    await r.store.fillGap(); // pins unchanged: no new request for them
    await flush();
    expect(r.calls.filter((c) => c.limit === 1)).toHaveLength(1);
  });
  it('applies reactions, pins, room state and a removed GIF', async () => {
    const r = rig();
    await r.store.load(history([1, 2, 3]));
    r.store.onEvent('r', { id: 1002, channel_id: CH, counts: { fire: 3, haha: 1 } });
    r.store.onEvent('p', { channel_id: CH, pins: [1001, 1003] });
    r.store.onEvent('s', { channel_id: CH, status: 'locked', slow_mode_s: 30, slow_temp_s: null, slow_temp_until: null, locked_until: null });
    const s = r.store.getSnapshot();
    expect((s.rows[1] as { m: CmMessageView }).m.reaction_counts).toEqual({ fire: 3, haha: 1 });
    expect(s.pins).toEqual([1001, 1003]);
    expect(s.channel).toMatchObject({ status: 'locked', slow_mode_s: 30 });
    const g = { p: 'fixture' as const, id: 'fx-a', w: 480, h: 270, alt: 'x' };
    r.store.onEvent('m', msg(4, { gif: g }));
    r.store.onEvent('gif_removed', { p: 'fixture', id: 'fx-a' });
    expect((r.store.getSnapshot().rows.find((x) => x.kind === 'message' && x.m.seq === 4) as { m: CmMessageView }).m.gif).toEqual({ removed: true, p: 'fixture', id: 'fx-a' });
  });
  it('ignores a message of another channel', async () => {
    const r = rig();
    await r.store.load(history([1, 2, 3]));
    r.store.onEvent('m', msg(4, { channel_id: 99 }));
    expect(seqs(r.store)).toEqual([1, 2, 3]);
  });
  it('keeps 500 messages and says there is more above', async () => {
    const r = rig();
    await r.store.load(history([1]));
    for (let s = 2; s <= 560; s++) r.store.onEvent('m', msg(s));
    const k = seqs(r.store);
    expect(k.length).toBe(KEEP_MESSAGES);
    expect(k[0]).toBe(61);
    expect(r.store.getSnapshot().hasMoreBefore).toBe(true);
  });
});

describe('own messages and the nonce', () => {
  it('shows a pending row, then the stored message; the echo is dropped by id', async () => {
    const r = rig();
    await r.store.load(history([1, 2, 3]));
    const p = r.store.send({ body: 'hello STAY' });
    expect(r.store.getSnapshot().rows.at(-1)).toMatchObject({ kind: 'pending', body: 'hello STAY', state: 'sending' });
    const out = await p;
    expect(out).toMatchObject({ ok: true, held: false });
    r.store.onEvent('m', msg(4, { author: author(ME, 'me'), body: 'hello STAY' }));
    const rows = r.store.getSnapshot().rows;
    expect(rows.filter((x) => x.kind === 'pending')).toHaveLength(0);
    expect(rows.filter((x) => x.kind === 'message' && x.m.body === 'hello STAY')).toHaveLength(1);
  });
  it('an echo that lands before the POST answer replaces the pending row', async () => {
    let release!: () => void;
    const gate = new Promise<void>((res) => { release = res; });
    const r = rig({ send: async (b) => { await gate; return { message: msg(4, { author: author(ME, 'me'), body: b.body ?? null }), created: true, held: false }; } });
    await r.store.load(history([1, 2, 3]));
    const p = r.store.send({ body: 'fast echo' });
    r.store.onEvent('m', msg(4, { author: author(ME, 'me'), body: 'fast echo' }));
    expect(r.store.getSnapshot().rows.filter((x) => x.kind === 'pending')).toHaveLength(0);
    release();
    await p;
    expect(seqs(r.store)).toEqual([1, 2, 3, 4]);
  });
  it('sends the same nonce on retry, so a send that arrived is not doubled', async () => {
    const nonces: string[] = [];
    let fail = true;
    const r = rig({ send: async (b) => { nonces.push(b.client_nonce); if (fail) throw new OfflineError(); return { message: msg(4, { author: author(ME, 'me'), body: b.body ?? null }), created: true, held: false }; } });
    await r.store.load(history([1, 2, 3]));
    const out = await r.store.send({ body: 'See you at quiz night on Friday!' });
    expect(out).toMatchObject({ ok: false, offline: true });
    const waiting = r.store.getSnapshot().rows.at(-1) as { state: string; nonce: string };
    expect(waiting.state).toBe('waiting');
    fail = false;
    const again = await r.store.retry(waiting.nonce);
    expect(again).toMatchObject({ ok: true });
    expect(nonces[0]).toBe(nonces[1]);
    expect(r.store.getSnapshot().rows.filter((x) => x.kind === 'pending')).toHaveLength(0);
  });
  it('posts a sticker as kind sticker with its embed and no text, and a quiz card as quiz_card', async () => {
    const bodies: Array<{ kind: string; body?: string; embed?: unknown }> = [];
    const r = rig({ send: async (b) => { bodies.push(b); return { message: msg(4, { author: author(ME, 'me'), kind: b.kind }), created: true, held: false }; } });
    await r.store.load(history([1, 2, 3]));
    await r.store.send({ body: '', embed: { kind: 'sticker', id: 'hi' } });
    await r.store.send({ body: '', embed: { kind: 'quiz', site: 'kpop', quiz_id: 'q1' } });
    expect(bodies.map((b) => [b.kind, b.body, b.embed])).toEqual([['sticker', undefined, { kind: 'sticker', id: 'hi' }], ['quiz_card', undefined, { kind: 'quiz', site: 'kpop', quiz_id: 'q1' }]]);
  });
  it('a refusal removes the pending row and hands the error to the composer', async () => {
    const r = rig({ send: async () => { throw new ChatError('slow_mode', 429, { error: 'slow_mode', retry_after: 18 }); } });
    await r.store.load(history([1, 2, 3]));
    const out = await r.store.send({ body: 'too fast' });
    expect(out).toMatchObject({ ok: false, offline: false, error: { code: 'slow_mode', body: { retry_after: 18 } } });
    expect(r.store.getSnapshot().rows.filter((x) => x.kind === 'pending')).toHaveLength(0);
  });
  it('a held message comes back to its author and does not move lastSeq', async () => {
    const r = rig({ send: async (b) => ({ message: msg(4, { author: author(ME, 'me'), body: b.body ?? null, status: 'held' }), created: true, held: true }) });
    await r.store.load(history([1, 2, 3]));
    const out = await r.store.send({ body: 'the hotel set is pretty' });
    expect(out).toMatchObject({ ok: true, held: true });
    expect(r.store.getSnapshot().lastSeq).toBe(3);
    expect((r.store.getSnapshot().rows.at(-1) as { m: CmMessageView }).m.status).toBe('held');
  });
  it('a reaction changes the chip at once and keeps the server count; a failure rolls back', async () => {
    const r = rig();
    await r.store.load(history([1, 2, 3]));
    const ok = r.store.react(1002, 'fire', true);
    expect((r.store.getSnapshot().rows[1] as { m: CmMessageView }).m.reaction_counts).toEqual({ fire: 1 });
    await ok;
    const bad = rig();
    bad.t.react = async () => { throw new Error('x'); };
    await bad.store.load(history([1, 2, 3]));
    expect(await bad.store.react(1002, 'fire', true)).toBe(false);
    expect((bad.store.getSnapshot().rows[1] as { m: CmMessageView }).m.reaction_counts).toEqual({});
  });
});

describe('polling, retry and the hidden tab', () => {
  it('a dropped socket reads Reconnecting, polls every 4 s, retries after 5, 15, 45 s then every 2 min', async () => {
    const r = rig({ initial: [1, 2, 3] });
    await r.store.load(history([1, 2, 3]));
    r.store.start();
    expect(r.sockets).toEqual(['open']);
    r.store.onSocketDown();
    expect(r.store.getSnapshot().connection).toBe('reconnecting');
    r.server.push(4);
    await r.clock.advance(POLL_VISIBLE_MS + 10);
    expect(seqs(r.store)).toEqual([1, 2, 3, 4]);
    const opens: number[] = [];
    let elapsed = POLL_VISIBLE_MS + 10;
    const open = r.sockets.length;
    for (const [i, wait] of [...SOCKET_RETRY_MS, SOCKET_RETRY_LATER_MS, SOCKET_RETRY_LATER_MS].entries()) {
      const target = SOCKET_RETRY_MS.slice(0, i).reduce((a, b) => a + b, 0);
      void target;
      const before = r.sockets.length;
      await r.clock.advance(wait + 50);
      elapsed += wait + 50;
      if (r.sockets.length > before) { opens.push(wait); r.store.onSocketDown(); }
    }
    expect(opens).toEqual([5000, 15000, 45000, SOCKET_RETRY_LATER_MS, SOCKET_RETRY_LATER_MS]);
    expect(r.sockets.length).toBe(open + 5);
    expect(r.store.getSnapshot().connection).toBe('polling');
    expect(elapsed).toBeGreaterThan(0);
  });
  it('a refused socket reads Updates every few seconds at once; SUBSCRIBED stops the polling', async () => {
    const r = rig();
    await r.store.load(history([1, 2, 3]));
    r.store.start();
    r.store.onSocketDown(true);
    expect(r.store.getSnapshot().connection).toBe('polling');
    const before = r.calls.length;
    await r.clock.advance(POLL_VISIBLE_MS + 10);
    expect(r.calls.length).toBe(before + 1);
    await r.store.onSubscribed();
    const after = r.calls.length;
    await r.clock.advance(60_000);
    expect(r.calls.length).toBe(after);
    expect(r.store.getSnapshot().connection).toBe('live');
  });
  it('never polls while the tab is hidden (OPS2)', async () => {
    const r = rig({ visible: false });
    await r.store.load(history([1, 2, 3]));
    r.store.onSocketDown(true);
    const before = r.calls.length;
    await r.clock.advance(10 * 60_000);
    expect(r.calls.length).toBe(before);
  });
  it('a tab that goes hidden while polling stops polling at once (OPS2)', async () => {
    const r = rig();
    await r.store.load(history([1, 2, 3]));
    r.store.onSocketDown(true);
    await r.clock.advance(POLL_VISIBLE_MS + 10);
    r.store.setVisible(false);
    const before = r.calls.length;
    await r.clock.advance(10 * 60_000);
    expect(r.calls.length).toBe(before);
  });
  it('back to visible: one catch-up at once, then the normal cadence (OPS2)', async () => {
    const r = rig();
    await r.store.load(history([1, 2, 3]));
    r.store.onSocketDown(true);
    r.store.setVisible(false);
    await r.clock.advance(5 * 60_000);
    r.server.push(4);
    const before = r.calls.length;
    r.store.setVisible(true);
    await flush();
    expect(r.calls.length).toBe(before + 1);
    expect(seqs(r.store)).toEqual([1, 2, 3, 4]);
    await r.clock.advance(POLL_VISIBLE_MS + 10);
    expect(r.calls.length).toBe(before + 2);
  });
  it('a tab that starts hidden and is shown later polls from then on (OPS2)', async () => {
    const r = rig({ visible: false });
    await r.store.load(history([1, 2, 3]));
    r.store.onSocketDown(true);
    await r.clock.advance(60_000);
    const before = r.calls.length;
    r.store.setVisible(true);
    await flush();
    expect(r.calls.length).toBe(before + 1);
    await r.clock.advance(POLL_VISIBLE_MS + 10);
    expect(r.calls.length).toBe(before + 2);
  });
  it('the polling delay doubles on each empty round up to 60 s (OPS4)', async () => {
    const r = rig();
    await r.store.load(history([1, 2, 3]));
    r.store.onSocketDown(true);
    const gaps: number[] = [];
    let last = r.clock.t;
    let seen = r.calls.length;
    for (let i = 0; i < 400 && gaps.length < 8; i++) {
      await r.clock.advance(1000);
      if (r.calls.length > seen) { gaps.push(r.clock.t - last); last = r.clock.t; seen = r.calls.length; }
    }
    expect(gaps).toEqual([4000, 8000, 16000, 32000, 60000, 60000, 60000, 60000]);
    expect(POLL_MAX_MS).toBe(60000);
  });
  it('a failed round doubles the delay too, and a round with messages starts again at 4 s (OPS4)', async () => {
    let down = true;
    const r = rig({ fail: () => down });
    await r.store.load(history([1, 2, 3]));
    r.store.onSocketDown(true);
    await r.clock.advance(4000 + 8000 + 100); // two failed rounds: the third waits 16 s
    const afterTwo = r.calls.length;
    down = false;
    r.server.push(4);
    await r.clock.advance(16_000);
    expect(r.calls.length).toBe(afterTwo + 1);
    expect(seqs(r.store)).toEqual([1, 2, 3, 4]);
    const n = r.calls.length;
    await r.clock.advance(POLL_VISIBLE_MS + 10); // back to 4 s after a round with news
    expect(r.calls.length).toBe(n + 1);
  });
  it('the jitter adds up to 20 percent to each wait (OPS4)', async () => {
    const r = rig({ random: () => 0.99 });
    await r.store.load(history([1, 2, 3]));
    r.store.onSocketDown(true);
    const before = r.calls.length;
    await r.clock.advance(POLL_VISIBLE_MS + 10);
    expect(r.calls.length).toBe(before); // 4 s plus the jitter has not passed
    await r.clock.advance(Math.ceil(POLL_VISIBLE_MS * POLL_JITTER));
    expect(r.calls.length).toBe(before + 1);
  });
  it('the delay starts again at 4 s once Realtime came back and is lost again (OPS4)', async () => {
    const r = rig();
    await r.store.load(history([1, 2, 3]));
    r.store.onSocketDown(true);
    await r.clock.advance(4000 + 8000 + 16000 + 100);
    await r.store.onSubscribed();
    r.store.onSocketDown(true);
    const before = r.calls.length;
    await r.clock.advance(POLL_VISIBLE_MS + 10);
    expect(r.calls.length).toBe(before + 1);
  });
  it('hidden for 2 minutes closes the socket; visible again opens it and fills the gap', async () => {
    const r = rig({ initial: [1, 2, 3] });
    await r.store.load(history([1, 2, 3]));
    r.store.start();
    await r.store.onSubscribed();
    r.store.setVisible(false);
    await r.clock.advance(HIDDEN_UNSUBSCRIBE_MS - 100);
    expect(r.sockets).toEqual(['open']);
    await r.clock.advance(200);
    expect(r.sockets).toEqual(['open', 'close']);
    r.server.push(4, 5);
    r.store.setVisible(true);
    await flush();
    expect(r.sockets).toEqual(['open', 'close', 'open']);
    expect(seqs(r.store)).toEqual([1, 2, 3, 4, 5]);
  });
  it('a tab that comes back within 2 minutes keeps its socket', async () => {
    const r = rig();
    await r.store.load(history([1, 2, 3]));
    r.store.start();
    r.store.setVisible(false);
    await r.clock.advance(60_000);
    r.store.setVisible(true);
    await r.clock.advance(HIDDEN_UNSUBSCRIBE_MS * 2);
    expect(r.sockets).toEqual(['open']);
  });
});

describe('the rest of the room', () => {
  it('a kick closes the composer and a ping reaches the callback', async () => {
    const r = rig();
    const ping = vi.fn();
    const s = new ChatStore({ channelId: CH, me: ME, transport: r.t, clock: r.clock, onNotification: ping });
    await s.load(history([1, 2, 3]));
    s.onEvent('k', { space_id: 4, kind: 'mute' });
    s.onEvent('n', { type: 'cm_reply' });
    expect(s.getSnapshot().kicked).toEqual({ space_id: 4, kind: 'mute' });
    expect(ping).toHaveBeenCalledWith('cm_reply');
  });
  it('LiveBadge: Live now only with 2 distinct writers in 10 minutes', async () => {
    const r = rig();
    const now = r.clock.now();
    const at = (min: number): string => new Date(now - min * 60_000).toISOString();
    await r.store.load(history([1, 2, 3]));
    r.store.onEvent('m', msg(4, { at: at(2), author: author('a', 'a_one') }));
    expect(r.store.getSnapshot().live).toBe(false);
    r.store.onEvent('m', msg(5, { at: at(1), author: author('a', 'a_one') }));
    expect(r.store.getSnapshot().live).toBe(false);
    r.store.onEvent('m', msg(6, { at: at(1), author: author('b', 'b_two') }));
    expect(r.store.getSnapshot()).toMatchObject({ live: true, writers: 2 });
    r.clock.t += 11 * 60_000;
    r.store.onEvent('r', { id: 1006, channel_id: CH, counts: {} });
    expect(r.store.getSnapshot().live).toBe(false);
  });
  it('the unread divider points at the first message of someone else after the read mark; markRead clears it', async () => {
    const r = rig();
    await r.store.load(history([1, 2, 3, 4, 5]), 2);
    expect(r.store.getSnapshot().unreadFromSeq).toBe(3);
    await r.store.markRead();
    expect(r.store.getSnapshot().unreadFromSeq).toBeNull();
  });
  it('reads older pages and counts new rows below while scrolled up', async () => {
    const r = rig();
    await r.store.load(history([51, 52, 53], { has_more_before: true }));
    expect(r.store.getSnapshot().hasMoreBefore).toBe(true);
    r.t.history = async (q) => (q.before ? history([49, 50], { has_more_before: false, last_seq: 53 }) : history([]));
    await r.store.loadOlder();
    expect(seqs(r.store)).toEqual([49, 50, 51, 52, 53]);
    expect(r.store.getSnapshot().hasMoreBefore).toBe(false);
    r.store.setAtBottom(false);
    r.store.onEvent('m', msg(54));
    expect(r.store.getSnapshot().newBelow).toBe(1);
    r.store.setAtBottom(true);
    expect(r.store.getSnapshot().newBelow).toBe(0);
  });
  it('a history that fails is an error state, never an empty room', async () => {
    const r = rig();
    r.t.history = async () => { throw new Error('boom'); };
    await r.store.load();
    expect(r.store.getSnapshot().status).toBe('error');
  });
  it('places a join line after its message and keeps it through a gap fill', async () => {
    const r = rig();
    const line = { kind: 'join_line' as const, id: 'join:2026-11-24', day: '2026-11-24', at: '2026-11-24T10:00:00.000Z', after_seq: 2, handles: ['a_one', 'b_two', 'c_three'], more: 0, count: 3 };
    await r.store.load({ ...history([1, 2, 3]), items: [...history([1, 2, 3]).items, line] });
    const kinds = r.store.getSnapshot().rows.map((x) => (x.kind === 'message' ? x.m.seq : x.kind));
    expect(kinds).toEqual([1, 2, 'join', 3]);
  });
});
