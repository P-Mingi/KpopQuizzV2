'use client';

// CM-4: the bell of the Spaces screen (prototype V2). It opens the sheet of notifications of the signed-in fan, read from the site's own
// notifications route; the dot comes from the unread count of the viewer state, never from a guess. A failed read says so.

import { useEffect, useRef, useState } from 'react';

import { call } from '@/lib/community/client';
import { stampTime } from '@/lib/community/spaces-hub';

import { useCmRefresh, useCmViewer } from '../viewer';

import { Glyph } from './hub-parts';

interface Row { id: string; title: string; is_read: boolean; created_at: string; link_url: string | null }
interface Answer { notifications: Row[]; unreadCount: number }

export function Bell(): React.ReactElement | null {
  const v = useCmViewer();
  const refresh = useCmRefresh();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [failed, setFailed] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  if (v.status !== 'in') return null;
  const unread = v.me.unread_notifications;

  async function load(): Promise<void> {
    setFailed(false); setRows(null);
    const r = await call<Answer>('GET', '/api/notifications?limit=20');
    if (r.ok && Array.isArray(r.data.notifications)) setRows(r.data.notifications); else setFailed(true);
  }
  function show(): void { setOpen(true); void load(); }
  function hide(): void { setOpen(false); btn.current?.focus(); }
  async function readAll(): Promise<void> {
    const r = await call('POST', '/api/notifications/mark-read', {});
    if (r.ok) { setRows((x) => x?.map((n) => ({ ...n, is_read: true })) ?? x); refresh(); } else setFailed(true);
  }

  return (
    <>
      <button ref={btn} type="button" className="cms-ib" aria-label={`Notifications${unread > 0 ? `, ${unread} new` : ''}`} aria-haspopup="dialog" onClick={show}>
        <Glyph name="bell" />{unread > 0 ? <span className="cms-bd" /> : null}
      </button>
      {open ? <Sheet rows={rows} failed={failed} onClose={hide} onReadAll={() => void readAll()} onRetry={() => void load()} closeRef={closeBtn} /> : null}
    </>
  );
}

function Sheet({ rows, failed, onClose, onReadAll, onRetry, closeRef }: { rows: Row[] | null; failed: boolean; onClose: () => void; onReadAll: () => void; onRetry: () => void; closeRef: React.RefObject<HTMLButtonElement | null> }): React.ReactElement {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
    const key = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') { onClose(); return; }
      if (e.key !== 'Tab' || !box.current) return;
      const f = [...box.current.querySelectorAll<HTMLElement>('button, a[href]')].filter((x) => !x.hasAttribute('disabled'));
      if (f.length === 0) return;
      const first = f[0]!; const last = f[f.length - 1]!;
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [onClose, closeRef]);
  const now = Date.now();
  return (
    <div className="cms-scrim" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="cms-sheet" role="dialog" aria-modal="true" aria-label="Notifications" ref={box}>
        <div className="grab" />
        <div className="cms-shh"><h2>Notifications</h2><button ref={closeRef} type="button" className="cms-ib" aria-label="Close" onClick={onClose}><Glyph name="x" /></button></div>
        {failed ? (
          <div className="cms-empty" role="alert"><b>We could not load your notifications.</b><button type="button" className="cms-btn line sm" onClick={onRetry}>Try again</button></div>
        ) : rows === null ? (
          <div className="cms-skel" aria-busy="true" />
        ) : rows.length === 0 ? (
          <div className="cms-empty"><b>Nothing new yet</b>Replies and mentions will show here.</div>
        ) : (
          <div>
            {rows.map((n) => (
              <div key={n.id} className={`cms-notif${n.is_read ? '' : ' unr'}`}>
                <span className="ic" aria-hidden="true"><Glyph name="bell" size="s" /></span>
                <span>{n.title}<time dateTime={n.created_at}>{stampTime(n.created_at, now)}</time></span>
              </div>
            ))}
          </div>
        )}
        {rows && rows.length > 0 ? <button type="button" className="cms-btn line wide" onClick={onReadAll}>Mark all as read</button> : null}
      </div>
    </div>
  );
}
