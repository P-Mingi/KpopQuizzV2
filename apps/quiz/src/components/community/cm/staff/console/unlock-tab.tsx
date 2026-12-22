'use client';

// Owner console, tab Unlock queue (board S31): per site the fandom requests with the four gates D, T, S, C each green or grey with its
// real number, the Open click on Ready rows, the Bunnyverse Lounge rule, and the rest proposals. Plays come from the site's documented
// plays query: no ready 90-day helper exists in the repo, so the Traffic gate reads "Plays: not connected yet" and a row is never Ready on
// a typed number (request filed in docs/o1/requests/CMD-ui.md). Lane D (CMD).

import Link from 'next/link';
import { useEffect, useState } from 'react';

import {
  SITE_NAME, capacityText, hubLoungeCard, nothingReadyText, openUnlockConfirm, restUnlockConfirm, sortUnlockRows, spaceForTarget, toastText, unlockRow, unlockSummary,
} from '@/lib/community/console-view';
import { UNLOCK } from '@/lib/community/unlock';
import { adminApi } from '@/lib/community/mod-client';

import { loadHubInputs } from './data';
import { RestProposals, useDismissed } from './rest-proposals';
import { Btn, Chip, Dialog, DialogFoot, ErrorLine, Heading, Initials, Loaded, Panel, Toast, useToast } from './ui';
import { failText, useLoad } from './use-load';

import type { HubInputs } from './data';
import type { ApiResult } from '@/lib/community/mod-client';
import type { GateCard, UnlockRowView } from '@/lib/community/console-view';
import type { CmAdminSpace, CmSiteFacts } from '@/lib/community/contract.types';
import type { UnlockGateRow } from '@/lib/community/mod-client';

export interface SiteUnlock { site: 'kpop' | 'anime'; facts: CmSiteFacts; spaces: CmAdminSpace[]; gates: UnlockGateRow[] }
export interface UnlockData { sites: SiteUnlock[]; hub: HubInputs | null }
export type UnlockAsk = { kind: 'open'; site: 'kpop' | 'anime'; target: string } | { kind: 'rest'; spaceId: number } | null;

const SHOWN = 6;

async function loadUnlock(): Promise<ApiResult<UnlockData>> {
  const [k, a, hub] = await Promise.all([adminApi.siteFacts('kpop'), adminApi.siteFacts('anime'), loadHubInputs()]);
  if (!k.ok) return k;
  const sites: SiteUnlock[] = [{ site: 'kpop', ...k.data }];
  if (a.ok) sites.push({ site: 'anime', ...a.data });
  return { ok: true, data: { sites, hub: hub.ok ? hub.data : null } };
}

function Gate({ g }: { g: GateCard }): React.ReactElement {
  return (
    <td className="px-3 py-2 align-top">
      <div role="group" aria-label={g.aria} className="flex items-start gap-2">
        <span aria-hidden="true" className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold ${g.met ? 'bg-[var(--ux-pink-fill)] text-[var(--ux-on-accent)]' : 'border border-dashed border-default text-secondary'}`}>{g.na ? '-' : g.met ? 'Y' : ''}</span>
        <span className={`flex flex-col text-sm ${g.met ? 'text-primary' : 'text-secondary'}`}>
          <span className="font-semibold">{g.value}</span>
          <span className="text-xs">{g.sub}</span>
        </span>
      </div>
    </td>
  );
}

function RuleLine({ site }: { site: 'kpop' | 'anime' }): React.ReactElement {
  const t = UNLOCK[site];
  return <p className="text-xs text-secondary">Demand {t.voters} voters in {UNLOCK.votersWindowDays} days, {t.activeVoters} of them active in {UNLOCK.activeWindowDays} days {'·'} Traffic {t.plays.toLocaleString('en-GB')} plays in {UNLOCK.playsWindowDays} days {'·'} Supply {UNLOCK.moderatorsFandom} moderators besides the owner</p>;
}

function SiteBlock({ s, playsKnown, onOpen, showAll, setShowAll }: { s: SiteUnlock; playsKnown: boolean; onOpen: (row: UnlockRowView, hasSpace: boolean) => void; showAll: boolean; setShowAll: (v: boolean) => void }): React.ReactElement {
  const rows = sortUnlockRows(s.gates.map((g) => unlockRow(g, playsKnown)));
  const ready = rows.filter((r) => r.ready);
  const cap = capacityText(s.facts);
  const shown = showAll ? rows : rows.slice(0, SHOWN);
  const none = nothingReadyText(rows);
  return (
    <section aria-labelledby={`un-${s.site}`} className="rounded-xl border border-default bg-surface p-4">
      <div className="flex flex-wrap items-center gap-3">
        <h3 id={`un-${s.site}`} className="text-base font-bold text-primary">{SITE_NAME[s.site]}</h3>
        {ready.length === 0 ? <Chip>Nothing ready</Chip> : <Chip tone="ok">{ready.length} Ready</Chip>}
        <Chip tone={cap.room ? 'ok' : 'warn'}>{cap.text}</Chip>
      </div>
      <div className="mt-1"><RuleLine site={s.site} /></div>
      {ready.length === 0 && rows.length > 0 ? (
        <div className="mt-3">
          <p className="font-semibold text-primary">{none.head}</p>
          <p className="text-sm text-secondary">{none.line}</p>
        </div>
      ) : null}
      {rows.length === 0 ? <p className="mt-3 text-sm text-secondary">No request on this site yet.</p> : null}
      <ul className="mt-3 flex flex-col gap-3" aria-label={`Requests on ${SITE_NAME[s.site]}`}>
        {shown.map((r) => {
          const space = spaceForTarget(s.spaces, s.site, r.target);
          const hasPlanned = !!space && space.status === 'planned';
          return (
            <li key={r.target} className={`rounded-lg border border-default p-3 ${r.ready ? 'border-2 border-accent' : ''}`}>
              <table className="w-full table-fixed border-collapse">
                <caption className="sr-only">{r.name} gates</caption>
                <tbody>
                  <tr>
                    <th scope="row" className="w-48 px-3 py-2 text-left align-top">
                      <span className="flex items-center gap-2"><Initials name={r.name} /><span className="font-bold text-primary">{r.name}</span></span>
                    </th>
                    {r.cards.map((g) => <Gate key={g.id} g={g} />)}
                    <td className="w-40 px-3 py-2 text-right align-top">
                      {r.ready ? (
                        hasPlanned ? <Btn tone="primary" small onClick={() => onOpen(r, true)}>Open</Btn> : <Link href={`/admin/community?new=${encodeURIComponent(r.name)}`} className="text-sm font-semibold text-primary underline">Create the space</Link>
                      ) : r.waitingForRoom ? (
                        <span className="text-xs text-secondary">Waiting for room. A slot opens at WAP {(Math.floor(s.facts.wap_mean_2w / UNLOCK.capacityPerWap) + 1) * UNLOCK.capacityPerWap}, or when a fandom space rests.</span>
                      ) : r.playsPending ? (
                        <span className="text-xs text-secondary">Three gates are green. Plays are not connected, so it cannot be Ready here.</span>
                      ) : (
                        <span className="text-xs text-secondary">{r.toGo}</span>
                      )}
                    </td>
                  </tr>
                </tbody>
              </table>
            </li>
          );
        })}
      </ul>
      {rows.length > SHOWN ? <div className="mt-3"><Btn small onClick={() => setShowAll(!showAll)}>{showAll ? 'Show fewer' : `Show all ${rows.length} requests`}</Btn></div> : null}
    </section>
  );
}

export function HubBlock({ hub }: { hub: HubInputs }): React.ReactElement {
  const c = hubLoungeCard({ kpop: hub.kpop, anime: hub.anime, hubVotes: hub.votes, hubMods: hub.mods, name: hub.name });
  return (
    <section aria-labelledby="un-hub" className="rounded-xl border border-default bg-surface p-4">
      <div className="flex flex-wrap items-center gap-3">
        <h3 id="un-hub" className="text-base font-bold text-primary">{SITE_NAME.hub}</h3>
        {c.ready ? <Chip tone="ok">Ready by {c.by === 'activity' ? 'activity' : 'votes'}</Chip> : <Chip>Nothing ready</Chip>}
        <Chip>Lounges do not count in capacity</Chip>
      </div>
      <p className="mt-1 text-xs text-secondary">Both site Lounges at WAP {UNLOCK.hubLoungeWap}+ for {UNLOCK.hubLoungeWeeks} weeks in a row, or {UNLOCK.hubLoungeVotes}+ hub votes with {UNLOCK.hubLoungeModerators} moderators</p>
      <div className="mt-3 rounded-lg border border-default p-3">
        <table className="w-full table-fixed border-collapse">
          <caption className="sr-only">{c.name} gates</caption>
          <tbody>
            <tr>
              <th scope="row" className="w-48 px-3 py-2 text-left align-top"><span className="flex items-center gap-2"><Initials name={c.name} /><span className="font-bold text-primary">{c.name}</span></span></th>
              {c.cards.map((g) => <Gate key={g.label} g={g} />)}
              <td className="w-40 px-3 py-2 text-right align-top text-xs text-secondary">{c.ready ? 'Open it from Spaces' : 'Opens by either path'}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}

export interface UnlockTabProps { initial?: UnlockData; ask?: UnlockAsk; playsKnown?: boolean; nowMs?: number; showAll?: boolean }

export function UnlockTab({ initial, ask: askIn = null, playsKnown = true, nowMs, showAll: showAllIn = false }: UnlockTabProps): React.ReactElement {
  const load = useLoad(loadUnlock, initial);
  const [ask, setAsk] = useState<UnlockAsk>(askIn);
  const [showAll, setShowAll] = useState<Record<string, boolean>>(showAllIn ? { kpop: true, anime: true } : {});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const [now, setNow] = useState(nowMs ?? 0);
  useEffect(() => { if (nowMs === undefined) setNow(Date.now()); }, [nowMs]);

  const data = load.data;
  const allSpaces = data ? data.sites.flatMap((s) => s.spaces) : [];
  const dismissed = useDismissed(allSpaces);
  const readyCount = data ? data.sites.reduce((n, s) => n + s.gates.map((g) => unlockRow(g, playsKnown)).filter((r) => r.ready).length, 0) : 0;
  const proposals = allSpaces.filter((s) => s.kind === 'fandom' && s.status === 'open' && s.quiet_windows === 2 && !dismissed.isDismissed(s.id));

  const openRow = ask?.kind === 'open' && data ? data.sites.find((s) => s.site === ask.site)?.gates.find((g) => g.target === ask.target) ?? null : null;
  const openSpace = ask?.kind === 'open' && data ? spaceForTarget(data.sites.find((s) => s.site === ask.site)?.spaces ?? [], ask.site, ask.target) : null;
  const restSpace = ask?.kind === 'rest' ? allSpaces.find((s) => s.id === ask.spaceId) ?? null : null;
  const voters = openRow ? Number(/Votes: (\d+)/.exec(openRow.gates.find((g) => g.id === 'D')?.text ?? '')?.[1] ?? 0) : 0;

  const confirmOpen = async (): Promise<void> => {
    if (!openSpace || !openRow) return;
    setBusy(true);
    const r = await adminApi.setStatus(openSpace.id, 'open', openSpace.access);
    setBusy(false);
    if (r.ok) {
      setAsk(null);
      setError(null);
      toast.say(toastText.opened(openRow.name, voters));
      load.reload();
    } else setError(failText(r));
  };
  const confirmRest = async (): Promise<void> => {
    if (!restSpace) return;
    setBusy(true);
    const r = await adminApi.setStatus(restSpace.id, 'resting');
    setBusy(false);
    if (r.ok) {
      setAsk(null);
      setError(null);
      toast.say(toastText.rested(restSpace.name));
      load.reload();
    } else setError(failText(r));
  };

  return (
    <div>
      <Heading sub="A fandom space is Ready when all four gates are green. You click Open. Review it every week, together with the rest proposals.">Unlock queue</Heading>
      <Loaded loading={load.loading} error={load.error}>
        {data ? (
          <div className="flex flex-col gap-5">
            <p className="text-sm font-semibold text-primary" aria-live="polite">{unlockSummary(readyCount, proposals.length)}</p>
            <p className="text-xs text-secondary">Gates are measured by the daily cron from real data. Eligible voter: account 7+ days, 15+, no active sanction, not Team. Plays come from the documented plays query, never a typed number.</p>
            {data.sites.map((s) => (
              <SiteBlock key={s.site} s={s} playsKnown={playsKnown} showAll={!!showAll[s.site]} setShowAll={(v) => setShowAll({ ...showAll, [s.site]: v })} onOpen={(r) => setAsk({ kind: 'open', site: s.site, target: r.target })} />
            ))}
            {data.hub ? <HubBlock hub={data.hub} /> : null}
            <Panel label="Rest proposals">
              <h3 className="text-base font-bold text-primary">Rest proposals</h3>
              <p className="mb-3 text-xs text-secondary">Two quiet 28-day windows in a row. Lounges never rest.</p>
              <RestProposals full spaces={allSpaces} nowMs={now} isDismissed={dismissed.isDismissed} onDismiss={(s) => { void dismissed.dismiss(s.id); toast.say(toastText.dismissed); }} onRest={(s) => setAsk({ kind: 'rest', spaceId: s.id })} />
            </Panel>
          </div>
        ) : null}
      </Loaded>

      {ask?.kind === 'open' && openRow ? (
        <Dialog title={openUnlockConfirm(openRow.name, voters).title} onClose={() => setAsk(null)}>
          <p className="mt-2 text-sm text-primary">{openUnlockConfirm(openRow.name, voters).body}</p>
          <ul className="mt-2 list-disc pl-5 text-sm text-primary">{openUnlockConfirm(openRow.name, voters).lines.map((l) => <li key={l}>{l}</li>)}</ul>
          <ErrorLine text={error} />
          <DialogFoot onCancel={() => setAsk(null)} confirm={openUnlockConfirm(openRow.name, voters).confirm} busy={busy} onConfirm={() => void confirmOpen()} />
        </Dialog>
      ) : null}
      {ask?.kind === 'rest' && restSpace ? (
        <Dialog title={restUnlockConfirm(restSpace).title} onClose={() => setAsk(null)}>
          <p className="mt-2 text-sm text-primary">{restUnlockConfirm(restSpace).body}</p>
          <ul className="mt-2 list-disc pl-5 text-sm text-primary">{restUnlockConfirm(restSpace).lines.map((l) => <li key={l}>{l}</li>)}</ul>
          <ErrorLine text={error} />
          <DialogFoot onCancel={() => setAsk(null)} confirm={restUnlockConfirm(restSpace).confirm} busy={busy} onConfirm={() => void confirmRest()} />
        </Dialog>
      ) : null}
      <Toast text={toast.text} />
    </div>
  );
}
