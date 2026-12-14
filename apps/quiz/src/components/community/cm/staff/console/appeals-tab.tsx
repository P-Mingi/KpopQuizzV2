'use client';

// Owner console, tab Appeals (board S32 state 3): appeals older than 7 days, decided by someone who did not act. Decide opens a note
// form that posts to modApi.decideAppeal. The reversal-rate card is the monthly review (coaching above 20%). Lane D (CMD).

import { useState } from 'react';

import { NOTE_MAX, formatAge, noteProblem, reversalSummaryText, reversalTotals, spaceTitle } from '@/lib/community/console-view';
import { adminApi, modApi } from '@/lib/community/mod-client';

import { Btn, Chip, Dialog, DialogFoot, ErrorLine, Field, Heading, Loaded, Panel, Radios, Toast, textareaCls, useToast } from './ui';
import { failText, useLoad } from './use-load';
import { useNow } from './use-now';

import type { CmAdminSpace, CmQueueItem, CmStaffRowView } from '@/lib/community/contract.types';
import type { ApiResult } from '@/lib/community/mod-client';

export interface AppealsData { items: CmQueueItem[]; spaces: CmAdminSpace[]; staff: CmStaffRowView[] }
export interface AppealsTabProps { initial?: AppealsData; decide?: string | null; nowMs?: number }

async function loadAppeals(): Promise<ApiResult<AppealsData>> {
  const [a, s, st] = await Promise.all([adminApi.appeals(), adminApi.spaces(), adminApi.staff()]);
  if (!a.ok) return a;
  return { ok: true, data: { items: a.data.items, spaces: s.ok ? s.data.spaces : [], staff: st.ok ? st.data.staff : [] } };
}

export function AppealsTab({ initial, decide: decideIn = null, nowMs }: AppealsTabProps): React.ReactElement {
  const load = useLoad(loadAppeals, initial);
  const now = useNow(nowMs);
  const [deciding, setDeciding] = useState<string | null>(decideIn);
  const [outcome, setOutcome] = useState<'upheld' | 'reversed'>('upheld');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const items = load.data?.items ?? [];
  const item = deciding ? (items.find((i) => i.key === deciding) ?? null) : null;
  const sum = reversalSummaryText(reversalTotals(load.data?.staff ?? []), now || Date.now());
  const where = (id: number | null): string => {
    const s = load.data?.spaces.find((x) => x.id === id);
    return s ? spaceTitle(s) : '';
  };

  const submit = async (): Promise<void> => {
    if (!item || item.appeal_id === null) return;
    const p = noteProblem(note);
    if (p) return setError(p);
    setBusy(true);
    const r = await modApi.decideAppeal(item.appeal_id, outcome, note.trim());
    setBusy(false);
    if (r.ok) {
      setDeciding(null);
      setNote('');
      setError(null);
      toast.say(outcome === 'reversed' ? 'Appeal reversed. The fan is told.' : 'Appeal upheld. The fan is told.');
      load.reload();
    } else setError(failText(r));
  };

  return (
    <div>
      <Heading sub="Decided by someone who did not act. These are the appeals nobody answered in 7 days.">Appeals older than 7 days</Heading>
      <Loaded loading={load.loading} error={load.error}>
        <div className="flex flex-col gap-4">
          {items.length === 0 ? (
            <p className="text-sm text-secondary">No appeal is older than 7 days.</p>
          ) : (
            <ul className="flex flex-col gap-3" aria-label="Appeals older than 7 days">
              {items.map((a) => (
                <li key={a.key} className="flex items-start justify-between gap-4 rounded-xl border border-default bg-surface p-4">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2"><span className="font-bold text-primary">@{a.author?.handle ?? 'fan'}</span><Chip tone="warn">{formatAge(a.created_at, now || Date.now()).replace(' ago', '')}</Chip></p>
                    <p className="mt-1 text-sm text-primary">{a.title}{where(a.space_id) ? ` · ${where(a.space_id)}` : ''}</p>
                    <p className="text-xs text-secondary">Can decide: {a.assigned_to ? `@${a.assigned_to.handle}, or you` : 'you or a global admin'}</p>
                  </div>
                  <Btn small tone="primary" onClick={() => { setDeciding(a.key); setOutcome('upheld'); setNote(''); setError(null); }}>Decide</Btn>
                </li>
              ))}
            </ul>
          )}
          <Panel label="Reversal rate">
            <p className="font-bold text-primary">{sum.head}{sum.coaching ? <span className="ml-2"><Chip tone="warn">Coaching</Chip></span> : null}</p>
            <p className="text-xs text-secondary">{sum.sub}</p>
          </Panel>
        </div>
      </Loaded>

      {item ? (
        <Dialog title={`Decide the appeal of @${item.author?.handle ?? 'fan'}`} onClose={() => setDeciding(null)}>
          <p className="mt-2 text-sm text-secondary">{item.title}</p>
          <div className="mt-3 flex flex-col gap-4">
            <Radios legend="Outcome" value={outcome} options={[{ id: 'upheld', label: 'Upheld: the decision stands' }, { id: 'reversed', label: 'Reversed: undo the decision' }]} onChange={setOutcome} />
            <Field label={`Note for the fan and the log (${NOTE_MAX})`} hint={`${note.length} of ${NOTE_MAX}`}>{(id, d) => <textarea id={id} aria-describedby={d} rows={4} maxLength={NOTE_MAX} className={textareaCls} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
          </div>
          <ErrorLine text={error} />
          <DialogFoot onCancel={() => setDeciding(null)} confirm="Send decision" busy={busy} onConfirm={() => void submit()} />
        </Dialog>
      ) : null}
      <Toast text={toast.text} />
    </div>
  );
}
