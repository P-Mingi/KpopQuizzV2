'use client';

// Owner console, tab Spaces (board S29): the list of spaces on the three sites with the row actions that follow the status, the
// confirm dialogs, the rest proposals, the pending space rules and the Create space wizard. Lane D (CMD).

import { useEffect, useState } from 'react';

import {
  SITE_NAME, STATUS_LABEL, accessLabel, hubLoungeCard, quietLabel, spaceActions, spaceConfirm, spaceTitle, formatCount, staffCell, toastText, SITE_ORDER,
} from '@/lib/community/console-view';
import { adminApi, modApi } from '@/lib/community/mod-client';

import { AddModerator } from './add-moderator';
import { loadHubInputs } from './data';
import { CreateSpaceWizard } from './create-wizard';
import { InviteBox } from './invite-box';
import { RestProposals, useDismissed } from './rest-proposals';
import { Btn, Chip, Dialog, DialogFoot, ErrorLine, Heading, Initials, Loaded, Radios, Table, Toast, tdCls, trCls, useToast } from './ui';
import { failText, useLoad } from './use-load';

import type { WizardProps } from './create-wizard';
import type { SpaceActionId } from '@/lib/community/console-view';
import type { CmAdminSpace } from '@/lib/community/contract.types';

export interface PendingRules { space: CmAdminSpace; lines: string[] }
export type SpacesAsk = { kind: Exclude<SpaceActionId, 'access' | 'invite'>; id: number } | { kind: 'access' | 'invite' | 'moderator'; id: number };
/** `owner` is whether the viewer is the owner; a seeded screen that leaves it out reads as the owner's. */
export interface SpacesInitial { spaces: CmAdminSpace[]; pending?: PendingRules[]; hubReady?: boolean; owner?: boolean }

export interface SpacesTabProps {
  initial?: SpacesInitial;
  /** A dialog already open (tests, and the states of the board). */
  ask?: SpacesAsk | null;
  /** The wizard already open, with its seed (tests). */
  wizard?: Pick<WizardProps, 'init' | 'groups' | 'applicants' | 'slugError'> | null;
  prefill?: string | undefined;
  nowMs?: number;
}

export function SpacesTab({ initial, ask: askIn = null, wizard: wizardIn = null, prefill, nowMs }: SpacesTabProps): React.ReactElement {
  const load = useLoad(() => adminApi.spaces(), initial ? { spaces: initial.spaces } : undefined);
  // Naming a moderator by handle is the owner's. Until the screen knows who looks at it, nobody is offered it.
  const me = useLoad(() => adminApi.me(), initial ? { owner: initial.owner ?? true } : undefined);
  const owner = me.data?.owner === true;
  const [pending, setPending] = useState<PendingRules[]>(initial?.pending ?? []);
  const [hubReady, setHubReady] = useState(initial?.hubReady ?? false);
  const [ask, setAsk] = useState<SpacesAsk | null>(askIn);
  const [wizard, setWizard] = useState(wizardIn !== null || prefill !== undefined);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [access, setAccess] = useState<'invite' | 'open'>('invite');
  const toast = useToast();
  const spaces = load.data?.spaces ?? [];
  const dismissed = useDismissed(spaces);
  const now = nowMs ?? Date.now();

  // Space rules waiting for the owner (rules_extra_pending is on the space view, not on the admin list).
  const spaceKey = spaces.map((s) => `${s.id}:${s.status}`).join(',');
  useEffect(() => {
    if (initial?.pending || spaces.length === 0) return;
    let live = true;
    void Promise.all(spaces.filter((s) => s.kind === 'fandom' && s.status !== 'closed').map((s) => modApi.space(s.site_id, s.slug).then((r) => ({ s, r })))).then((all) => {
      if (!live) return;
      setPending(all.flatMap(({ s, r }) => (r.ok && r.data.space.rules_extra_pending && r.data.space.rules_extra_pending.length ? [{ space: s, lines: r.data.space.rules_extra_pending }] : [])));
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spaceKey]);

  // The Bunnyverse Lounge opens by its own rule: read it once when a planned hub Lounge exists.
  const hubPlanned = spaces.some((s) => s.site_id === 'hub' && s.kind === 'lounge' && s.status === 'planned');
  useEffect(() => {
    if (!hubPlanned || initial?.hubReady !== undefined) return;
    let live = true;
    void loadHubInputs().then((r) => {
      if (live && r.ok) setHubReady(hubLoungeCard({ kpop: r.data.kpop, anime: r.data.anime, hubVotes: r.data.votes, hubMods: r.data.mods }).ready);
    });
    return () => {
      live = false;
    };
  }, [hubPlanned, initial?.hubReady]);

  const target = ask ? spaces.find((s) => s.id === ask.id) ?? null : null;

  const run = async (fn: () => Promise<{ ok: true } | { ok: false; text: string }>, done: string): Promise<void> => {
    setBusy(true);
    const r = await fn();
    setBusy(false);
    if (r.ok) {
      setAsk(null);
      setError(null);
      toast.say(done);
      load.reload();
    } else setError(r.text);
  };

  const move = (status: CmAdminSpace['status'], acc?: 'invite' | 'open'): Promise<{ ok: true } | { ok: false; text: string }> =>
    adminApi.setStatus(target!.id, status, acc ?? null).then((r) => (r.ok ? { ok: true as const } : { ok: false as const, text: failText(r) }));

  const grouped = SITE_ORDER.map((id) => ({ id, rows: spaces.filter((s) => s.site_id === id) })).filter((g) => g.rows.length > 0);

  return (
    <div>
      <Heading
        sub="Create, open, rest, reopen and close spaces on the three sites. Only you can. Every change goes to the audit log."
        right={<Btn tone="primary" onClick={() => setWizard(true)}>Create space</Btn>}
      >
        Spaces
      </Heading>

      {wizard ? (
        <div className="mb-6">
          <CreateSpaceWizard {...wizardIn} prefill={prefill} onClose={() => setWizard(false)} onChanged={load.reload} />
        </div>
      ) : null}

      <Loaded loading={load.loading} error={load.error}>
        <div className="mb-4"><RestProposals spaces={spaces} nowMs={now} isDismissed={dismissed.isDismissed} onDismiss={(s) => { void dismissed.dismiss(s.id); toast.say('Proposal dismissed. We ask again after the next quiet window.'); }} onRest={(s) => setAsk({ kind: 'rest', id: s.id })} /></div>

        {pending.length ? (
          <section aria-label="Space rules waiting" className="mb-4 flex flex-col gap-3">
            {pending.map((p) => (
              <div key={p.space.id} className="rounded-xl border border-default bg-surface p-4">
                <p className="font-bold text-primary">Rules waiting for {spaceTitle(p.space)}</p>
                <ul className="mt-2 list-disc pl-5 text-sm text-primary">{p.lines.map((l) => <li key={l}>{l}</li>)}</ul>
                <div className="mt-3 flex gap-2">
                  <Btn tone="primary" small disabled={busy} onClick={() => void run(() => adminApi.approveRules(p.space.id, true).then((r) => (r.ok ? { ok: true as const } : { ok: false as const, text: failText(r) })), 'Rules approved.').then(() => setPending((x) => x.filter((y) => y.space.id !== p.space.id)))}>Approve</Btn>
                  <Btn small disabled={busy} onClick={() => void run(() => adminApi.approveRules(p.space.id, false).then((r) => (r.ok ? { ok: true as const } : { ok: false as const, text: failText(r) })), 'Rules declined.').then(() => setPending((x) => x.filter((y) => y.space.id !== p.space.id)))}>Decline</Btn>
                </div>
              </div>
            ))}
          </section>
        ) : null}

        <Table caption="Spaces on every site" head={['Site', 'Space', 'Status', 'Access', 'Members', 'WAP', 'Quiet', 'Staff', 'Actions']}>
          {grouped.flatMap((g) =>
            g.rows.map((s) => (
              <tr key={s.id} className={trCls}>
                <td className={tdCls}>{SITE_NAME[s.site_id]}</td>
                <td className={tdCls}>
                  <span className="flex items-center gap-2">
                    <Initials name={s.name} />
                    <span className="flex flex-col"><span className="font-semibold">{s.name}</span><span className="text-xs text-secondary">{s.kind === 'lounge' ? 'lounge' : s.slug}</span></span>
                  </span>
                </td>
                <td className={tdCls}><Chip tone={s.status === 'open' ? 'ok' : s.status === 'resting' ? 'warn' : 'neutral'}>{STATUS_LABEL[s.status]}</Chip></td>
                <td className={tdCls}>{accessLabel(s.access)}</td>
                <td className={tdCls}>{formatCount(s.members)}</td>
                <td className={tdCls}>{formatCount(s.wap)}</td>
                <td className={tdCls}>{quietLabel(s)}</td>
                <td className={tdCls}>
                  <span className="flex flex-col items-start gap-1">
                    {staffCell(s).none ? <span className="text-secondary">{staffCell(s).text}</span> : <span>{staffCell(s).text}</span>}
                    {staffCell(s).canAdd && owner ? <Btn small aria-label={`Add moderator ${spaceTitle(s)}`} onClick={() => { setError(null); setAsk({ kind: 'moderator', id: s.id }); }}>Add moderator</Btn> : null}
                  </span>
                </td>
                <td className={tdCls}>
                  <span className="flex flex-wrap gap-1.5">
                    {spaceActions(s, hubReady, true).map((a) => (
                      <Btn key={a.id} small disabled={a.disabled} title={a.why ?? undefined} aria-label={a.disabled ? `${a.label} ${spaceTitle(s)}: ${a.why}` : `${a.label} ${spaceTitle(s)}`} onClick={() => { if (a.id === 'access') setAccess(s.access); setAsk({ kind: a.id as SpacesAsk['kind'], id: s.id } as SpacesAsk); }}>{a.label}</Btn>
                    ))}
                  </span>
                  {spaceActions(s, hubReady, true).find((a) => a.disabled) ? <span className="mt-1 block text-xs text-secondary">{spaceActions(s, hubReady, true).find((a) => a.disabled)?.why}</span> : null}
                </td>
              </tr>
            )),
          )}
        </Table>
        <p className="mt-3 text-xs text-secondary">Rest, Reopen and Close ask to confirm; Set access switches invite and open. Numbers are exact here: the console is staff-only. Lounges never rest and do not count in the capacity formula.{me.data && !owner ? ' Moderators are appointed from the approved applications, in Roles.' : ''}</p>
      </Loaded>

      {ask && target && (ask.kind === 'rest' || ask.kind === 'reopen' || ask.kind === 'close' || ask.kind === 'open') ? (
        <Dialog title={spaceConfirm(ask.kind, target).title} onClose={() => setAsk(null)}>
          <p className="mt-2 text-sm text-primary">{spaceConfirm(ask.kind, target).body}</p>
          <ErrorLine text={error} />
          <DialogFoot
            onCancel={() => setAsk(null)}
            confirm={spaceConfirm(ask.kind, target).confirm}
            busy={busy}
            tone={ask.kind === 'close' ? 'danger' : 'primary'}
            onConfirm={() => void run(() => move(ask.kind === 'rest' ? 'resting' : ask.kind === 'close' ? 'closed' : 'open', ask.kind === 'open' ? target.access : undefined), `${spaceTitle(target)} ${ask.kind === 'rest' ? 'is resting. Nothing was deleted.' : ask.kind === 'close' ? 'is closed.' : 'is open.'}`)}
          />
        </Dialog>
      ) : null}

      {ask?.kind === 'moderator' && target && owner ? (
        <AddModerator
          space={target}
          onClose={() => setAsk(null)}
          onDone={(handle) => { setAsk(null); toast.say(toastText.moderator(handle, spaceTitle(target))); load.reload(); }}
        />
      ) : null}

      {ask?.kind === 'access' && target ? (
        <Dialog title={`Set access for ${spaceTitle(target)}`} onClose={() => setAsk(null)}>
          <div className="mt-3">
            <Radios legend="Access" value={access} options={[{ id: 'invite', label: 'Invite: fans need a code' }, { id: 'open', label: 'Open: any signed-in fan can join' }]} onChange={setAccess} />
          </div>
          <ErrorLine text={error} />
          <DialogFoot onCancel={() => setAsk(null)} confirm="Save access" busy={busy} onConfirm={() => void run(() => move(target.status, access), 'Access saved.')} />
        </Dialog>
      ) : null}

      {ask?.kind === 'invite' && target ? (
        <Dialog title={`Invite code for ${spaceTitle(target)}`} onClose={() => setAsk(null)}>
          <div className="mt-3"><InviteBox spaceId={target.id} spaceName={spaceTitle(target)} onClose={() => setAsk(null)} /></div>
        </Dialog>
      ) : null}

      <Toast text={toast.text} />
    </div>
  );
}
