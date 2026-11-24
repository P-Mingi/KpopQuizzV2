// COMMUNITY-1 lane B (plan 11.5): the browser side of the private topics. One Supabase client per tab, loaded lazily (the chat island
// stays within 80 KB gzip without it), `realtime.setAuth()`, `cm:c:{id}` with `private: true` and `broadcast: { self: false }`, and
// `cm:u:{me}` once per tab (refcounted). A browser only ever RECEIVES: every write is a call to /api/community.

import { RT_CHANNEL_EVENTS, RT_USER_EVENTS, topicChannel, topicUser } from './types';

import type { RtEvents } from './contract.types';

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

let clientP: Promise<Client> | null = null;
function client(): Promise<Client> {
  if (!clientP) clientP = import('@/lib/supabase/client').then((m) => m.createBrowserClient() as unknown as Client);
  clientP.catch(() => { clientP = null; });
  return clientP;
}

interface UserHub { ch: Ch; refs: number; listeners: Set<(e: keyof RtEvents, p: unknown) => void> }
const users = new Map<string, UserHub>();

export function openRoomSocket(o: RoomSocketOptions): RoomSocket {
  let closed = false;
  let room: Ch | null = null;
  let sb: Client | null = null;
  const userListener = (e: keyof RtEvents, p: unknown): void => { o.onEvent(e as never, p as never); };
  void client().then(async (c) => {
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
    const t = topicUser(o.userId);
    let hub = users.get(t);
    if (!hub) {
      const uch = c.channel(t, { config: { private: true, broadcast: { self: false, ack: false } } });
      hub = { ch: uch, refs: 0, listeners: new Set() };
      for (const ev of RT_USER_EVENTS) uch.on('broadcast', { event: ev }, (m) => { if (m.payload && typeof m.payload === 'object') for (const l of hub!.listeners) l(ev, m.payload); });
      uch.subscribe(() => {});
      users.set(t, hub);
    }
    hub.refs += 1;
    hub.listeners.add(userListener);
  }).catch(() => { if (!closed) o.onStatus('refused'); });
  return {
    close() {
      closed = true;
      if (sb && room) void sb.removeChannel(room);
      const hub = users.get(topicUser(o.userId));
      if (hub) {
        hub.listeners.delete(userListener);
        hub.refs -= 1;
        if (hub.refs <= 0 && sb) { void sb.removeChannel(hub.ch); users.delete(topicUser(o.userId)); }
      }
    },
  };
}
