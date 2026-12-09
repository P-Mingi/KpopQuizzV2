'use client';

// KpopCards CARDS-UPGRADE-1, lane C (NET_CARDS_RHYTHM): "Play while you wait" (C1 #9, O1 #1). Guess the idol of one of your own cards: the photo blurred, four names,
// 10 seconds, 3 rounds a day, +5 shards a win. The server decides everything (the round, the answer, the time, the reward); this screen only draws it. A round counts
// when it starts, so nothing here pushes the player: the time is shown as a plain number and a calm bar, and a round that runs out just shows the answer.
import { useEffect, useRef, useState } from 'react';

import { waitResult, waitSecondsLeft, waitView } from '@/lib/cards/rhythm-view';
import { isApiError } from '@/lib/kpopcards/contract';
import { newKey } from '@/lib/kpopcards/registry';
import { WAIT_GAME } from '@/lib/kpopcards/upgrade-contract';

import { useCards } from './cards-provider';
import { RhythmDialog } from './rhythm-dialog';
import { useUpgradeApi } from './use-upgrade';

import type { LobbyUpgrade, WaitAnswer, WaitRound } from '@/lib/kpopcards/upgrade-contract';

import '@/styles/cards/cards-rhythm.css';

const WORDS: Record<string, string> = {
  wait_limit: `You played ${WAIT_GAME.roundsPerLocalDay} rounds today. More tomorrow.`,
  wait_none: 'Open a pack with idol photos first: a round uses one of your own cards.',
  wait_unknown: 'That round is not yours.',
  wait_done: 'That round was answered already.',
  rate_limited: 'Too many tries. Wait a little and try again.',
};

function Round({ round, onClose }: { round: WaitRound; onClose: (answered: boolean) => void }): React.ReactElement {
  const kcu = useUpgradeApi();
  const { byN } = useCards();
  const [secs, setSecs] = useState<number>(WAIT_GAME.seconds);
  const [out, setOut] = useState<WaitAnswer | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const sent = useRef(false);
  const card = byN.get(round.n) ?? null;
  useEffect(() => {
    if (out) return undefined;
    const tick = (): void => setSecs(waitSecondsLeft(round.endsAt, Date.now()));
    tick();
    const t = setInterval(tick, 250);
    return () => clearInterval(t);
  }, [round.endsAt, out]);
  const timeUp = secs <= 0 && !out;
  const answer = async (pick: string): Promise<void> => {
    if (!kcu || sent.current) return;
    sent.current = true; setBusy(true); setErr('');
    const r = await kcu.waitAnswer({ id: round.id, pick });
    setBusy(false);
    if (isApiError(r)) { sent.current = false; setErr(WORDS[r.error] ?? 'Could not send your answer. Try again.'); return; }
    setOut(r);
  };
  return (
    <>
      <div className={`kcu-wait-photo${out ? ' open' : ''}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {card?.img ? <img src={card.img.src} srcSet={card.img.srcSet ?? undefined} alt={out ? `${out.answer.name}` : 'A blurred photo from one of your cards'} width={220} height={340} style={{ objectPosition: `${card.fx}% ${card.fy}%` }} /> : <span className="kcu-wait-none">No photo</span>}
      </div>
      {!out ? (
        <>
          <p className="kcu-wait-time" id="kcu-wait-time" aria-live="off">{timeUp ? 'Time is up.' : `${secs} seconds`}</p>
          <span className="bar kcu-wait-bar" aria-hidden="true"><i style={{ width: `${(secs / WAIT_GAME.seconds) * 100}%` }} /></span>
          <ul className="kcu-wait-opts" aria-label="Who is this?">
            {round.options.map((o) => <li key={o.id}><button type="button" className="btn-quiet" disabled={busy || timeUp} onClick={() => void answer(o.id)}>{o.name}</button></li>)}
          </ul>
          {timeUp ? <button type="button" className="btn-primary" disabled={busy} onClick={() => void answer(round.options[0]?.id ?? '')}>Show the answer</button> : null}
          {err ? <p className="fr-err" role="alert">{err}</p> : null}
        </>
      ) : (
        <>
          <p className={`kcu-wait-result${out.won ? ' won' : ''}`} id="kcu-wait-result" role="status">{waitResult(out)}</p>
          <p className="fr-note">{out.left > 0 ? `${out.left} round${out.left === 1 ? '' : 's'} left today.` : 'No rounds left today. More tomorrow.'}</p>
          <div className="kcu-wait-act"><button type="button" className="btn-primary" id="kcu-wait-done" onClick={() => onClose(true)}>Done</button></div>
        </>
      )}
      {!out ? <button type="button" className="btn-quiet sm" id="kcu-wait-skip" onClick={() => onClose(false)}>Skip (this round still counts)</button> : null}
    </>
  );
}

export function RhythmWait({ up }: { up: LobbyUpgrade | undefined }): React.ReactElement | null {
  const kcu = useUpgradeApi();
  const { refresh, toast } = useCards();
  const [round, setRound] = useState<WaitRound | null>(null);
  const [busy, setBusy] = useState(false);
  const v = waitView(up?.wait);
  if (!v.show || !kcu) return null;
  const start = async (): Promise<void> => {
    if (busy) return;
    setBusy(true);
    const r = await kcu.waitStart({ key: newKey() });
    setBusy(false);
    if (isApiError(r)) { toast(WORDS[r.error] ?? 'Could not start a round. Try again.'); void refresh(); return; }
    setRound(r);
  };
  return (
    <section className="kcu-wait" aria-labelledby="kcu-wait-h" data-testid="kcu-wait">
      <div className="kcu-wait-head"><h2 className="h2" id="kcu-wait-h">Play while you wait</h2></div>
      <p>{v.sub}</p>
      <button type="button" className="btn-outline" id="kcu-wait-start" disabled={busy || v.left <= 0} onClick={() => void start()}>{v.left > 0 ? 'Guess the idol' : 'Back tomorrow'}</button>
      {round ? <RhythmDialog title="Play while you wait" onClose={() => { setRound(null); void refresh(); }} id="kcu-wait-dialog"><Round round={round} onClose={() => { setRound(null); void refresh(); }} /></RhythmDialog> : null}
    </section>
  );
}
