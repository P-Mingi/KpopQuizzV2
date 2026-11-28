// COMMUNITY-1, lane C (CMC). The pure parts of the event cards that PAGES call on the server (a server component cannot call a function of a 'use client'
// module): who cancelled and the note, the room of an event, the order of a list. event-card.tsx re-exports them for the client and the tests.

import type { CmEventOut } from '@/lib/community/contract.types';

const isRoomKind = (kind: string): boolean => kind === 'comeback' || kind === 'episode';

/** The two fields R-C-23 added to an event row: `cancelled_by` is already the canceller's HANDLE (the SQL reads it through the profile, no user id reaches a page) and `cancel_note` the note, both null when the data holds none. */
export function cancelInfo(event: CmEventOut): { by: string | null; note: string | null } {
  return { by: event.cancelled_by ?? null, note: event.cancel_note ?? null };
}

/**
 * The events of a list page in the order fans read them (S33): the live and upcoming ones and the cancelled ones that have not reached their end, by start;
 * then the ones that ended in the last 24 hours ("Read the room"), the latest first. A 'done' event is one the daily pass closed: it is an ended event, not a hidden one.
 */
export function orderEvents(events: readonly CmEventOut[], nowMs: number): CmEventOut[] {
  const over = (e: CmEventOut): boolean => e.status !== 'cancelled' && Date.parse(e.ends_at) <= nowMs;
  // A cancelled event goes at its end, like the list does; an ended one stays 24 hours.
  const keep = (e: CmEventOut): boolean => (e.status === 'cancelled' ? Date.parse(e.ends_at) > nowMs : over(e) ? nowMs - Date.parse(e.ends_at) <= 24 * 3600_000 : e.status !== 'done');
  const open = events.filter((e) => keep(e) && !over(e)).sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
  const ended = events.filter((e) => keep(e) && over(e)).sort((a, b) => Date.parse(b.ends_at) - Date.parse(a.ends_at));
  return [...open, ...ended];
}

/** The chat room of an event: its channel when the page knows the channels, else #general for the kinds that happen there. Null when unknown. */
export function eventRoomHref(event: Pick<CmEventOut, 'kind' | 'channel_id'>, spaceSlug: string, channels?: ReadonlyArray<{ id: number; slug: string }>): string | null {
  const ch = event.channel_id !== null ? channels?.find((c) => c.id === event.channel_id) : undefined;
  if (ch) return `/community/${spaceSlug}/chat/${ch.slug}`;
  return isRoomKind(event.kind) ? null : `/community/${spaceSlug}/chat/general`;
}
