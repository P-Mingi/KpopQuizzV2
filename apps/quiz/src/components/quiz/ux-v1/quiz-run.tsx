'use client';

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';

import { useAnnounce, useUxToast } from '@/components/ux-v1/toast';
import { useShellMode } from '@/components/ux-v1/use-shell-mode';
import { refreshUxMe, useUxMe } from '@/components/ux-v1/use-ux-me';
import { analytics, quizRunMode, readFrom } from '@/lib/analytics';
import { QuizSideAdMount } from '@/components/ads/quiz-side-ad-mount';
import { SIDE_AD_BUILT, sideAdComplete, sideAdStart } from '@/lib/ads/quiz-side-ad-hook';
import { getAnonId } from '@/lib/anon-id';
import { completeDaily, markDailyScore } from '@/lib/daily-played';
import { recordGuestDaily } from '@/lib/guest-streak';
import { haptic } from '@/lib/haptics';
import { prefetchResultDebate } from '@/lib/result-debate/decide';
import { SITE } from '@/lib/site/registry';
import { isUxV12 } from '@/lib/ux-v12';
import { percentileShown } from '@/lib/quiz/result-levels';
import { beatLine, beatText, isFirstPlay, percentileFloor } from '@/lib/quiz/beat-line';
import { isSlowDown } from '@/lib/quiz/play-feedback';
import { CHALLENGE_NOTE, resultShareCopy } from '@/lib/quiz/share-copy';
import { quizSharePicture } from '@/lib/quiz/share-picture';
import { playCorrect, playShare, playTap, playWrong } from '@/lib/sounds';
import { takePendingAction } from '@/lib/ux-v1/a0/pending-action';
import { challengeOutcome, parseChallengeParam } from '@/lib/ux-v1/p4/challenge';
import { parseResume } from '@/lib/ux-v1/p4/comments';
import { clearContinueRun, peekContinueRun, saveContinueRun } from '@/lib/ux-v1/p4/continue';
import { markPlayed } from '@/lib/ux-v1/p4/played';
import { allDecoded, preloadImages, questionImages } from '@/lib/ux-v1/p4/question-images';
import { rankBeatPct } from '@/lib/ux-v1/p4/standing';
import {
  getCorrectIndex, getEffectiveOptions, isAnswerCorrect, maxScoreFor, playPayload, questionSeconds, runReducer,
} from '@/lib/ux-v1/p4/engine';

import { P4RunContext } from './run-context';
import { loadRunUi, runUiNow } from './run-ui';
import { showPlays } from '@/lib/anime/plays';

import type { Mode } from '@/lib/analytics';
import type { ChallengeOutcome, ChallengePublic } from '@/lib/ux-v1/p4/challenge';
import type { P4CommentResume } from '@/lib/ux-v1/p4/comments';
import type { QuestionData, RunState } from '@/lib/ux-v1/p4/engine';
import type { QuizSettings, QuizType } from '@/lib/db/types';
import type { LoadedChallenge, P4RunApi, P4RunQuiz } from './run-context';
import type { RunUi } from './run-ui';

// Bunnyverse: this build's base path, inlined by Next at build time ('' on kpop and hub, so the code is today's; '/anime' on the anime build).
const BASE_PATH = process.env.__NEXT_ROUTER_BASEPATH || '';

/** What the results screen knows beyond the reducer's result phase. */
export interface RunExtras {
  playId: string | null;
  relaxed: boolean;
  saved: boolean;
  /** outcome of a challenge run */
  outcome: ChallengeOutcome | null;
  /** KQ-FIX-1 P7: this play is the quiz's first (the route's play count after it is 1). Absent on older saved runs. */
  firstPlay?: boolean;
  /** KQ1-05: the route refused this play with 429, so nothing was saved and the results say so. */
  refused?: boolean;
  /** UX-1 W15: the XP of a save that went through on Retry (the result phase keeps the 0 of the failed save). */
  xp?: number;
  /** UX-1 T2: the end screen is up and POST /play has not answered yet (skeletons, "Saving..."). Never stored. */
  saving?: boolean;
}

interface LastRun {
  quizId: string;
  at: number;
  state: Extract<RunState, { phase: 'result' }>;
  extras: RunExtras;
}

const LAST_RUN_KEY = 'ux:p4:last-run';
const LAST_RUN_TTL = 30 * 60 * 1000;

function saveLastRun(r: LastRun): void {
  try { localStorage.setItem(LAST_RUN_KEY, JSON.stringify(r)); } catch { /* blocked */ }
}
function readLastRun(quizId: string): LastRun | null {
  try {
    const raw = localStorage.getItem(LAST_RUN_KEY);
    if (!raw) return null;
    const r = JSON.parse(raw) as LastRun;
    if (!r || r.quizId !== quizId || Date.now() - r.at > LAST_RUN_TTL || r.state?.phase !== 'result') return null;
    return r;
  } catch { return null; }
}

type ShareKind = { kind: 'quiz' } | { kind: 'best'; score: number; total: number } | { kind: 'result' };

/**
 * The quiz run (DESIGN-SPEC 16.7 quiz page -> game -> results, 17.4). Client
 * provider around the server-rendered quiz page: while no run is on, it renders the
 * page (children, all server HTML, crawlable); a run replaces it with the game
 * (focus shell: no nav, tab bar or footer) and then the results. The scoring and the
 * save call are the EXISTS player's (lib/ux-v1/p4/engine.ts, same payload to
 * POST /api/quiz/[id]/play).
 */
export function P4Run({ quiz, children }: { quiz: P4RunQuiz; children: React.ReactNode }): React.ReactElement {
  const [state, dispatch] = useReducer(runReducer, { phase: 'intro' } as RunState);
  const [loading, setLoading] = useState(false);
  const [relaxed, setRelaxedState] = useState(false);
  const [challenge, setChallenge] = useState<LoadedChallenge | null>(null);
  const [extras, setExtras] = useState<RunExtras>({ playId: null, relaxed: false, saved: false, outcome: null });
  const [share, setShare] = useState<ShareKind | null>(null);
  const [challengeUrl, setChallengeUrl] = useState<string | null>(null);
  const [shareUrl, setShareUrl] = useState<string>(() => `${(SITE.id === 'kpop' ? process.env.NEXT_PUBLIC_SITE_URL : undefined) || SITE.url}/q/${quiz.slug}`);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [claimed, setClaimed] = useState(false);
  const [rank, setRank] = useState<{ rank: number; total: number } | null>(null);
  const toast = useUxToast();
  const announce = useAnnounce();
  const me = useUxMe();
  const signedIn = me === null ? null : Boolean(me.profile);

  const questionStart = useRef(Date.now());
  const perQ = useRef<number[]>([]);
  // one save per run, even when Enter and a click land in the same tick
  const savingRef = useRef(false);
  // UX-1 W15: the play of the last finish, kept so the score line's Retry sends the same one again (the result is in memory).
  const lastPlay = useRef<{ payload: ReturnType<typeof playPayload>; relaxed: boolean } | null>(null);
  const [retryable, setRetryable] = useState(false);
  /** UX-1 T2: the last save failed with the device offline (the request never left), so coming back online may send it again */
  const offlineFail = useRef(false);
  const [retrying, setRetrying] = useState(false);
  const runRelaxed = useRef(false);
  const runChallenge = useRef<LoadedChallenge | null>(null);
  // UX-1 Q5: the run's history entry (on top while true), a popstate of our own to skip, a sheet opened by the system
  // back, the moment the sheet paused the timer, and the run state for the window listeners
  const runEntry = useRef(false);
  const ignorePop = useRef(false);
  const viaBack = useRef(false);
  const pausedAt = useRef<number | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const dropRunEntry = useCallback(() => {
    if (!runEntry.current) return;
    runEntry.current = false;
    ignorePop.current = true;
    window.history.back();
  }, []);
  // the analytics mode of the run on screen (one game_start and one game_complete per run)
  const runMode = useRef<Mode>('classic');
  // Restoring a finished run after sign-in: the reducer has no "load result" action on
  // purpose (the result phase only follows a real run), so the restored result lives
  // beside it until the next run starts.
  const restoreResult = useRef<Extract<RunState, { phase: 'result' }> | null>(null);
  const [restoreTick, setRestoreTick] = useState(0);
  /** the comment action kept by the sign-in sheet (a comment, a reply or a heart). State, not a
   *  ref read in render: a results render that suspends and restarts must still see it. */
  const [pendingComment, setPendingComment] = useState<P4CommentResume | null>(null);
  const pendingClaim = useRef(false);
  // The game, results, sheets and story image load on demand (run-ui.ts).
  const [ui, setUi] = useState<RunUi | null>(runUiNow);

  // The debate block under the result is decided at result time from this answer, so ask for it now, while the quiz is
  // played (one cheap read per visit, K-pop site only, guests included: signedIn is false for a guest, null only while unknown). Late or failed: no block, never a late one.
  useEffect(() => {
    if (signedIn !== null && SITE.id === 'kpop' && isUxV12()) prefetchResultDebate(BASE_PATH);
  }, [signedIn]);

  const inGame = state.phase === 'playing' || state.phase === 'answered';
  useShellMode(inGame ? 'focus' : null);

  // ---- entry: ?c= challenge link, ?resume=1 (Continue playing), sign-in continuation
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const c = parseChallengeParam(params.get('c'));
    if (c) {
      fetch(`${BASE_PATH}/api/ux-v1/p4/challenge/${c.id}?s=${c.sig}`)
        .then((r) => (r.ok ? (r.json() as Promise<ChallengePublic>) : null))
        .then((d) => {
          if (!d || d.quizId !== quiz.id) return;
          setChallenge({ ...d, sig: c.sig });
          if (d.expired) toast('This challenge has expired. You can still play the quiz.');
        })
        .catch(() => {});
    }
    // sign-in continued (16.6): the results come back and the action completes
    const save = takePendingAction('p4-save');
    const comment = save ? null : takePendingAction('p4-comment');
    if (save || comment) {
      const last = readLastRun(quiz.id);
      if (last) {
        setExtras(last.extras);
        restoreResult.current = last.state;
        setRestoreTick((n) => n + 1);
        // a comment, a reply or a comment heart (the results comments take it from here)
        if (comment) setPendingComment(parseResume(comment.payload) ?? { kind: 'comment', text: '' });
        if (save) pendingClaim.current = true;
      }
      return;
    }
    if (params.get('resume') === '1') {
      const saved = peekContinueRun(quiz.id);
      params.delete('resume');
      const q = params.toString();
      window.history.replaceState(null, '', `${window.location.pathname}${q ? `?${q}` : ''}`);
      if (saved) {
        perQ.current = saved.perQuestionTimes ?? [];
        runRelaxed.current = saved.relaxed;
        setRelaxedState(saved.relaxed);
        questionStart.current = Date.now();
        dispatch({ type: 'RESUME', run: saved.run, now: Date.now() });
        runMode.current = 'resume';
        analytics.gameStart({ game: 'quiz', mode: 'resume', kind: saved.run.quizType });
        sideAdStart(quiz.id, 'resume');
        toast(`Back at question ${saved.run.questionIndex + 1}`);
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quiz.id]);

  const result: Extract<RunState, { phase: 'result' }> | null = state.phase === 'result'
    ? state
    : (state.phase === 'intro' && restoreTick > 0 ? restoreResult.current : null);
  const phase: 'intro' | 'play' | 'result' = inGame ? 'play' : result ? 'result' : 'intro';

  // Load the run UI when the browser is idle after the page's load event (never inside the first-load
  // window of the CSS and the cover), or at once when a resumed run, a restored result or a share sheet
  // needs it before start() ran.
  const needUiNow = phase !== 'intro' || share !== null;
  useEffect(() => {
    if (ui) return;
    let cancelled = false;
    const go = (): void => { loadRunUi().then((u) => { if (!cancelled) setUi(u); }).catch(() => {}); };
    if (needUiNow) { go(); return () => { cancelled = true; }; }
    // Safari has no requestIdleCallback: a short timeout instead
    const idle = typeof window.requestIdleCallback === 'function';
    let id: number | null = null;
    const schedule = (): void => { id = idle ? window.requestIdleCallback(go, { timeout: 4000 }) : window.setTimeout(go, 1500); };
    if (document.readyState === 'complete') schedule(); else window.addEventListener('load', schedule, { once: true });
    return () => {
      cancelled = true;
      window.removeEventListener('load', schedule);
      if (id !== null) { if (idle) window.cancelIdleCallback(id); else window.clearTimeout(id); }
    };
  }, [ui, needUiNow]);

  // guest "Sign in to save" came back signed in: put this browser's runs on the account
  // through the existing claim flow (POST /api/claim-runs, same payload as ClaimRun).
  useEffect(() => {
    if (!pendingClaim.current || signedIn !== true) return;
    pendingClaim.current = false;
    void (async () => {
      try {
        const res = await fetch(`${BASE_PATH}/api/claim-runs`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ anonId: getAnonId() }),
        });
        if (res.ok) {
          setClaimed(true);
          // UX-1 Q1 (prototype A): the guest card folds away and this toast says where the score went (glossary: Account)
          toast('Saved to your account');
          refreshUxMe();
        } else {
          toast('Could not attach this run right now.');
        }
      } catch { toast('Could not attach this run right now.'); }
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn, restoreTick]);

  // ---- timer (quiz-player: one tick a second while playing with a timer)
  const playingIndex = state.phase === 'playing' ? state.questionIndex : -1;
  const timerOn = state.phase === 'playing' && state.settings.timer;

  // UX-1 T3 (prototype A): a question is playable once its pictures are decoded (2.5 s at most); until then the ring waits
  // with "Get ready...", the answers wait, the timer and the question's own time have not started. The next question's
  // pictures load meanwhile. A question without a picture is ready at once.
  const curQ = state.phase === 'playing' ? state.questions[state.questionIndex] : undefined;
  const nextQ = state.phase === 'playing' ? state.questions[state.questionIndex + 1] : undefined;
  const runType = state.phase === 'playing' ? state.quizType : '';
  const qKey = state.phase === 'playing' ? `${state.startTime}:${state.questionIndex}` : '';
  const curImages = useMemo(() => questionImages(curQ, runType, BASE_PATH), [curQ, runType]);
  const [readyKey, setReadyKey] = useState('');
  const questionReady = qKey === '' || curImages.length === 0 || readyKey === qKey || allDecoded(curImages);
  useEffect(() => {
    if (qKey === '' || curImages.length === 0) return undefined;
    const ahead = questionImages(nextQ, runType, BASE_PATH);
    if (ahead.length > 0) void preloadImages(ahead, 30000);
    if (allDecoded(curImages)) return undefined;
    let live = true;
    void preloadImages(curImages).then(() => {
      if (!live) return;
      questionStart.current = Date.now();
      setReadyKey(qKey);
    });
    return () => { live = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qKey, curImages]);

  // UX-1 Q5: the timer stands still while "Leave this quiz?" is open (the X or the system back); T3: and until the
  // question is playable
  useEffect(() => {
    if (!timerOn || confirmOpen || !questionReady) return;
    const t = setInterval(() => dispatch({ type: 'TICK' }), 1000);
    return () => clearInterval(t);
  }, [timerOn, playingIndex, confirmOpen, questionReady]);
  const timeLeft = state.phase === 'playing' ? state.timeRemaining : null;
  useEffect(() => {
    if (!timerOn || timeLeft === null) return;
    if (timeLeft === 5) announce('5 seconds left');
    if (timeLeft <= 0) dispatch({ type: 'TIMEOUT' });
  }, [timerOn, timeLeft, announce]);

  // ---- answer feedback: sounds + haptics (quiz-player) + the live region (16.7)
  const answeredKey = state.phase === 'answered' ? state.questionIndex : -1;
  useEffect(() => {
    if (state.phase !== 'answered') return;
    const q = state.questions[state.questionIndex];
    if (!q) return;
    if (state.isCorrect) { playCorrect(); haptic('correct'); } else { playWrong(); haptic('wrong'); }
    const right = getEffectiveOptions(q)[getCorrectIndex(q)] ?? '';
    const lead = state.isCorrect ? 'Correct.' : state.selectedAnswer === null ? 'Time is up.' : 'Not quite.';
    const sofar = state.quizType === 'guess_from_clues' ? `${state.score} points so far.` : `${state.score} of ${state.questionIndex + 1} so far.`;
    announce(`${lead} The answer is ${right}. ${sofar}`);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answeredKey]);

  // ---- actions
  const start = useCallback(async () => {
    if (loading) return;
    playTap();
    setLoading(true);
    try {
      // the questions and the game UI arrive together, so START never renders an empty run
      const [res, loadedUi] = await Promise.all([fetch(`${BASE_PATH}/api/quiz/${quiz.id}/questions`), loadRunUi()]);
      setUi(loadedUi);
      if (!res.ok) throw new Error('questions');
      const data = (await res.json()) as { questions: QuestionData[]; settings: QuizSettings; quiz_type: string };
      const ch = challenge && !challenge.expired ? challenge : null;
      const useRelaxed = relaxed && !ch && quiz.relaxedLive;
      const settings: QuizSettings = useRelaxed ? { ...data.settings, timer: false } : data.settings;
      runRelaxed.current = useRelaxed;
      runChallenge.current = ch;
      perQ.current = [];
      questionStart.current = Date.now();
      restoreResult.current = null;
      setPendingComment(null);
      setExtras({ playId: null, relaxed: useRelaxed, saved: false, outcome: null });
      setClaimed(false);
      setRank(null);
      clearContinueRun(quiz.id);
      dispatch({ type: 'START', questions: ch ? ch.questions : data.questions, settings, quizType: ((data.quiz_type as QuizType) ?? quiz.quizType) });
      runMode.current = quizRunMode({ challenge: Boolean(ch), daily: new URLSearchParams(window.location.search).get('daily') === 'quiz', relaxed: useRelaxed });
      analytics.gameStart({ game: 'quiz', mode: runMode.current, kind: (data.quiz_type as QuizType) ?? quiz.quizType, from: readFrom() });
      sideAdStart(quiz.id, runMode.current);
      window.scrollTo(0, 0);
    } catch {
      toast("Couldn't load the questions. Try again.");
    } finally {
      setLoading(false);
    }
  }, [loading, quiz.id, quiz.quizType, quiz.relaxedLive, challenge, relaxed, toast]);

  const answer = useCallback((i: number) => {
    if (state.phase !== 'playing' || !questionReady) return;
    if (state.quizType === 'guess_from_clues' && state.questions[state.questionIndex]?.clues?.length) {
      dispatch({ type: 'CLUE_ANSWER', selectedAnswer: i, cluesUsed: state.cluesRevealed });
      return;
    }
    perQ.current.push(questionSeconds(questionStart.current, Date.now()));
    dispatch({ type: 'ANSWER', selectedAnswer: i });
  }, [state, questionReady]);

  const revealClue = useCallback(() => dispatch({ type: 'REVEAL_CLUE' }), []);

  const finish = useCallback(async () => {
    if (state.phase !== 'answered' || savingRef.current) return;
    savingRef.current = true;
    const now = Date.now();
    const relaxedRun = runRelaxed.current;
    const payload = playPayload({
      score: state.score,
      questionCount: state.questions.length,
      quizType: state.quizType,
      startTime: state.startTime,
      now,
      perQuestionTimes: perQ.current,
      anonId: getAnonId(),
      relaxed: relaxedRun,
    });
    lastPlay.current = { payload, relaxed: relaxedRun };
    const timeTaken = Math.round((now - state.startTime) / 1000);
    const max = maxScoreFor(state.quizType, state.questions.length);
    const ch = runChallenge.current;
    const outcome = ch ? challengeOutcome(state.score, ch) : null;

    // UX-1 T2 (prototype A): the end screen at once, from the score counted on the device (score, %, average, time); only
    // the percentage, the rank and the XP wait for the save, as skeletons under "Saving...". Was: SHOW_RESULT after the POST.
    // UX-1 Q8: the quiz is marked first, so the results' Next quiz and Keep playing skip it for 24 hours.
    markPlayed(quiz.slug);
    setExtras({ playId: null, relaxed: relaxedRun, saved: false, saving: true, outcome, firstPlay: false });
    setRetryable(false);
    dispatch({ type: 'SHOW_RESULT', percentile: null, passRate: null, timeTaken, xpEarned: 0, leveledUp: false, newLevel: null, newLevelName: null });
    dropRunEntry();
    analytics.gameComplete({ game: 'quiz', mode: runMode.current, kind: state.quizType, score: state.score, max, from: readFrom() });
    sideAdComplete(quiz.id, runMode.current);
    window.scrollTo(0, 0);
    clearContinueRun(quiz.id);
    // UX-1 Q2: the percentage is the rank line's, read after the save; the announce gives the score now (Perfect score too)
    const said = beatText(beatLine({ score: state.score, max, percentile: null, firstPlay: false }));
    announce(`Quiz finished. ${state.score} out of ${max}.${said ? ` ${said.replace('%', ' percent')}.` : ''}${outcome ? ` ${outcome.line}` : ''}`);

    let percentile: number | null = null;
    let passRate: number | null = null;
    let xpEarned = 0;
    let leveledUp = false;
    let newLevel: number | null = null;
    let newLevelName: string | null = null;
    let playId: string | null = null;
    let saved = false;
    let firstPlay = false;
    let refused = false;
    offlineFail.current = false;
    try {
      const res = await fetch(`${BASE_PATH}/api/quiz/${quiz.id}/play`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const d = (await res.json()) as { play_id?: string | null; percentile?: number | null; plays?: number | null; xp_earned?: number; pass_rate?: number | null; leveled_up?: boolean; new_level?: number | null; new_level_name?: string | null };
        saved = true;
        playId = d.play_id ?? null;
        // KQ-FIX-1 P7: a percentile only from 30 plays of the quiz (lib/quiz/beat-line.ts); a level-result quiz keeps
        // its own floor of 200 attempts on top (lib/quiz/result-levels.ts).
        percentile = percentileShown(percentileFloor(d.percentile, d.plays), quiz);
        firstPlay = isFirstPlay(d.plays);
        xpEarned = d.xp_earned ?? 0;
        passRate = d.pass_rate ?? null;
        leveledUp = d.leveled_up ?? false;
        newLevel = d.new_level ?? null;
        newLevelName = d.new_level_name ?? null;
      } else if (isSlowDown(res.status)) {
        refused = true;
      }
    } catch {
      // UX-1 T2: no toast any more; the results say "We could not save your score." with Retry (W15), for guests too
      offlineFail.current = typeof navigator !== 'undefined' && navigator.onLine === false;
    }
    const ex: RunExtras = { playId, relaxed: relaxedRun, saved, outcome, firstPlay, ...(refused ? { refused: true } : {}) };
    setExtras(ex);
    setRetryable(!saved && !refused);
    dispatch({ type: 'SAVED', percentile, passRate, xpEarned, leveledUp, newLevel, newLevelName });
    savingRef.current = false;
    saveLastRun({
      quizId: quiz.id,
      at: Date.now(),
      state: {
        phase: 'result', score: state.score, totalQuestions: state.questions.length, questions: state.questions, answers: state.answers,
        quizType: state.quizType, percentile, passRate, timeTaken, xpEarned, leveledUp, newLevel, newLevelName, clueResults: state.clueResults,
      },
      extras: ex,
    });

    // quiz-player side effects kept: the daily quiz (?daily=quiz) streak + guest streak
    let dailyPending: Promise<unknown> | null = null;
    if (new URLSearchParams(window.location.search).get('daily') === 'quiz') {
      recordGuestDaily();
      markDailyScore(state.score, max);
      dailyPending = completeDaily('quiz', { signedIn });
    }
    // relaxed run: mark the play (v11-p4-relaxed-runs.sql) so the hall of fame leaves it out
    if (relaxedRun && playId) {
      void fetch(`${BASE_PATH}/api/ux-v1/p4/relaxed`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ playId }) }).catch(() => {});
    }
    // challenge run: record the attempt (battle_results) and report win / lose
    if (ch) {
      const perQuestion = state.questions.map((q, i) => {
        const a = state.answers[i];
        return a !== null && a !== undefined && isAnswerCorrect(q, a);
      });
      void fetch(`${BASE_PATH}/api/ux-v1/p4/challenge/${ch.id}/attempt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sig: ch.sig, score: state.score, perQuestion, timeMs: now - state.startTime }),
      }).catch(() => {});
    }
    // Audit 01 P1-5: the streak is saved on the server before the profile is read again, or "streak day N saved" could be missed.
    if (dailyPending) await dailyPending;
    refreshUxMe();
  }, [state, quiz.id, toast, announce, signedIn, dropRunEntry]);

  // UX-1 W15 (prototype D): Retry on "We could not save your score." sends the kept play again. The route has no run id, so
  // a Retry after a save that was written but whose answer was lost records the play twice; the XP cannot double (play XP
  // is for the first completion only, route.ts L1 anti-farm).
  const retrySave = useCallback(async () => {
    const kept = lastPlay.current;
    if (!kept || savingRef.current) return;
    savingRef.current = true;
    setRetrying(true);
    try {
      const res = await fetch(`${BASE_PATH}/api/quiz/${quiz.id}/play`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(kept.payload),
      });
      if (res.ok) {
        const d = (await res.json()) as { play_id?: string | null; xp_earned?: number };
        const playId = d.play_id ?? null;
        setRetryable(false);
        setExtras((e) => {
          const ex: RunExtras = { ...e, playId, saved: true, xp: d.xp_earned ?? 0 };
          const last = readLastRun(quiz.id);
          if (last) saveLastRun({ ...last, extras: ex });
          return ex;
        });
        if (kept.relaxed && playId) {
          void fetch(`${BASE_PATH}/api/ux-v1/p4/relaxed`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ playId }) }).catch(() => {});
        }
        refreshUxMe();
      } else if (isSlowDown(res.status)) {
        setRetryable(false);
        setExtras((e) => ({ ...e, refused: true }));
      }
    } catch {
      /* still not saved: the line keeps its Retry */
      offlineFail.current = typeof navigator !== 'undefined' && navigator.onLine === false;
    }
    setRetrying(false);
    savingRef.current = false;
  }, [quiz.id]);

  // UX-1 T2: a save that failed while the device was offline goes again by itself when the connection comes back (that
  // request never reached the server, so it cannot count twice). Retry stays for every other failure.
  useEffect(() => {
    if (!retryable || !offlineFail.current) return undefined;
    const back = (): void => { void retrySave(); };
    window.addEventListener('online', back);
    return () => window.removeEventListener('online', back);
  }, [retryable, retrySave]);

  const next = useCallback(() => {
    if (state.phase !== 'answered') return;
    playTap();
    if (state.questionIndex >= state.questions.length - 1) { void finish(); return; }
    questionStart.current = Date.now();
    dispatch({ type: 'NEXT_QUESTION' });
    window.scrollTo(0, 0);
  }, [state, finish]);

  const answeredCount = inGame ? (state as { answers: unknown[] }).answers.length : 0;
  const quit = useCallback(() => {
    if (!inGame) return;
    if (answeredCount === 0) { dispatch({ type: 'RESET' }); dropRunEntry(); return; }
    pausedAt.current = Date.now();
    setConfirmOpen(true);
  }, [inGame, answeredCount, dropRunEntry]);

  /** Puts the run on screen into Continue playing (this device); false when there is nothing to keep. */
  const stashRun = useCallback((): boolean => {
    const s = stateRef.current;
    if (s.phase !== 'playing' && s.phase !== 'answered') return false;
    const nextIndex = s.phase === 'answered' ? s.questionIndex + 1 : s.questionIndex;
    if (nextIndex >= s.questions.length) return false;
    saveContinueRun({
      quizId: quiz.id,
      slug: quiz.slug,
      title: quiz.title,
      groupName: quiz.groupName,
      groupSlug: quiz.groupSlug,
      quizType: s.quizType,
      difficulty: quiz.difficulty,
      total: s.questions.length,
      answered: s.answers.length,
      savedAt: Date.now(),
      perQuestionTimes: perQ.current,
      relaxed: runRelaxed.current,
      run: {
        questionIndex: nextIndex,
        score: s.score,
        answers: s.answers,
        questions: s.questions,
        settings: s.settings,
        quizType: s.quizType,
        clueResults: s.clueResults,
        elapsedMs: Date.now() - s.startTime,
      },
    });
    return true;
  }, [quiz]);

  const leave = useCallback(() => {
    setConfirmOpen(false);
    if (state.phase !== 'playing' && state.phase !== 'answered') return;
    if (stashRun()) toast('Saved to Continue playing');
    dispatch({ type: 'RESET' });
    window.scrollTo(0, 0);
    // UX-1 Q5: after the system back, Leave goes on to where the player was going; after the X, the intro stays and the
    // run's history entry goes
    if (viaBack.current) { viaBack.current = false; window.history.back(); } else dropRunEntry();
  }, [state.phase, stashRun, toast, dropRunEntry]);

  /** "Keep playing": the sheet closes, the timer goes on; after the system back the run's history entry comes back. */
  const keepPlaying = useCallback(() => {
    setConfirmOpen(false);
    if (pausedAt.current !== null) { questionStart.current += Date.now() - pausedAt.current; pausedAt.current = null; }
    if (viaBack.current) {
      viaBack.current = false;
      window.history.pushState({ kqRun: 1 }, '', window.location.href);
      runEntry.current = true;
    }
  }, []);

  // ---- UX-1 Q5 (prototype A): the system back (iOS edge swipe, Android back) during a run opens the same "Leave this
  // quiz?" sheet as the X, timer paused. Start (and Resume) adds a history entry { kqRun: 1 } on the same URL; its
  // popstate is the back. The entry is taken off again when the run ends or is left with the X, so a back from the
  // results leaves the page. A hidden tab or a closed page keeps the run in Continue playing without asking.
  useEffect(() => {
    if (!inGame || runEntry.current) return;
    window.history.pushState({ kqRun: 1 }, '', window.location.href);
    runEntry.current = true;
  }, [inGame]);
  useEffect(() => {
    const onPop = (): void => {
      if (ignorePop.current) { ignorePop.current = false; return; }
      if (!runEntry.current) return;
      runEntry.current = false;
      const s = stateRef.current;
      if (s.phase !== 'playing' && s.phase !== 'answered') return;
      if (s.answers.length === 0) { dispatch({ type: 'RESET' }); return; }
      viaBack.current = true;
      pausedAt.current = Date.now();
      setConfirmOpen(true);
    };
    const onHide = (): void => {
      const s = stateRef.current;
      if ((s.phase === 'playing' || s.phase === 'answered') && s.answers.length > 0) stashRun();
    };
    const onVis = (): void => { if (document.visibilityState === 'hidden') onHide(); };
    window.addEventListener('popstate', onPop);
    window.addEventListener('pagehide', onHide);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('pagehide', onHide);
      document.removeEventListener('visibilitychange', onVis);
      // the page goes away inside the app (a second back with the sheet open, a link): the run is kept the same way
      onHide();
    };
  }, [stashRun]);

  const playAgain = useCallback(() => {
    restoreResult.current = null;
    dispatch({ type: 'RESET' });
    void start();
  }, [start]);

  const setRelaxed = useCallback((on: boolean) => {
    setRelaxedState(on);
    toast(on ? 'Timer off for your next run' : 'Timer on');
  }, [toast]);

  // ---- share sheet (quiz page, your best, the result)
  const openShare = useCallback((kind: 'quiz' | 'best', opts?: { score: number; total: number }) => {
    analytics.shareClick(kind === 'quiz' ? 'quiz_page' : 'result', 'quiz');
    setChallengeUrl(null);
    setShare(kind === 'best' && opts ? { kind: 'best', score: opts.score, total: opts.total } : { kind: 'quiz' });
  }, []);
  const openResultShare = useCallback(() => {
    playShare();
    analytics.shareClick('result', 'quiz');
    setChallengeUrl(null);
    setShare({ kind: 'result' });
  }, []);

  // A challenge link is minted when the sheet opens (never for a relaxed run).
  useEffect(() => {
    if (!share || share.kind === 'quiz') return;
    let cancelled = false;
    void (async () => {
      let texts: string[] | null = null;
      let score = 0;
      if (share.kind === 'result' && result && !extras.relaxed) {
        texts = result.questions.map((q) => q.question);
        score = result.score;
      } else if (share.kind === 'best') {
        try {
          const r = await fetch(`${BASE_PATH}/api/quiz/${quiz.id}/questions`);
          if (r.ok) texts = ((await r.json()) as { questions: QuestionData[] }).questions.map((q) => q.question);
        } catch { /* no link */ }
        score = share.score;
      }
      if (!texts) return;
      try {
        const r = await fetch(`${BASE_PATH}/api/ux-v1/p4/challenge`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ quizId: quiz.id, questions: texts, score }),
        });
        const d = r.ok ? ((await r.json()) as { url?: string }) : null;
        if (!cancelled && d?.url) setChallengeUrl(d.url);
      } catch { /* the sheet simply has no challenge block */ }
    })();
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [share]);

  // Tracked short link for signed-in sharers (lib/share.ts getShareUrl: same
  // POST /api/share/generate payload), else the page URL with the same UTM fallback.
  useEffect(() => {
    if (!share) return;
    const base = `${(SITE.id === 'kpop' ? process.env.NEXT_PUBLIC_SITE_URL : undefined) || SITE.url}/q/${quiz.slug}`;
    setShareUrl(`${base}?utm_source=link&utm_medium=social&utm_campaign=quiz_share`);
    if (signedIn !== true) return;
    let cancelled = false;
    fetch(`${BASE_PATH}/api/share/generate`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ quizId: quiz.id, platform: 'link' }) })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { shareCode?: string } | null) => { if (!cancelled && d?.shareCode) setShareUrl(`${window.location.origin}${BASE_PATH}/s/${d.shareCode}`); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [share, signedIn, quiz.id, quiz.slug]);

  // UX-1 Q16: the story image of this run (its end card), and the same card in small for the share sheet's thumbnail.
  const resultStory = useMemo(() => {
    if (!result) return null;
    const max = maxScoreFor(result.quizType, result.totalQuestions);
    // UX-1 Q2: the same "You beat N%" as the card, on the rank line's base (lib/ux-v1/p4/standing.ts rankBeatPct)
    const line = beatText(beatLine({ score: result.score, max, percentile: percentileShown(rankBeatPct(rank), quiz), firstPlay: extras.firstPlay === true }));
    const story = { photo: quizSharePicture(quiz), groupName: quiz.groupName, title: quiz.title, score: result.score, maxScore: max, beatLine: line, stamp: 'KpopQuiz' };
    return story;
  }, [result, extras.firstPlay, quiz, rank]);
  const [thumb, setThumb] = useState<string | null>(null);
  useEffect(() => {
    if (share?.kind !== 'result' || !resultStory || !ui) return;
    let cancelled = false;
    let made: string | null = null;
    void ui.storyFile(resultStory).then((f) => { if (!cancelled && f) { made = URL.createObjectURL(f); setThumb(made); } }).catch(() => {});
    return () => { cancelled = true; if (made) URL.revokeObjectURL(made); setThumb(null); };
  }, [share, resultStory, ui]);

  const api: P4RunApi = useMemo(() => ({
    quiz,
    start: () => { void start(); },
    loading,
    relaxed,
    setRelaxed,
    challenge,
    openShare,
  }), [quiz, start, loading, relaxed, setRelaxed, challenge, openShare]);

  // SEO-2 A7-10, P1-G2: every share of the quiz page (its story card, the file for More apps and the mini card that previews it) carries the
  // group's credited photo or none, never the quiz's cover (lib/quiz/share-picture.ts).
  const shareProps = (() => {
    if (!share) return null;
    const avg = quiz.averagePct;
    if (share.kind === 'result' && result && resultStory) {
      const max = resultStory.maxScore;
      // KQ-FIX-1 P7: the same line as the photocard (Perfect score, First play of this quiz, or the floored percentile).
      const line = resultStory.beatLine;
      const beat = [
        line,
        rank ? `#${rank.rank.toLocaleString('en-US')} of ${rank.total.toLocaleString('en-US')}` : null,
      ].filter(Boolean).join(' · ') || null;
      const story = resultStory;
      // UX-1 Q16: once the challenge link is minted it IS the link of the sheet (Copy link writes a sentence and it, the
      // Challenge link block gives way to a 13 px line); until then, or for a relaxed run, the quiz link.
      return {
        title: 'Share your score',
        // the group's picture until the end card (drawn from that same picture) is ready, then the card itself
        preview: { image: quizSharePicture(quiz), line1: `${result.score}/${max} on ${quiz.title}`, line2: beat ?? `${quiz.groupName} quiz`, ...(thumb ? { image: thumb, card: true } : {}) },
        text: `I scored ${result.score}/${max} on "${quiz.title}". Can you beat me?`,
        onStoryImage: async () => { toast((await (await loadRunUi()).downloadStory(story)) ? 'Story image saved' : 'Could not make the story image'); },
        storyFile: async () => (await loadRunUi()).storyFile(story),
        url: challengeUrl ?? undefined,
        copy: resultShareCopy({ score: result.score, max, title: quiz.title, challengeUrl, quizUrl: shareUrl }),
        note: challengeUrl ? CHALLENGE_NOTE : undefined,
      };
    }
    if (share.kind === 'best') {
      return {
        title: 'Challenge a friend',
        preview: { image: quizSharePicture(quiz), line1: `Beat my ${share.score}/${share.total} on ${quiz.title}`, line2: `They get the same ${quiz.questionCount} questions and see your score at the end.` },
        text: `Beat my ${share.score}/${share.total} on "${quiz.title}"`,
        challenge: challengeUrl ? { url: challengeUrl } : undefined,
      };
    }
    return {
      title: 'Share this quiz',
      preview: { image: quizSharePicture(quiz), line1: quiz.title, line2: showPlays(quiz.playCount) ? `${quiz.playCount.toLocaleString('en-US')} plays${avg !== null ? ` · average ${avg}%` : ''}` : quiz.title },
      text: quiz.title,
    };
  })();

  return (
    <P4RunContext value={api}>
      <div className="p4-run" data-phase={phase} data-p4-quiz={quiz.id}>
        {phase === 'intro' ? children : null}
        {ui && phase === 'play' && (state.phase === 'playing' || state.phase === 'answered') ? (
          <ui.P4Game
            quiz={quiz}
            state={state}
            challenge={runChallenge.current}
            relaxed={runRelaxed.current}
            paused={confirmOpen}
            loading={!questionReady}
            onAnswer={answer}
            onRevealClue={revealClue}
            onNext={next}
            onQuit={quit}
          />
        ) : null}
        {ui && phase === 'result' && result ? (
          <ui.P4Results
            quiz={quiz}
            result={result}
            extras={extras}
            signedIn={signedIn}
            claimed={claimed}
            onRetrySave={retryable ? () => { void retrySave(); } : undefined}
            retrying={retrying}
            onShare={openResultShare}
            onPlayAgain={playAgain}
            onRank={setRank}
            pendingComment={pendingComment}
          />
        ) : null}
      </div>
      {SIDE_AD_BUILT ? <QuizSideAdMount quizId={quiz.id} phase={phase} /> : null}
      {ui ? (
        <ui.ConfirmSheet
          open={confirmOpen}
          title="Leave this quiz?"
          body={`You answered ${answeredCount} of ${inGame ? (state as { questions: unknown[] }).questions.length : quiz.questionCount}. You can pick it up later from Continue playing.`}
          confirmLabel="Leave"
          cancelLabel="Keep playing"
          onConfirm={leave}
          onCancel={keepPlaying}
          stacked
          className="p4-leave"
        />
      ) : null}
      {ui && shareProps ? (
        <ui.ShareSheet
          open={share !== null}
          onClose={() => setShare(null)}
          title={shareProps.title}
          preview={shareProps.preview}
          url={('url' in shareProps && shareProps.url) || shareUrl}
          text={shareProps.text}
          {...('onStoryImage' in shareProps ? { onStoryImage: shareProps.onStoryImage, storyFile: shareProps.storyFile } : {})}
          {...('challenge' in shareProps && shareProps.challenge ? { challenge: shareProps.challenge } : {})}
          {...('copy' in shareProps ? { copy: shareProps.copy, note: shareProps.note } : {})}
        />
      ) : null}
    </P4RunContext>
  );
}
