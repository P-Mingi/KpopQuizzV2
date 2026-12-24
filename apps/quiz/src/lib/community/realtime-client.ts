// COMMUNITY-1 lane B (plan 11.5): the browser side of the private topics. One Supabase client per tab, loaded lazily (the chat island
// stays within 80 KB gzip without it), `realtime.setAuth()`, `cm:c:{id}` with `private: true` and `broadcast: { self: false }`, and
// `cm:u:{me}` once per tab (refcounted). A browser only ever RECEIVES: every write is a call to /api/community.

import { call } from './client';
import { DM_RT_EVENTS, RT_CHANNEL_EVENTS, RT_USER_EVENTS, topicChannel, topicUser } from './types';

import type { DmRtEvent, RtDm, RtEvents } from './contract.types';

export type SocketStatus = 'subscribed' | 'down' | 'refused';

export interface RoomSocketOptions {
  channelId: number;
  userId: string;
  onEvent<K extends keyof RtEvents>(event: K, payload: RtEvents[K]): void;
  onStatus(status: SocketStatus): void;
}
export interface RoomSocket { close(): void }

interface Ch {
  on(type: 'broadcast', filter: { event: string }, cb: (m: { payload?: unknown }) => void): Ch;
  subscribe(cb: (status: string) => void): unknown;
}
interface Client {
  channel(topic: string, cfg: unknown): Ch;
  removeChannel(c: Ch): unknown;
  realtime: { setAuth(): unknown };
}

/** CM-7: the server guard keeps the community under the Realtime plan quota. A refused or unreachable answer means no new subscription: the room polls by seq instead. */
export async function mayOpenSocket(): Promise<boolean> {
  const r = await call<{ open?: boolean }>('GET', '/api/community/realtime');
  return r.ok && r.data.open === true;
}

let clientP: Promise<Client> | null = null;
function client(): Promise<Client> {
  if (!clientP) clientP = import('@/lib/supabase/client').then((m) => m.createBrowserClient() as unknown as Client);
  clientP.catch(() => { clientP = null; });
  return clientP;
}

type HubEvent = keyof RtEvents | DmRtEvent;
interface UserHub { ch: Ch; refs: number; listeners: Set<(e: HubEvent, p: unknown) => void> }
const users = new Map<string, UserHub>();
const ROOM_USER_EVENTS: ReadonlySet<string> = new Set(RT_USER_EVENTS);

/** The personal topic: one per tab, shared by every room and the messages view. Its events are all registered before it subscribes. */
function joinUserHub(c: Client, userId: string, listener: (e: HubEvent, p: unknown) => void): void {
  const t = topicUser(userId);
  let hub = users.get(t);
  if (!hub) {
    const uch = c.channel(t, { config: { private: true, broadcast: { self: false, ack: false } } });
    const h: UserHub = { ch: uch, refs: 0, listeners: new Set() };
    for (const ev of [...RT_USER_EVENTS, ...DM_RT_EVENTS] as HubEvent[]) uch.on('broadcast', { event: ev }, (m) => { if (m.payload && typeof m.payload === 'object') for (const l of h.listeners) l(ev, m.payload); });
    uch.subscribe(() => {});
    users.set(t, h);
    hub = h;
  }
  hub.refs += 1;
  hub.listeners.add(listener);
}
function leaveUserHub(sb: Client | null, userId: string, listener: (e: HubEvent, p: unknown) => void): void {
  const hub = users.get(topicUser(userId));
  if (!hub || !hub.listeners.has(listener)) return;
  hub.listeners.delete(listener);
  hub.refs -= 1;
  if (hub.refs <= 0 && sb) { void sb.removeChannel(hub.ch); users.delete(topicUser(userId)); }
}

export interface UserSocketOptions {
  userId: string;
  /** CM-6: an event of a direct message, a request or a friend (ids only: the view reads the thread again). */
  onDm(payload: RtDm): void;
}
/** CM-6: the personal topic alone, for the messages view (no room open). Receives only. */
export function openUserSocket(o: UserSocketOptions): RoomSocket {
  let closed = false;
  let sb: Client | null = null;
  const listener = (e: HubEvent, p: unknown): void => { if (!ROOM_USER_EVENTS.has(e)) o.onDm({ ...(p as RtDm), event: e as DmRtEvent }); };
  void (users.has(topicUser(o.userId)) ? Promise.resolve(true) : mayOpenSocket()).then((ok) => (ok ? client() : Promise.reject(new Error('quota')))).then(async (c) => {
    if (closed) return;
    sb = c;
    try { await Promise.resolve(c.realtime.setAuth()); } catch { /* the anon key: the policy answers */ }
    if (closed) return;
    joinUserHub(c, o.userId, listener);
  }).catch(() => { /* the view reads again on focus */ });
  return { close() { closed = true; leaveUserHub(sb, o.userId, listener); } };
}

export function openRoomSocket(o: RoomSocketOptions): RoomSocket {
  let closed = false;
  let room: Ch | null = null;
  let sb: Client | null = null;
  const userListener = (e: HubEvent, p: unknown): void => { if (ROOM_USER_EVENTS.has(e)) o.onEvent(e as never, p as never); };
  void mayOpenSocket().then((ok) => (ok ? client() : Promise.reject(new Error('quota')))).then(async (c) => {
    if (closed) return;
    sb = c;
    try { await Promise.resolve(c.realtime.setAuth()); } catch { /* the anon key: the policy answers */ }
    if (closed) return;
    const ch = c.channel(topicChannel(o.channelId), { config: { private: true, broadcast: { self: false, ack: false } } });
    for (const ev of RT_CHANNEL_EVENTS) {
      ch.on('broadcast', { event: ev }, (m) => {
        const payload = m.payload;
        if (payload && typeof payload === 'object') o.onEvent(ev as never, payload as never);
      });
    }
    room = ch;
    ch.subscribe((status) => {
      if (closed) return;
      if (status === 'SUBSCRIBED') o.onStatus('subscribed');
      else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') o.onStatus('down');
    });
    // The personal topic: one per tab, shared by every room that is open.
    joinUserHub(c, o.userId, userListener);
  }).catch(() => { if (!closed) o.onStatus('refused'); });
  return {
    close() {
      closed = true;
      if (sb && room) void sb.removeChannel(room);
      leaveUserHub(sb, o.userId, userListener);
    },
  };
}
