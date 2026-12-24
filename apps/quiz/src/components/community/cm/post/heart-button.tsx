'use client';

// COMMUNITY-1, lane C (CMC). Heart: one per fan, an exact count from 1 (nothing at 0, never a "0"), a guest is asked to sign in.
// The count shown after a tap is the server's (`cm_heart` answers it), never a local guess.

import { useState } from 'react';

import { Icon } from '@/components/ux-v1/icon';
import { useSignIn } from '@/components/ux-v1/sign-in-sheet';
import { useUxToast } from '@/components/ux-v1/toast';
import { appHref, call, errorText } from '@/lib/community/client';
import { heartsLabel, itemCount } from '@/lib/community/floors';

import { useCmViewer } from '../viewer';

interface Props { type: 'post' | 'comment'; id: number; count: number; hearted: boolean; returnTo: string; label?: string; className?: string; /** Icon and the number only (the V2 pills); the name stays in aria-label. */ compact?: boolean }

export function HeartButton({ type, id, count, hearted, returnTo, label = 'Heart', className, compact = false }: Props): React.ReactElement {
  const v = useCmViewer();
  const signIn = useSignIn();
  const toast = useUxToast();
  const [state, setState] = useState<{ count: number; hearted: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const cur = state ?? { count, hearted };
  const shown = itemCount(cur.count);

  async function tap(): Promise<void> {
    if (v.status !== 'in') { signIn({ title: 'Sign in to heart this.', returnTo: appHref(returnTo) }); return; }
    setBusy(true);
    const r = await call<{ count: number; hearted: boolean }>('POST', '/api/community/hearts', { target_type: type, target_id: id, on: !cur.hearted });
    setBusy(false);
    if (r.ok) setState({ count: r.data.count, hearted: r.data.hearted }); else toast(errorText(r.error));
  }

  return (
    <button type="button" className={['ux-btn', 'ux-btn-quiet', 'ux-btn-sm', 'cm-heart', className ?? ''].filter(Boolean).join(' ')} aria-pressed={cur.hearted} aria-label={shown === null ? label : compact ? heartsLabel(cur.count) ?? label : `${label} ${shown}`} disabled={busy} onClick={() => void tap()}>
      <Icon name="heart" />{shown === null ? (compact ? null : label) : compact ? <span>{shown}</span> : <span>{label} {'·'} {shown}</span>}
    </button>
  );
}
