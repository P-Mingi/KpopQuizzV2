'use client';

// COMMUNITY-1, lane C (CMC). VoteButton: "Vote" / "Voted" toggles a request vote (cm_vote_request p_on). A guest is asked to sign in,
// a fan under 7 days gets the plan's sentence, at 3 active votes the others wait. The count is the server's, never optimistic.

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { UxButton } from '@/components/ux-v1/button';
import { useSignIn } from '@/components/ux-v1/sign-in-sheet';
import { useUxToast } from '@/components/ux-v1/toast';
import { appHref, call, errorText } from '@/lib/community/client';

import { useCmViewer } from '../viewer';

export function VoteButton({ target, name, voted, disabled, wouldModerate }: { target: string; name: string; voted: boolean; disabled?: boolean; wouldModerate?: boolean }): React.ReactElement {
  const viewer = useCmViewer();
  const signIn = useSignIn();
  const toast = useUxToast();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState<boolean | null>(null);
  const on = now ?? voted;

  async function toggle(): Promise<void> {
    if (viewer.status !== 'in') { signIn({ title: 'Sign in to vote for a space.', returnTo: appHref('/community/requests') }); return; }
    setBusy(true);
    const r = await call('POST', '/api/community/requests', { target, on: !on, ...(wouldModerate ? { would_moderate: true } : {}) });
    setBusy(false);
    if (!r.ok) { toast(errorText(r.error)); return; }
    setNow(!on);
    router.refresh();
  }

  return (
    <UxButton variant={on ? 'primary' : 'ghost'} size="sm" aria-pressed={on} aria-label={`${on ? 'Withdraw your vote for' : 'Vote for'} ${name}`} disabled={busy || viewer.status === 'loading' || (disabled && !on)} aria-busy={viewer.status === 'loading' ? true : undefined} onClick={() => void toggle()}>
      {on ? 'Voted' : 'Vote'}
    </UxButton>
  );
}
