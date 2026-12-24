'use client';

// CM-5: the photos waiting for a click (cover photos of posts, moderation/COVERS.md). Staff at aal2 only (the route answers 404 to anybody else). The photo comes from a
// 5 minute link of the private bucket; Approve shows it on the post, Refuse needs a reason that stays in the database (the author is never told which). No age is shown anywhere.

import { useCallback, useEffect, useState } from 'react';

import { UxButton } from '@/components/ux-v1/button';
import { call, errorText } from '@/lib/community/client';
import { COVER_REFUSE_REASONS } from '@/lib/community/covers';

import { CARD, cx, FIELD, MUTED, TOUCH } from './mod-ui';

// A 16:9 box as an inline style, not the Tailwind utility: a new utility class would enter the stylesheet of every page, community off included (parity 24/12).
const WIDE = { aspectRatio: '16 / 9' } as const;

interface Row { id: number; at: string; url: string | null; author: { handle: string; name: string | null } | null; post: { id: number; title: string; space_id: number; slug: string } }

export const COVERS_COPY = {
  title: 'Cover photos',
  lead: 'Each photo shows on its post only after you approve it. Until then the post uses its generated cover.',
  empty: 'No photos waiting.',
  failed: 'We could not load the photos. Try again.',
  rules: 'Refuse a photo of a person we cannot place, a selfie or a fan photo, nudity or violence, contact details or a QR code, an agency or press photo, a capture of a video.',
  illegal: 'If an image looks illegal, do not copy or send it anywhere. Refuse it and tell the owner at once.',
} as const;

export function CoversPanelView({ status, rows, busy, error, onApprove, onRefuse, onRetry }: { status: 'loading' | 'ready' | 'error'; rows: readonly Row[]; busy: number | null; error: string | null; onApprove: (id: number) => void; onRefuse: (id: number, reason: string) => void; onRetry: () => void }): React.ReactElement {
  return (
    <section className="mt-6" aria-labelledby="cm-covers-h" data-testid="covers-panel">
      <h2 id="cm-covers-h" className="text-[18px] font-bold">{COVERS_COPY.title}{status === 'ready' && rows.length > 0 ? <span className={cx('ml-2 text-[14px] font-medium', MUTED)}>{rows.length}</span> : null}</h2>
      <p className={cx('mt-1 text-[14px]', MUTED)}>{COVERS_COPY.lead}</p>
      {error ? <p className="mt-2 text-[14px] text-[var(--ux-no)]" role="alert">{error}</p> : null}
      {status === 'loading' ? <p className={cx('mt-3', MUTED)} role="status">Loading the photos</p> : null}
      {status === 'error' ? <div className="mt-3" role="alert"><p>{COVERS_COPY.failed}</p><UxButton variant="ghost" size="sm" onClick={onRetry}>Try again</UxButton></div> : null}
      {status === 'ready' && rows.length === 0 ? <p className={cx('mt-3', MUTED)}>{COVERS_COPY.empty}</p> : null}
      {status === 'ready' && rows.length > 0 ? (
        <>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2" aria-label="Photos waiting for a click">
            {rows.map((r) => <CoverCard key={r.id} r={r} busy={busy === r.id} onApprove={onApprove} onRefuse={onRefuse} />)}
          </ul>
          <p className={cx('mt-3 text-[13px]', MUTED)}>{COVERS_COPY.rules}</p>
          <p className={cx('mt-1 text-[13px]', MUTED)}>{COVERS_COPY.illegal}</p>
        </>
      ) : null}
    </section>
  );
}

function CoverCard({ r, busy, onApprove, onRefuse }: { r: Row; busy: boolean; onApprove: (id: number) => void; onRefuse: (id: number, reason: string) => void }): React.ReactElement {
  const [reason, setReason] = useState('');
  return (
    <li className={cx(CARD, 'overflow-hidden')} data-testid="cover-card">
      {r.url ? (
        // eslint-disable-next-line @next/next/no-img-element -- a 5 minute signed link of the private bucket, not an optimisable asset
        <img src={r.url} alt={`Cover photo for the post "${r.post.title}"`} className="block w-full bg-[var(--ux-surface)] object-cover" style={WIDE} />
      ) : <div className={cx('grid place-items-center bg-[var(--ux-surface)] text-[14px]', MUTED)} style={WIDE}>The photo link could not be made</div>}
      <div className="p-3">
        <p className="m-0 text-[15px] font-semibold">{r.post.title}</p>
        <p className={cx('m-0 text-[13px]', MUTED)}>{r.author ? `@${r.author.handle}` : 'A fan'}</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <UxButton variant="primary" size="sm" disabled={busy} onClick={() => onApprove(r.id)}>Approve</UxButton>
          <label className="sr-only" htmlFor={`cover-reason-${r.id}`}>Reason to refuse</label>
          <select id={`cover-reason-${r.id}`} className={cx(FIELD, TOUCH, 'w-auto')} value={reason} onChange={(e) => setReason(e.target.value)}>
            <option value="">Reason</option>
            {COVER_REFUSE_REASONS.map((x) => <option key={x.code} value={x.code}>{x.label}</option>)}
          </select>
          <UxButton variant="ghost" size="sm" disabled={busy || !reason} onClick={() => onRefuse(r.id, reason)}>Refuse</UxButton>
        </div>
      </div>
    </li>
  );
}

/** The panel with its data: loads once, answers a click, drops the row that was answered. */
export function CoversPanel(): React.ReactElement {
  const [status, setStatus] = useState<'loading' | 'ready' | 'error' | 'hidden'>('loading');
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setStatus('loading');
    const r = await call<{ rows: Row[] }>('GET', '/api/community/mod/covers');
    if (r.ok) { setRows(r.data.rows); setStatus('ready'); } else setStatus(r.status === 403 || r.status === 404 ? 'hidden' : 'error'); // a moderator on probation is not a reviewer: no panel
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function answer(id: number, decision: 'approve' | 'refuse', reason?: string): Promise<void> {
    setBusy(id); setError(null);
    const r = await call<{ ok: boolean }>('POST', '/api/community/mod/covers', { id, decision, ...(reason ? { reason } : {}) });
    setBusy(null);
    if (r.ok) setRows((x) => x.filter((y) => y.id !== id)); else { setError(errorText(r.error)); if (r.status === 404) void load(); }
  }
  if (status === 'hidden') return <></>;
  return <CoversPanelView status={status} rows={rows} busy={busy} error={error} onApprove={(id) => void answer(id, 'approve')} onRefuse={(id, reason) => void answer(id, 'refuse', reason)} onRetry={() => void load()} />;
}
