'use client';

// Owner console, tab Escalations (board S32 states 2 and 9): P0 first, then age. Open shows what the queue holds about the item,
// Resolve opens a sheet with an outcome and a note for the log; a threat to life also offers "Reported to the authorities (PHAROS),
// legal hold on". Lane D (CMD).

import { useState } from 'react';

import { OUTCOMES, NOTE_MAX, noteProblem, outcomesFor, slaText, sortEscalations, formatAge, spaceTitle } from '@/lib/community/console-view';
import { adminApi } from '@/lib/community/mod-client';
import { REPORT_REASON_TEXT } from '@/lib/community/types';

import { Btn, Chip, Dialog, DialogFoot, ErrorLine, Field, Heading, Loaded, Radios, Toast, textareaCls, useToast } from './ui';
import { failText, useLoad } from './use-load';
import { useNow } from './use-now';

import type { OutcomeId } from '@/lib/community/console-view';
import type { ApiResult } from '@/lib/community/mod-client';
import type { CmAdminSpace, CmQueueItem } from '@/lib/community/contract.types';

export interface EscalationsData { items: CmQueueItem[]; spaces: CmAdminSpace[] }
export interface EscalationsTabProps { initial?: EscalationsData; resolve?: string | null; open?: string | null; nowMs?: number }

async function loadEsc(): Promise<ApiResult<EscalationsData>> {
  const [e, s] = await Promise.all([adminApi.escalations(), adminApi.spaces()]);
  if (!e.ok) return e;
  return { ok: true, data: { items: e.data.items, spaces: s.ok ? s.data.spaces : [] } };
}

export function EscalationsTab({ initial, resolve: resolveIn = null, open: openIn = null, nowMs }: EscalationsTabProps): React.ReactElement {
  const load = useLoad(loadEsc, initial);
  const now = useNow(nowMs);
  const [resolving, setResolving] = useState<string | null>(resolveIn);
  const [opened, setOpened] = useState<string | null>(openIn);
  const [outcome, setOutcome] = useState<OutcomeId>('action_taken');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const items = load.data ? sortEscalations(load.data.items) : [];
  const spaces = load.data?.spaces ?? [];
  const item = resolving ? (items.find((i) => i.key === resolving) ?? null) : null;
  const where = (id: number | null): string => {
    const s = spaces.find((x) => x.id === id);
    return s ? spaceTitle(s) : '';
  };

  const submit = async (): Promise<void> => {
    if (!item) return;
    const p = noteProblem(note);
    if (p) return setError(p);
    setBusy(true);
    const r = await adminApi.resolveEscalation(item.key, outcome, note.trim());
    setBusy(false);
    if (r.ok) {
      setResolving(null);
      setNote('');
      setError(null);
      toast.say('Resolved. The note is in the audit log.');
      load.reload();
    } else setError(failText(r));
  };

  return (
    <div>
      <Heading sub="P0 items and escalations reach you by email within minutes">Escalations</Heading>
      <Loaded loading={load.loading} error={load.error}>
        {items.length === 0 ? (
          <p className="text-sm text-secondary">No escalations. P0 items and escalations reach you by email within minutes.</p>
        ) : (
          <ul className="flex flex-col gap-3" aria-label="Escalations">
            {items.map((e) => (
              <li key={e.key} className="rounded-xl border border-default bg-surface p-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2">
                      <Chip tone={e.priority === 0 ? 'bad' : e.priority === 1 ? 'warn' : 'neutral'}>{slaText(e, now)}</Chip>
                      <span className="text-xs text-secondary">{formatAge(e.created_at, now)}</span>
                    </p>
                    <p className="mt-1 font-bold text-primary">{e.title}{where(e.space_id) ? ` in ${where(e.space_id)}` : ''}</p>
                    <p className="text-xs text-secondary">
                      {e.reasons.length ? e.reasons.map((r) => REPORT_REASON_TEXT[r]).join(', ') : 'Automatic'}{e.report_count ? ` · ${e.report_count} ${e.report_count === 1 ? 'report' : 'reports'}` : ''}
                    </p>
                    {opened === e.key ? (
                      <div className="mt-2 rounded-lg border border-default p-3 text-sm text-primary">
                        {e.author ? <p className="text-xs text-secondary">By @{e.author.handle}{e.hidden ? ', hidden' : ''}</p> : null}
                        <p>{e.excerpt ?? 'No text kept for this item.'}</p>
                        {e.assigned_to ? <p className="mt-1 text-xs text-secondary">Taken by @{e.assigned_to.handle}</p> : null}
                      </div>
                    ) : null}
                  </div>
                  <div className="flex gap-2">
                    <Btn small aria-expanded={opened === e.key} onClick={() => setOpened(opened === e.key ? null : e.key)}>Open</Btn>
                    <Btn small tone="primary" onClick={() => { setResolving(e.key); setOutcome('action_taken'); setNote(''); setError(null); }}>Resolve</Btn>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Loaded>

      {item ? (
        <Dialog title={`Resolve: ${item.title}`} onClose={() => setResolving(null)}>
          <div className="mt-3 flex flex-col gap-4">
            <Radios legend="Outcome" value={outcome} options={outcomesFor(item).map((o) => ({ id: o.id, label: o.label }))} onChange={setOutcome} />
            <Field label={`Note for the log (${NOTE_MAX})`} hint={`${note.length} of ${NOTE_MAX}`}>{(id, d) => <textarea id={id} aria-describedby={d} rows={4} maxLength={NOTE_MAX} className={textareaCls} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
          </div>
          <ErrorLine text={error} />
          <DialogFoot onCancel={() => setResolving(null)} confirm="Resolve" busy={busy} onConfirm={() => void submit()} />
        </Dialog>
      ) : null}
      <Toast text={toast.text} />
    </div>
  );
}

export { OUTCOMES };
