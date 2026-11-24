'use client';

// COMMUNITY-1, lane C (CMC). The entry points on a quiz result (board S35): "Talk about it with STAY" (or "in the K-pop Lounge") opens the
// group's space, "Share my score" opens the sheet (the verified result card: the server reads the play row, the score cannot be edited),
// and the comments line "Longer chat? Join the STAY space". A guest who taps Share is asked to sign in and keeps the score. Never for a
// Team account. Gated by NEXT_PUBLIC_NET_COMMUNITY at the call site (results.tsx).

import Link from 'next/link';
import { useState } from 'react';

import { UxButton } from '@/components/ux-v1/button';
import { useSignIn } from '@/components/ux-v1/sign-in-sheet';
import { useUxMe } from '@/components/ux-v1/use-ux-me';
import { appHref } from '@/lib/community/client';
import { ShareScoreSheet } from '../chat/share-score-sheet';
import { CmViewerProvider, useCmViewer } from '../viewer';
import { SpaceInitials, initialsOf } from '../ui';

import type { CommunityEntry } from '@/lib/community/server/entry';

interface Props { entry: CommunityEntry; quizTitle: string; score: number; max: number; playId: string | null; returnTo: string }

function Inner({ entry, quizTitle, score, max, playId, returnTo }: Props): React.ReactElement | null {
  const me = useUxMe();
  const viewer = useCmViewer();
  const signIn = useSignIn();
  const [open, setOpen] = useState(false);
  const isTeam = Boolean((me?.profile as { is_team?: boolean } | null | undefined)?.is_team);
  if (isTeam) return null;
  const s = entry.space;
  const target = s.name;
  const spaceHref = `/community/${s.slug}`;
  const chatHref = `${spaceHref}/chat/general`;

  function share(): void {
    if (viewer.status !== 'in') { signIn({ title: 'Sign in to share your score', sub: `Your ${score}/${max} is kept while you sign in.`, returnTo: appHref(returnTo) }); return; }
    setOpen(true);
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
      {playId ? (
        <ShareScoreSheet
          open={open} onClose={() => setOpen(false)} playId={playId} quizTitle={quizTitle} score={score} total={max} handle={me?.profile?.username ?? ''}
          targets={[{ space: { id: s.id, displayName: target, initials: initialsOf(s.name), color: null, textColor: null }, roomName: '#general', roomHref: chatHref }]}
          defaultLine={s.lounge ? '' : `Your turn, ${s.fandom ?? s.name}`}
        />
      ) : null}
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
