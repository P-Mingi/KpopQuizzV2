'use client';

// Flow screen 14 "Appeal review": the action, the message (staff view), the appeal, the note to the fan (1 to 500), Keep and Reverse.
// The assignee rule of correction 3 decides whether the buttons work. Lane D (CMD), U2.

import { useState } from 'react';

import { UxButton } from '@/components/ux-v1/button';
import { errorText } from '@/lib/community/mod-errors';
import { actionLabel, appealRouting, appealTitle, decisionHelp, ruleSentence, slaCountdown } from '@/lib/community/mod-view';
import { formatUtc } from '@/lib/community/server/notices';
import { SIZES } from '@/lib/community/types';

import { ModGifChip } from './mod-gif-chip';
import { CARD, cx, defaultApi, FIELD, FOCUS, Live, MUTED, PriorityChip, slaClass, TOUCH } from './mod-ui';

import type { CmQueueDetail } from '@/lib/community/contract.types';
import type { StaffRole } from '@/lib/community/permissions';
import type { ModApi } from './mod-ui';

export const NOTE_HELP = 'Write a note. The fan reads it on the notice.';

export interface AppealReviewProps {
  detail: CmQueueDetail;
  viewer: { id: string; handle: string; role: StaffRole };
  now: Date;
  /** "STAY space". */
  spaceLabel: string;
  /** Handle of each staff member by user id, for "By". */
  handles?: Readonly<Record<string, string>>;
  readOnly?: boolean;
  /** Starting note (board states). */
  note?: string;
  api?: Pick<ModApi, 'decideAppeal' | 'act'>;
  onBack?: () => void;
  onDecided?: (outcome: 'upheld' | 'reversed') => void;
}

export function AppealReview({ detail, viewer, now, spaceLabel, handles = {}, readOnly, note: note0 = '', api = defaultApi, onBack, onDecided }: AppealReviewProps): React.ReactElement {
  const [note, setNote] = useState(note0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const ap = detail.appeal;
  const item = detail.item;
  if (!ap) return <p role="alert" className={CARD + ' p-4'}>{errorText({ error: 'not_found' })}</p>;

  const rows = ap.action_rows;
  const routing = appealRouting(viewer, rows, spaceLabel);
  const sla = slaCountdown(item, now);
  const handle = item.author?.handle ?? '';
  const noteEmpty = !note.trim();
  const off = busy || readOnly || !routing.canDecide || noteEmpty || ap.status !== 'open';
  const first = rows.find((r) => r.actor_role !== 'system') ?? rows[0];
  const bundleLabel = rows.map((r) => actionLabel(r.action, r.duration_s)).join(' + ') || 'No action';
  const who = first ? (first.actor_id ? `${handles[first.actor_id] ? `@${handles[first.actor_id]}` : 'A moderator'} (${first.actor_role === 'system' ? 'Automated' : first.actor_role.replace('_', ' ')})` : 'Automated') : '';
  const msg = detail.context.target;

  const decide = async (outcome: 'upheld' | 'reversed'): Promise<void> => {
    if (off) return;
    setBusy(true);
    setErr(null);
    const r = await api.decideAppeal(ap.id, outcome, note.trim());
    setBusy(false);
    if (!r.ok) { setErr(errorText(r.error)); return; }
    onDecided?.(outcome);
  };
  const escalate = async (): Promise<void> => {
    setBusy(true);
    setErr(null);
    const r = await api.act({ ...(item.space_id !== null ? { space: item.space_id } : {}), target_type: 'appeal', target_id: String(ap.id), actions: [{ action: 'escalate' }], ...(note.trim() ? { reason: note.trim() } : {}) });
    setBusy(false);
    if (!r.ok) { setErr(errorText(r.error)); return; }
    onDecided?.('upheld');
  };

  return (
    <article className={cx(CARD, 'grid gap-4 p-4 md:p-5')} aria-labelledby="appeal-h" data-testid="appeal-review">
      {onBack ? <button type="button" onClick={onBack} className={cx('justify-self-start font-semibold underline md:hidden', TOUCH, FOCUS)}>Back to the queue</button> : null}
      <header className="grid gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <PriorityChip priority={item.priority} />
          <span className={cx('text-[14px]', slaClass(sla.tone))}>{sla.label}</span>
        </div>
        <h2 id="appeal-h" className="text-[18px] font-semibold">{appealTitle(handle, rows)}</h2>
      </header>

      {routing.message ? <p role="note" className="rounded-xl border border-[var(--ux-edge)] bg-[var(--ux-surface)] p-3 text-[14px]">{routing.message}</p> : null}

      <section aria-labelledby="ap-act-h">
        <h3 id="ap-act-h" className="text-[13px] font-semibold uppercase tracking-wide text-[var(--ux-muted)]">The action</h3>
        <dl className="mt-1 grid gap-1 text-[14px]">
          {[
            ['When', first ? formatUtc(first.at) : ''],
            ['By', who],
            ['What', bundleLabel],
            ['Rule', ruleSentence(first?.rule ?? null)],
            ['Reason shown', first?.reason ?? ''],
            ['Linked', [first?.report_id ? `Report ${first.report_id}` : '', first ? `notice ${first.bundle_id}` : ''].filter(Boolean).join(' · ')],
          ].map(([k, v]) => <div key={k} className="grid grid-cols-[110px_1fr] gap-2"><dt className={MUTED}>{k}</dt><dd className="break-words">{v}</dd></div>)}
        </dl>
      </section>

      {msg ? (
        <section aria-labelledby="ap-msg-h">
          <h3 id="ap-msg-h" className="text-[13px] font-semibold uppercase tracking-wide text-[var(--ux-muted)]">The message, staff view</h3>
          {msg.gif ? <ModGifChip gif={msg.gif} /> : <p className="mt-1 break-words rounded-xl bg-[var(--ux-surface)] p-3 text-[15px]">{msg.body}</p>}
        </section>
      ) : null}

      <section aria-labelledby="ap-body-h">
        <h3 id="ap-body-h" className="text-[13px] font-semibold uppercase tracking-wide text-[var(--ux-muted)]">The appeal · {formatUtc(ap.created_at)} · {ap.body.length} / {SIZES.appeal.toLocaleString('en-US')}</h3>
        <p className="mt-1 whitespace-pre-wrap break-words rounded-xl bg-[var(--ux-surface)] p-3 text-[15px]">{ap.body}</p>
      </section>

      <section className="grid gap-1" aria-labelledby="ap-dec-h">
        <h3 id="ap-dec-h" className="text-[13px] font-semibold uppercase tracking-wide text-[var(--ux-muted)]">Your decision</h3>
        <label htmlFor="ap-note" className="text-[14px] font-semibold">Note to the fan</label>
        <textarea id="ap-note" rows={3} maxLength={SIZES.note} className={cx(FIELD, noteEmpty && 'border-[var(--ux-no)]')} value={note} aria-invalid={noteEmpty || undefined} aria-describedby="ap-note-h" onChange={(e) => setNote(e.target.value)} disabled={readOnly || ap.status !== 'open'} />
        <div id="ap-note-h" className="flex justify-between gap-2 text-[13px]">
          <span className={noteEmpty ? 'text-[var(--ux-no)]' : MUTED}>{noteEmpty ? NOTE_HELP : ''}</span>
          <span className={MUTED}>{note.length} / {SIZES.note}</span>
        </div>
        <div className="flex flex-wrap gap-2 pt-1">
          <UxButton variant="primary" onClick={() => void decide('upheld')} disabled={off}>Keep</UxButton>
          <UxButton variant="ghost" onClick={() => void decide('reversed')} disabled={off}>Reverse</UxButton>
          <UxButton variant="ghost" onClick={() => void escalate()} disabled={busy || readOnly}>Escalate to the owner</UxButton>
        </div>
        <p className={cx('text-[13px]', MUTED)}>{decisionHelp(rows)}</p>
        {err ? <Live role="alert" className="text-[var(--ux-no)]">{err}</Live> : null}
      </section>
    </article>
  );
}
