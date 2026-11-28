'use client';

// Staff container, tab Events (board S33, plan 8.10): lane C's EventEditor mounted here (it is not on the public overview). The editor shows its form at aal2
// only and says that two-step sign-in is needed at aal1. The open event room comes from the space and its channels (no extra read). After a save or Cancel the
// page goes to the Rooms tab of Settings, where the new room is listed. Lane D (CMD).

import { STAFF_POWER } from '@/lib/community/permissions';

import { EventEditor } from '../events/event-editor';

import type { OpenEventRoom } from '../events/event-editor';
import type { StaffRole } from '@/lib/community/permissions';
import type { CmChannelRow, CmSpaceView } from '@/lib/community/contract.types';

/** The open event room of the space (its slug and end), from data; null when none is open or its end is unknown. */
export function openRoomOf(space: Pick<CmSpaceView, 'open_event_room'>, channels: readonly CmChannelRow[]): OpenEventRoom | null {
  if (space.open_event_room === null) return null;
  const c = channels.find((x) => x.id === space.open_event_room);
  return c && c.ends_at ? { slug: c.slug, endsAt: c.ends_at } : null;
}

/** The room "Office hours" and "Quiz night" happen in: the chat room called general, else the first chat room. */
export function generalChannelOf(channels: readonly CmChannelRow[]): number | null {
  const chat = channels.filter((c) => c.kind === 'chat' && c.status !== 'archived');
  return (chat.find((c) => c.slug === 'general') ?? chat[0])?.id ?? null;
}

/** cm_event_upsert refuses a rank below moderator: a moderator on probation reads a line instead of a form whose every save would fail. */
export const mayPlanEvents = (role: StaffRole): boolean => STAFF_POWER[role] >= STAFF_POWER.moderator;

export function EventsTab({ space, channels, aal, hostHandle, basePath, mfaHref, role }: {
  space: CmSpaceView;
  channels: readonly CmChannelRow[];
  aal: 1 | 2;
  hostHandle: string;
  basePath: string;
  mfaHref: string;
  role: StaffRole;
}): React.ReactElement {
  if (!mayPlanEvents(role)) return <p className="text-[14px] text-[var(--ux-muted)]" data-testid="events-no-rank">Moderators and space admins plan event rooms. This opens when your probation ends.</p>;
  // A full navigation: the staff page is read on the server (the new room must show in Settings), and no router is needed to render this in a test.
  const back = (): void => window.location.assign(`${basePath}/settings`);
  return (
    <EventEditor
      spaceId={space.id} generalChannelId={generalChannelOf(channels)} aal={aal} openRoom={openRoomOf(space, channels)} hostHandle={hostHandle || null}
      mfaHref={mfaHref} onSaved={back} onCancel={back}
    />
  );
}
