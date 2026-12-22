'use client';

// The Members tab (plan 6.5): search, role and tier, sanctions history, private notes. Notes are staff only and never shown to the fan.
// The board S27 draws no Members tab, so its texts are plain and short (see the GAPS lines of docs/o1/requests/CMD-ui.md, U2). Lane D (CMD), U2.

import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';

import { UxButton } from '@/components/ux-v1/button';
import { errorText } from '@/lib/community/mod-errors';
import { SIZES } from '@/lib/community/types';

import { CARD, cx, defaultApi, FIELD, Live, MUTED, PersonDot, Skeleton } from '../mod/mod-ui';
import { TIER_WORD, dayText, sanctionText, staffRoleWord } from './staff-view';

import type { CmSpaceView } from '@/lib/community/contract.types';
import type { MemberRowView } from '@/lib/community/mod-client';
import type { StaffRole } from '@/lib/community/permissions';
import type { ModApi } from '../mod/mod-ui';

export interface MembersTabProps {
  space: Pick<CmSpaceView, 'id'>;
  viewer: { id: string; handle: string; role: StaffRole };
  readOnly?: boolean;
  basePath?: string;
  api?: ModApi;
  timeZone?: string;
  /** Board states and tests. */
  initialMembers?: readonly MemberRowView[];
}

export const MEMBERS_EMPTY = { title: 'No member matches.', body: 'Try another handle.' } as const;

export function MemberCard({ m, onNote, readOnly, timeZone }: { m: MemberRowView; onNote?: (user: string, body: string) => Promise<string | null>; readOnly?: boolean; timeZone?: string }): React.ReactElement {
  const [note, setNote] = useState('');
  const [notes, setNotes] = useState(m.notes);
  const [msg, setMsg] = useState<string | null>(null);
  const add = async (): Promise<void> => {
    const body = note.trim();
    if (!body || !onNote) return;
    const e = await onNote(m.user.id, body);
    if (e) { setMsg(e); return; }
    setNotes((l) => [...l, { id: -l.length - 1, body, at: new Date().toISOString() }]);
    setNote('');
    setMsg('Note saved.');
  };
  return (
    <li className={cx(CARD, 'grid gap-2 p-4')}>
      <div className="flex items-center gap-3">
        <PersonDot handle={m.user.handle} size={36} />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">@{m.user.handle}</p>
          <p className={cx('text-[13px]', MUTED)}>{m.role === 'member' ? TIER_WORD[m.tier] : staffRoleWord(m.role)} · joined {dayText(m.joined_at, timeZone)}</p>
        </div>
      </div>
      <div>
        <h4 className="text-[13px] font-semibold uppercase tracking-wide text-[var(--ux-muted)]">Sanctions</h4>
        {m.sanctions.length ? <ul className="text-[14px]">{m.sanctions.map((s, i) => <li key={i}>{sanctionText(s, timeZone)}</li>)}</ul> : <p className={cx('text-[14px]', MUTED)}>None.</p>}
      </div>
      <div>
        <h4 className="text-[13px] font-semibold uppercase tracking-wide text-[var(--ux-muted)]">Private notes</h4>
        {notes.length ? <ul className="grid gap-1 text-[14px]">{notes.map((n) => <li key={n.id} className="break-words">{n.body} <span className={MUTED}>· {dayText(n.at, timeZone)}</span></li>)}</ul> : <p className={cx('text-[14px]', MUTED)}>None.</p>}
        {!readOnly && onNote ? (
          <div className="mt-2 flex flex-wrap gap-2">
            <input className={cx(FIELD, 'min-w-0 flex-1')} aria-label={`Private note about @${m.user.handle}`} maxLength={SIZES.note} placeholder="Add a private note" value={note} onChange={(e) => setNote(e.target.value)} />
            <UxButton variant="ghost" onClick={() => void add()} disabled={!note.trim()}>Add note</UxButton>
          </div>
        ) : null}
        {msg ? <Live className={MUTED}>{msg}</Live> : null}
      </div>
    </li>
  );
}

export function MembersTab({ space, readOnly, api = defaultApi, timeZone, initialMembers }: MembersTabProps): React.ReactElement {
  const initialQ = (useSearchParams()?.get('q') ?? '').replace(/^@/, '');
  const [q, setQ] = useState(initialQ);
  const [rows, setRows] = useState<readonly MemberRowView[]>(initialMembers ?? []);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(initialMembers || readOnly ? 'ready' : 'loading');
  const [err, setErr] = useState<string | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  const load = useCallback(async (query: string, cursor?: string): Promise<void> => {
    if (readOnly) return;
    const r = await api.members(space.id, { ...(query ? { q: query } : {}), ...(cursor ? { cursor } : {}) });
    if (!alive.current) return;
    if (!r.ok) { setStatus('error'); setErr(errorText(r.error)); return; }
    setRows((l) => (cursor ? [...l, ...r.data.members] : r.data.members));
    setNext(r.data.next_cursor);
    setStatus('ready');
    setErr(null);
  }, [api, readOnly, space.id]);
  useEffect(() => { if (!initialMembers) void load(initialQ); }, [load, initialMembers, initialQ]);

  const onNote = async (user: string, body: string): Promise<string | null> => {
    const r = await api.note(space.id, user, body);
    return r.ok ? null : errorText(r.error);
  };

  return (
    <section aria-labelledby="mem-h" className="grid gap-4" data-testid="members-tab">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="mem-h" className="text-[20px] font-semibold">Members</h2>
        <form role="search" className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setStatus('loading'); void load(q.replace(/^@/, '')); }}>
          <input className={FIELD} aria-label="Search members" placeholder="Search by handle" value={q} onChange={(e) => setQ(e.target.value)} />
          <UxButton variant="ghost" type="submit" disabled={readOnly}>Search</UxButton>
        </form>
      </div>
      {status === 'loading' ? <Skeleton rows={3} /> : null}
      {status === 'error' ? <Live role="alert" className="text-[var(--ux-no)]">{err}</Live> : null}
      {status === 'ready' && rows.length === 0 ? <div className={cx(CARD, 'p-6 text-center')}><p className="text-[18px] font-semibold">{MEMBERS_EMPTY.title}</p><p className={MUTED}>{MEMBERS_EMPTY.body}</p></div> : null}
      {status === 'ready' && rows.length > 0 ? <ul className="grid gap-3">{rows.map((m) => <MemberCard key={m.user.id} m={m} onNote={onNote} {...(readOnly !== undefined ? { readOnly } : {})} {...(timeZone ? { timeZone } : {})} />)}</ul> : null}
      {next ? <div><UxButton variant="ghost" onClick={() => void load(q.replace(/^@/, ''), next)}>Show more members</UxButton></div> : null}
    </section>
  );
}
