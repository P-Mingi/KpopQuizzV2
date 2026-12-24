// COMMUNITY-1 lane B (plan 11.5, the client protocol): one store per room, no React, no socket, so a unit test drives it with a
// fake transport and a fake clock. The island (components/community/cm/chat/chat-room.tsx) binds it with useSyncExternalStore.
//
// 1. The page gives the last 50 messages; the store keeps `lastSeq`.            2. The island subscribes the topics (realtime-client.ts).
// 3. On SUBSCRIBED: fetch `after_seq = lastSeq` (the gap between render and subscribe).
// 4. On `m`: seq == lastSeq + 1 appends; seq > lastSeq + 1 fetches the gap; seq <= lastSeq is a duplicate and is dropped.
//    An edit or a delete for an unknown id waits 10 s in a small pending map.
// 5. Own messages: an optimistic row keyed by `client_nonce`, replaced by the POST answer; the echo is dropped by id.
// 6. Socket refused or lost: poll `after_seq` while the tab is visible, never while it is hidden (CM-1b OPS2). The delay starts at 4 s, doubles on
//    each empty or failed round up to 60 s, carries a small random jitter, and starts again at 4 s when a round brings messages, when the
//    socket comes back (OPS4) or when the tab returns (one catch-up, then the normal cadence). Retry the socket after 5, 15, 45 s, then every 2 min.
// 7. Hidden for 2 minutes: unsubscribe. Visible again: subscribe and fill the gap.
// 8. `k` on the personal topic: a mute, a ban or a lift closes the composer or leaves the room.
// 9. At most 500 messages kept per room; the list virtualises above 200 rows.

import type {
  CmHistory, CmHistoryItem, CmJoinLine, CmMessageOut, CmMessageView, GifInput, Id, Iso, RtEvents, SendBody, CmErrorBody,
} from './contract.types';
import type { Reaction, SanctionKind } from './types';
import type { CmEmbed } from './contract.types';

export const KEEP_MESSAGES = 500;
export const VIRTUALISE_ABOVE = 200;
export const POLL_VISIBLE_MS = 4000;
/** The longest wait between two polls (CM-1b OPS4). */
export const POLL_MAX_MS = 60000;
/** Share of the delay added at random so a room full of clients does not poll in step: the delay is `d` to `d * (1 + POLL_JITTER)`. */
export const POLL_JITTER = 0.2;
export const SOCKET_RETRY_MS: readonly number[] = [5000, 15000, 45000];
export const SOCKET_RETRY_LATER_MS = 120000;
export const HIDDEN_UNSUBSCRIBE_MS = 120000;
export const PENDING_EVENT_MS = 10000;
export const LIVE_WINDOW_MS = 10 * 60 * 1000;
export const LIVE_WRITERS = 2;

export type Connection = 'connecting' | 'live' | 'reconnecting' | 'polling';

/** The wire to the routes. The island implements it with fetch; a test with a fake. A thrown error is "offline". */
export interface ChatTransport {
  history(q: { before?: number; after?: number; around?: number; limit?: number }): Promise<CmHistory>;
  send(body: SendBody): Promise<{ message: CmMessageOut; created: boolean; held: boolean; care?: boolean }>;
  react(id: Id, reaction: Reaction, on: boolean): Promise<{ counts: CmMessageOut['reaction_counts']; mine: Reaction[] }>;
  markRead(seq: number): Promise<void>;
}

/** A refusal of a route, as the composer reads it. */
export class ChatError extends Error {
  constructor(readonly code: string, readonly status: number, readonly body: CmErrorBody & Record<string, unknown> = { error: code as never }) { super(code); }
}
/** The network is down: nothing reached the server. */
export class OfflineError extends Error { constructor() { super('offline'); } }

export interface Clock {
  now(): number;
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(h: unknown): void;
}
export const realClock: Clock = { now: () => Date.now(), setTimeout: (fn, ms) => setTimeout(fn, ms), clearTimeout: (h) => clearTimeout(h as never) };

export interface PendingRow {
  kind: 'pending';
  key: string;
  nonce: string;
  body: string;
  gif: (GifInput & { w?: number; h?: number }) | null;
  embed: CmEmbed | null;
  reply_to: Id | null;
  /** `sending`: in flight. `waiting`: offline, the text waits here with Retry. */
  state: 'sending' | 'waiting';
  at: Iso;
}
export interface MessageRow { kind: 'message'; key: string; m: CmMessageView }
export interface JoinRow { kind: 'join'; key: string; line: CmJoinLine }
export type Row = MessageRow | JoinRow | PendingRow;

export interface Snapshot {
  status: 'loading' | 'ready' | 'error';
  rows: Row[];
  connection: Connection;
  pins: Id[];
  /** The pinned messages older than the loaded rows (text, author, date), loaded with the pins. */
  pinnedRows: ReadonlyMap<Id, CmMessageView>;
  channel: CmHistory['channel'] | null;
  hasMoreBefore: boolean;
  /** The seq of the first message the reader has not seen, for the divider. Null: none. */
  unreadFromSeq: number | null;
  lastSeq: number;
  /** A kick (mute, ban or lift) came on the personal topic. */
  kicked: { space_id: Id | null; kind: SanctionKind | 'lift' } | null;
  /** Distinct writers in the last 10 minutes and the time of the last message (the LiveBadge). */
  writers: number;
  lastMessageAt: Iso | null;
  live: boolean;
  /** Scrolled away from the bottom: new rows arrive silently and "Jump to latest" shows. */
  newBelow: number;
  /** The reader is at the bottom of the list (no "Jump to latest"). */
  atBottom: boolean;
}

export type SendOutcome =
  | { ok: true; message: CmMessageOut; held: boolean; care: boolean }
  | { ok: false; offline: true; nonce: string }
  | { ok: false; offline: false; error: ChatError };

export interface StoreOptions {
  channelId: Id;
  me: string;
  transport: ChatTransport;
  clock?: Clock;
  /** Called when the store wants the socket (re)opened or closed. The island wires realtime-client to it. */
  onSocket?(want: 'open' | 'close'): void;
  /** A `n` ping on the personal topic. */
  onNotification?(type: string): void;
  /** Page visibility; the island reports changes through `setVisible`. */
  visible?: boolean;
  /** A number in [0, 1) for the poll jitter. Default Math.random; a test gives a fixed one. */
  random?(): number;
  nonce?(): string;
}

type Listener = () => void;

const seqOf = (r: Row): number => (r.kind === 'message' ? r.m.seq : r.kind === 'join' ? r.line.after_seq + 0.5 : Number.MAX_SAFE_INTEGER);

function newNonce(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  const h = () => Math.floor(Math.random() * 0x10000).toString(16).padStart(4, '0');
  return `${h()}${h()}-${h()}-4${h().slice(1)}-8${h().slice(1)}-${h()}${h()}${h()}`;
}

export class ChatStore {
  private readonly clock: Clock;
  private readonly t: ChatTransport;
  private messages = new Map<number, CmMessageView>();
  private lines = new Map<string, CmJoinLine>();
  private pending: PendingRow[] = [];
  private lastSeq = 0;
  private status: Snapshot['status'] = 'loading';
  private connection: Connection = 'connecting';
  private pins: Id[] = [];
  private pinnedRows = new Map<Id, CmMessageView>();
  private channel: CmHistory['channel'] | null = null;
  private hasMoreBefore = false;
  private unreadFromSeq: number | null = null;
  private kicked: Snapshot['kicked'] = null;
  private newBelow = 0;
  private atBottom = true;
  private visible: boolean;
  private listeners = new Set<Listener>();
  private snap: Snapshot | null = null;
  private waitingEvents = new Map<number, Array<{ at: number; apply: (m: CmMessageView) => CmMessageView }>>();
  private gapFetch: Promise<void> | null = null;
  private pollTimer: unknown = null;
  private pollGen = 0;
  private pollMs = POLL_VISIBLE_MS;
  private gapFailed = false;
  private retryTimer: unknown = null;
  private hiddenTimer: unknown = null;
  private retryIndex = 0;
  private socketWanted = false;
  private disposed = false;

  constructor(private readonly o: StoreOptions) {
    this.clock = o.clock ?? realClock;
    this.t = o.transport;
    this.visible = o.visible ?? true;
  }

  // ---- subscription for React (useSyncExternalStore)
  subscribe = (l: Listener): (() => void) => { this.listeners.add(l); return () => { this.listeners.delete(l); }; };
  getSnapshot = (): Snapshot => {
    if (this.snap) return this.snap;
    const rows: Row[] = [];
    for (const m of [...this.messages.values()].sort((a, b) => a.seq - b.seq)) rows.push({ kind: 'message', key: `m${m.id}`, m });
    for (const l of this.lines.values()) rows.push({ kind: 'join', key: l.id, line: l });
    rows.sort((a, b) => seqOf(a) - seqOf(b));
    rows.push(...this.pending);
    const cutoff = this.clock.now() - LIVE_WINDOW_MS;
    const recent = [...this.messages.values()].filter((m) => m.kind !== 'system' && m.status === 'visible' && m.author && Date.parse(m.at) >= cutoff);
    const writers = new Set(recent.map((m) => m.author!.id)).size;
    const last = [...this.messages.values()].filter((m) => m.status === 'visible' && m.kind !== 'system').sort((a, b) => b.seq - a.seq)[0] ?? null;
    this.snap = {
      status: this.status, rows, connection: this.connection, pins: this.pins, pinnedRows: this.pinnedRows, channel: this.channel, hasMoreBefore: this.hasMoreBefore,
      unreadFromSeq: this.unreadFromSeq, lastSeq: this.lastSeq, kicked: this.kicked, writers, lastMessageAt: last ? last.at : this.channel?.last_message_at ?? null,
      live: writers >= LIVE_WRITERS, newBelow: this.newBelow, atBottom: this.atBottom,
    };
    return this.snap;
  };
  private emit(): void { this.snap = null; for (const l of this.listeners) l(); }

  // ---- loading
  /** Starts from the history the page rendered (no fetch) or fetches the last page. */
  async load(initial?: CmHistory, lastReadSeq: number | null = null): Promise<void> {
    try {
      const h = initial ?? await this.t.history({ limit: 50 });
      this.apply(h, 'replace');
      this.status = 'ready';
      if (lastReadSeq !== null) {
        const first = [...this.messages.values()].filter((m) => m.seq > lastReadSeq && m.author?.id !== this.o.me && m.status !== 'held').sort((a, b) => a.seq - b.seq)[0];
        this.unreadFromSeq = first ? first.seq : null;
      }
    } catch {
      this.status = 'error';
    }
    this.emit();
  }

  private apply(h: CmHistory, mode: 'replace' | 'merge' | 'older'): void {
    if (mode === 'replace') { this.messages.clear(); this.lines.clear(); }
    for (const it of h.items) this.put(it);
    if (mode !== 'older') {
      this.lastSeq = Math.max(this.lastSeq, h.last_seq, ...[...this.messages.keys()].map((id) => this.messages.get(id)!.seq));
      this.pins = h.pins;
      this.channel = h.channel;
      this.takePinned((h as CmHistory & { pinned?: CmMessageOut[] }).pinned);
    }
    if (mode === 'replace' || mode === 'older') this.hasMoreBefore = h.has_more_before;
    this.trim();
  }

  private put(it: CmHistoryItem): void {
    if ('kind' in it && it.kind === 'join_line') { this.lines.set(it.id, it); return; }
    const m = it as CmMessageView;
    const known = this.messages.get(m.id);
    const next = known ? { ...m, mine_reactions: m.mine_reactions ?? known.mine_reactions } : m;
    this.messages.set(m.id, this.drainWaiting(next));
    // An own message that came back from the server replaces the optimistic row that carries the same text.
    if (m.author?.id === this.o.me) this.adoptPending(m);
  }

  private adoptPending(m: CmMessageView): void {
    const i = this.pending.findIndex((p) => (p.body.trim() === (m.body ?? '').trim()) && (p.gif?.id ?? null) === (m.gif && !('removed' in m.gif) ? m.gif.id : null) && p.state === 'sending');
    if (i >= 0) this.pending.splice(i, 1);
  }

  private drainWaiting(m: CmMessageView): CmMessageView {
    const w = this.waitingEvents.get(m.id);
    if (!w) return m;
    this.waitingEvents.delete(m.id);
    return w.reduce((acc, e) => e.apply(acc), m);
  }

  /** Keeps the pinned rows the history sent along (the ones not in the loaded page) and drops the ones no longer pinned. */
  private takePinned(rows: CmMessageOut[] | undefined): void {
    const next = new Map<Id, CmMessageView>();
    for (const r of rows ?? []) if (this.pins.includes(r.id)) next.set(r.id, { ...r, mine_reactions: [], notice_id: null, rule: null, pinned: true });
    for (const [id, m] of this.pinnedRows) if (this.pins.includes(id) && !next.has(id) && rows === undefined) next.set(id, m);
    this.pinnedRows = next;
  }
  /** A pin came on the room topic: when it is older than the loaded rows its text is asked for once (the history answer carries the pinned rows). */
  private pullPinned(): void {
    this.pinnedRows = new Map([...this.pinnedRows].filter(([id]) => this.pins.includes(id)));
    if (!this.pins.some((id) => !this.messages.has(id) && !this.pinnedRows.has(id))) return;
    void this.t.history({ limit: 1 }).then((h) => {
      if (this.disposed) return;
      const keep = new Map(this.pinnedRows);
      for (const r of (h as CmHistory & { pinned?: CmMessageOut[] }).pinned ?? []) if (this.pins.includes(r.id)) keep.set(r.id, { ...r, mine_reactions: [], notice_id: null, rule: null, pinned: true });
      this.pinnedRows = keep; this.emit();
    }).catch(() => { /* the bar shows the pin without its text until the next load */ });
  }

  private trim(): void {
    if (this.messages.size <= KEEP_MESSAGES) return;
    const keep = [...this.messages.values()].sort((a, b) => b.seq - a.seq).slice(0, KEEP_MESSAGES);
    const floor = keep[keep.length - 1]!.seq;
    this.messages = new Map(keep.map((m) => [m.id, m]));
    for (const [id, l] of this.lines) if (l.after_seq < floor) this.lines.delete(id);
    this.hasMoreBefore = true;
  }

  async loadOlder(): Promise<void> {
    const first = [...this.messages.values()].sort((a, b) => a.seq - b.seq)[0];
    if (!first || !this.hasMoreBefore) return;
    try { this.apply(await this.t.history({ before: first.seq, limit: 50 }), 'older'); } catch { /* the button stays */ }
    this.emit();
  }

  /** "Jump to reply": loads around a seq (the quote of an older message). */
  async loadAround(seq: number): Promise<void> {
    try { const h = await this.t.history({ around: seq }); this.apply(h, 'merge'); this.hasMoreBefore = h.has_more_before; } catch { /* stays */ }
    this.emit();
  }

  // ---- realtime
  /** The socket says SUBSCRIBED: the gap between the render and now is filled. */
  async onSubscribed(): Promise<void> {
    this.connection = 'live';
    this.retryIndex = 0;
    this.clearRetry();
    this.stopPolling();
    this.pollMs = POLL_VISIBLE_MS; // Realtime is back: the next time it is lost the polling starts again at 4 s
    this.emit();
    await this.fillGap();
  }

  /** CHANNEL_ERROR, TIMED_OUT or a refused socket: poll, and retry the socket later. */
  onSocketDown(refused = false): void {
    if (this.disposed) return;
    this.connection = refused || this.retryIndex > 0 ? 'polling' : 'reconnecting';
    // A first loss reads "Reconnecting"; once the socket was refused, or after the first retry failed, "Updates every few seconds".
    if (this.retryIndex >= 1) this.connection = 'polling';
    this.startPolling();
    this.scheduleRetry();
    this.emit();
  }

  private scheduleRetry(): void {
    if (this.retryTimer !== null || this.disposed) return;
    const ms = this.retryIndex < SOCKET_RETRY_MS.length ? SOCKET_RETRY_MS[this.retryIndex]! : SOCKET_RETRY_LATER_MS;
    this.retryTimer = this.clock.setTimeout(() => {
      this.retryTimer = null;
      this.retryIndex += 1;
      if (!this.disposed && this.visible) { this.socketWanted = true; this.ask('open'); }
    }, ms);
  }
  private ask(want: 'open' | 'close'): void { (this.socketFn ?? this.o.onSocket)?.(want); }
  private clearRetry(): void { if (this.retryTimer !== null) { this.clock.clearTimeout(this.retryTimer); this.retryTimer = null; } }

  /** The island binds the socket after it built the store (the store asks for `open` and `close`). */
  setSocketHandler(fn: (want: 'open' | 'close') => void): void { this.socketFn = fn; }
  private socketFn: ((want: 'open' | 'close') => void) | null = null;

  /** The island calls this once the topics are being subscribed. */
  start(): void { this.socketWanted = true; this.ask('open'); }

  /** The wait before the next poll: the current step with its jitter. */
  private nextPollDelay(): number {
    const r = this.o.random ? this.o.random() : Math.random();
    return Math.round(this.pollMs * (1 + POLL_JITTER * r));
  }

  /** Polls `after_seq` while the tab is visible and the socket is not live. Never while hidden. */
  private startPolling(): void {
    if (this.pollTimer !== null || this.disposed || !this.visible) return;
    const gen = ++this.pollGen;
    const alive = (): boolean => !this.disposed && gen === this.pollGen && this.visible && (this.connection as Connection) !== 'live';
    const tick = (): void => {
      this.pollTimer = this.clock.setTimeout(async () => {
        this.pollTimer = null;
        if (!alive()) return;
        const before = this.lastSeq;
        this.gapFailed = false;
        await this.fillGap();
        // An empty or failed round doubles the wait, up to 60 s; a round that brought messages starts again at 4 s.
        this.pollMs = this.gapFailed || this.lastSeq <= before ? Math.min(POLL_MAX_MS, this.pollMs * 2) : POLL_VISIBLE_MS;
        if (alive()) tick();
      }, this.nextPollDelay());
    };
    tick();
  }
  private stopPolling(): void { this.pollGen += 1; if (this.pollTimer !== null) { this.clock.clearTimeout(this.pollTimer); this.pollTimer = null; } }

  /** Fetches everything after `lastSeq`, page by page, once at a time. */
  fillGap(): Promise<void> {
    if (this.gapFetch) return this.gapFetch;
    this.gapFetch = (async () => {
      const pinsBefore = this.pins.join(',');
      try {
        for (let guard = 0; guard < 10; guard++) {
          const h = await this.t.history({ after: this.lastSeq, limit: 100 });
          const before = this.lastSeq;
          this.apply(h, 'merge');
          this.notifyBelow(h.items.filter((i) => !('kind' in i && i.kind === 'join_line')).length);
          if (!h.has_more_after || this.lastSeq === before) break;
        }
      } catch { this.gapFailed = true; /* the next poll or the next event tries again */ }
      // A catch-up does not read the pinned rows (OPS3): when it brought a pin the store has no text for, that one is asked for, once.
      if (this.pins.join(',') !== pinsBefore) this.pullPinned();
      this.gapFetch = null;
      this.emit();
    })();
    return this.gapFetch;
  }

  /** The visibility of the tab: hidden for 2 minutes frees the socket; visible again fills the gap. */
  setVisible(v: boolean): void {
    if (this.disposed || v === this.visible) return;
    this.visible = v;
    if (!v) {
      this.stopPolling(); // nothing polls in a hidden tab (OPS2)
      this.hiddenTimer = this.clock.setTimeout(() => {
        this.hiddenTimer = null;
        if (this.socketWanted) { this.socketWanted = false; this.ask('close'); this.connection = 'polling'; this.emit(); }
      }, HIDDEN_UNSUBSCRIBE_MS);
    } else {
      if (this.hiddenTimer !== null) { this.clock.clearTimeout(this.hiddenTimer); this.hiddenTimer = null; }
      if (!this.socketWanted) { this.socketWanted = true; this.ask('open'); }
      // A retry that came due while the tab was hidden did nothing: try the socket now.
      else if (this.connection !== 'live' && this.connection !== 'connecting' && this.retryTimer === null) this.ask('open');
      // One catch-up, then the normal cadence again if the socket is not live.
      void this.fillGap();
      if (this.connection === 'polling' || this.connection === 'reconnecting') { this.pollMs = POLL_VISIBLE_MS; this.startPolling(); }
    }
  }

  private notifyBelow(n: number): void { if (!this.atBottom && n > 0) this.newBelow += n; }
  /** The list tells the store where the reader is (a reader above the bottom gets "Jump to latest"). */
  setAtBottom(b: boolean): void { if (this.atBottom === b) return; this.atBottom = b; if (b) this.newBelow = 0; this.emit(); }

  /** One event of the room topic. */
  onEvent<K extends keyof RtEvents>(event: K, payload: RtEvents[K]): void {
    if (this.disposed) return;
    switch (event) {
      case 'm': this.onMessage(payload as RtEvents['m']); break;
      case 'e': { const p = payload as RtEvents['e']; this.change(p.id, (m) => ({ ...m, body: p.body, entities: p.entities, gif: p.gif, edited_at: p.edited_at })); break; }
      case 'd': { const p = payload as RtEvents['d']; this.change(p.id, (m) => ({ ...m, status: p.status, body: null, entities: null, embed: null, gif: null, author: null })); break; }
      case 'r': { const p = payload as RtEvents['r']; this.change(p.id, (m) => ({ ...m, reaction_counts: p.counts })); break; }
      case 'p': { this.pins = (payload as RtEvents['p']).pins; this.pullPinned(); break; }
      case 's': {
        const p = payload as RtEvents['s'];
        if (this.channel) this.channel = { ...this.channel, status: p.status, slow_mode_s: p.slow_mode_s, slow_temp_s: p.slow_temp_s, slow_temp_until: p.slow_temp_until };
        break;
      }
      case 'gif_removed': {
        const p = payload as RtEvents['gif_removed'];
        for (const [id, m] of this.messages) if (m.gif && !('removed' in m.gif) && m.gif.p === p.p && m.gif.id === p.id) this.messages.set(id, { ...m, gif: { removed: true, p: p.p, id: p.id } });
        break;
      }
      case 'k': { this.kicked = payload as RtEvents['k']; break; }
      case 'n': this.o.onNotification?.((payload as RtEvents['n']).type); break;
    }
    this.emit();
  }

  private onMessage(m: CmMessageOut): void {
    if (m.channel_id !== this.o.channelId) return;
    if (m.seq <= this.lastSeq || this.messages.has(m.id)) return; // a duplicate (our own echo included)
    if (m.seq > this.lastSeq + 1) { void this.fillGap().then(() => this.putLive(m)); return; }
    this.putLive(m);
  }
  private putLive(m: CmMessageOut): void {
    if (this.messages.has(m.id) || m.seq <= this.lastSeq) { this.emit(); return; }
    this.put({ ...m, mine_reactions: [], notice_id: null, rule: null, pinned: false });
    this.lastSeq = Math.max(this.lastSeq, m.seq);
    this.trim();
    this.notifyBelow(1);
    this.emit();
  }

  private change(id: number, fn: (m: CmMessageView) => CmMessageView): void {
    const m = this.messages.get(id);
    if (m) { this.messages.set(id, fn(m)); return; }
    // An edit or a delete for a message we do not have yet: wait for it (10 s).
    const list = this.waitingEvents.get(id) ?? [];
    list.push({ at: this.clock.now(), apply: fn });
    this.waitingEvents.set(id, list);
    this.clock.setTimeout(() => { const w = this.waitingEvents.get(id); if (w) { const keep = w.filter((e) => this.clock.now() - e.at < PENDING_EVENT_MS); if (keep.length) this.waitingEvents.set(id, keep); else this.waitingEvents.delete(id); this.emit(); } }, PENDING_EVENT_MS + 1);
  }

  // ---- writes
  /** Sends a message: an optimistic row, replaced by the POST answer. Never throws. */
  async send(input: { body: string; reply_to?: Id | null; gif?: GifInput | null; embed?: CmEmbed | null; nonce?: string }): Promise<SendOutcome> {
    const nonce = input.nonce ?? (this.o.nonce ?? newNonce)();
    const row: PendingRow = { kind: 'pending', key: `p${nonce}`, nonce, body: input.body, gif: input.gif ?? null, embed: input.embed ?? null, reply_to: input.reply_to ?? null, state: 'sending', at: new Date(this.clock.now()).toISOString() };
    this.pending = [...this.pending.filter((p) => p.nonce !== nonce), row];
    this.emit();
    return this.post(row);
  }

  private async post(row: PendingRow): Promise<SendOutcome> {
    const body: SendBody = {
      kind: row.embed ? (row.embed.kind === 'sticker' ? 'sticker' : 'quiz_card') : 'text', client_nonce: row.nonce,
      ...(row.body ? { body: row.body } : {}), ...(row.reply_to ? { reply_to: row.reply_to } : {}), ...(row.embed ? { embed: row.embed } : {}),
      ...(row.gif ? { gif: { p: row.gif.p, id: row.gif.id, ...(row.gif.alt ? { alt: row.gif.alt } : {}), ...(row.gif.spoiler ? { spoiler: true } : {}) } } : {}),
    };
    try {
      const r = await this.t.send(body);
      this.pending = this.pending.filter((p) => p.nonce !== row.nonce);
      // The echo may have landed first: dropped by id. A held message is shown to its author only (the answer carries it).
      this.put({ ...r.message, mine_reactions: [], notice_id: null, rule: null, pinned: false });
      this.lastSeq = Math.max(this.lastSeq, r.message.status === 'held' ? this.lastSeq : r.message.seq);
      this.emit();
      return { ok: true, message: r.message, held: r.held, care: r.care === true };
    } catch (e) {
      if (e instanceof ChatError) {
        // A refusal sends nothing: the row goes away and the composer keeps the text.
        this.pending = this.pending.filter((p) => p.nonce !== row.nonce);
        this.emit();
        return { ok: false, offline: false, error: e };
      }
      this.pending = this.pending.map((p) => (p.nonce === row.nonce ? { ...p, state: 'waiting' as const } : p));
      this.emit();
      return { ok: false, offline: true, nonce: row.nonce };
    }
  }

  /** "Retry" on a waiting row: the same nonce, so a send that did arrive is not doubled. */
  async retry(nonce: string): Promise<SendOutcome | null> {
    const row = this.pending.find((p) => p.nonce === nonce);
    if (!row) return null;
    this.pending = this.pending.map((p) => (p.nonce === nonce ? { ...p, state: 'sending' as const } : p));
    this.emit();
    return this.post({ ...row, state: 'sending' });
  }
  /** Drops a waiting row (the fan gave up). */
  discard(nonce: string): void { this.pending = this.pending.filter((p) => p.nonce !== nonce); this.emit(); }

  /** A reaction: the chip changes at once, the server count replaces it. */
  async react(id: Id, reaction: Reaction, on: boolean): Promise<boolean> {
    const m = this.messages.get(id);
    if (!m) return false;
    const was = m.mine_reactions.includes(reaction);
    if (was === on) return true;
    const counts = { ...m.reaction_counts };
    const n = Math.max(0, (counts[reaction] ?? 0) + (on ? 1 : -1));
    if (n === 0) delete counts[reaction]; else counts[reaction] = n;
    this.messages.set(id, { ...m, reaction_counts: counts, mine_reactions: on ? [...m.mine_reactions, reaction] : m.mine_reactions.filter((r) => r !== reaction) });
    this.emit();
    try {
      const r = await this.t.react(id, reaction, on);
      const cur = this.messages.get(id);
      if (cur) this.messages.set(id, { ...cur, reaction_counts: r.counts, mine_reactions: r.mine });
      this.emit();
      return true;
    } catch {
      const cur = this.messages.get(id);
      if (cur) this.messages.set(id, { ...cur, reaction_counts: m.reaction_counts, mine_reactions: m.mine_reactions });
      this.emit();
      return false;
    }
  }

  /** The composer's edit of an own message, after the route said yes. */
  applyEdit(m: CmMessageOut): void { this.change(m.id, (x) => ({ ...x, body: m.body, entities: m.entities, gif: m.gif, edited_at: m.edited_at })); this.emit(); }
  applyDelete(id: Id): void { this.onEvent('d', { id, channel_id: this.o.channelId, status: 'deleted' }); }

  async markRead(): Promise<void> {
    this.unreadFromSeq = null;
    this.emit();
    try { await this.t.markRead(this.lastSeq); } catch { /* the next jump tries again */ }
  }

  get lastSeqValue(): number { return this.lastSeq; }
  get socketWantedNow(): boolean { return this.socketWanted; }

  dispose(): void {
    this.disposed = true;
    this.stopPolling(); this.clearRetry();
    if (this.hiddenTimer !== null) this.clock.clearTimeout(this.hiddenTimer);
    this.listeners.clear();
  }
}
