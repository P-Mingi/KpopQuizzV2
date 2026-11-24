'use client';

// COMMUNITY-1, lane C (CMC). The cover of an anime post (plan 8.5, board S10, S05 state of the card). The post carries a spoiler line
// (`spoiler_arc_ord`); the reader is covered when their progress on the series is below it or unknown, and a guest always. The text
// stays in the HTML (the cover is CSS only). "Reveal" uncovers this post once and is remembered on this device; "Set where you
// are" saves the reader's progress (series_progress, or this device for a guest) and re-checks every cover.

import { useEffect, useMemo, useState } from 'react';

import { UxButton } from '@/components/ux-v1/button';
import { Sheet } from '@/components/ux-v1/sheet';
import { useSignIn } from '@/components/ux-v1/sign-in-sheet';
import { useSpoilerProgress } from '@/components/spoilers/use-spoiler-progress';
import { appHref } from '@/lib/community/client';
import { coverSentence, coverState, readRevealed, spoilerChip, writeRevealed } from '@/lib/community/spoilers';
import { SPOILER_FREE_VIEW } from '@/lib/anime/spoilers';

import { useCmViewer } from '../viewer';

export interface GateArc { ord: number; name: string }
interface Props {
  postId: number;
  seriesSlug: string;
  groupId: number;
  /** The post's spoiler line and its name. */
  arcOrd: number;
  /** Null when the series of the post is not known (a Lounge post): the cover then says so and Reveal is the only way in. */
  arcName: string | null;
  /** Every arc of the series, in order (from `arcs`). */
  arcs: readonly GateArc[];
  returnTo: string;
  /** Hide the "Set where you are" line (a board card). */
  compact?: boolean;
  children: React.ReactNode;
}

export function SpoilerGate({ postId, seriesSlug, groupId, arcOrd, arcName, arcs, returnTo, compact, children }: Props): React.ReactElement {
  const viewer = useCmViewer();
  const signedIn = viewer.status === 'in';
  const prog = useSpoilerProgress(seriesSlug, groupId, signedIn);
  const signIn = useSignIn();
  const [revealed, setRevealed] = useState(false);
  const [sheet, setSheet] = useState(false);
  useEffect(() => { try { setRevealed(readRevealed(window.localStorage).includes(postId)); } catch { /* storage blocked */ } }, [postId]);

  // A guest is covered whatever the device store says (S10 state 4); the sheet then asks to sign in.
  const reader = prog.ready && prog.stored && prog.progress.arc !== SPOILER_FREE_VIEW.arc ? prog.progress.arc : null;
  const state = coverState({ postArcOrd: arcOrd, readerArcOrd: reader, signedIn, revealed });
  const covered = state === 'covered';
  const current = useMemo(() => arcs.find((a) => a.ord === reader)?.name ?? null, [arcs, reader]);

  function reveal(): void {
    setRevealed(true);
    try { writeRevealed(window.localStorage, postId); } catch { /* storage blocked */ }
  }
  function setWhere(): void {
    if (!signedIn) { signIn({ title: 'Sign in to save your progress for every post.', returnTo: appHref(returnTo) }); return; }
    setSheet(true);
  }

  return (
    <div data-testid="spoiler-gate" data-state={state}>
      <p className="cm-meta" style={{ margin: '8px 0' }}><span className="cm-pill cm-pill-warn">{arcName ? spoilerChip(arcName) : 'Spoilers'}</span></p>
      {state === 'ahead' ? <p className="cm-small cm-muted">{`You are up to ${current ?? arcName ?? 'this arc'}. Nothing is covered.`}</p> : null}
      {covered ? (
        <div className="cm-cover" role="group" aria-label="Spoiler cover">
          <p>{arcName ? coverSentence(arcName) : 'This post has spoilers.'}</p>
          {reader !== null && current ? <p className="cm-small cm-muted">{`You are up to ${current}. This post goes further.`}</p> : null}
          <div className="cm-row-wrap">
            <UxButton variant="primary" size="sm" onClick={reveal}>Reveal</UxButton>
            {compact || arcs.length === 0 ? null : <UxButton variant="ghost" size="sm" onClick={setWhere}>Set where you are</UxButton>}
          </div>
        </div>
      ) : null}
      <div data-covered={covered} style={covered ? { filter: 'blur(8px)', userSelect: 'none', pointerEvents: 'none' } : undefined} aria-hidden={covered}>{children}</div>
      <Sheet open={sheet} onClose={() => setSheet(false)} title="Set where you are">
        <p className="cm-small cm-muted">Pick the last arc you finished. Posts past it stay covered.</p>
        <div className="cm-stack" style={{ gap: 8, marginTop: 12 }} role="radiogroup" aria-label="Arcs">
          {arcs.map((a) => (
            <button key={a.ord} type="button" role="radio" aria-checked={reader === a.ord} className="cm-poll-opt" onClick={() => { void prog.setProgress({ arc: a.ord, scope: 'anime' }).then(() => setSheet(false)); }}>
              <span>{a.name}</span>{reader === a.ord ? <span className="cm-pill cm-pill-ok">you</span> : null}
            </button>
          ))}
        </div>
      </Sheet>
    </div>
  );
}
