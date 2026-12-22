'use client';

import '@/styles/kpop/proto-c.css';

import { useEffect, useRef, useState } from 'react';

import { CIcon } from '@/components/ux-v1/c-icon';
import { useSignIn } from '@/components/ux-v1/sign-in-sheet';
import { analytics } from '@/lib/analytics';
import { peekAnonId } from '@/lib/anon-id';
import { BASE_PATH } from '@/lib/site/client-base-path';
import { KEEP_ACTION, isDeviceRuns, keepLabel, playedFigure } from '@/lib/ux-v1/p10/device-runs';

import { GUEST_RETURN_TO } from './passport-guest-sign-in';

import type { DeviceRuns } from '@/lib/ux-v1/p10/device-runs';

/** The words of the card (prototype C, T9 "Après"). */
export const DEVICE_LEAD = 'Keep your scores, streak, badges and rank title in one place.';
export const DEVICE_SMALL = 'No password. Google, Discord or email link.';

/** The card itself, pure markup (tested with static data). */
export function GuestDeviceCard({ runs, onKeep }: { runs: DeviceRuns; onKeep?: () => void }): React.ReactElement {
  const played = playedFigure(runs);
  return (
    <div className="kq-c kqc-gdev">
      <p className="kqc-gdev-lead">{DEVICE_LEAD}</p>
      <section className="kqc-dev" aria-labelledby="kqc-dev-h">
        <h2 id="kqc-dev-h" className="kqc-dev-h"><span>On this device</span><CIcon name="device" size={16} /></h2>
        <div className="kqc-dstats">
          <div><b>{played.value}</b><span>{played.label}</span></div>
          {runs.best ? <div><b>{`${runs.best.score}/${runs.best.max}`}</b><span>best</span></div> : null}
        </div>
        {runs.recent.map((r) => (
          <div className="kqc-drow" key={r.slug}><span>{r.title}</span><b>{`${r.score}/${r.max}`}</b></div>
        ))}
        <button type="button" className="kqc-btn kqc-btn-p h48 kqc-keep" aria-haspopup="dialog" onClick={onKeep}>{keepLabel(runs)}</button>
        <p className="kqc-gdev-small">{DEVICE_SMALL}</p>
      </section>
    </div>
  );
}

/**
 * UX-1 T9 (prototype C, finding UT3): the guest passport's "On this device" card. After hydration, and only when this
 * browser already has its id (it played here at least once; none is created), it asks GET /api/claim-runs what a
 * sign-in would keep. With at least one run the card replaces the invitation's lead and buttons (CSS :has() in
 * proto-c.css; the server HTML stays the invitation), its button opens the sign-in sheet and stores KEEP_ACTION, and
 * back on /me the passport's actions put the runs on the account (passport-actions.tsx). Without runs it renders nothing.
 */
export function GuestDevice(): React.ReactElement | null {
  const signIn = useSignIn();
  const [runs, setRuns] = useState<DeviceRuns | null>(null);
  const shown = useRef(false);

  useEffect(() => {
    if (!peekAnonId()) return;
    let cancelled = false;
    fetch(`${BASE_PATH}/api/claim-runs`, { credentials: 'include', cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: unknown) => { if (!cancelled && isDeviceRuns(d) && d.plays > 0) setRuns(d); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!runs || shown.current) return;
    shown.current = true;
    analytics.claimFunnel('shown', 'passport');
  }, [runs]);

  if (!runs) return null;
  const keep = (): void => {
    analytics.claimFunnel('started', 'passport');
    signIn({
      title: 'Open your passport',
      sub: 'Keep your scores, streak, badges and rank title. No password needed.',
      returnTo: GUEST_RETURN_TO,
      action: { id: KEEP_ACTION },
    });
  };
  return <GuestDeviceCard runs={runs} onKeep={keep} />;
}
