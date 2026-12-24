'use client';

// COMMUNITY-1, lane C (CMC). Settings, Community (board S36, plan 8.11): notifications per space (Mentions and replies, or Nothing), the weekly digest,
// "Play GIFs automatically" (default on), blocked and muted fans with Undo, "Your record" (rules accepted on, age declared on read only, your
// reports), "Leave all spaces". Every switch and select saves at once, no Save button. Rendered only with NEXT_PUBLIC_NET_COMMUNITY on, and never
// for a Team account (the RPCs refuse them).

import Link from 'next/link';
import { CmLink } from '@/components/community/cm/doc-link';
import { useCallback, useEffect, useState } from 'react';

import { UxButton } from '@/components/ux-v1/button';
import { ConfirmSheet } from '@/components/ux-v1/confirm-sheet';
import { useUxToast } from '@/components/ux-v1/toast';
import { call, errorText } from '@/lib/community/client';
import { REPORT_REASON_TEXT } from '@/lib/community/types';

import { SpaceInitials } from '../ui';
import { useCmRefresh, useCmViewer, CmViewerProvider } from '../viewer';

import type { CmViewerSpaceLabelled } from '../viewer';

import type { CmBlockView, CmReportSummary, CmViewerState } from '@/lib/community/contract.types';

function Switch({ label, sub, on, onChange }: { label: string; sub?: string; on: boolean; onChange: (v: boolean) => void }): React.ReactElement {
  // An id with a space cannot be named by aria-labelledby (axe critical): a slug.
  const id = `cm-sw-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  return (
    <div className="cm-switch">
      <span><b id={id}>{label}</b>{sub ? <small className="cm-muted" style={{ display: 'block' }}>{sub}</small> : null}</span>
      <button type="button" role="switch" aria-checked={on} aria-labelledby={id} onClick={() => onChange(!on)}><i /></button>
    </div>
  );
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
/** " on 23 Nov 2026" when the viewer state carries the date (R-C-21), "" until then: the line is then printed without a date, never an invented one. Three-letter months, as on board S36 (en-GB would print "Sept"). */
export function recordDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '';
  const d = new Date(t);
  return ` on ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** "A", "A and B", "A, B and C". */
const joinAnd = (xs: readonly string[]): string => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
/** The label fans read ("STAY space"): the one the labelled viewer state carries, else the group name. */
const labelOf = (s: CmViewerSpaceLabelled): string => s.label ?? s.name;

/** "Your record" (board S36): the rules date, the age date, then the reports, in that order. A date is printed only when the viewer state carries it. */
export function RecordLines({ me, reports }: { me: CmViewerState; reports: CmReportSummary | null }): React.ReactElement {
  return (
    <>
      <p className="cm-small">{me.rules.accepted_version !== null ? `Rules accepted${recordDate(me.rules_accepted_at)}` : 'Rules not accepted yet'} <Link href="/community/rules">Read the rules</Link></p>
      <p className="cm-small">{`Age declared${recordDate(me.age_declared_at)} \u00B7`} <Link href="/contact">Contact us to correct it</Link></p>
      {reports && reports.total > 0 ? (
        <div data-testid="my-reports">
          <p className="cm-small">Your reports: {reports.total} this month, {reports.led_to_action} led to action</p>
          <ul className="cm-list">{reports.items.map((r) => <li key={r.id} className="cm-small" style={{ padding: '6px 0' }}>{REPORT_REASON_TEXT[r.reason]} {'\u00B7'} {r.status === 'actioned' ? 'A moderator acted' : r.status === 'dismissed' ? 'No action needed' : 'Waiting for a moderator'}</li>)}</ul>
        </div>
      ) : null}
    </>
  );
}

function Inner(): React.ReactElement | null {
  const v = useCmViewer();
  const toast = useUxToast();
  const refresh = useCmRefresh();
  const [blocks, setBlocks] = useState<CmBlockView[] | null>(null);
  const [leave, setLeave] = useState(false);
  const [reports, setReports] = useState<CmReportSummary | null>(null);

  const load = useCallback(async () => {
    const r = await call<{ blocks: CmBlockView[] }>('GET', '/api/community/blocks');
    setBlocks(r.ok ? r.data.blocks : []);
  }, []);
  useEffect(() => {
    if (v.status !== 'in') return;
    void load();
    void call<CmReportSummary>('GET', '/api/community/reports').then((r) => { if (r.ok) setReports(r.data); });
  }, [v.status, load]);

  if (v.status !== 'in') return null;
  const me = v.me as CmViewerState;
  const save = async (body: Record<string, unknown>): Promise<void> => {
    const r = await call('PATCH', '/api/community/me/prefs', body);
    if (r.ok) { toast('Saved'); refresh(); } else toast(errorText(r.error));
  };
  const undo = async (b: CmBlockView): Promise<void> => {
    const r = await call('POST', '/api/community/blocks', { other: b.user.id, kind: b.kind, on: false });
    if (!r.ok) { toast(errorText(r.error)); return; }
    setBlocks((x) => (x ?? []).filter((y) => y.user.id !== b.user.id));
    toast(`@${b.user.handle} removed from the list`);
  };
  const leaveAll = async (): Promise<void> => {
    setLeave(false);
    for (const s of me.spaces) await call('POST', `/api/community/spaces/${s.space_id}/leave`);
    refresh();
    toast('You left all spaces.');
  };
  const download = async (): Promise<void> => {
    const r = await call<Record<string, unknown>>('GET', '/api/community/me/export');
    if (!r.ok) { toast(r.error.error === 'rate_limited' ? 'You can download your data 3 times an hour. Try again later.' : errorText(r.error)); return; }
    const url = URL.createObjectURL(new Blob([JSON.stringify(r.data, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url; a.download = 'my-community-data.json'; document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
  };
  const blocked = (blocks ?? []).filter((b) => b.kind === 'block');
  const muted = (blocks ?? []).filter((b) => b.kind === 'mute');

  return (
    <section className="ux-sec" id="community" aria-labelledby="cm-settings-h" data-testid="settings-community">
      <h2 className="ux-h2" id="cm-settings-h">Community</h2>
      <h3 className="cm-h3" style={{ margin: '12px 0 4px' }}>Notifications per space</h3>
      {me.spaces.length === 0 ? (
        <p className="cm-muted">You have not joined a space yet. <CmLink href="/community">See open spaces</CmLink></p>
      ) : me.spaces.map((s) => (
        <div key={s.space_id} className="cm-switch">
          <span className="cm-row"><SpaceInitials space={{ name: s.name, kind: s.slug === 'lounge' ? 'lounge' : 'fandom', color: null, text_color: null }} size={32} /><b>{labelOf(s)}</b></span>
          <label><span className="cm-sr">Notifications for {labelOf(s)}</span>
            <select className="cm-select" value={s.notif} onChange={(e) => void save({ space: s.space_id, space_notif: e.target.value })}>
              <option value="mentions">Mentions and replies</option>
              <option value="none">Nothing</option>
            </select></label>
        </div>
      ))}
      <p className="cm-hint">Moderation notices always arrive. No &quot;every message&quot; option.</p>
      <Switch label="Mentions and replies in the bell" on={me.prefs.bell_mentions} onChange={(on) => void save({ bell_mentions: on })} />
      <Switch label="Weekly email digest" sub="Monday morning: your spaces' top 3 posts, replies you missed, events of the week. Skipped when empty." on={me.prefs.digest_weekly} onChange={(on) => void save({ digest_weekly: on })} />
      {v.gifsOn ? <Switch label="Play GIFs automatically" sub="When off, GIFs show a still image until you tap them. They never play by themselves when your device asks for less motion or to save data." on={me.prefs.gif_autoplay} onChange={(on) => void save({ gif_autoplay: on })} /> : null}

      <h3 className="cm-h3" style={{ margin: '20px 0 4px' }}>Blocked fans</h3>
      {blocked.length === 0 ? <p className="cm-muted">No blocked fans.</p> : blocked.map((b) => <div key={b.user.id} className="cm-switch"><span>@{b.user.handle}</span><UxButton size="sm" variant="ghost" onClick={() => void undo(b)}>Unblock</UxButton></div>)}
      <h3 className="cm-h3" style={{ margin: '20px 0 4px' }}>Muted fans</h3>
      {muted.length === 0 ? <p className="cm-muted">No muted fans.</p> : muted.map((b) => <div key={b.user.id} className="cm-switch"><span>@{b.user.handle}</span><UxButton size="sm" variant="ghost" onClick={() => void undo(b)}>Unmute</UxButton></div>)}
      <p className="cm-hint">Blocks and mutes work on every Bunnyverse site. They are never told.</p>

      <h3 className="cm-h3" style={{ margin: '20px 0 4px' }}>Your record</h3>
      <RecordLines me={me} reports={reports} />

      <h3 className="cm-h3" style={{ margin: '20px 0 4px' }}>Your data and spaces</h3>
      <div className="cm-row-wrap">
        <UxButton size="sm" variant="ghost" onClick={() => void download()}>Download my community data</UxButton>
        <UxButton size="sm" variant="ghost" disabled={me.spaces.length === 0} onClick={() => setLeave(true)}>Leave all spaces</UxButton>
      </div>
      <ConfirmSheet open={leave} title="Leave all spaces?" body={`You leave ${joinAnd(me.spaces.map(labelOf))} on every site. Your posts and messages stay. You can join again any time.`} confirmLabel="Leave all" cancelLabel="Cancel" onConfirm={() => void leaveAll()} onCancel={() => setLeave(false)} />
    </section>
  );
}

export function CommunitySettings(): React.ReactElement {
  return <CmViewerProvider labels><Inner /></CmViewerProvider>;
}
