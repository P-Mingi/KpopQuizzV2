'use client';

// COMMUNITY-1, lane C (CMC). The Join button of S02, S04, S12, S17 (plan 7.1):
//   guest            -> the sign-in sheet titled for the space, `returnTo` = the space
//   not onboarded    -> /community/welcome?next=/community/{slug}&join={id}  (S13 to S16, once per person)
//   locked (under 15)-> the same page shows the locked screen S16
//   onboarded        -> POST /api/community/spaces/{id}/join, toast "You joined {name}", lands on the space
// Joined: the "Joined" menu (notifications per space, Leave).

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { UxButton } from '@/components/ux-v1/button';
import { useSignIn } from '@/components/ux-v1/sign-in-sheet';
import { useUxToast } from '@/components/ux-v1/toast';
import { UxPopover } from '@/components/ux-v1/popover';
import { appHref, call, errorText } from '@/lib/community/client';

import { useCmRefresh, useCmViewer, useMembership } from '../viewer';

interface Props {
  spaceId: number;
  slug: string;
  name: string;
  /** Where the fan lands after a join (a chat room when chat is on), an app path. */
  landing?: string;
  /** Invite-only beta: a field for the code. */
  inviteOnly?: boolean;
  compact?: boolean;
}

export function JoinButton({ spaceId, slug, name, landing, inviteOnly, compact }: Props): React.ReactElement | null {
  const viewer = useCmViewer();
  const m = useMembership(spaceId);
  const signIn = useSignIn();
  const toast = useUxToast();
  const refresh = useCmRefresh();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const size = compact ? 'sm' : 'md';

  if (m.member) return <JoinedMenu spaceId={spaceId} name={name} mode={m.notif ?? 'mentions'} size={size} />;

  const welcome = `/community/welcome?next=${encodeURIComponent(`/community/${slug}`)}&join=${spaceId}`;

  async function join(): Promise<void> {
    if (viewer.status === 'guest' || viewer.status === 'loading') {
      signIn({ title: `Sign in to join ${name}`, sub: 'Keep your scores, streak and badges. No password needed.', returnTo: appHref(`/community/${slug}`) });
      return;
    }
    if (viewer.status !== 'in') return;
    if (!viewer.me.onboarded || viewer.me.age_lock !== 'none' || !viewer.me.rules.current) { router.push(welcome); return; }
    setBusy(true); setErr('');
    const r = await call('POST', `/api/community/spaces/${spaceId}/join`, code ? { invite_code: code } : undefined);
    setBusy(false);
    if (r.ok) { toast(`You joined ${name}`); refresh(); router.push(landing ?? `/community/${slug}`); router.refresh(); return; }
    const e = r.error.error;
    if (e === 'not_onboarded' || e === 'rules_stale' || e === 'under_age') { router.push(welcome); return; }
    setErr(errorText(r.error));
  }

  return (
    <div className="cm-stack cm-join-slot" style={{ gap: 8 }} data-viewer={viewer.status === 'loading' ? 'loading' : 'ready'}>
      {inviteOnly ? (
        <label className="cm-small">
          <span className="cm-sr">Invite code</span>
          <input className="cm-input" placeholder="Invite code" value={code} maxLength={64} onChange={(e) => setCode(e.target.value.trim())} autoComplete="off" />
        </label>
      ) : null}
      <UxButton variant="primary" size={size} disabled={busy || viewer.status === 'loading'} aria-busy={viewer.status === 'loading' ? true : undefined} aria-label={inviteOnly || viewer.status === 'loading' ? undefined : `Join ${name}`} onClick={() => void join()}>
        Join<span className="cm-join-name"> {name}</span>
      </UxButton>
      {err ? <p className="cm-field-error" role="alert">{err}</p> : null}
    </div>
  );
}

function JoinedMenu({ spaceId, name, mode, size }: { spaceId: number; name: string; mode: 'mentions' | 'none'; size: 'sm' | 'md' }): React.ReactElement {
  const toast = useUxToast();
  const refresh = useCmRefresh();
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);

  async function setMode(next: 'mentions' | 'none'): Promise<void> {
    const r = await call('PATCH', '/api/community/me/prefs', { space: spaceId, space_notif: next });
    if (r.ok) { toast('Saved'); refresh(); } else toast(errorText(r.error));
  }
  async function leave(): Promise<void> {
    setLeaving(true);
    const r = await call('POST', `/api/community/spaces/${spaceId}/leave`);
    setLeaving(false);
    if (r.ok) { toast(`You left ${name}`); refresh(); router.refresh(); } else toast(errorText(r.error));
  }

  return (
    <UxPopover
      label={`${name} membership`}
      wrap
      trigger={(p) => <UxButton variant="ghost" size={size} icon="check" {...p}>Joined</UxButton>}
    >
      {(close) => (
        <div className="cm-profile" role="group" aria-label="Notifications">
          <span className="cm-h3">Notifications</span>
          {([['mentions', 'Mentions and replies'], ['none', 'Nothing']] as const).map(([v, label]) => (
            <label key={v} className="cm-check" style={{ margin: 0 }}>
              <input type="radio" name={`notif-${spaceId}`} checked={mode === v} onChange={() => void setMode(v)} />
              {label}
            </label>
          ))}
          <UxButton variant="quiet" size="sm" disabled={leaving} onClick={() => { void leave(); close(); }}>Leave {name}</UxButton>
        </div>
      )}
    </UxPopover>
  );
}
