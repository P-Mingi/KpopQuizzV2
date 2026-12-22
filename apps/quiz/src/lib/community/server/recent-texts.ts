// AUTOMOD-1 piece 4: the author's previous texts in the same room, for a grooming or contact attempt split over several messages
// (`FilterContext.recentTexts`: at most 5, within 10 minutes, oldest first).
//
// Source and cost: an in-process ring per (author, room). Reading is one Map lookup and at most 5 strings; writing is one push. There is NO
// database call per message, which matters on the chat's synchronous path (a read of the room history would add one round trip, about the
// cost of the filter step itself, to every message). The limit is honest: the ring is local to the server instance, so a fan whose messages
// land on two instances, or after a restart, loses the earlier texts from the check (never a false block, only a missed one). A complete
// source would need one new read RPC; that is a decision for the owner, not for this lot. Texts stay in memory for 10 minutes at most and
// are never logged or stored.

export const RECENT_MAX = 5;
export const RECENT_WINDOW_MS = 10 * 60 * 1000;
const MAX_KEYS = 4000;
const MAX_TEXT = 1000;

interface Entry { at: number; text: string }
const rings = new Map<string, Entry[]>();

const keyOf = (user: string, room: number | string): string => `${user}:${room}`;

/** The previous texts of this author in this room, oldest first. */
export function recentTextsOf(user: string, room: number | string, now: number): string[] {
  const ring = rings.get(keyOf(user, room));
  if (!ring) return [];
  return ring.filter((e) => now - e.at <= RECENT_WINDOW_MS).slice(-RECENT_MAX).map((e) => e.text);
}

/** Remembers a text the author just sent (screened, whatever the verdict was). Call it after the filter has judged the text. */
export function rememberText(user: string, room: number | string, text: string, now: number): void {
  const t = text.trim();
  if (!t) return;
  const k = keyOf(user, room);
  const ring = (rings.get(k) ?? []).filter((e) => now - e.at <= RECENT_WINDOW_MS);
  ring.push({ at: now, text: t.slice(0, MAX_TEXT) });
  rings.set(k, ring.slice(-RECENT_MAX));
  if (rings.size > MAX_KEYS) {
    for (const [key, r] of rings) if (r.length === 0 || now - r[r.length - 1]!.at > RECENT_WINDOW_MS) rings.delete(key);
    if (rings.size > MAX_KEYS) rings.clear();
  }
}

export function resetRecentTexts(): void { rings.clear(); }
