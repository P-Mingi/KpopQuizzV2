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

export function EventCard({ event, hostHandle, spaceName, nowMs }: { event: CmEventOut; hostHandle?: string | null; spaceName?: string; nowMs: number }): React.ReactElement | null {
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
    <div className="cm-event" data-status={event.status} data-testid="event-card">
      <div className="cm-spacer" style={{ minWidth: 200 }}>
        <div className="cm-meta"><strong suppressHydrationWarning>{whenLabel(event.starts_at)}</strong>{live ? <span className="cm-pill cm-pill-live">Happening now</span> : null}{ended ? <span className="cm-pill">Ended</span> : null}{cancelled ? <span className="cm-pill cm-pill-warn">Cancelled</span> : null}</div>
        <div className="cm-h3 cm-event-title">{event.title}</div>
        <div className="cm-meta">{[hostHandle ? `with @${hostHandle}` : null, spaceName || null, event.kind === 'quiz_night' && event.live_room_code ? 'Live room' : null, countText || null].filter(Boolean).join(' \u00b7 ')}</div>
      </div>
      {cancelled ? null : ended ? null : live && event.live_room_code ? (
        <UxButton variant="primary" size="sm" href={`/join/${encodeURIComponent(event.live_room_code)}`}>Open the Live room</UxButton>
      ) : (
        <UxButton variant={on ? 'primary' : 'ghost'} size="sm" icon={on ? 'check' : 'bell'} aria-pressed={on} onClick={() => void toggle()}>{on ? 'Reminder set' : 'Remind me'}</UxButton>
      )}
    </div>
  );
}
