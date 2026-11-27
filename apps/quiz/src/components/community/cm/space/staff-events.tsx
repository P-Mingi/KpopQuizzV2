'use client';

// COMMUNITY-1, lane C (CMC). "Schedule an event" on the overview of a space, for its staff only (board S33): opens the EventEditor (Office hours, Quiz night with a Live code,
// Comeback week and Episode night rooms). The route answers 404 to anyone else and asks for aal2, so this is a convenience, never the gate.
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { UxButton } from '@/components/ux-v1/button';

import { EventEditor } from '../events/event-editor';
import { useCmViewer } from '../viewer';

export function StaffEvents({ spaceId, generalChannelId }: { spaceId: number; generalChannelId: number | null }): React.ReactElement | null {
  const v = useCmViewer();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  if (v.status !== 'in') return null;
  const role = v.me.spaces.find((s) => s.space_id === spaceId)?.role;
  if (!(role === 'moderator' || role === 'space_admin' || v.me.is_staff)) return null;
  return (
    <div className="cm-stack" style={{ gap: 12, marginTop: 12 }} data-testid="staff-events">
      <UxButton variant="ghost" size="sm" aria-expanded={open} onClick={() => setOpen((x) => !x)}>{open ? 'Close the event form' : 'Schedule an event'}</UxButton>
      {open ? <EventEditor spaceId={spaceId} generalChannelId={generalChannelId} onSaved={() => { setOpen(false); router.refresh(); }} /> : null}
    </div>
  );
}
