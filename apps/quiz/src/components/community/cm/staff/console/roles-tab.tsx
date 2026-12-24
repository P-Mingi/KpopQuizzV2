'use client';

// Owner console, tab Roles (board S30): applications (interview, accept and appoint, decline with a message), the staff list with
// probation, actions in 30 days and the reversal rate (coaching above 20%, per moderator from 5 decided appeals), away flags, appoint and
// revoke, and the global admins. Lane D (CMD).

import { useEffect, useState } from 'react';

import {
  APPLICATION_STATUS_LABEL, ROLE_LABEL, SITE_NAME, answerRows, applicantEligible, canMakeSpaceAdmin, canRevoke, formatDay, formatLeft, probationBannerText, probationCounts, probationDue, probationGroups,
  reversalCounts, reversalView, sortApplications, spaceForTarget, spaceTitle,
} from '@/lib/community/console-view';
import { adminApi, modApi } from '@/lib/community/mod-client';

import { Btn, Chip, Dialog, DialogFoot, ErrorLine, Field, Heading, Loaded, Panel, Table, TextInput, Toast, tdCls, textareaCls, trCls, useToast } from './ui';
import { failText, useLoad } from './use-load';

import type { CmAdminSpace, CmApplicationView, CmStaffRowView } from '@/lib/community/contract.types';
import type { ApiResult } from '@/lib/community/mod-client';

/** `owner` is whether the viewer is the owner; a seeded screen that leaves it out reads as the owner's. */
export interface RolesData { staff: CmStaffRowView[]; applications: CmApplicationView[]; spaces: CmAdminSpace[]; owner?: boolean }
export type RolesAsk =
  | { kind: 'decline' | 'accept'; application: number }
  | { kind: 'revoke' | 'admin'; user: string; space: number }
  | { kind: 'global_off'; user: string }
  | null;

async function loadRoles(): Promise<ApiResult<RolesData>> {
  const [s, a, sp, me] = await Promise.all([adminApi.staff(), adminApi.applications(), adminApi.spaces(), adminApi.me()]);
  if (!s.ok) return s;
  if (!a.ok) return a;
  return { ok: true, data: { staff: s.data.staff, applications: a.data.applications, spaces: sp.ok ? sp.data.spaces : [], owner: me.ok && me.data.owner } };
}

export interface RolesTabProps { initial?: RolesData; ask?: RolesAsk; selected?: number; nowMs?: number }

export function RolesTab({ initial, ask: askIn = null, selected, nowMs }: RolesTabProps): React.ReactElement {
  const load = useLoad(loadRoles, initial);
  const [ask, setAsk] = useState<RolesAsk>(askIn);
  const [sel, setSel] = useState(selected ?? 0);
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [gid, setGid] = useState('');
  const [gnote, setGnote] = useState('');
  const toast = useToast();
  const [now, setNow] = useState(nowMs ?? 0);
  useEffect(() => { if (nowMs === undefined) setNow(Date.now()); }, [nowMs]);

  const d = load.data;
  const spaces = d?.spaces ?? [];
  const nameOf = (id: number | null): string => {
    if (id === null) return 'All';
    const s = spaces.find((x) => x.id === id);
    return s ? spaceTitle(s) : `Space ${id}`;
  };
  // The owner reads and decides every open application. Anyone else appoints from the approved ones only.
  const owner = d?.owner ?? true;
  const apps = d ? sortApplications(d.applications.filter((a) => (owner ? a.status === 'submitted' || a.status === 'interview' || a.status === 'accepted' : a.status === 'accepted'))) : [];
  const cur = apps[Math.min(sel, Math.max(0, apps.length - 1))] ?? null;
  const staff = d?.staff ?? [];
  const globals = staff.filter((s) => s.role === 'global_admin');
  const due = probationDue(staff, now || Date.now());

  const act = async (fn: () => Promise<string | null>, done: string): Promise<void> => {
    setBusy(true);
    const e = await fn();
    setBusy(false);
    if (e === null) {
      setAsk(null);
      setError(null);
      setNote('');
      setMsg('');
      toast.say(done);
      load.reload();
    } else setError(e);
  };
  const decide = (id: number, status: 'interview' | 'accepted' | 'declined', text: string): Promise<string | null> => adminApi.decideApplication(id, status, text.trim() || undefined).then((r) => (r.ok ? null : failText(r)));

  // U3: a probation review: confirm (the moderator stays), extend 30 days (once) or end it, for every space of the member at once (one banner each).
  const review = (s: { user: { id: string }; space_id: number | null }, action: 'confirm' | 'extend' | 'remind', done: string): Promise<void> =>
    act(() => adminApi.probation(s.space_id!, s.user.id, action).then((r) => (r.ok ? null : failText(r))), done);
  const reviewAll = async (rows: readonly CmStaffRowView[], action: 'confirm' | 'extend', done: string): Promise<void> => {
    await act(async () => {
      for (const r of rows) {
        const res = await adminApi.probation(r.space_id!, r.user.id, action);
        if (!res.ok) return failText(res);
      }
      return null;
    }, done);
  };

  const appSpaceName = (a: CmApplicationView): string => {
    const sp = spaceForTarget(spaces, a.site_id, a.target);
    return sp ? spaceTitle(sp) : a.target;
  };
  const askApp = ask && (ask.kind === 'decline' || ask.kind === 'accept') ? (d?.applications.find((a) => a.id === ask.application) ?? null) : null;
  const askStaff = ask && (ask.kind === 'revoke' || ask.kind === 'admin') ? (staff.find((s) => s.user.id === ask.user && s.space_id === ask.space) ?? null) : null;

  return (
    <div>
      <Heading sub={owner ? 'Applications, staff and global admins.' : 'Approved applications, staff and global admins.'}>Roles</Heading>
      <Loaded loading={load.loading} error={load.error}>
        {d ? (
          <div className="flex flex-col gap-6">
            {due.length ? (
              <div className="flex flex-col gap-2" aria-label="Probation reviews">
                {probationGroups(due).map((g) => {
                  const s = g.rows[0]!;
                  const many = g.rows.length > 1;
                  const c = probationCounts(g.rows);
                  const open = g.rows.filter((r) => !r.probation_extended);
                  return (
                    <div key={g.user.id} className="flex flex-col gap-2">
                      <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-default bg-surface px-4 py-3 text-sm font-bold text-primary">
                        <span>{probationBannerText(s, g.rows.length)}</span>
                        <span className="flex-1" />
                        <a href="#cm-staff" className="inline-flex h-8 items-center rounded-full border border-default px-3 text-xs font-semibold text-primary">Review</a>
                      </div>
                      <Panel label="Probation review (day 30)">
                        <p className="text-base font-bold text-primary">@{g.user.handle} {'·'} {g.rows.map((r) => nameOf(r.space_id)).join(', ')} {'·'} day 30 on {formatDay(s.probation_until ?? '')}</p>
                        <p className="text-sm text-secondary">{c.actions} actions in 30 days, {c.decided} appeals decided, {c.reversed} reversed. You read the actions in the log every week.</p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          <Btn small tone="primary" onClick={() => void reviewAll(g.rows, 'confirm', `@${g.user.handle} is confirmed.`)}>Confirm</Btn>
                          {open.length ? <Btn small onClick={() => void reviewAll(open, 'extend', 'Probation extended by 30 days.')}>Extend 30 days</Btn> : null}
                          {g.rows.filter(canRevoke).map((r) => (
                            <Btn key={r.space_id} small aria-label={many ? `End probation in ${nameOf(r.space_id)}` : 'End probation'} onClick={() => setAsk({ kind: 'revoke', user: r.user.id, space: r.space_id! })}>{many ? `End in ${nameOf(r.space_id)}` : 'End'}</Btn>
                          ))}
                        </div>
                        <p className="mt-1 text-xs text-secondary">{open.length ? 'Extend is possible once.' : 'Probation was already extended once.'}</p>
                      </Panel>
                    </div>
                  );
                })}
              </div>
            ) : null}

            <section aria-labelledby="cm-apps">
              <h3 id="cm-apps" className="mb-2 text-base font-bold text-primary">{owner ? 'Applications' : 'Approved applications'}</h3>
              {apps.length === 0 || !cur ? (
                <Panel><p className="font-semibold text-primary">None pending</p><p className="text-sm text-secondary">{owner ? 'No applications waiting. New ones arrive from /community/apply and from "I would help moderate".' : 'No approved application is waiting. The owner approves them.'}</p></Panel>
              ) : (
                <div className="grid grid-cols-[280px_1fr] gap-4">
                  <ul aria-label="Applications" className="flex flex-col gap-2">
                    {apps.map((a, i) => (
                      <li key={a.id}>
                        <button type="button" aria-current={a === cur ? 'true' : undefined} onClick={() => { setSel(i); setNote(''); }} className={`w-full rounded-lg border p-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent ${a === cur ? 'border-2 border-accent bg-surface' : 'border-default'}`}>
                          <span className="flex items-center justify-between gap-2"><span className="font-bold text-primary">@{a.applicant.handle}</span><Chip>{APPLICATION_STATUS_LABEL[a.status]}</Chip></span>
                          <span className="block text-xs text-secondary">{a.target} {'·'} {SITE_NAME[a.site_id]}</span>
                          <span className="block text-xs text-secondary">{formatDay(a.created_at)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                  <Panel label={`Application of ${cur.applicant.handle}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-base font-bold text-primary">@{cur.applicant.handle}</p>
                        <p className="text-xs text-secondary">for {cur.target} {'·'} {formatDay(cur.created_at)}</p>
                      </div>
                      <Chip tone="warn">Answer within 7 days: {formatLeft(new Date(Date.parse(cur.created_at) + 7 * 86_400_000).toISOString(), now || Date.now())}</Chip>
                    </div>
                    <ul className="mt-3 flex flex-wrap gap-2" aria-label="Facts">
                      <li><Chip tone={applicantEligible(cur) ? 'ok' : 'warn'}>Eligible for staff: {applicantEligible(cur) ? 'yes' : 'no'}</Chip></li>
                      <li><Chip>Account {cur.account_age_days >= 60 ? `${Math.floor(cur.account_age_days / 30)} months` : `${cur.account_age_days} days`}</Chip></li>
                      <li><Chip>{SITE_NAME[cur.site_id]}</Chip></li>
                      {cur.plays !== undefined ? <li><Chip tone={cur.plays >= 20 ? 'ok' : 'warn'}>{cur.plays} quiz plays</Chip></li> : null}
                      {cur.clean_90d !== undefined ? <li><Chip tone={cur.clean_90d ? 'ok' : 'warn'}>{cur.clean_90d ? 'No sanction in 90 days' : 'A sanction in the last 90 days'}</Chip></li> : null}
                    </ul>
                    <dl className="mt-3 flex flex-col gap-2 text-sm">
                      {answerRows(cur.answers as Record<string, unknown>).map((r) => (
                        <div key={r.q}><dt className="font-semibold text-primary">{r.q}</dt><dd className="text-secondary">{r.a}</dd></div>
                      ))}
                    </dl>
                    {owner ? <div className="mt-3">
                      <Field label="Your notes (private, 500)">{(id) => <textarea id={id} maxLength={500} rows={3} className={textareaCls} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
                    </div> : null}
                    <ErrorLine text={ask === null ? error : null} />
                    <div className="mt-3 flex flex-wrap gap-2">
                      {owner ? <Btn disabled={busy || cur.status !== 'submitted'} onClick={() => void act(() => decide(cur.id, 'interview', note), `Interview set for @${cur.applicant.handle}.`)}>Invite to interview</Btn> : null}
                      <Btn tone="primary" disabled={busy || cur.status === 'declined'} onClick={() => setAsk({ kind: 'accept', application: cur.id })}>{owner ? 'Accept and appoint' : 'Appoint'}</Btn>
                      {owner ? <Btn tone="danger" disabled={busy} onClick={() => setAsk({ kind: 'decline', application: cur.id })}>Decline</Btn> : null}
                    </div>
                  </Panel>
                </div>
              )}
            </section>

            <section aria-labelledby="cm-staff-h" id="cm-staff">
              <h3 id="cm-staff-h" className="mb-2 text-base font-bold text-primary">Staff</h3>
              <Table caption="Staff" head={['Staff', 'Role', 'Spaces', 'Probation end', 'Two-step', 'Actions 30 d', 'Reversal rate', '']}>
                {staff.filter((s) => s.role !== 'global_admin').map((s) => {
                  const rc = reversalCounts(s);
                  const rv = reversalView(rc.reversed, rc.against);
                  return (
                    <tr key={`${s.user.id}-${s.space_id}`} className={trCls}>
                      <td className={`${tdCls} font-semibold`}>@{s.user.handle}{s.away ? <span className="ml-2"><Chip tone="warn">Away</Chip></span> : null}</td>
                      <td className={tdCls}>{ROLE_LABEL[s.role]}</td>
                      <td className={tdCls}>{nameOf(s.space_id)}</td>
                      <td className={tdCls}>{s.probation_until ? `${formatDay(s.probation_until)}${probationDue([s], now || Date.now()).length ? ', review due' : ''}` : '·'}</td>
                      <td className={tdCls}>{s.two_step === undefined || s.two_step === null ? '·' : s.two_step ? <Chip tone="ok">On</Chip> : <Chip tone="warn">Off</Chip>}</td>
                      <td className={tdCls}>{s.actions_30d}</td>
                      <td className={tdCls}>{rv.text}{rv.coaching ? <span className="ml-2"><Chip tone="warn">Coaching</Chip></span> : null}</td>
                      <td className={tdCls}>
                        <span className="flex flex-wrap gap-1.5">
                          {canMakeSpaceAdmin(s) && s.space_id !== null ? <Btn small onClick={() => setAsk({ kind: 'admin', user: s.user.id, space: s.space_id! })}>Make space admin</Btn> : null}
                          {s.away && s.space_id !== null ? <Btn small onClick={() => void review(s, 'remind', `A reminder went to @${s.user.handle}.`)}>Remind</Btn> : null}
                          {canRevoke(s) ? <Btn small onClick={() => setAsk({ kind: 'revoke', user: s.user.id, space: s.space_id! })}>Revoke</Btn> : null}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </Table>
              <p className="mt-2 text-xs text-secondary">Reversal rate is shown from 5 decided appeals, like the KPI; below that the wording replaces it. Make space admin needs 50+ actions in 30 days and a reversal rate under 20%. The two-step column is not reported by the staff route yet.</p>
            </section>

            <section aria-labelledby="cm-glob">
              <h3 id="cm-glob" className="mb-2 text-base font-bold text-primary">Global admins</h3>
              {globals.length === 0 ? (
                <p className="text-sm text-secondary">None yet. A global admin is a trusted volunteer who acts in every space of every site.</p>
              ) : (
                <ul className="mb-3 flex flex-col gap-2">
                  {globals.map((g) => (
                    <li key={g.user.id} className="flex items-center justify-between rounded-lg border border-default p-3">
                      <span className="font-semibold text-primary">@{g.user.handle}</span>
                      <Btn small onClick={() => setAsk({ kind: 'global_off', user: g.user.id })}>Remove</Btn>
                    </li>
                  ))}
                </ul>
              )}
              <form className="grid grid-cols-[1fr_1fr_auto] items-end gap-3" onSubmit={(e) => { e.preventDefault(); void act(() => adminApi.setGlobalAdminByHandle(gid.trim(), true, gnote.trim() || undefined).then((r) => (r.ok ? null : failText(r))), 'Global admin appointed.'); setGid(''); setGnote(''); }}>
                <Field label="Handle of the volunteer">{(id) => <TextInput id={id} value={gid} onChange={(e) => setGid(e.target.value)} required minLength={2} maxLength={40} />}</Field>
                <Field label="Note (200)">{(id) => <TextInput id={id} value={gnote} maxLength={200} onChange={(e) => setGnote(e.target.value)} />}</Field>
                <Btn type="submit" tone="primary" disabled={busy || gid.trim().length < 2}>Appoint a global admin</Btn>
              </form>
            </section>
          </div>
        ) : null}
      </Loaded>

      {ask?.kind === 'decline' && askApp ? (
        <Dialog title={`Decline @${askApp.applicant.handle}?`} onClose={() => setAsk(null)}>
          <div className="mt-3"><Field label="Message to the applicant">{(id) => <textarea id={id} rows={4} maxLength={500} className={textareaCls} value={msg} onChange={(e) => setMsg(e.target.value)} />}</Field></div>
          <ErrorLine text={error} />
          <DialogFoot tone="danger" onCancel={() => setAsk(null)} confirm="Decline" busy={busy} onConfirm={() => void act(() => decide(askApp.id, 'declined', msg), `@${askApp.applicant.handle} was declined.`)} />
        </Dialog>
      ) : null}
      {ask?.kind === 'accept' && askApp ? (
        <Dialog title={`Appoint @${askApp.applicant.handle} as moderator of ${appSpaceName(askApp)}?`} onClose={() => setAsk(null)}>
          <p className="mt-2 text-sm text-primary">30 days of probation start now. Training and two-step sign-in come first. They get: "You are now a moderator of {appSpaceName(askApp)} (30-day probation)."</p>
          <ErrorLine text={error} />
          <DialogFoot
            onCancel={() => setAsk(null)}
            confirm="Appoint"
            busy={busy}
            onConfirm={() =>
              void act(async () => {
                const sp = spaceForTarget(spaces, askApp.site_id, askApp.target);
                if (!sp) return 'We could not find the space of this application.';
                if (askApp.status !== 'accepted') {
                  const e = await decide(askApp.id, 'accepted', note);
                  if (e) return e;
                }
                const r = await modApi.setRole(sp.id, askApp.user_id, 'moderator');
                return r.ok ? null : failText(r);
              }, `@${askApp.applicant.handle} is a moderator on probation.`)
            }
          />
        </Dialog>
      ) : null}
      {ask?.kind === 'revoke' && askStaff ? (
        <Dialog title={`Revoke @${askStaff.user.handle} in ${nameOf(askStaff.space_id)}?`} onClose={() => setAsk(null)}>
          <p className="mt-2 text-sm text-primary">They become a plain member of the space and get a notice. This is logged.</p>
          <ErrorLine text={error} />
          <DialogFoot tone="danger" onCancel={() => setAsk(null)} confirm="Revoke" busy={busy} onConfirm={() => void act(() => modApi.setRole(askStaff.space_id!, askStaff.user.id, null).then((r) => (r.ok ? null : failText(r))), `@${askStaff.user.handle} was revoked.`)} />
        </Dialog>
      ) : null}
      {ask?.kind === 'admin' && askStaff ? (
        <Dialog title={`Make @${askStaff.user.handle} space admin of ${nameOf(askStaff.space_id)}?`} onClose={() => setAsk(null)}>
          <p className="mt-2 text-sm text-primary">A space admin sets the space's rooms and decides its appeals. This is logged.</p>
          <ErrorLine text={error} />
          <DialogFoot onCancel={() => setAsk(null)} confirm="Make space admin" busy={busy} onConfirm={() => void act(() => modApi.setRole(askStaff.space_id!, askStaff.user.id, 'space_admin').then((r) => (r.ok ? null : failText(r))), `@${askStaff.user.handle} is a space admin.`)} />
        </Dialog>
      ) : null}
      {ask?.kind === 'global_off' ? (
        <Dialog title="Remove this global admin?" onClose={() => setAsk(null)}>
          <p className="mt-2 text-sm text-primary">They lose access to every space. This is logged.</p>
          <ErrorLine text={error} />
          <DialogFoot tone="danger" onCancel={() => setAsk(null)} confirm="Remove" busy={busy} onConfirm={() => void act(() => adminApi.setGlobalAdmin(ask.user, false).then((r) => (r.ok ? null : failText(r))), 'Global admin removed.')} />
        </Dialog>
      ) : null}
      <Toast text={toast.text} />
    </div>
  );
}
