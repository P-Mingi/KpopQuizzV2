// COMMUNITY-1 lane B (plan 11.5, contract section 7): the server saves first, then broadcasts privately.
//
// REST broadcast to /realtime/v1/api/broadcast with the service key, several messages per call, 4 second timeout, never
// failing the write (the client closes gaps by `seq`). `lib/live/server.ts` stays untouched; this is its sibling.
//
// What goes out comes from the `effects` of the RPC (contract decision 6), never from the route's own guesses:
//   removed -> `d`, restored -> `m`, kicks -> `k`, pings -> `n`, room_state -> `s`, gif_channels -> `gif_removed`,
//   dm -> its own event (`dm`, `dm_seen`, `dm_react`, `dm_gone`, `dm_typing`, `dm_request`, `friend`) on the personal topic (CM-6).
// `pingMessages` and `sendPings` are the helper of correction 8: lane C's comment route calls them with `effects.pings`.

import { RT_PAYLOAD_MAX_BYTES, topicChannel, topicUser } from '../types';

import { realtimeGuard } from './realtime-guard';

import type {
  CmEffects, CmMessageOut, DmRtEvent, Id, RtDm, RtEdit, RtEvents, RtGifRemoved, RtKick, RtNotification, RtPins, RtReactions, RtRemoved, RtRoomState,
} from '../contract.types';

export interface BroadcastMessage { topic: string; event: keyof RtEvents | DmRtEvent; payload: unknown }
export type Broadcaster = (messages: readonly BroadcastMessage[]) => Promise<boolean>;

export const BROADCAST_TIMEOUT_MS = 4000;

/** The payload of a message is under 4 KB (contract section 7); a bigger one is cut to its id and the client fetches the gap. */
export function withinBudget(payload: unknown): boolean {
  try { return new TextEncoder().encode(JSON.stringify(payload)).length <= RT_PAYLOAD_MAX_BYTES; } catch { return false; }
}

/** The production broadcaster. Resolves false (never throws) when Realtime did not take the call. */
export const restBroadcast: Broadcaster = async (messages) => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key || messages.length === 0) return false;
  try {
    const res = await fetch(`${url.replace(/\/+$/, '')}/realtime/v1/api/broadcast`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: key, Authorization: `Bearer ${key}` },
      body: JSON.stringify({ messages: messages.filter((m) => withinBudget(m.payload)).map((m) => ({ topic: m.topic, event: m.event, payload: m.payload, private: true })) }),
      signal: AbortSignal.timeout(BROADCAST_TIMEOUT_MS),
    });
    return res.ok;
  } catch {
    return false;
  }
};

let current: Broadcaster = restBroadcast;
/** A test replaces the broadcaster (and puts it back with null). */
export function useBroadcaster(b: Broadcaster | null): void { current = b ?? restBroadcast; }

/** Sends and swallows every failure: a write never fails because Realtime did. */
export async function sendAll(messages: readonly BroadcastMessage[]): Promise<boolean> {
  if (messages.length === 0) return true;
  // CM-7: the quota guard holds back optional messages near the plan quota and all but the safety ones at the cap. Held back is not failed: the write is saved.
  const allowed = realtimeGuard().admitSends(messages);
  if (allowed.length === 0) return true;
  try { return await current(allowed); } catch { return false; }
}

// ---------------------------------------------------------------------------------------------
// Builders: one per event of section 7.

export const msgNew = (m: CmMessageOut): BroadcastMessage => ({ topic: topicChannel(m.channel_id), event: 'm', payload: m });
export const msgEdit = (m: CmMessageOut): BroadcastMessage => ({
  topic: topicChannel(m.channel_id), event: 'e',
  payload: { id: m.id, channel_id: m.channel_id, body: m.body, entities: m.entities, gif: m.gif, edited_at: m.edited_at ?? m.at } satisfies RtEdit,
});
export const msgRemoved = (channel: Id, id: Id, status: 'deleted' | 'hidden'): BroadcastMessage => ({ topic: topicChannel(channel), event: 'd', payload: { id, channel_id: channel, status } satisfies RtRemoved });
export const msgReactions = (channel: Id, id: Id, counts: RtReactions['counts']): BroadcastMessage => ({ topic: topicChannel(channel), event: 'r', payload: { id, channel_id: channel, counts } satisfies RtReactions });
export const msgPins = (channel: Id, pins: Id[]): BroadcastMessage => ({ topic: topicChannel(channel), event: 'p', payload: { channel_id: channel, pins } satisfies RtPins });
export const msgRoomState = (s: RtRoomState): BroadcastMessage => ({ topic: topicChannel(s.channel_id), event: 's', payload: s });
export const msgGifRemoved = (channel: Id, g: RtGifRemoved): BroadcastMessage => ({ topic: topicChannel(channel), event: 'gif_removed', payload: g });

/** Correction 8 and 11.5: one `n` ping per entry of `effects.pings` on the personal topic. Lane C calls this for a comment reply. */
export function pingMessages(pings: CmEffects['pings']): BroadcastMessage[] {
  const seen = new Set<string>();
  const out: BroadcastMessage[] = [];
  for (const p of pings ?? []) {
    const key = `${p.user_id}:${p.type}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ topic: topicUser(p.user_id), event: 'n', payload: { type: p.type } satisfies RtNotification });
  }
  return out;
}
/** Sends the pings of an RPC result. Never throws. */
export const sendPings = (pings: CmEffects['pings']): Promise<boolean> => sendAll(pingMessages(pings));

export const kickMessages = (kicks: CmEffects['kicks']): BroadcastMessage[] =>
  (kicks ?? []).map((k) => ({ topic: topicUser(k.user_id), event: 'k' as const, payload: { space_id: k.space_id, kind: k.kind } satisfies RtKick }));

/** CM-6: one message per entry of `effects.dm` on the personal topic of the person it names, without that person's id (ids only, never a text). */
export const dmMessages = (dm: CmEffects['dm']): BroadcastMessage[] =>
  (dm ?? []).slice(0, 50).map(({ user_id, event, ...rest }) => ({ topic: topicUser(user_id), event, payload: { event, ...rest } satisfies RtDm }));

export interface EffectLoaders {
  /** The redacted row of a message that came back (`restored`). */
  message?(id: Id): Promise<CmMessageOut | null>;
  /** The state of a room (`room_state`). */
  roomState?(channel: Id): Promise<RtRoomState | null>;
}

/** Every Realtime message an `effects` object asks for. */
export async function effectMessages(fx: CmEffects | undefined, loaders: EffectLoaders = {}): Promise<BroadcastMessage[]> {
  if (!fx) return [];
  const out: BroadcastMessage[] = [];
  for (const r of fx.removed ?? []) if (r.status === 'deleted' || r.status === 'hidden') out.push(msgRemoved(r.channel_id, r.id, r.status));
  if (loaders.message) for (const r of fx.restored ?? []) { const m = await loaders.message(r.id).catch(() => null); if (m && m.status === 'visible') out.push(msgNew(m)); }
  out.push(...kickMessages(fx.kicks));
  out.push(...pingMessages(fx.pings));
  out.push(...dmMessages(fx.dm));
  if (loaders.roomState) for (const r of fx.room_state ?? []) { const s = await loaders.roomState(r.channel_id).catch(() => null); if (s) out.push(msgRoomState(s)); }
  return out;
}

/** The `gif_removed` messages of a GIF block: once per channel, at most 50 (lane D's block route calls this). */
export const gifRemovedMessages = (channels: readonly Id[] | undefined, g: RtGifRemoved): BroadcastMessage[] => [...new Set(channels ?? [])].slice(0, 50).map((c) => msgGifRemoved(c, g));

/** Sends the effects of an RPC result and extra messages in one call. Never throws, never fails the write. */
export async function dispatch(fx: CmEffects | undefined, extra: readonly BroadcastMessage[] = [], loaders?: EffectLoaders): Promise<void> {
  try {
    // `n` pings, `k` kicks and `d` removals need no read; `m` (restored) and `s` (room state) use the contract's service reads by default.
    if (!loaders) loaders = (await import('./chat-kit')).kit().loaders; await sendAll([...extra, ...(await effectMessages(fx, loaders))]); } catch { /* the client catches up by seq */ }
}

/** R-C-9: the sender lane C's `effects.ts` registers (`setEffectSender(sendEffects)`). */
export const sendEffects = (fx: CmEffects): Promise<void> => dispatch(fx);
