'use client';

// COMMUNITY-1, lane C (CMC). EventCard (S33): the time in the reader's own zone (correction 10), "Remind me" (one notification 15
// minutes before), the real reminder count from 5 only, "Happening now" from the start to the end, "Ended" for 24 hours,
// "Cancelled" struck through. No countdown, no "going" count.

import { useState } from 'react';

import { UxButton } from '@/components/ux-v1/button';
import { useSignIn } from '@/components/ux-v1/sign-in-sheet';
import { useUxToast } from '@/components/ux-v1/toast';
import { appHref, call, errorText } from '@/lib/community/client';
import { reminderLabel } from '@/lib/community/floors';

import { useCmViewer } from '../viewer';

import type { CmEventOut } from '@/lib/community/contract.types';

/** "Friday 19:00 CET" in the reader's zone. Rendered on the client only (the server has no zone). */
export function whenLabel(startIso: string): string {
  const d = new Date(startIso);
  const day = new Intl.DateTimeFormat('en-GB', { weekday: 'long' }).format(d);
  const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZoneName: 'short' }).format(d);
  return `${day} ${time}`;
}

/** Where the card is drawn: the meta line differs per board (S33 editor preview, S04 overview, S02 home, S01 hub). */
export type EventContext = 'editor' | 'space' | 'home' | 'hub';

const KIND_LABEL: Readonly<Record<string, string>> = { office_hours: 'Office hours', quiz_night: 'Quiz night', comeback: 'Comeback week room', episode: 'Episode night room', other: 'Event' };
const isRoomKind = (kind: string): boolean => kind === 'comeback' || kind === 'episode';

/** The meta line of a card, by board. It never repeats the space label that the title carries. */
export function eventMeta(
  event: Pick<CmEventOut, 'kind' | 'live_room_code'>,
  ctx: { context: EventContext; hostHandle?: string | null | undefined; spaceName?: string | undefined; siteOn?: string | undefined; countText?: string | null | undefined },
): string[] {
  const host = ctx.hostHandle ? `with @${ctx.hostHandle}` : null;
  const live = event.kind === 'quiz_night' && event.live_room_code ? 'Live room' : null;
  const room = isRoomKind(event.kind) ? 'Event room' : '#general';
  const kind = KIND_LABEL[event.kind] ?? 'Event';
  let parts: Array<string | null>;
  if (ctx.context === 'space') parts = [isRoomKind(event.kind) ? null : '#general', kind, live];
  else if (ctx.context === 'hub') parts = [host, ctx.siteOn ?? null];
  else if (ctx.context === 'home') parts = event.kind === 'quiz_night' ? [host, live] : [ctx.spaceName || null, room];
  else parts = [host, kind, live];
  return [...parts, ctx.countText ?? null].filter((x): x is string => Boolean(x));
}

/** The cancelled line of S33 crop 6: "Cancelled by @handle." and the note when one exists; without a handle in the data, "Cancelled.". */
export function cancelledLine(handle: string | null | undefined, note: string | null | undefined): string {
  const n = note?.trim();
  return `${handle ? `Cancelled by @${handle}.` : 'Cancelled.'}${n ? ` ${n}` : ''}`;
}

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

interface CardProps {
  event: CmEventOut;
  /** The host: the staff member who created the event. */
  hostHandle?: string | null | undefined;
  /** The space label fans read ("STAY space"). */
  spaceName?: string | undefined;
  /** "on kpopquiz.org" (hub cards). */
  siteOn?: string | undefined;
  context?: EventContext;
  /** Who cancelled it (handle, from `cancelled_by`; R-C-23). Null while the data does not say: the line then reads "Cancelled." */
  cancelledByHandle?: string | null | undefined;
  /** The canceller's note when one exists (`cancel_note`, R-C-23). Never the event description. */
  cancelNote?: string | null | undefined;
  /** The chat room of the event, for "Read the room" on an ended card. */
  roomHref?: string | null | undefined;
  nowMs: number;
}

export function EventCard({ event, hostHandle, spaceName, siteOn, context = 'editor', roomHref = null, cancelledByHandle = null, cancelNote = null, nowMs }: CardProps): React.ReactElement | null {
  const viewer = useCmViewer();
  const signIn = useSignIn();
  const toast = useUxToast();
  const [reminded, setReminded] = useState<boolean | null>(null);
  const [count, setCount] = useState<number | null>(null);
  const start = Date.parse(event.starts_at);
  const end = Date.parse(event.ends_at);
  const cancelled = event.status === 'cancelled';
  const live = !cancelled && nowMs >= start && nowMs < end;
  const ended = !cancelled && nowMs >= end;
  if (ended && nowMs - end > 24 * 3600_000) return null;
  const on = reminded ?? event.reminded;
  const n = count ?? event.reminder_count;
  const countText = reminderLabel(n);

  async function toggle(): Promise<void> {
    if (viewer.status !== 'in') { signIn({ title: 'Sign in to set a reminder.', returnTo: appHref('/community') }); return; }
    const r = await call<{ reminder_count: number; reminded: boolean }>('POST', `/api/community/events/${event.id}/remind`, { on: !on });
    if (!r.ok) { toast(errorText(r.error)); return; }
    setReminded(r.data.reminded); setCount(r.data.reminder_count);
  }

  return (
    <div className="cm-event" data-status={event.status} data-spoiler-room={event.spoiler_room === true ? 'true' : undefined} data-testid="event-card">
      <div className="cm-spacer" style={{ minWidth: 200 }}>
        <div className="cm-meta"><strong suppressHydrationWarning>{whenLabel(event.starts_at)}</strong>{live ? <span className="cm-pill cm-pill-live">Happening now</span> : null}{ended ? <span className="cm-pill">Ended</span> : null}{cancelled ? <span className="cm-pill cm-pill-warn">Cancelled</span> : null}</div>
        <div className="cm-h3 cm-event-title">{event.title}</div>
        <div className="cm-meta">{cancelled ? cancelledLine(cancelledByHandle, cancelNote) : eventMeta(event, { context, hostHandle, spaceName, siteOn, countText }).join(' \u00b7 ')}</div>
      </div>
      {cancelled ? null : ended ? (roomHref ? <UxButton variant="ghost" size="sm" icon="book" href={roomHref}>Read the room</UxButton> : null) : live && event.live_room_code ? (
        <UxButton variant="primary" size="sm" href={`/join/${encodeURIComponent(event.live_room_code)}`}>Open the Live room</UxButton>
      ) : (
        <UxButton variant={on ? 'primary' : 'ghost'} size="sm" icon={on ? 'check' : 'bell'} aria-pressed={on} onClick={() => void toggle()}>{on ? 'Reminder set' : 'Remind me'}</UxButton>
      )}
    </div>
  );
}
