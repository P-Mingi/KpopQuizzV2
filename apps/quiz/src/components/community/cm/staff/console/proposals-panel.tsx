'use client';

// Owner console, tab Unlock queue, section "Requests for a new space" (CM-7, the staff side of Request a space). Pending requests per site, oldest first: name, why, the 3 rules, who asked
// (a handle), a flag when the filter held a text, a note when the name is one of our groups. Approve marks the request opened (the space itself is made in the Spaces tab); Decline takes
// one reason from the closed list, which the fan reads as a sentence. Nothing here shows or asks for an age. Owner and global admins only (the route answers 404 to anyone else).

import { useState } from 'react';

import { SITE_NAME } from '@/lib/community/console-view';
import { adminApi } from '@/lib/community/mod-client';

import { Btn, Chip, ErrorLine, Heading, Loaded, Panel, Toast, useToast } from './ui';
import { failText, useLoad } from './use-load';

import type { ApiResult, ProposalDeclineCode, SpaceProposalView } from '@/lib/community/mod-client';

export interface ProposalsData { kpop: SpaceProposalView[]; anime: SpaceProposalView[]; /** A site whose read failed: the text to show instead of a list. */ errors?: { kpop?: string; anime?: string } }
export const DECLINE_REASONS: ReadonlyArray<{ code: ProposalDeclineCode; label: string }> = [
  { code: 'not_allowed', label: 'This kind of space is not allowed' },
  { code: 'about_one_person', label: 'It is about one person' },
  { code: 'meetups', label: 'It is about meeting in person' },
  { code: 'not_busy_yet', label: 'The open spaces are not busy enough yet' },
  { code: 'duplicate', label: 'A space like this already exists' },
  { code: 'other', label: 'Another reason (no sentence shown)' },
];

async function loadProposals(): Promise<ApiResult<ProposalsData>> {
  const [k, a] = await Promise.all([adminApi.spaceProposals('kpop'), adminApi.spaceProposals('anime')]);
  if (!k.ok && !a.ok) return k;
  const errors = { ...(k.ok ? {} : { kpop: failText(k) }), ...(a.ok ? {} : { anime: failText(a) }) };
  return { ok: true, data: { kpop: k.ok ? k.data.proposals : [], anime: a.ok ? a.data.proposals : [], errors } };
}

const day = (iso: string): string => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(iso));

function Row({ p, busy, onApprove, onDecline }: { p: SpaceProposalView; busy: boolean; onApprove: () => void; onDecline: (c: ProposalDeclineCode) => void }): React.ReactElement {
  const [declining, setDeclining] = useState(false);
  const [code, setCode] = useState<ProposalDeclineCode>('not_allowed');
  return (
    <li className="rounded-lg border border-default p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-bold text-primary">{p.name}</span>
        {p.known ? <Chip tone="ok">One of our groups</Chip> : <Chip>Custom name</Chip>}
        {p.flagged ? <Chip tone="warn">The filter held a text</Chip> : null}
        <span className="text-xs text-secondary">Asked by @{p.author ?? 'a fan'} on {day(p.created_at)}</span>
      </div>
      <p className="mt-2 text-sm text-primary">{p.why}</p>
      <ol className="mt-2 list-decimal pl-5 text-sm text-secondary" aria-label={`Rules asked for ${p.name}`}>{p.rules.map((r, i) => <li key={i}>{r}</li>)}</ol>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {declining ? (
          <>
            <label className="text-sm text-primary" htmlFor={`dr-${p.id}`}>Reason</label>
            <select id={`dr-${p.id}`} className="h-9 rounded-lg border border-default bg-surface px-2 text-sm text-primary" value={code} onChange={(e) => setCode(e.target.value as ProposalDeclineCode)}>
              {DECLINE_REASONS.map((r) => <option key={r.code} value={r.code}>{r.label}</option>)}
            </select>
            <Btn tone="primary" small disabled={busy} onClick={() => onDecline(code)}>Decline request</Btn>
            <Btn small onClick={() => setDeclining(false)}>Cancel</Btn>
          </>
        ) : (
          <>
            <Btn tone="primary" small disabled={busy} onClick={onApprove}>Approve</Btn>
            <Btn small disabled={busy} onClick={() => setDeclining(true)}>Decline</Btn>
          </>
        )}
      </div>
    </li>
  );
}

export function ProposalsPanel({ initial }: { initial?: ProposalsData }): React.ReactElement {
  const load = useLoad(loadProposals, initial);
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const decide = async (id: number, status: 'opened' | 'declined', reason?: ProposalDeclineCode): Promise<void> => {
    setBusy(true); setError(null);
    const r = await adminApi.decideSpaceProposal(id, status, reason);
    setBusy(false);
    if (r.ok) { toast.say(status === 'opened' ? 'Marked as opened. Make the space in the Spaces tab. The fan sees it now.' : 'Declined. The fan sees the reason.'); load.reload(); } else setError(r.error.error === 'action_invalid' ? 'This request was already answered.' : failText(r));
  };

  const sites = [['kpop', load.data?.kpop ?? []], ['anime', load.data?.anime ?? []]] as const;
  return (
    <div id="space-requests" className="mt-8" data-testid="space-requests">
      <Panel label="Requests for a new space">
        <Heading sub="Fans ask with a name, a reason and three rules. Approve marks the request opened; the space itself is made in the Spaces tab.">Requests for a new space</Heading>
        <Loaded loading={load.loading} error={load.error}>
          <div className="flex flex-col gap-5">
            {sites.map(([site, list]) => (
              <section key={site} aria-labelledby={`sr-${site}`}>
                <h3 id={`sr-${site}`} className="text-base font-bold text-primary">{SITE_NAME[site]} {list.length > 0 ? <Chip>{list.length} waiting</Chip> : null}</h3>
                {load.data?.errors?.[site] ? <p role="alert" className="mt-2 rounded-lg border border-default px-3 py-2 text-sm font-semibold text-primary">{`${SITE_NAME[site]} requests could not be read. ${load.data.errors[site]}`}</p> : list.length === 0 ? <p className="mt-2 text-sm text-secondary">No request waiting.</p> : (
                  <ul className="mt-2 flex flex-col gap-3">{list.map((p) => <Row key={p.id} p={p} busy={busy} onApprove={() => void decide(p.id, 'opened')} onDecline={(c) => void decide(p.id, 'declined', c)} />)}</ul>
                )}
              </section>
            ))}
          </div>
        </Loaded>
        <ErrorLine text={error} />
      </Panel>
      <Toast text={toast.text} />
    </div>
  );
}
