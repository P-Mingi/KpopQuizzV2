// COMMUNITY-1 lane B: the fetch transport of a room (implements `ChatTransport` against /api/community). A route's refusal is a
// ChatError (the composer reads it); a network failure is an OfflineError (the message waits with Retry).

import { withBasePath } from '@/lib/site/base-path';
import { ChatError, OfflineError } from '@/lib/community/chat-store';

import type { ChatTransport } from '@/lib/community/chat-store';
import type { CmHistory, CmMessageOut, SendBody } from '@/lib/community/contract.types';
import type { Reaction } from '@/lib/community/types';

async function go(url: string, init: RequestInit = {}): Promise<{ status: number; json: Record<string, unknown> }> {
  let res: Response;
  try { res = await fetch(withBasePath(url), { credentials: 'same-origin', cache: 'no-store', ...init, headers: { ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...init.headers } }); } catch { throw new OfflineError(); }
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: res.status, json };
}
const refuse = (status: number, json: Record<string, unknown>): ChatError => new ChatError(typeof json.error === 'string' ? json.error : 'internal', status, json as never);

export function fetchTransport(channelId: number): ChatTransport {
  const base = `/api/community/channels/${channelId}`;
  return {
    async history(q) {
      const p = new URLSearchParams();
      for (const [k, v] of Object.entries(q)) if (v !== undefined) p.set(k, String(v));
      const r = await go(`${base}/messages?${p.toString()}`);
      if (r.status < 200 || r.status >= 300) throw refuse(r.status, r.json);
      return r.json as unknown as CmHistory;
    },
    async send(body: SendBody) {
      const r = await go(`${base}/messages`, { method: 'POST', body: JSON.stringify(body) });
      if (r.status < 200 || r.status >= 300) {
        // A 5xx with no body is the network or the server: the message waits and Retry sends the same nonce.
        if (r.status >= 500 || r.status === 0) throw new OfflineError();
        throw refuse(r.status, r.json);
      }
      return r.json as unknown as { message: CmMessageOut; created: boolean; held: boolean; care?: boolean };
    },
    async react(id, reaction: Reaction, on) {
      const r = await go(`/api/community/messages/${id}/reactions`, { method: 'POST', body: JSON.stringify({ reaction, on }) });
      if (r.status < 200 || r.status >= 300) throw refuse(r.status, r.json);
      return r.json as unknown as { counts: CmMessageOut['reaction_counts']; mine: Reaction[] };
    },
    async markRead(seq) {
      await go(`${base}/read`, { method: 'POST', body: JSON.stringify({ seq }) });
    },
  };
}

export async function deleteMessage(id: number): Promise<boolean> {
  try { return (await go(`/api/community/messages/${id}`, { method: 'DELETE' })).status === 200; } catch { return false; }
}
export async function pinMessage(id: number, on: boolean): Promise<{ ok: boolean; code?: string }> {
  try { const r = await go(`/api/community/messages/${id}/pin`, { method: 'POST', body: JSON.stringify({ on }) }); return r.status === 200 ? { ok: true } : { ok: false, code: String(r.json.error ?? 'internal') }; } catch { return { ok: false, code: 'offline' }; }
}
export async function muteFan(userId: string, on: boolean): Promise<boolean> {
  try { return (await go('/api/community/blocks', { method: 'POST', body: JSON.stringify({ other: userId, kind: 'mute', on }) })).status === 200; } catch { return false; }
}
export async function reactors(id: number, reaction: Reaction): Promise<{ users: Array<{ id: string; handle: string; name: string; avatar: string | null }>; total: number } | null> {
  try { const r = await go(`/api/community/messages/${id}/reactions?reaction=${reaction}`); return r.status === 200 ? (r.json as never) : null; } catch { return null; }
}
