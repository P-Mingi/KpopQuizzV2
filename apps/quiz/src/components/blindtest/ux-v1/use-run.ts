'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useAudioPlayer } from '@/components/blind-test/use-audio-player';
import { analytics, btRunAnalytics, readFrom } from '@/lib/analytics';
import { completeDaily, hasPlayedDaily, markDailyPlayed } from '@/lib/daily-played';
import { recordGuestDaily } from '@/lib/guest-streak';
import { btChallengeCodeHere, btLocale, btPlaylistId, btSourceHere, newBtRunId, trackBtRun } from '@/lib/tracking/bt';
import { summarizeRun } from '@/lib/ux-v1/p6/points';
import { COUNTDOWN_POLL_MS, countdown } from '@/lib/ux-v1/p6/countdown';
import { generateBody } from '@/lib/ux-v1/p6/playlists';

import type { BtAnswer, BtMode, BtPhase, BtQuestion } from './types';
import type { RunSummary } from '@/lib/ux-v1/p6/points';
import type { BtRunContext } from '@/lib/tracking/bt';
import type { BtPick } from '@/lib/ux-v1/p6/playlists';

// Bunnyverse: this build's base path, inlined by Next at build time ('' on kpop and hub, so the code is today's; '/anime' on the anime build).
const BASE_PATH = process.env.__NEXT_ROUTER_BASEPATH || '';

// The run engine of the v11 blindtest (DESIGN-SPEC 14.7, 16.7). It is the live
// game's logic (components/blind-test/blindtest-game.tsx) moved behind a hook so
// the day-mode views can render it: the same endpoints and bodies
// (POST /api/blind-test/generate { playlist, count, mode: 'challenge' },
// GET /api/daily/blindtest), the same audio player (use-audio-player.ts: unlock
// inside the tap, preload the next clip, fade out on answer), the same 10 s
// timer and time_ms per answer, the same score (right answers), and in daily
// mode the same saves in the same order (markDailyPlayed, POST
// /api/daily/blindtest/submit { score, time_ms }, recordGuestDaily,
// completeDaily('blindtest')). Free play saves nothing, exactly like today.
// Points, combo and speed are display only (lib/ux-v1/p6/points.ts).
//
// V12 tracking (lib/tracking/bt.ts, its own switch NEXT_PUBLIC_BT_TRACKING): every
// run started here is recorded through trackBtRun(). start = the first clip really
// plays; finish = the results screen (completed) or a quit, a new start, leaving
// the page (completed = false, sendBeacon). With the switch off nothing is sent and
// nothing below changes what the player sees.

export const TIMER_S = 10;
/** DESIGN-SPEC 16.7: auto-next after 3 s ("Next song in 3 seconds"). */
export const AUTO_NEXT_MS = 3000;
const BLOCKED_CHECK_MS = 1200;

export interface DailyOutcome {
  /** Rank and players from the submit response (signed in only). */
  rank: number | null;
  total: number | null;
  /** XP awarded by /api/daily/complete (signed in), null for guests or when unknown. */
  xp: number | null;
  signedIn: boolean | null;
}

export interface RunApi {
  phase: BtPhase;
  mode: BtMode;
  pick: BtPick;
  /** Songs asked for (5 / 10 / 15; the daily is 10). Play again reuses it. */
  count: number;
  questions: BtQuestion[];
  index: number;
  answers: BtAnswer[];
  selected: number | null;
  timeLeft: number;
  isPlaying: boolean;
  /** Autoplay was refused: show "Tap to play the clip". */
  blocked: boolean;
  muted: boolean;
  error: string | null;
  summary: RunSummary;
  daily: DailyOutcome;
  /** Start a free run (call inside the tap: unlocks audio). */
  startFree: (pick: BtPick, count: number) => Promise<void>;
  /** Start today's Blindtest of the day (call inside the tap). */
  startDaily: () => Promise<void>;
  /** Deep link without a gesture: show the game in the "Tap to play" state. */
  prepareDaily: () => void;
  /** A friend's challenge link: the frozen rounds, waiting for a tap. */
  prepareChallenge: (pick: BtPick, count: number) => void;
  /** Start the challenge rounds (inside the tap). `code` is the link's code (tracking only). */
  startChallenge: (questions: BtQuestion[], pick: BtPick, code?: string) => void;
  pickAnswer: (i: number) => void;
  next: () => void;
  quit: () => void;
  replay: () => void;
  toggleMute: () => void;
  resume: () => void;
  /** Play one clip of a finished run (results "Your songs"). */
  playClip: (url: string) => void;
  stopClip: () => void;
  clearError: () => void;
  /** UX-1 T8: "Play without a timer" is on for the next free run (free runs only: the daily and a friend's challenge
   *  keep their 10 s, their scores are compared). */
  untimed: boolean;
  setUntimed: (on: boolean) => void;
  /** UX-1 T8: this run has no clip timer: the orb shows a clock, nothing times out. */
  timerOff: boolean;
  /** UX-1 T8: the 3 s auto-next stands still ("Paused. Press Next when you are ready."); the next song resets it. */
  paused: boolean;
  pause: () => void;
}

const DAILY_PICK: BtPick = { playlist: 'daily', label: 'Blindtest of the day' };

/**
 * The sentences the hook itself writes: the three start errors of a free run and the
 * live-region sentence of each answer. A page in another language passes its own
 * (V12 landings: lib/growth/bt-strings.ts has this shape); without the option the
 * hook says exactly what it always said, in English.
 */
export interface RunStrings {
  errNotEnough: string;
  errNoSongs: string;
  errStart: string;
  announce: (kind: 'correct' | 'timeout' | 'missed', points: number, song: { title: string; artist: string } | null) => string;
}

/** The hook's own English, unchanged from v11 (the default of `strings`). */
export const RUN_STRINGS_EN: RunStrings = {
  errNotEnough: 'Not enough songs for this pick. Try another.',
  errNoSongs: 'No songs found. Try another pick.',
  errStart: 'Could not start the game. Check your connection.',
  announce: (kind, points, song) => {
    const head = kind === 'correct' ? `Correct, plus ${points} points.` : kind === 'timeout' ? 'Time is up.' : 'Missed.';
    return song ? `${head} ${song.title} by ${song.artist}.` : head;
  },
};

/** `strings` over the English defaults, key by key (a partial table never blanks a sentence). */
export function resolveRunStrings(strings?: Partial<RunStrings> | null): RunStrings {
  return {
    errNotEnough: strings?.errNotEnough || RUN_STRINGS_EN.errNotEnough,
    errNoSongs: strings?.errNoSongs || RUN_STRINGS_EN.errNoSongs,
    errStart: strings?.errStart || RUN_STRINGS_EN.errStart,
    announce: strings?.announce ?? RUN_STRINGS_EN.announce,
  };
}

export function useBlindtestRun(opts: {
  announce?: (message: string) => void;
  /** Daily results saved (board and "played today" reload). */
  onDailySaved?: () => void;
  /** Start errors and the answer announcement in the page language (default: English). */
  strings?: Partial<RunStrings> | null;
} = {}): RunApi {
  const { announce, onDailySaved, strings } = opts;
  const text = useMemo(() => resolveRunStrings(strings), [strings]);
  const { unlock, loadAndPlay, preload, stop, fadeOut, cleanup, isPlaying, audioRef, play } = useAudioPlayer();

  const [phase, setPhase] = useState<BtPhase>('idle');
  const [mode, setMode] = useState<BtMode>('free');
  const [pick, setPick] = useState<BtPick>({ playlist: 'all', label: 'All K-pop' });
  const [count, setCount] = useState(10);
  const [questions, setQuestions] = useState<BtQuestion[]>([]);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<BtAnswer[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [timeLeft, setTimeLeft] = useState(TIMER_S);
  const [blocked, setBlocked] = useState(false);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [daily, setDaily] = useState<DailyOutcome>({ rank: null, total: null, xp: null, signedIn: null });
  // UX-1 T8: the choice (a ref too, so a start in the same tap reads it), the run's own state, the auto-next pause
  const [untimed, setUntimedState] = useState(false);
  const untimedRef = useRef(false);
  const [timerOff, setTimerOff] = useState(false);
  const timerOffRef = useRef(false);
  const [paused, setPaused] = useState(false);
  const setUntimed = useCallback((on: boolean) => { untimedRef.current = on; setUntimedState(on); }, []);
  const pause = useCallback(() => setPaused(true), []);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const blockedRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startRef = useRef(0);
  /** Bumped by every start and by quit: a late generate / daily answer or a stale
   *  timer of a run the player left never brings that run back. */
  const runRef = useRef(0);
  const answeredRef = useRef(false);
  const mutedRef = useRef(false);
  const submittedRef = useRef(false);

  // V12 tracking. The open run (null when tracking is off or no run is open), and
  // mirrors of the rounds and answers so a quit or pagehide can report them.
  const trackRef = useRef<{ ctx: BtRunContext; startedAt: number; started: boolean } | null>(null);
  const answersRef = useRef<BtAnswer[]>([]);
  const questionsRef = useRef<BtQuestion[]>([]);
  // The `c` of a challenge link, read on mount: the page drops it from the URL before the run starts.
  const [linkCode] = useState<string | null>(() => btChallengeCodeHere());

  /** Close the open run, once. Completed on the results screen, else abandoned (beacon). */
  const sendFinish = useCallback((completed: boolean) => {
    const t = trackRef.current;
    if (!t) return;
    trackRef.current = null;
    if (!t.started) return; // no clip ever played: not a run
    const ans = answersRef.current;
    const qs = questionsRef.current;
    const s = summarizeRun(ans.map((a) => ({ correct: a.correct, timeMs: a.time_ms })));
    trackBtRun({
      event: 'finish',
      ...t.ctx,
      answered: ans.length,
      correct: s.correct,
      score: s.points,
      best_combo: s.bestStreak,
      duration_ms: Math.max(0, Date.now() - t.startedAt),
      completed,
      songs: ans.flatMap((a, i) => {
        const q = qs[i];
        return q ? [{ song_id: q.song_id, kind: q.question_type, correct: a.correct, ms: a.time_ms }] : [];
      }),
    });
  }, []);

  useEffect(() => () => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (blockedRef.current) clearTimeout(blockedRef.current);
    sendFinish(false); // left the page mid-run (client navigation)
    cleanup();
  }, [cleanup, sendFinish]);

  // Tab closed or page left mid-run: the abandoned run still lands (sendBeacon).
  useEffect(() => {
    const onHide = (): void => sendFinish(false);
    window.addEventListener('pagehide', onHide);
    return () => window.removeEventListener('pagehide', onHide);
  }, [sendFinish]);

  const stopTimer = useCallback(() => {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    if (blockedRef.current) { clearTimeout(blockedRef.current); blockedRef.current = null; }
  }, []);

  const reveal = useCallback((picked: number | null, correct: boolean) => {
    answeredRef.current = true;
    stopTimer();
    fadeOut(350);
    const timeMs = Math.min(TIMER_S * 1000, Math.max(0, Date.now() - startRef.current));
    setSelected(picked);
    setBlocked(false);
    answersRef.current = [...answersRef.current, { picked, correct, time_ms: timeMs }];
    setAnswers((prev) => [...prev, { picked, correct, time_ms: timeMs }]);
    setPhase('reveal');
  }, [fadeOut, stopTimer]);

  const playQuestion = useCallback((q: BtQuestion, nextUrl?: string) => {
    answeredRef.current = false;
    setSelected(null);
    setBlocked(false);
    setTimeLeft(TIMER_S);
    setPaused(false);
    if (typeof window !== 'undefined') window.scrollTo({ top: 0 });
    loadAndPlay(q.preview_url);
    if (audioRef.current) audioRef.current.muted = mutedRef.current;
    // Tracking: the run starts when a clip really plays (never for a browser that plays nothing).
    const open = trackRef.current;
    if (open && !open.started && audioRef.current) {
      audioRef.current.addEventListener('playing', () => {
        if (trackRef.current !== open || open.started) return;
        open.started = true;
        open.startedAt = Date.now();
        trackBtRun({ event: 'start', ...open.ctx });
      }, { once: true });
    }
    if (nextUrl) preload(nextUrl);
    startRef.current = Date.now();
    stopTimer();
    const run = runRef.current;
    // UX-1 T8: a run without a timer never times out (the clip still plays, the answer time is still kept)
    const handle: ReturnType<typeof setInterval> | null = timerOffRef.current ? null : setInterval(() => {
      if (runRef.current !== run) { if (handle) clearInterval(handle); return; }
      const { left, done } = countdown(Date.now() - startRef.current, TIMER_S);
      if (done) {
        stopTimer();
        setTimeLeft(0);
        if (!answeredRef.current) reveal(null, false);
      } else {
        setTimeLeft(left); // whole seconds: the same value bails out of the render, the ring is CSS
      }
    }, COUNTDOWN_POLL_MS);
    timerRef.current = handle;
    // Autoplay refused (no gesture, or the browser blocked it): the element stays paused.
    blockedRef.current = setTimeout(() => {
      const a = audioRef.current;
      if (!answeredRef.current && a && a.paused && !a.ended) setBlocked(true);
    }, BLOCKED_CHECK_MS);
  }, [audioRef, loadAndPlay, preload, reveal, stopTimer]);

  const begin = useCallback((qs: BtQuestion[], m: BtMode, p: BtPick, code?: string | null) => {
    sendFinish(false); // a run still open is closed as abandoned
    answersRef.current = [];
    questionsRef.current = qs;
    const runId = newBtRunId();
    trackRef.current = runId ? {
      ctx: {
        run_id: runId,
        playlist: btPlaylistId({ kind: m, playlist: p.playlist, groups: p.group ? [p.group] : null, code: code ?? null }),
        mode: p.playlist === 'ranked' ? 'ranked' : 'classic',
        source: btSourceHere(m),
        locale: btLocale(),
        rounds: qs.length,
      },
      startedAt: Date.now(),
      started: false,
    } : null;
    setQuestions(qs);
    setIndex(0);
    setAnswers([]);
    submittedRef.current = false;
    setDaily({ rank: null, total: null, xp: null, signedIn: null });
    const off = m === 'free' && untimedRef.current;
    timerOffRef.current = off;
    setTimerOff(off);
    analytics.gameStart({ game: 'blindtest', ...btRunAnalytics(m, p.playlist, Boolean(p.group)), from: readFrom() });
    setPhase('playing');
    playQuestion(qs[0]!, qs[1]?.preview_url);
  }, [playQuestion, sendFinish]);

  const startFree = useCallback(async (p: BtPick, n: number) => {
    unlock(); // inside the tap (iOS Safari)
    const id = ++runRef.current;
    setError(null);
    setMode('free');
    setPick(p);
    setCount(n);
    setPhase('loading');
    try {
      const res = await fetch(`${BASE_PATH}/api/blind-test/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(generateBody(p, n)),
      });
      const data = res.ok ? ((await res.json()) as { questions?: BtQuestion[] }) : null;
      if (runRef.current !== id) return; // the player quit while the songs loaded
      if (!res.ok) { setError(text.errNotEnough); setPhase('idle'); return; }
      if (!data?.questions?.length) { setError(text.errNoSongs); setPhase('idle'); return; }
      begin(data.questions, 'free', p);
    } catch {
      if (runRef.current !== id) return;
      setError(text.errStart);
      setPhase('idle');
    }
  }, [begin, text, unlock]);

  const startDaily = useCallback(async () => {
    unlock();
    const id = ++runRef.current;
    setError(null);
    setMode('daily');
    setPick(DAILY_PICK);
    setCount(10);
    setPhase('loading');
    try {
      const res = await fetch(`${BASE_PATH}/api/daily/blindtest`);
      const data = res.ok ? ((await res.json()) as { questions?: BtQuestion[] }) : null;
      if (runRef.current !== id) return; // the player quit while the songs loaded
      if (!data?.questions?.length) { setError('Could not load today\'s blindtest. Try a free run.'); setPhase('idle'); return; }
      begin(data.questions, 'daily', DAILY_PICK);
    } catch {
      if (runRef.current !== id) return;
      setError('Could not load today\'s blindtest. Try a free run.');
      setPhase('idle');
    }
  }, [begin, unlock]);

  const prepareDaily = useCallback(() => {
    setMode('daily');
    setPick(DAILY_PICK);
    setError(null);
    setPhase('tap');
  }, []);

  const prepareChallenge = useCallback((p: BtPick, n: number) => {
    setMode('challenge');
    setPick(p);
    setCount(n);
    setError(null);
    setPhase('tap');
  }, []);

  const startChallenge = useCallback((qs: BtQuestion[], p: BtPick, code?: string) => {
    unlock();
    runRef.current++;
    setError(null);
    setMode('challenge');
    setPick(p);
    setCount(qs.length);
    begin(qs, 'challenge', p, code ?? linkCode);
  }, [begin, linkCode, unlock]);

  const finish = useCallback(() => {
    stopTimer();
    stop();
    setPhase('results');
  }, [stop, stopTimer]);

  const next = useCallback(() => {
    if (phase !== 'reveal') return;
    const n = index + 1;
    if (n >= questions.length) { finish(); return; }
    setIndex(n);
    setPhase('playing');
    playQuestion(questions[n]!, questions[n + 1]?.preview_url);
  }, [finish, index, phase, playQuestion, questions]);

  // Auto-next from the reveal (the live game auto-advances too); UX-1 T8: not while paused.
  useEffect(() => {
    if (phase !== 'reveal' || paused) return;
    const run = runRef.current;
    const t = setTimeout(() => { if (runRef.current === run) next(); }, AUTO_NEXT_MS);
    return () => clearTimeout(t);
  }, [phase, next, paused]);

  const pickAnswer = useCallback((i: number) => {
    if (answeredRef.current || phase !== 'playing') return;
    const q = questions[index];
    if (!q) return;
    reveal(i, q.choices[i] === q.correct_answer);
  }, [index, phase, questions, reveal]);

  const score = answers.filter((a) => a.correct).length;
  const summary = useMemo(() => summarizeRun(answers.map((a) => ({ correct: a.correct, timeMs: a.time_ms }))), [answers]);

  // Announce each result in the live region (16.7, 16.9).
  const lastAnnounced = useRef(-1);
  useEffect(() => {
    if (phase !== 'reveal' || !announce) return;
    const i = answers.length - 1;
    if (i < 0 || lastAnnounced.current === i) return;
    lastAnnounced.current = i;
    const a = answers[i]!;
    const q = questions[i];
    const gain = summary.rounds[i]?.points ?? 0;
    announce(text.announce(a.correct ? 'correct' : a.picked === null ? 'timeout' : 'missed', gain, q ? { title: q.reveal.title, artist: q.reveal.artist } : null));
  }, [announce, answers, phase, questions, summary.rounds, text]);

  // Results: the live game's end-of-run effect, unchanged in daily mode.
  useEffect(() => {
    if (phase !== 'results') return;
    lastAnnounced.current = -1;
    sendFinish(true);
    analytics.gameComplete({ game: 'blindtest', ...btRunAnalytics(mode, pick.playlist, Boolean(pick.group)), score, max: questions.length, from: readFrom() });
    announce?.(`Blindtest finished. ${score} out of ${questions.length}, ${summary.points} points.`);
    if (mode !== 'daily' || submittedRef.current) return;
    submittedRef.current = true;
    // first daily blind test of the day on this browser, read before it is marked (daily_complete fires once)
    const firstDaily = !hasPlayedDaily('blindtest');
    markDailyPlayed('blindtest');
    const totalTimeMs = answers.reduce((s, a) => s + a.time_ms, 0);
    void (async () => {
      let rank: number | null = null;
      let total: number | null = null;
      try {
        const res = await fetch(`${BASE_PATH}/api/daily/blindtest/submit`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ score, time_ms: totalTimeMs }),
        });
        if (res.ok) {
          const d = (await res.json()) as { rank?: number; total?: number };
          if (typeof d.rank === 'number') rank = d.rank;
          if (typeof d.total === 'number') total = d.total;
        }
      } catch {
        // anon or network: the score still shows, just unranked
      }
      recordGuestDaily();
      const done = await completeDaily('blindtest', { first: firstDaily });
      setDaily({ rank, total, xp: done?.signed_in ? done.awarded : null, signedIn: done ? done.signed_in : null });
      onDailySaved?.();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const quit = useCallback(() => {
    sendFinish(false);
    runRef.current++;
    stopTimer();
    stop();
    setBlocked(false);
    setPhase('idle');
  }, [sendFinish, stop, stopTimer]);

  const replay = useCallback(() => {
    const a = audioRef.current;
    if (!a) return;
    try { a.currentTime = 0; } catch { /* not seekable yet */ }
    a.muted = mutedRef.current;
    play();
  }, [audioRef, play]);

  const toggleMute = useCallback(() => {
    const m = !mutedRef.current;
    mutedRef.current = m;
    setMuted(m);
    if (audioRef.current) audioRef.current.muted = m;
  }, [audioRef]);

  const resume = useCallback(() => {
    unlock();
    setBlocked(false);
    replay();
  }, [replay, unlock]);

  const playClip = useCallback((url: string) => {
    unlock();
    loadAndPlay(url);
    if (audioRef.current) audioRef.current.muted = false;
  }, [audioRef, loadAndPlay, unlock]);

  const stopClip = useCallback(() => { stop(); }, [stop]);
  const clearError = useCallback(() => setError(null), []);

  return {
    phase, mode, pick, count, questions, index, answers, selected, timeLeft, isPlaying, blocked, muted, error, summary, daily,
    startFree, startDaily, prepareDaily, prepareChallenge, startChallenge, pickAnswer, next, quit, replay, toggleMute, resume, playClip, stopClip, clearError,
    untimed, setUntimed, timerOff, paused, pause,
  };
}
