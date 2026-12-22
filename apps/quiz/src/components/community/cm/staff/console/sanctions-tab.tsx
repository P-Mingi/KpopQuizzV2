'use client';

// Owner console, tab Sanctions: community-wide sanctions first (the owner's own scope), space sanctions on request. Lift goes through
// modApi.act with a rule and a reason, like any restricting decision. Lane D (CMD).

import { useState } from 'react';

import { NOTE_MAX, SANCTION_KIND_LABEL, SITE_NAME, endsText, liftAction, spaceTitle } from '@/lib/community/console-view';
import { adminApi, modApi } from '@/lib/community/mod-client';
import { RULE_CODES } from '@/lib/community/types';
import { ruleText } from '@/lib/community/rules-text';

import { Btn, Chip, Dialog, DialogFoot, ErrorLine, Field, Heading, Loaded, Table, Toast, inputCls, tdCls, textareaCls, trCls, useToast } from './ui';
import { failText, useLoad } from './use-load';

import type { CmAdminSpace, CmAuthor, CmSanctionRow } from '@/lib/community/contract.types';
import type { ApiResult } from '@/lib/community/mod-client';
import type { RuleCode } from '@/lib/community/types';

export type SanctionView = CmSanctionRow & { user: CmAuthor };
export interface SanctionsData { sanctions: SanctionView[]; spaces: CmAdminSpace[] }
export interface SanctionsTabProps { initial?: SanctionsData; lift?: number | null; scope?: 'community' | 'all' }

async function loadSanctions(): Promise<ApiResult<SanctionsData>> {
  const [s, sp] = await Promise.all([adminApi.sanctions({ active: true }), adminApi.spaces()]);
  if (!s.ok) return s;
  return { ok: true, data: { sanctions: s.data.sanctions, spaces: sp.ok ? sp.data.spaces : [] } };
}

export function SanctionsTab({ initial, lift: liftIn = null, scope: scopeIn = 'community' }: SanctionsTabProps): React.ReactElement {
  const load = useLoad(loadSanctions, initial);
  const [scope, setScope] = useState<'community' | 'all'>(scopeIn);
  const [lifting, setLifting] = useState<number | null>(liftIn);
  const [rule, setRule] = useState<RuleCode>('R10');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const all = load.data?.sanctions ?? [];
  const list = all.filter((s) => scope === 'all' || s.scope === 'community');
  const target = lifting === null ? null : (all.find((s) => s.id === lifting) ?? null);
  const spaceName = (id: number | null): string => {
    const s = load.data?.spaces.find((x) => x.id === id);
    return s ? spaceTitle(s) : id === null ? 'Whole community' : `Space ${id}`;
  };

  const submit = async (): Promise<void> => {
    if (!target) return;
    if (!reason.trim()) return setError('Write the reason the fan will read.');
    setBusy(true);
    const r = await modApi.act({
      ...(target.space_id !== null ? { space: target.space_id } : {}), target_type: 'member', target_id: target.user_id, actions: [{ action: liftAction(target) }], rule, reason: reason.trim(),
    });
    setBusy(false);
    if (r.ok) {
      setLifting(null);
      setReason('');
      setError(null);
      toast.say(`Sanction lifted for @${target.user.handle}.`);
      load.reload();
    } else setError(failText(r));
  };

  return (
    <div>
      <Heading
        sub="Active sanctions. Community-wide ones are yours; a space sanction can be lifted here too."
        right={
          <div role="group" aria-label="Scope" className="flex gap-1">
            <Btn small aria-pressed={scope === 'community'} tone={scope === 'community' ? 'primary' : 'ghost'} onClick={() => setScope('community')}>Community</Btn>
            <Btn small aria-pressed={scope === 'all'} tone={scope === 'all' ? 'primary' : 'ghost'} onClick={() => setScope('all')}>All spaces</Btn>
          </div>
        }
      >
        Sanctions
      </Heading>
      <Loaded loading={load.loading} error={load.error}>
        {list.length === 0 ? (
          <p className="text-sm text-secondary">No active sanction.</p>
        ) : (
          <Table caption="Active sanctions" head={['Fan', 'Kind', 'Scope', 'Site', 'Ends', '']}>
            {list.map((s) => (
              <tr key={s.id} className={trCls}>
                <td className={`${tdCls} font-semibold`}>@{s.user.handle}</td>
                <td className={tdCls}><Chip>{SANCTION_KIND_LABEL[s.kind]}</Chip></td>
                <td className={tdCls}>{s.scope === 'community' ? 'Whole community' : spaceName(s.space_id)}</td>
                <td className={tdCls}>{SITE_NAME[s.site_id]}</td>
                <td className={tdCls}>{endsText(s.ends_at)}</td>
                <td className={tdCls}><Btn small aria-label={`Lift the sanction of @${s.user.handle}`} onClick={() => { setLifting(s.id); setReason(''); setError(null); }}>Lift</Btn></td>
              </tr>
            ))}
          </Table>
        )}
      </Loaded>

      {target ? (
        <Dialog title={`Lift the ${SANCTION_KIND_LABEL[target.kind].toLowerCase()} of @${target.user.handle}?`} onClose={() => setLifting(null)}>
          <div className="mt-3 flex flex-col gap-4">
            <Field label="Rule" hint={ruleText(rule)?.short ?? undefined}>
              {(id, d) => <select id={id} aria-describedby={d} className={inputCls} value={rule} onChange={(e) => setRule(e.target.value as RuleCode)}>{RULE_CODES.map((r) => <option key={r} value={r}>{r}</option>)}</select>}
            </Field>
            <Field label={`Reason (${NOTE_MAX})`} hint="The fan reads this.">{(id, d) => <textarea id={id} aria-describedby={d} rows={3} maxLength={NOTE_MAX} className={textareaCls} value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>
          </div>
          <ErrorLine text={error} />
          <DialogFoot onCancel={() => setLifting(null)} confirm="Lift" busy={busy} onConfirm={() => void submit()} />
        </Dialog>
      ) : null}
      <Toast text={toast.text} />
    </div>
  );
}
