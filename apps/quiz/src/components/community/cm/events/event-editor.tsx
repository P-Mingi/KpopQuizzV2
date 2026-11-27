'use client';

// COMMUNITY-1, lane C (CMC). EventEditor (board S33, plan 8.10): staff only (the route answers 404 to everyone else and asks for aal2). The kind decides
// the fields: Office hours and Quiz night happen in #general (Quiz night adds the Live room code), Comeback week and Episode night open a NEW event room
// of at most 7 days. A space has one open event room: "A space can have 1 open event room." Times are typed in the staff's own zone, stored as UTC.
// It is not on the public space overview: lane D mounts it in the staff container, tab events (`/community/{space}/mod?tab=events`), and passes
// the staff's `aal` (the form shows only at aal2; at aal1 the page says that two-step sign-in is needed, as the route refuses the save).

import { useRef, useState } from 'react';

import { UxButton } from '@/components/ux-v1/button';
import { useUxToast } from '@/components/ux-v1/toast';
import { call, errorText } from '@/lib/community/client';

import { Banner } from '../ui';

import { EventCard } from './event-card';

import type { CmEventOut, CmEventRow } from '@/lib/community/contract.types';

export const EVENT_KINDS = [
  { id: 'office_hours', label: 'Office hours', room: false, live: false },
  { id: 'quiz_night', label: 'Quiz night', room: false, live: true },
  { id: 'comeback', label: 'Comeback week room', room: true, live: false },
  { id: 'episode', label: 'Episode night room', room: true, live: false },
] as const;

type KindId = (typeof EVENT_KINDS)[number]['id'];

/** The open event room of the space, from data (its channel slug and its end). */
export interface OpenEventRoom { slug: string; endsAt: string }

/** "7 Dec" in the staff's own zone. */
const dayMonth = (iso: string): string => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(new Date(iso));

/** The limit error of board S33 crop 8: the title, then the detail that names the open room when the page knows it. */
export function limitMessage(open: OpenEventRoom | null): { title: string; detail: string } {
  const named = open ? `#${open.slug} is open until ${dayMonth(open.endsAt)}. ` : '';
  return { title: 'A space can have 1 open event room.', detail: `${named}Pick #general, or end that room first. Event rooms last 7 days at most.` };
}

interface Props {
  spaceId: number;
  generalChannelId: number | null;
  /** The session level of the staff member: the form shows only at aal2. */
  aal: 1 | 2;
  /** The open event room of the space, when there is one (names it in the limit error). */
  openRoom?: OpenEventRoom | null;
  /** The staff member's handle: the host on the preview card ("with @dawoon"). */
  hostHandle?: string | null;
  /** Where two-step sign-in is set up (shown at aal1). */
  mfaHref?: string;
  onSaved?: (e: CmEventRow) => void;
  onCancel?: () => void;
}

export function EventEditor({ spaceId, generalChannelId, aal, openRoom = null, hostHandle = null, mfaHref = '/community/two-step', onSaved, onCancel }: Props): React.ReactElement {
  const toast = useUxToast();
  const [kind, setKind] = useState<KindId>('quiz_night');
  const [title, setTitle] = useState('');
  const [starts, setStarts] = useState('');
  const [ends, setEnds] = useState('');
  const [code, setCode] = useState('');
  const [body, setBody] = useState('');
  const [spoilerRoom, setSpoilerRoom] = useState(false);
  const [err, setErr] = useState<{ title?: string; detail: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const radios = useRef<Array<HTMLButtonElement | null>>([]);
  const k = EVENT_KINDS.find((x) => x.id === kind)!;
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  if (aal !== 2) {
    return (
      <div className="cm-stack" data-testid="event-editor-aal1">
        <h2 className="cm-h2">New event</h2>
        <Banner tone="warn" icon="shield"><p>Two-step sign-in is needed to schedule events. <a href={mfaHref}>Set it up</a></p></Banner>
      </div>
    );
  }

  const startMs = Date.parse(starts);
  const endMs = Date.parse(ends);
  /** The card as the community home will draw it (S33 "Preview on the community home"): only once the form has a title and times. */
  const preview: CmEventOut | null = title.trim() && !Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs > startMs ? {
    id: 0, space_id: spaceId, channel_id: null, kind, title: title.trim(), body: null, starts_at: new Date(startMs).toISOString(), ends_at: new Date(endMs).toISOString(),
    live_room_code: k.live && code.trim() ? code.trim().toUpperCase() : null, status: 'scheduled', created_by: '', created_at: new Date(startMs).toISOString(), reminder_count: 0, reminded: false, live: false,
  } : null;

  function reset(): void {
    setTitle(''); setStarts(''); setEnds(''); setCode(''); setBody(''); setSpoilerRoom(false); setErr(null); setKind('quiz_night');
  }

  function pick(i: number): void {
    const next = EVENT_KINDS[(i + EVENT_KINDS.length) % EVENT_KINDS.length]!;
    setKind(next.id);
    radios.current[EVENT_KINDS.indexOf(next)]?.focus();
  }

  async function save(): Promise<void> {
    setErr(null);
    const s = Date.parse(starts);
    const e = Date.parse(ends);
    if (!title.trim() || Number.isNaN(s) || Number.isNaN(e) || e <= s) { setErr({ detail: 'Give it a title, a start and an end after the start.' }); return; }
    if (k.room && e - s > 7 * 86400_000) { setErr({ detail: 'Event rooms last 7 days at most.' }); return; }
    setBusy(true);
    const r = await call<{ event: CmEventRow }>('POST', '/api/community/events', {
      space: spaceId, kind, title: title.trim(), ...(body.trim() ? { body: body.trim() } : {}), starts_at: new Date(s).toISOString(), ends_at: new Date(e).toISOString(),
      ...(!k.room && generalChannelId ? { channel: generalChannelId } : {}), ...(k.live && code.trim() ? { live_room_code: code.trim().toUpperCase() } : {}),
      ...(k.room ? { spoiler_room: spoilerRoom } : {}),
    });
    setBusy(false);
    if (!r.ok) {
      if (r.error.error === 'limit_reached') setErr(limitMessage(openRoom));
      else if (r.error.error === 'aal2_required') setErr({ detail: 'Two-step sign-in is needed to schedule events.' });
      else setErr({ detail: errorText(r.error) });
      return;
    }
    toast('Event saved');
    onSaved?.(r.data.event);
  }

  return (
    <form className="cm-stack" data-testid="event-editor" onSubmit={(ev) => { ev.preventDefault(); void save(); }}>
      <h2 className="cm-h2">New event</h2>
      <label className="cm-stack" style={{ gap: 6 }}><span className="cm-h3">Title</span><input className="cm-input" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} /></label>
      <fieldset className="cm-stack" style={{ border: 0, padding: 0, margin: 0, gap: 6 }}><legend className="cm-h3">Kind</legend>
        <div className="cm-choice" role="radiogroup" aria-label="Kind">
          {EVENT_KINDS.map((x, i) => (
            <button
              key={x.id} type="button" role="radio" aria-checked={kind === x.id} tabIndex={kind === x.id ? 0 : -1} className="ux-chip"
              ref={(el) => { radios.current[i] = el; }} onClick={() => setKind(x.id)}
              onKeyDown={(ev) => {
                if (ev.key === 'ArrowRight' || ev.key === 'ArrowDown') { ev.preventDefault(); pick(i + 1); }
                else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowUp') { ev.preventDefault(); pick(i - 1); }
              }}
            >{x.label}</button>
          ))}
        </div>
      </fieldset>
      <div className="cm-row" style={{ gap: 12, flexWrap: 'wrap' }}>
        <label className="cm-stack" style={{ gap: 6 }}><span className="cm-h3">Start</span><input className="cm-input" type="datetime-local" value={starts} onChange={(e) => setStarts(e.target.value)} /></label>
        <label className="cm-stack" style={{ gap: 6 }}><span className="cm-h3">End</span><input className="cm-input" type="datetime-local" value={ends} onChange={(e) => setEnds(e.target.value)} /></label>
      </div>
      <p className="cm-hint">Your time zone: {zone}. Fans see it in their own time zone.</p>
      <p className="cm-small"><b>Room</b> {k.room ? 'New event room' : '#general'}</p>
      {k.live ? <label className="cm-stack" style={{ gap: 6 }}><span className="cm-h3">Live room code</span><input className="cm-input" value={code} maxLength={12} onChange={(e) => setCode(e.target.value)} /></label> : null}
      {k.room ? <div className="cm-stack" style={{ gap: 6 }}><span className="cm-h3">Room options</span><label className="cm-check"><input type="checkbox" checked={spoilerRoom} onChange={(e) => setSpoilerRoom(e.target.checked)} /> Spoiler room (asks once on entry)</label></div> : null}
      <label className="cm-stack" style={{ gap: 6 }}><span className="cm-h3">Description</span><textarea className="cm-textarea" value={body} maxLength={500} onChange={(e) => setBody(e.target.value)} /></label>
      {err ? <Banner tone="no" icon="alert" role="alert">{err.title ? <p><b>{err.title}</b></p> : null}<p>{err.detail}</p></Banner> : null}
      <div className="cm-actions-row">
        <UxButton type="submit" variant="primary" disabled={busy}>Save event</UxButton>
        <UxButton type="button" variant="ghost" onClick={() => { reset(); onCancel?.(); }}>Cancel</UxButton>
      </div>
      {preview ? (
        <section className="cm-stack" style={{ gap: 6 }} aria-label="Preview on the community home" data-testid="event-preview">
          <span className="cm-h3">Preview on the community home</span>
          <div inert><EventCard event={preview} nowMs={Math.min(Date.now(), startMs - 1)} context="editor" hostHandle={hostHandle} /></div>
        </section>
      ) : null}
      <p className="cm-hint">No countdown, no &quot;going&quot; count. Reminders show from 5, as a real number.</p>
    </form>
  );
}
