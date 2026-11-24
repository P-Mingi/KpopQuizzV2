'use client';

// COMMUNITY-1, lane C (CMC). The sanction banners of a space (board S04 states 3 and 4): muted until a time (shown in the reader's own
// zone, correction 10) with the notice and the appeal, or banned: reading still works, the composer is replaced. Also the guest line
// "Sign in to join {space}. You can read every post without an account." and the locked-for-age line.

import Link from 'next/link';

import { UxButton } from '@/components/ux-v1/button';
import { useSignIn } from '@/components/ux-v1/sign-in-sheet';
import { appHref } from '@/lib/community/client';

import { Banner } from '../ui';
import { useCmViewer } from '../viewer';

const fmt = (iso: string): string => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));

export function SanctionBanner({ spaceId, spaceName }: { spaceId: number; spaceName: string }): React.ReactElement | null {
  const v = useCmViewer();
  const signIn = useSignIn();
  if (v.status === 'guest') {
    return (
      <Banner icon="user">
        <p>Sign in to join {spaceName}. You can read every post without an account.</p>
        <div className="cm-row-wrap"><UxButton variant="primary" size="sm" onClick={() => signIn({ title: `Sign in to join ${spaceName}`, sub: 'Keep your scores, streak and badges. No password needed.', returnTo: appHref(window.location.pathname.replace(/^\/anime/, '')) })}>Sign in</UxButton></div>
      </Banner>
    );
  }
  if (v.status !== 'in') return null;
  if (v.me.age_lock !== 'none') return <Banner icon="shield"><p>The community is for fans 15 and over.</p></Banner>;
  const s = v.me.sanctions.find((x) => x.scope === 'community' || x.space_id === spaceId);
  if (!s) return null;
  // A ban and an age hold are drawn by lane D's SpaceBanNotice and CommunityBanNotice (home/ban-note.tsx); only a mute stays here.
  if (s.kind !== 'mute') return null;
  const notice = s.notice_id !== null ? `/community/notices/${s.notice_id}` : null;
  const until = s.ends_at ? fmt(s.ends_at) : null;
  const text = s.kind === 'mute'
    ? `You are muted in ${spaceName}${until ? ` until ${until}` : ''}.${s.rule ? ` Rule ${s.rule.replace(/^R/, '')}.` : ''}`
    : `You cannot take part in ${spaceName}${until ? ` until ${until}` : ''}. You can still read posts.`;
  return (
    <Banner icon={s.kind === 'mute' ? 'mute' : 'shield'} tone="warn">
      <p suppressHydrationWarning>{text}</p>
      {notice ? <div className="cm-row-wrap"><Link className="ux-btn ux-btn-ghost ux-btn-sm" href={notice}>See the notice</Link><Link className="ux-btn ux-btn-ghost ux-btn-sm" href={notice}>Appeal</Link></div> : null}
    </Banner>
  );
}
