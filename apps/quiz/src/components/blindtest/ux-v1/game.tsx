'use client';

import { useEffect, useRef, useSyncExternalStore } from 'react';

import { DeezerAttribution } from '@/components/deezer-attribution';
import { CoverImg } from '@/components/ux-v1/cover-img';
import { Icon } from '@/components/ux-v1/icon';
import { UxIconButton } from '@/components/ux-v1/button';
import { BT_STRINGS_EN } from '@/lib/growth/bt-strings';
import { shortcutsOn, useShortcuts } from '@/lib/keyboard-shortcuts';
import { comboLabel } from '@/lib/ux-v1/p6/points';
import { isUxV12 } from '@/lib/ux-v12';

import { BtSoundLine } from './sound-line';
import { AUTO_NEXT_MS, TIMER_S } from './use-run';

import type { RunApi } from './use-run';
import type { BtStrings } from '@/lib/growth/bt-strings';

// The blindtest game in day mode (DESIGN-SPEC 16.7, 17.5; prototype #btplay):
// focus mode, a slim game bar (quit, playlist, one segment per song, points +
// combo, replay, sound), the orb (timer ring + equaliser + seconds) that turns
// into the album art in the same space so the answers never move, the round chip,
// the question, four answers with 1-4 keys, then the reveal with the points pop,
// a 3 s auto-next line and Next + Enter. Results are announced in the live region.

const R = 80;
const CIRC = 2 * Math.PI * R;
const KEYS = ['A', 'B', 'C', 'D'] as const;

const RM = '(prefers-reduced-motion: reduce)';
function subscribeRm(cb: () => void): () => void {
  const mq = window.matchMedia(RM);
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
}
function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribeRm, () => window.matchMedia(RM).matches, () => false);
}

interface BtGameProps {
  run: RunApi;
  /** Challenge runs: "Beat blink_edits: 9/10" instead of the playlist name (16.7). */
  chip?: string | undefined;
  /** Tap-to-play screen (no user gesture yet): the heading and the state line. */
  intro?: { title: string; state: string } | undefined;
  /** What the tap starts (defaults to today's Blindtest of the day). */
  onTap?: (() => void) | undefined;
  /** V12 landings: the game in another language (lib/growth/bt-strings.ts). Default: English, unchanged. */
  strings?: BtStrings | undefined;
}

export function BtGame({ run, chip, intro, onTap, strings: s = BT_STRINGS_EN }: BtGameProps): React.ReactElement {
  const reduced = useReducedMotion();
  const qRef = useRef<HTMLHeadingElement | null>(null);
  const nextRef = useRef<HTMLButtonElement | null>(null);
  const { phase, questions, index, answers, selected, timeLeft, isPlaying, blocked, muted, summary } = run;
  const q = questions[index];
  const total = questions.length || run.count;
  const answered = phase === 'reveal';
  const last = index >= questions.length - 1;
  const answer = answered ? answers[index] : undefined;
  const correctIdx = q ? q.choices.findIndex((c) => c === q.correct_answer) : -1;
  const round = summary.rounds[index];
  const streakTenths = summary.rounds.length ? summary.rounds[summary.rounds.length - 1]!.tenths : 0;

  // V12 (F7a): fetch this song's cover while the clip plays, so the reveal shows the
  // picture at once instead of an empty tile while it downloads.
  const cover = q?.reveal.cover ?? null;
  useEffect(() => {
    if (!isUxV12() || !cover || phase !== 'playing') return;
    const im = new Image();
    im.decoding = 'async';
    im.src = cover;
  }, [cover, phase]);

  // Keys 1-4 answer, Enter goes on (16.7). Buttons keep their own Enter. Nothing while "Keyboard shortcuts" is off (UX-1 A3).
  useShortcuts();
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.metaKey || e.ctrlKey || e.altKey || !shortcutsOn()) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (phase === 'playing' && /^[1-4]$/.test(e.key)) { e.preventDefault(); run.pickAnswer(Number(e.key) - 1); return; }
      if (phase === 'reveal' && e.key === 'Enter' && t?.tagName !== 'BUTTON' && t?.tagName !== 'A') { e.preventDefault(); run.next(); }
    };
    // UX-1 T8 (A2): a keyboard player moving the focus after an answer stops the auto-next, whatever the shortcuts switch
    const onTab = (e: KeyboardEvent): void => { if (phase === 'reveal' && e.key === 'Tab' && !run.paused) run.pause(); };
    document.addEventListener('keydown', onTab);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('keydown', onTab); };
  }, [phase, run]);

  // Focus: Next after an answer (16.7 "focus to Next"), the question on a new song.
  useEffect(() => {
    if (phase === 'reveal') {
      const t = window.setTimeout(() => nextRef.current?.focus({ preventScroll: true }), 60);
      return () => window.clearTimeout(t);
    }
    if (phase === 'playing') qRef.current?.focus({ preventScroll: true });
    return undefined;
  }, [phase, index]);

  const seconds = Math.max(0, Math.ceil(timeLeft));
  const danger = phase === 'playing' && timeLeft <= 3 && !run.timerOff;
  const artist = q?.question_type === 'artist';

  let stateText = '';
  if (phase === 'tap') stateText = intro?.state ?? 'Blindtest of the day · one try';
  else if (phase === 'loading') stateText = s.picking;
  else if (answered) stateText = s.songOf(index + 1, total);
  else stateText = `${s.songOf(index + 1, total)} · ${isPlaying ? s.listening : blocked ? s.tapToPlay : s.loadingClip}`;

  const choiceCls = (i: number): string => {
    if (!answered) return 'p6-ans';
    if (i === correctIdx) return 'p6-ans is-ok';
    if (i === selected) return 'p6-ans is-no';
    return 'p6-ans is-rest';
  };

  return (
    <div className="p6-play" data-phase={phase} data-live="1" lang={s.lang === 'en' ? undefined : s.lang}>
      <div className="p6-gbar">
        <div className="ux-stage p6-gbar-in">
          <UxIconButton icon="x" label={s.quit} onClick={run.quit} />
          {chip ? <span className="p6-gt p6-gch">{chip}</span> : <span className="p6-gt">{run.pick.label}</span>}
          <div className="p6-segs" role="img" aria-label={s.progress(Math.min(index + 1, total), total, summary.correct)}>
            {Array.from({ length: total }, (_, i) => {
              const a = answers[i];
              const cls = a ? (a.correct ? 'is-ok' : 'is-no') : !answered && i === index && phase === 'playing' ? 'is-cur' : '';
              return <span key={i} className={cls} />;
            })}
          </div>
          <span className="p6-gscore"><span className="ux-num">{s.num(summary.points)}</span> <small>{s.pts}</small>{streakTenths > 10 ? <span className="p6-combo ux-num">{comboLabel(streakTenths)}</span> : null}</span>
          <UxIconButton icon="redo" label={s.replay} onClick={run.replay} disabled={phase !== 'playing' && phase !== 'reveal'} />
          <UxIconButton icon={muted ? 'mute' : 'vol'} label={s.mute} aria-pressed={muted} onClick={run.toggleMute} />
        </div>
      </div>

      <div className="ux-stage p6-play-in">
        <div className="p6-orbw">
          {answered && q ? (
            <div className="p6-reveal" key={`r${index}`}>
              {q.reveal.cover
                ? <CoverImg className="p6-cv" src={q.reveal.cover} alt={s.coverAlt(q.reveal.title, q.reveal.artist)} width={140} height={140} decoding="async" />
                : <span className="p6-cv" role="img" aria-label={s.songBy(q.reveal.title, q.reveal.artist)} />}
              <div className={`p6-vd ${answer?.correct ? 'is-ok' : 'is-no'}`}>
                <Icon name={answer?.correct ? 'check' : 'x'} size="sm" />
                {answer?.correct ? s.correct : answer?.picked === null ? s.timeUp : s.missed}
              </div>
              <div className="p6-rv-t">{q.reveal.title}</div>
              <div className="p6-sa">{q.reveal.artist}{q.reveal.album ? ` · ${q.reveal.album}` : ''}</div>
            </div>
          ) : (
            <div className={`p6-orb${danger ? ' is-danger' : ''}`}>
              <svg viewBox="0 0 200 200" aria-hidden="true">
                <circle className="p6-orb-bg" cx="100" cy="100" r={R} />
                {/* The ring drains by a CSS animation (no state per frame); the key restarts it on each song. */}
                <circle key={`ring${index}`} className={`p6-orb-fg${phase === 'playing' && !run.timerOff ? ' is-run' : ''}`} cx="100" cy="100" r={R} strokeDasharray={CIRC.toFixed(1)} strokeDashoffset="0" style={{ '--p6-circ': CIRC.toFixed(1), '--p6-dur': `${TIMER_S}s` } as React.CSSProperties} />
              </svg>
              {phase === 'tap' || blocked ? (
                <button type="button" className="p6-tap" onClick={() => { if (phase !== 'tap') run.resume(); else if (onTap) onTap(); else void run.startDaily(); }}>
                  <Icon name="play" size="lg" />
                  <span>{s.tap}</span>
                </button>
              ) : (
                <div>
                  <div className={`p6-eq${isPlaying && phase === 'playing' ? ' is-on' : ''}`} aria-hidden="true"><i /><i /><i /><i /><i /></div>
                  {/* UX-1 T8: without a timer the orb shows a clock, as the quiz ring does */}
                  {run.timerOff
                    ? <div className="p6-sec p6-sec-off" aria-hidden="true"><Icon name="clock" /></div>
                    : <div className="p6-sec ux-num" role="timer" aria-label={s.secondsLeft(seconds)}>{phase === 'playing' ? seconds : TIMER_S}</div>}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="p6-lstate"><i hidden={answered || phase === 'tap' || phase === 'loading'} />{stateText}</div>

        {q && phase !== 'tap' && phase !== 'loading' ? (
          <>
            <div className="p6-rlab"><span className={artist ? 'is-artist' : ''}>{artist ? s.artistRound : s.songRound}</span></div>
            <h1 className="p6-btq" tabIndex={-1} ref={qRef}>{artist ? s.whoSings : s.whichSong}</h1>
            <div className="p6-answers" role="group" aria-label={s.answers} key={`a${index}`}>
              {q.choices.map((c, i) => (
                <button
                  key={i}
                  type="button"
                  className={choiceCls(i)}
                  disabled={answered}
                  aria-keyshortcuts={String(i + 1)}
                  onClick={() => run.pickAnswer(i)}
                >
                  <span className="p6-k" aria-hidden="true"><span className="p6-kd">{i + 1}</span><span className="p6-kt">{KEYS[i]}</span></span>
                  <span className="p6-at">{c}</span>
                  <span className="p6-lab">
                    {answered && i === correctIdx ? <><Icon name="check" size="sm" />{s.correct}</> : null}
                    {answered && i === selected && i !== correctIdx ? <><Icon name="x" size="sm" />{s.yourPick}</> : null}
                  </span>
                </button>
              ))}
            </div>
          </>
        ) : (
          <h1 className="p6-btq" tabIndex={-1} ref={qRef}>{phase === 'tap' ? (intro?.title ?? 'Ten songs, the same for everyone.') : s.gettingReady}</h1>
        )}
        {/* UX-1 Q13: the sound reminder of the hub, at 13 px, on the "tap to play" screen (English game only). */}
        {phase === 'tap' && s.lang === 'en' ? <BtSoundLine tap /> : null}

        {run.error ? <p className="p6-err" role="alert">{run.error}</p> : null}

        {answered ? (
          <div className="p6-after">
            {/* UX-1 T8 (prototype A): "Pause" (44 px) left of the line freezes the bar in grey; then nothing leaves by itself */}
            <div className={`p6-autonext${run.paused ? ' is-frozen' : ''}`} aria-hidden="true"><i key={index} style={{ animationDuration: `${AUTO_NEXT_MS}ms` }} /></div>
            <div className="p6-nxt">
              {run.paused ? null : (
                <button type="button" className="ux-btn p6-pause" onClick={() => { run.pause(); nextRef.current?.focus({ preventScroll: true }); }}><Icon name="pause" size="sm" />{s.pause}</button>
              )}
              <span className={run.paused ? 'p6-nmsg is-paused' : 'p6-nmsg'}>{run.paused ? s.paused(last) : s.nextIn(last, Math.round(AUTO_NEXT_MS / 1000))}</span>
              <button type="button" ref={nextRef} className="ux-btn p6-next" onClick={run.next}>
                {last ? s.seeResults : s.next} <kbd className="ux-kbd">Enter</kbd>
              </button>
            </div>
          </div>
        ) : null}

        <DeezerAttribution className="p6-dz" />
      </div>

      {answered && answer?.correct && round && !reduced ? (
        <div className="p6-ptsp" aria-hidden="true" key={`p${index}`}>
          +{round.points}
          <small>{s.speed(round.speed)}{round.tenths > 10 ? ` · ${comboLabel(round.tenths)}` : ''}</small>
        </div>
      ) : null}
    </div>
  );
}
