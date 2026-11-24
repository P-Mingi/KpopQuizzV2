'use client';

// COMMUNITY-1, lane C (CMC). The entry points on a quiz result (board S35): "Talk about it with STAY" (or "in the K-pop Lounge") opens the
// group's space, "Share my score" opens the sheet (the verified result card: the server reads the play row, the score cannot be edited),
// and the comments line "Longer chat? Join the STAY space". A guest who taps Share is asked to sign in and keeps the score. Never for a
// Team account. Gated by NEXT_PUBLIC_NET_COMMUNITY at the call site (results.tsx).

import Link from 'next/link';
import { useState } from 'react';

import { UxButton } from '@/components/ux-v1/button';
import { Sheet } from '@/components/ux-v1/sheet';
import { useSignIn } from '@/components/ux-v1/sign-in-sheet';
import { useUxMe } from '@/components/ux-v1/use-ux-me';
import { useUxToast } from '@/components/ux-v1/toast';
import { appHref, call, errorText } from '@/lib/community/client';
import { CmViewerProvider, useCmViewer } from '../viewer';
import { SpaceInitials } from '../ui';

import type { CommunityEntry } from '@/lib/community/server/entry';

interface Props { entry: CommunityEntry; quizTitle: string; score: number; max: number; playId: string | null; returnTo: string }

function Inner({ entry, quizTitle, score, max, playId, returnTo }: Props): React.ReactElement | null {
  const me = useUxMe();
  const viewer = useCmViewer();
  const signIn = useSignIn();
  const toast = useUxToast();
  const [open, setOpen] = useState(false);
  const [line, setLine] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const isTeam = Boolean((me?.profile as { is_team?: boolean } | null | undefined)?.is_team);
  if (isTeam) return null;
  const s = entry.space;
  const target = s.lounge ? s.name : s.name;
  const spaceHref = `/community/${s.slug}`;
  const chatHref = `${spaceHref}/chat/general`;

  function share(): void {
    if (viewer.status !== 'in') { signIn({ title: 'Sign in to share your score', sub: `Your ${score}/${max} is kept while you sign in.`, returnTo: appHref(returnTo) }); return; }
    setOpen(true);
  }
  async function send(): Promise<void> {
    if (!playId) { toast('We could not find this run. Play again to share it.'); return; }
    setBusy(true);
    const r = await call('POST', '/api/community/share-result', { play_id: playId, space: s.id, ...(line.trim() ? { line: line.trim() } : {}) });
    setBusy(false);
    if (r.ok) setSent(true); else toast(errorText(r.error));
  }

  return (
    <>
      <div className="cm-card" data-testid="quiz-talk" style={{ marginTop: 16 }}>
        <div className="cm-card-head">
          <SpaceInitials space={{ name: s.name, kind: s.lounge ? 'lounge' : 'fandom', color: null, text_color: null }} size={40} />
          <div>
            <div className="cm-h3">{s.lounge ? 'The K-pop talk is open' : `${s.name} is open`}</div>
            <div className="cm-meta">Live chat and posts for fans.</div>
          </div>
        </div>
        <div className="cm-row-wrap">
          <Link className="ux-btn ux-btn-primary ux-btn-sm" href={chatHref}>{s.lounge ? `Talk about it in the ${s.name}` : `Talk about it with ${s.fandom ?? s.name}`}</Link>
          <UxButton variant="ghost" size="sm" icon="share" onClick={share}>Share my score</UxButton>
        </div>
      </div>
      <Sheet open={open} onClose={() => { setOpen(false); setSent(false); }} title="Share my score">
        {sent ? (
          <div className="cm-stack"><p role="status">Shared in {target} #general</p><Link className="ux-btn ux-btn-primary" href={chatHref}>Open chat</Link></div>
        ) : (
          <div className="cm-stack">
            <p className="cm-small cm-muted">Where: <b>{target}</b> #general</p>
            <label className="cm-stack" style={{ gap: 6 }}><span className="cm-h3">Add a line (optional)</span><input className="cm-input" value={line} maxLength={200} onChange={(e) => setLine(e.target.value)} /></label>
            <div className="cm-card"><span className="cm-small cm-muted">Preview</span><span>@{me?.profile?.username ?? 'you'} scored {score}/{max} {'·'} {quizTitle}</span></div>
            <p className="cm-hint">The score comes from your real play. It cannot be edited.</p>
            <UxButton variant="primary" disabled={busy} onClick={() => void send()}>Send to {target}</UxButton>
          </div>
        )}
      </Sheet>
    </>
  );
}

export function QuizTalkEntry(props: Props): React.ReactElement {
  return <CmViewerProvider><Inner {...props} /></CmViewerProvider>;
}

/** The line under the comments block: "Longer chat? Join the STAY space" (once). */
export function CommentsChatLine({ entry }: { entry: CommunityEntry }): React.ReactElement {
  return (
    <p className="cm-small" data-testid="comments-chat-line" style={{ margin: '12px 0 0' }}>
      Longer chat? <Link href={`/community/${entry.space.slug}`}>{entry.space.lounge ? `Join the ${entry.space.name}` : `Join the ${entry.space.name}`}</Link>
    </p>
  );
}
