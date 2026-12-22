'use client';

// Owner console, Filters tab, panel "Automatic rules" (AUTOMOD-1): every rule of the engine with its mode (on, shadow, off) and its hits of
// the last 7 days. The owner switches a mode here; the server checks the role again (owner and global admin only). Setting a rule to Off asks first.

import { useState } from 'react';

import { AUTOMOD_COUNT_TEXT, AUTOMOD_MODES, AUTOMOD_OFF_WARNING, automodRows, modeLabel } from '@/lib/community/console-view';
import { adminApi } from '@/lib/community/mod-client';

import { Chip, Dialog, DialogFoot, ErrorLine, Heading, Loaded, Panel, Table, tdCls, trCls, useToast, Toast } from './ui';
import { failText, useLoad } from './use-load';

import type { AutomodMode, AutomodOverview } from '@/lib/community/contract.types';

export interface RulesPanelProps {
  initial?: AutomodOverview;
  /** The confirm "turn off" open on this rule (a test shows it). */
  ask?: { id: string } | null;
}

export function RulesPanel({ initial, ask: askIn = null }: RulesPanelProps): React.ReactElement {
  const load = useLoad(() => adminApi.automod(), initial);
  const [ask, setAsk] = useState(askIn);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const toast = useToast();
  const rows = automodRows(load.data);

  const set = async (id: string, mode: AutomodMode): Promise<void> => {
    setBusy(id);
    setErr(null);
    const r = await adminApi.setRuleMode(id, mode);
    setBusy(null);
    setAsk(null);
    if (r.ok) {
      toast.say(`${id} is now ${modeLabel(mode).toLowerCase()}.`);
      load.reload();
    } else setErr(failText(r));
  };

  const pick = (id: string, mode: AutomodMode, now: AutomodMode): void => {
    if (mode === now) return;
    if (mode === 'off') setAsk({ id });
    else void set(id, mode);
  };

  return (
    <Panel label="Automatic rules" className="mt-6">
      <Heading sub="Each rule of the filter has a mode. Shadow writes to the decision log and changes nothing for the fan.">Automatic rules</Heading>
      <ErrorLine text={err} />
      <Loaded loading={load.loading && !load.data} error={load.error}>
        <Table caption="Automatic rules, their mode and their hits in the last 7 days" head={['Rule', 'Category', 'Mode', 'Last 7 days']}>
          {rows.map((r) => (
            <tr key={r.id} className={trCls}>
              <td className={`${tdCls} font-semibold`}>{r.id}{r.changed ? <> <Chip>Changed</Chip></> : null}</td>
              <td className={`${tdCls} text-secondary`}>{r.category}</td>
              <td className={tdCls}>
                <select
                  aria-label={`Mode of ${r.id}`}
                  value={r.mode}
                  disabled={busy === r.id}
                  className="h-8 rounded-lg border border-default bg-primary px-2 text-sm text-primary"
                  onChange={(e) => pick(r.id, e.target.value as AutomodMode, r.mode)}
                >
                  {AUTOMOD_MODES.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                </select>
              </td>
              <td className={`${tdCls} text-secondary`}>{AUTOMOD_COUNT_TEXT(r.n7d)}</td>
            </tr>
          ))}
        </Table>
      </Loaded>
      {ask ? (
        <Dialog title={`Turn off ${ask.id}?`} onClose={() => setAsk(null)}>
          <p className="mt-2 text-sm text-primary">{AUTOMOD_OFF_WARNING}</p>
          <ErrorLine text={err} />
          <DialogFoot tone="danger" onCancel={() => setAsk(null)} confirm="Turn off" busy={busy === ask.id} onConfirm={() => void set(ask.id, 'off')} />
        </Dialog>
      ) : null}
      <Toast text={toast.text} />
    </Panel>
  );
}
