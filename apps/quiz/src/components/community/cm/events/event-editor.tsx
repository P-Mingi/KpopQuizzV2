'use client';

// COMMUNITY-1, lane C (CMC). EventEditor (board S33, plan 8.10): staff only (the route answers 404 to everyone else and asks for aal2). The kind decides
// the fields: Office hours and Quiz night happen in #general (Quiz night adds the Live room code), Comeback week and Episode night open a NEW event room
// of at most 7 days. A space has one open event room: "A space can have 1 open event room." Times are typed in the staff's own zone, stored as UTC.
// Lane D's mod page (`/community/{space}/mod?tab=events`) mounts this component.

import { useState } from 'react';

import { UxButton } from '@/components/ux-v1/button';
import { useUxToast } from '@/components/ux-v1/toast';
import { call, errorText } from '@/lib/community/client';

import { Banner } from '../ui';

import type { CmEventRow } from '@/lib/community/contract.types';

const KINDS = [
  { id: 'office_hours', label: 'Office hours', room: false, live: false },
  { id: 'quiz_night', label: 'Quiz night', room: false, live: true },
  { id: 'comeback', label: 'Comeback week room', room: true, live: false },
  { id: 'episode', label: 'Episode night room', room: true, live: false },
] as const;

interface Props { spaceId: number; generalChannelId: number | null; onSaved?: (e: CmEventRow) => void }

export function EventEditor({ spaceId, generalChannelId, onSaved }: Props): React.ReactElement {
  const toast = useUxToast();
  const [kind, setKind] = useState<(typeof KINDS)[number]['id']>('quiz_night');
  const [title, setTitle] = useState('');
  const [starts, setStarts] = useState('');
  const [ends, setEnds] = useState('');
  const [code, setCode] = useState('');
  const [body, setBody] = useState('');
  const [spoilerRoom, setSpoilerRoom] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const k = KINDS.find((x) => x.id === kind)!;
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  async function save(): Promise<void> {
    setErr('');
    const s = Date.parse(starts);
    const e = Date.parse(ends);
    if (!title.trim() || Number.isNaN(s) || Number.isNaN(e) || e <= s) { setErr('Give it a title, a start and an end after the start.'); return; }
    if (k.room && e - s > 7 * 86400_000) { setErr('Event rooms last 7 days at most.'); return; }
    setBusy(true);
    const r = await call<{ event: CmEventRow }>('POST', '/api/community/events', {
      space: spaceId, kind, title: title.trim(), ...(body.trim() ? { body: body.trim() } : {}), starts_at: new Date(s).toISOString(), ends_at: new Date(e).toISOString(),
      ...(!k.room && generalChannelId ? { channel: generalChannelId } : {}), ...(k.live && code.trim() ? { live_room_code: code.trim().toUpperCase() } : {}),
    });
    setBusy(false);
    if (!r.ok) { setErr(r.error.error === 'limit_reached' ? 'A space can have 1 open event room. Pick #general, or end that room first. Event rooms last 7 days at most.' : errorText(r.error)); return; }
    toast('Event saved');
    onSaved?.(r.data.event);
  }

  return (
    <form className="cm-stack" data-testid="event-editor" onSubmit={(ev) => { ev.preventDefault(); void save(); }}>
      <h2 className="cm-h2">New event</h2>
      <label className="cm-stack" style={{ gap: 6 }}><span className="cm-h3">Title</span><input className="cm-input" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} /></label>
      <fieldset className="cm-stack" style={{ border: 0, padding: 0, margin: 0, gap: 6 }}><legend className="cm-h3">Kind</legend>
        <div className="cm-choice" role="radiogroup" aria-label="Kind">{KINDS.map((x) => <button key={x.id} type="button" role="radio" aria-checked={kind === x.id} className="ux-chip" aria-pressed={kind === x.id} onClick={() => setKind(x.id)}>{x.label}</button>)}</div>
      </fieldset>
      <div className="cm-row" style={{ gap: 12, flexWrap: 'wrap' }}>
        <label className="cm-stack" style={{ gap: 6 }}><span className="cm-h3">Start</span><input className="cm-input" type="datetime-local" value={starts} onChange={(e) => setStarts(e.target.value)} /></label>
        <label className="cm-stack" style={{ gap: 6 }}><span className="cm-h3">End</span><input className="cm-input" type="datetime-local" value={ends} onChange={(e) => setEnds(e.target.value)} /></label>
      </div>
      <p className="cm-hint">Your time zone: {zone}. Fans see it in their own time zone.</p>
      <p className="cm-small"><b>Room</b> {k.room ? 'New event room' : '#general'}</p>
      {k.live ? <label className="cm-stack" style={{ gap: 6 }}><span className="cm-h3">Live room code</span><input className="cm-input" value={code} maxLength={12} onChange={(e) => setCode(e.target.value)} /></label> : null}
      {k.room ? <label className="cm-check"><input type="checkbox" checked={spoilerRoom} onChange={(e) => setSpoilerRoom(e.target.checked)} /> Spoiler room (asks once on entry)</label> : null}
      <label className="cm-stack" style={{ gap: 6 }}><span className="cm-h3">Description</span><textarea className="cm-textarea" value={body} maxLength={500} onChange={(e) => setBody(e.target.value)} /></label>
      {err ? <Banner tone="no" icon="alert" role="alert"><p>{err}</p></Banner> : null}
      <div className="cm-actions-row"><UxButton type="submit" variant="primary" disabled={busy}>Save event</UxButton></div>
      <p className="cm-hint">No countdown, no &quot;going&quot; count. Reminders show from 5, as a real number.</p>
    </form>
  );
}
