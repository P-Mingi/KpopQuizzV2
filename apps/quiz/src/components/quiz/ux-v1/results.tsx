'use client';

import Link from 'next/link';
import { IntentLink } from '@/components/ux-v1/intent-link';
import { Suspense, lazy, useEffect, useRef, useState } from 'react';

import { QuizInlineAdMount } from '@/components/ads/quiz-side-ad-mount';
import { BragButton } from '@/components/discord/brag-button';
import { DiscordResultsLine } from '@/components/discord/discord-results-line';
import { LevelUpOverlay } from '@/components/quiz/level-up-overlay';
import { SlowDownLine } from '@/components/quiz/slow-down-line';
import { StreakBackup } from '@/components/quiz/streak-backup';
import { ThisOrThatBonus } from '@/components/this-or-that/bonus';
import { UxButton } from '@/components/ux-v1/button';
import { Icon } from '@/components/ux-v1/icon';
import { UxStatsRow } from '@/components/ux-v1/panel';
import { SectionHeader } from '@/components/ux-v1/section-header';
import { useSignIn } from '@/components/ux-v1/sign-in-sheet';
import { useUxMe } from '@/components/ux-v1/use-ux-me';
import { SIDE_AD_BUILT } from '@/lib/ads/quiz-side-ad-hook';
import { haptic } from '@/lib/haptics';
import { decideResultDebate, peekResultDebate, readShownThisVisit, readVotedOnDevice } from '@/lib/result-debate/decide';
import { getResultLabel } from '@/lib/korean-moments';
import { getTitleForLevel } from '@/lib/level-titles';
import { levelFor, percentileShown } from '@/lib/quiz/result-levels';
import { playPerfect } from '@/lib/sounds';
import { SITE } from '@/lib/site/registry';
import { formatCount } from '@/lib/utils';
import { streakView } from '@/lib/ux-v1/a0/streak';
import { QUIZ_TYPE_ICON, QUIZ_TYPE_LABEL } from '@/lib/ux-v1/a0/icons';
import { formatDuration, maxScoreFor } from '@/lib/ux-v1/p4/engine';
import { stampWords } from '@/lib/ux-v1/p4/format';
import { pickNext, playedWithin } from '@/lib/ux-v1/p4/played';
import { parseStanding, rankBeatPct, rankLine } from '@/lib/ux-v1/p4/standing';
import { isCategoryGroup } from '@/lib/ux-v1/p3/model';
import { isUxV12 } from '@/lib/ux-v12';

import { P4Comments } from './comments';
import { DailyDone, DailyKeepRow } from './daily-done';
import { QuizEndBridge, QuizEndCards } from './quiz-end-bridge';
import dynamic from 'next/dynamic';
import { P4ReportButton } from './report';
import { ResultDebate } from './result-debate';

// COMMUNITY-1 (board S35): the entry points of the quiz loop, loaded only when the quiz page gave `communityEntry` (NET_COMMUNITY on).
const COMMUNITY_ON = (process.env.NEXT_PUBLIC_NET_COMMUNITY === '1' || process.env.NEXT_PUBLIC_NET_COMMUNITY === 'true');
const QuizTalkEntry = COMMUNITY_ON ? dynamic(() => import('@/components/community/cm/entry/quiz-talk-entry').then((m) => m.QuizTalkEntry), { ssr: false }) : null;
const CommentsChatLine = COMMUNITY_ON ? dynamic(() => import('@/components/community/cm/entry/quiz-talk-entry').then((m) => m.CommentsChatLine), { ssr: false }) : null;

import type { P4CommentResume } from '@/lib/ux-v1/p4/comments';
import type { RunState } from '@/lib/ux-v1/p4/engine';
import type { P4Standing } from '@/lib/ux-v1/p4/standing';
import type { RunExtras } from './quiz-run';
import { beatLine } from '@/lib/quiz/beat-line';
import { showPlays } from '@/lib/anime/plays';
import type { P4RunQuiz } from './run-context';

// Bunnyverse: this build's base path, inlined by Next at build time ('' on kpop and hub, so the code is today's; '/anime' on the anime build).
const BASE_PATH = process.env.__NEXT_ROUTER_BASEPATH || '';

type Result = Extract<RunState, { phase: 'result' }>;

const CONFETTI = ['#E8457A', '#FF9DBC', '#C99A1E', '#4FC07F', '#7A50DC', '#3FA3A3'];
const LEVEL: Record<string, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };

function reducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Results render only on the client (after a run), so the lazy initial value is safe. */
function useCountUp(to: number, ms: number): number {
  const [v, setV] = useState(() => (reducedMotion() ? to : 0));
  useEffect(() => {
    if (reducedMotion()) return;
    const t0 = performance.now();
    let raf = 0;
    const f = (now: number): void => {
      const p = Math.min(1, (now - t0) / ms);
      setV(Math.round(to * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(f);
    };
    raf = requestAnimationFrame(f);
    return () => cancelAnimationFrame(raf);
  }, [to, ms]);
  return v;
}

// The Korean course (kpopquiz.org): the env is read here as a literal so that, with the switch off, the build drops the import() below.
const CourseQuestion = (process.env.NEXT_PUBLIC_KOREAN_COURSE === '1' || process.env.NEXT_PUBLIC_KOREAN_COURSE === 'true') && SITE.id === 'kpop'
  ? lazy(() => import('@/components/learn-korean/quiz-end-question').then((m) => ({ default: m.QuizEndQuestion })))
  : null;

/**
 * Quiz results (DESIGN-SPEC 16.7 "Results (600)", 17.4, prototype #end): photocard
 * kept exactly (count-up score, verdict stamp from getResultLabel, mascot on the seam,
 * confetti on a pass), XP + streak line (guest: "Save your 7/8" -> sign-in sheet),
 * You / Average / Time in one bordered row, the rank line (challenge runs: win or
 * lose), primary button by score (Share above the quiz average, Play again below),
 * Like, Keep playing, comments folded, Report. Every number comes from the finished
 * run and the quiz played.
 */
export function P4Results({ quiz, result, extras, signedIn, claimed, onShare, onPlayAgain, onRank, pendingComment, onRetrySave, retrying }: {
  quiz: P4RunQuiz;
  result: Result;
  extras: RunExtras;
  signedIn: boolean | null;
  claimed: boolean;
  onShare: () => void;
  onPlayAgain: () => void;
  /** the rank line's numbers, for the share sheet */
  onRank: (r: { rank: number; total: number } | null) => void;
  /** the comment action kept by the sign-in sheet (16.6), for the comments below */
  pendingComment: P4CommentResume | null;
  /** UX-1 W15: sends the failed save again (absent once saved, refused, or on a run restored from storage) */
  onRetrySave?: (() => void) | undefined;
  retrying?: boolean | undefined;
}): React.ReactElement {
  const max = maxScoreFor(result.quizType, result.totalQuestions);
  const pct = max > 0 ? Math.round((result.score / max) * 100) : 0;
  const shown = useCountUp(result.score, 900);
  const stamp = stampWords(getResultLabel(result.score, max));
  // UX-1 Q10 (prototype A): the sad mascot only in the "Good start" tier (under 40 %, on the same ratio as the stamp), so
  // "Not bad!" at 45 % never gets a sad face.
  const lowTier = max > 0 && result.score / max < 0.4;
  const good = quiz.averagePct === null ? pct >= 50 : pct >= quiz.averagePct;
  const signIn = useSignIn();
  const me = useUxMe();
  const [levelUpDone, setLevelUpDone] = useState(false);
  const [standing, setStanding] = useState<P4Standing | null>(null);
  /** the standing read answered (or failed): the rank line is final */
  const [standingDone, setStandingDone] = useState(false);
  const [pieces] = useState(() => Array.from({ length: 40 }, (_, k) => ({ left: Math.random() * 100, delay: Math.random() * 0.5, rot: Math.random() * 180, color: CONFETTI[k % CONFETTI.length] })));
  const h1 = useRef<HTMLHeadingElement>(null);
  // The debate block: decided ONCE, at the first render, from what the prefetch already holds (lib/result-debate). The
  // block either mounts at once with its question, or never: nothing appears late, so nothing above it or below moves.
  const [debate] = useState(() => {
    if (!isUxV12()) return null;
    const slot = peekResultDebate();
    const open = slot?.debate ?? null;
    const show = decideResultDebate({
      rand: Math.random(), site: SITE.id, slot,
      votedOnDevice: open ? readVotedOnDevice(open.date) : false,
      shownThisVisit: readShownThisVisit(),
    });
    return show ? open : null;
  });
  const slotGuest = peekResultDebate()?.signedIn === false;

  // UX-1 Q1: the guest card under the score; once the score is saved to an account it folds away in 200 ms (p4.css .p4-save.is-out)
  const guestCard = signedIn === false && !claimed && !extras.refused;
  const hadCard = useRef(false);
  const [saveOut, setSaveOut] = useState(false);
  useEffect(() => {
    if (guestCard) { hadCard.current = true; return undefined; }
    if (!hadCard.current) return undefined;
    hadCard.current = false;
    setSaveOut(true);
    const t = window.setTimeout(() => setSaveOut(false), 200);
    return () => window.clearTimeout(t);
  }, [guestCard]);

  useEffect(() => { h1.current?.focus({ preventScroll: true }); }, []);

  // quiz-player: the perfect-run chime (the level-up overlay takes the slot when it shows)
  useEffect(() => {
    if (result.score === max && max > 0 && !result.leveledUp) {
      const t = window.setTimeout(() => { playPerfect(); haptic('levelUp'); }, 300);
      return () => window.clearTimeout(t);
    }
    return undefined;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // rank line: your standing on this quiz's board (read only; guests only once the
  // get_quiz_rank_for_score migration is applied, else no line)
  useEffect(() => {
    // UX-1 T2: read once the save answered, so the board counts this play
    if (extras.outcome || signedIn === null || extras.saving) return;
    let cancelled = false;
    fetch(`${BASE_PATH}/api/ux-v1/p4/standing?quiz=${quiz.id}&score=${result.score}`, { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((raw: unknown) => {
        if (cancelled) return;
        // C2-008: never trust a key to be there (a fan with no stored play has no rank)
        const d = parseStanding(raw);
        setStanding(d);
        onRank(rankLine(d));
      })
      .catch(() => {})
      .finally(() => { if (!cancelled) setStandingDone(true); });
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quiz.id, result.score, signedIn, extras.outcome, claimed, extras.saving, extras.saved]);

  // Audit 01 P1-5: a run launched from ?daily=quiz ends with the daily ending (results only render on the client after a run).
  const isDailyRun = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('daily') === 'quiz';
  const passed = pct >= 60;
  // SEO Mission 2: a level-result quiz names the level reached (lib/quiz/result-levels.ts).
  const level = quiz.resultLevels && quiz.resultLevels.length > 0 ? levelFor(pct, quiz.resultLevels) : null;
  const streak = me?.profile ? streakView(me.profile.daily_streak, me.profile.last_daily_date) : null;
  const streakSaved = streak && streak.state === 'played_today' ? streak.days : null;
  const levelTitle = result.leveledUp && result.newLevel !== null ? getTitleForLevel(result.newLevel) : null;
  // UX-1 Q8 (prototype A): never a quiz this browser finished in the last 24 hours; the group played out, the first
  // "Fans also play" quiz, said in one line. Read once: the results only render on the client, after the run.
  const [played] = useState(() => playedWithin());
  const { first, rest, other } = pickNext(quiz.keepPlaying, quiz.alsoPlay ?? [], played);
  const line = rankLine(standing);
  // UX-1 T2 (prototype A, failed state): a play the server does not hold has no percentage and no rank, only the line
  // that says so with Retry; they come back once Retry saves it.
  const saveFailed = !extras.saving && !extras.saved && !extras.refused && !claimed;
  // UX-1 Q2 (owner, 14/12): the card's "You beat N%" is read on the rank line's base (the quiz's board, the player
  // counted), not on the plays of POST /play; a level-result quiz keeps its own floor on top (percentileShown).
  const beat = beatLine({ score: result.score, max, percentile: percentileShown(rankBeatPct(line), quiz), firstPlay: extras.firstPlay === true });
  const openSave = (): void => signIn({ title: `Save your ${result.score}/${max}`, sub: 'Sign in to keep this score, start a streak and join the hall of fame. No password needed.', action: { id: 'p4-save', payload: { quizId: quiz.id } } });
  const chipScore = standing?.signedIn && typeof standing.bestScore === 'number' ? `${standing.bestScore}/${maxScoreFor(result.quizType, standing.total ?? result.totalQuestions)}` : `${result.score}/${max}`;

  // KQ-FIX-1 P5: the next quiz of the same group is the filled button under the score; Play again then Share follow as
  // ghost buttons. Without a next quiz the old rule stands: on a daily run the daily ending carries the primary share and
  // Play again is a ghost button (audit 01 P1-5); otherwise the primary button goes by score.
  const nextFirst = Boolean(first);
  const shareBtn = <UxButton key="share" variant={nextFirst || isDailyRun ? 'ghost' : good ? 'primary' : 'ghost'} size="lg" icon="share" onClick={onShare}>Share</UxButton>;
  const againBtn = <UxButton key="again" variant={nextFirst || isDailyRun || good ? 'ghost' : 'primary'} size="lg" icon="redo" onClick={onPlayAgain}>Play again</UxButton>;
  const nextLabel = other ? (isCategoryGroup(other.groupSlug) ? 'Next quiz' : `Next ${other.groupName} quiz`) : isCategoryGroup(quiz.groupSlug) ? 'Next quiz' : `Next ${quiz.groupName} quiz`;

  return (
    <div className="ux-stage p4-res-in" data-standing={standingDone ? (line ? 'rank' : 'none') : undefined}>
      {levelTitle && !levelUpDone ? (
        <LevelUpOverlay newLevel={result.newLevel!} title={levelTitle.en} titleKr={levelTitle.kr} onDismiss={() => setLevelUpDone(true)} />
      ) : null}
      <h1 className="ux-sr" tabIndex={-1} ref={h1}>{result.score}/{max} on {quiz.title}</h1>

      <div className="p4-pcwrap">
        {passed ? (
          <div className="p4-confetti" aria-hidden="true">
            {pieces.map((p, k) => <i key={k} style={{ left: `${p.left}%`, background: p.color, animationDelay: `${p.delay}s`, transform: `rotate(${p.rot}deg)` }} />)}
          </div>
        ) : null}
        <div className="p4-pcard" data-testid="p4-photocard">
          {/* eslint-disable-next-line @next/next/no-img-element -- the quiz's own cover or group photo, full bleed */}
          {quiz.photo ? <img className="p4-pcard-img" src={quiz.photo} alt="" /> : null}
          <div className="p4-pc-top"><span>{SITE.brand.name}</span><span className="ux-num">Play no. {(quiz.playCount + 1).toLocaleString('en-US')}</span></div>
          <span className="p4-stamp">{SITE.id === 'kpop' ? <><span lang="ko">{stamp.kr}</span> {stamp.en}</> : stamp.en}</span>
          <div className="p4-pc-b">
            <div className="p4-k">{quiz.groupName} quiz</div>
            <div className="p4-t">{quiz.title}</div>
            <div className="p4-s" aria-hidden="true">{shown}<small>/{max}</small></div>
            {/* KQ-FIX-1 P7: Perfect score, First play of this quiz, or the percentile from 30 plays (lib/quiz/beat-line.ts). */}
            {beat?.kind === 'perfect' ? <div className="p4-beat"><b>Perfect score</b></div>
              // UX-1 T2: what the server says (the percentage) waits as a skeleton while the save runs
              : extras.saving && !extras.outcome ? <div className="p4-beat" aria-hidden="true"><span className="p4-sk" style={{ width: 120 }} /></div>
              : saveFailed ? <div className="p4-beat" aria-hidden="true" />
              : beat?.kind === 'first' ? <div className="p4-beat">First play of this quiz</div>
              : beat?.kind === 'beat' ? <div className="p4-beat">You beat <b>{beat.pct}%</b> of players</div> : null}
          </div>
        </div>
        {/* Run C1: the sticker is the KpopQuiz bunny, so only kpop shows it. */}
        {SITE.id === 'kpop' ? (
          // eslint-disable-next-line @next/next/no-img-element -- the site mascot sticker
          <img className={`p4-msc${lowTier ? '' : ' is-bob'}`} src={lowTier ? `${BASE_PATH}/mascot/mascot-sad.png` : `${BASE_PATH}/mascot/mascot-celebrate.png`} alt="" width={68} height={68} />
        ) : null}
      </div>

      {level ? (
        <p className="p4-level" data-testid="p4-level">
          <span className="p4-level-k">Your level</span>
          <b className="p4-level-n">{level.name}</b>
          <span className="p4-level-b">{level.blurb}</span>
        </p>
      ) : null}

      {/* UX-1 Q1 (prototype A): a guest keeps the score through a card under the score card, its 48 px "Save my score"
          button opening the same sign-in sheet (action p4-save, the claim-runs flow on the way back). Signed in: the XP line. */}
      {guestCard || saveOut ? (
        <SaveScoreCard score={result.score} max={max} out={!guestCard} onSave={openSave} />
      ) : null}
      {guestCard ? null : (
      <div className="p4-xpline" data-testid="p4-xpline">
        {extras.refused ? <SlowDownLine /> : signedIn === true || claimed ? (
          // UX-1 T2 (prototype A): "Saving..." with the XP as a skeleton, then "Saved · +N XP"
          extras.saving && !claimed ? (
            <span className="p4-saving" role="status"><span className="p4-spin" aria-hidden="true" />Saving... <span className="p4-sk" aria-hidden="true" style={{ width: 56 }} /></span>
          ) : extras.saved || claimed ? (
            <><Icon name="check" /><span>{(extras.xp ?? result.xpEarned) > 0 ? <b>Saved · +{extras.xp ?? result.xpEarned} XP</b> : <b>Saved to your account</b>}{streakSaved ? ` · streak day ${streakSaved} saved` : ''}</span></>
          ) : (
            <SaveFailed onRetrySave={onRetrySave} retrying={retrying} />
          )
        ) : null}
      </div>
      )}
      {/* UX-1 T2: with the end screen up before the save, a guest whose save failed reads it too (it was a 3 s toast) */}
      {guestCard && !extras.saving && !extras.saved && onRetrySave ? (
        <div className="p4-xpline" data-testid="p4-xpline-guest"><SaveFailed onRetrySave={onRetrySave} retrying={retrying} /></div>
      ) : null}
      <StreakBackup signedIn={signedIn === true} />

      <UxStatsRow items={[
        { value: `${pct}%`, label: 'You' },
        { value: quiz.averagePct !== null ? `${quiz.averagePct}%` : '-', label: 'Average' },
        { value: formatDuration(result.timeTaken), label: 'Time' },
      ]} />

      {extras.outcome ? (
        <p className="p4-rankline" data-testid="p4-rankline"><b>{extras.outcome.head}</b>{extras.outcome.tail}</p>
      ) : extras.saving ? (
        // UX-1 T2: the rank waits for the save as a skeleton
        <p className="p4-rankline" aria-hidden="true"><span className="p4-sk" style={{ width: 150 }} /></p>
      ) : !saveFailed && standing && line ? (
        // UX-1 Q2 (prototype A): the first play sets the score to beat; a signed-in player reads their place and best; a
        // guest is not on the board, so the line says where the score would land and how to take the spot.
        <p className="p4-rankline" data-testid="p4-rankline">
          {extras.firstPlay === true && line.rank === 1 && line.total === 1 ? (
            <><b>#1</b> of 1 player · you set the score to beat</>
          ) : standing.signedIn || claimed ? (
            <>
              <b>#{line.rank.toLocaleString('en-US')}</b> of {line.total.toLocaleString('en-US')} {line.total === 1 ? 'player' : 'players'}
              {typeof standing.bestScore === 'number' ? <> · your best <b>{standing.bestScore}/{maxScoreFor(result.quizType, standing.total ?? result.totalQuestions)}</b></> : null}
            </>
          ) : (
            <>You&apos;d be <b>#{line.rank.toLocaleString('en-US')}</b> of {line.total.toLocaleString('en-US')}.{' '}<button type="button" className="ux-lnk" onClick={openSave}>Sign in to take the spot</button></>
          )}
        </p>
      ) : null}

      {isDailyRun ? <DailyDone quiz={quiz} questions={result.questions} answers={result.answers} score={result.score} max={max} /> : null}

      {/* KQ-FIX-1 P5: "Next {group} quiz" first, its title under it (same group). On a daily run the daily ending above
          keeps the one primary button, so this one is a ghost button there. */}
      {/* UX-1 Q8: the next quiz is one card (label, title, arrow), never a quiz played here in 24 hours. */}
      {other && !isCategoryGroup(quiz.groupSlug) ? <p className="p4-nextover">You played every {quiz.groupName} quiz today. Try {other.groupName}.</p> : null}
      {first ? (
        <Link className={`p4-nextc${isDailyRun ? ' is-quiet' : ''}`} data-testid="p4-next" href={`/q/${first.slug}`}>
          <span className="p4-nextc-txt">
            <span className="p4-nextc-l">{nextLabel}</span>
            <span className="p4-nextc-t">{first.title}</span>
          </span>
          <span className="p4-nextc-go" aria-hidden="true"><Icon name="arrow" size={18} /></span>
        </Link>
      ) : null}

      <div className="p4-resact">
        {nextFirst ? [againBtn, shareBtn] : isDailyRun || good ? [shareBtn, againBtn] : [againBtn, shareBtn]}
        <P4LikePill quizId={quiz.id} initial={quiz.likeCount} />
      </div>

      <section className="ux-sec p4-keep" aria-labelledby="p4-keep-h">
        <SectionHeader id="p4-keep-h" title="Keep playing" icon="play" action={{ href: `/${quiz.groupSlug}-quiz`, label: `All ${quiz.groupName} quizzes` }} />
        {/* KQ-FIX-1 P5: the other quizzes of the same group first (the next one is the button above). */}
        {rest.length > 0 ? (
          <div className="ux-rows">
            {rest.map((q) => (
              <IntentLink key={q.slug} className="ux-row" href={`/q/${q.slug}`}>
                <span className="ux-thumb is-glyph"><Icon name={QUIZ_TYPE_ICON[q.quizType] ?? 't-classic'} /></span>
                <span className="ux-row-grow">
                  <span className="ux-rt">{q.title}</span>
                  <span className="ux-rs">{QUIZ_TYPE_LABEL[q.quizType] ?? 'Classic'} · {LEVEL[q.difficulty] ?? q.difficulty}{showPlays(q.plays) ? <> · {formatCount(q.plays)} plays</> : null}</span>
                </span>
              </IntentLink>
            ))}
          </div>
        ) : null}
        {/* Audit 01 P0-3, after the group (KQ-FIX-1 P5): the quiz of the day (then the daily blindtest once it is played), until played on this browser. Not on a daily run: the ending above has it. */}
        {isDailyRun ? null : <DailyKeepRow />}
        {/* P5 (CR-025), links 2 and 13: the daily game, under the quiz of the day. Only when the quiz page gave it. */}
        {quiz.bridge ? <div className="ux-rows"><QuizEndBridge bridge={quiz.bridge} /></div> : null}
        {quiz.cardsBridge ? <div className="ux-rows"><QuizEndCards href={quiz.cardsBridge.href} /></div> : null}
        {QuizTalkEntry && quiz.communityEntry ? <QuizTalkEntry entry={quiz.communityEntry} quizTitle={quiz.title} score={result.score} max={max} playId={extras.playId} returnTo={`/q/${quiz.slug}`} /> : null}
        <div className="ux-rows">
          {SITE.features.blindTest ? (
            <IntentLink className="ux-row" href={quiz.playlist ? `/blindtest/group-${quiz.groupSlug}` : '/blindtest'}>
              <span className="ux-thumb is-bt"><Icon name="music" /></span>
              <span className="ux-row-grow">
                <span className="ux-rt">{quiz.playlist ? `${quiz.groupName} blindtest` : SITE.id === 'kpop' ? 'K-pop blindtest' : 'Blindtest'}</span>
                <span className="ux-rs">{quiz.playlist ? `${quiz.playlist.songs} songs · guess from a ten-second clip` : 'Guess the song from a ten-second clip'}</span>
              </span>
            </IntentLink>
          ) : null}
        </div>
      </section>

      {/* KQ-FIX-1 P5: the debate, the Discord line and This or that move to the bottom, under Keep playing. */}
      {/* O1: the daily debate, one result in three, once per visit, only if not yet voted (lib/result-debate). */}
      {/* The Korean course (its switch on): one question a day, before the debate. Off: no child added, so the page and its generated ids are as before. */}
      {CourseQuestion ? (
        <>
          <Suspense fallback={null}><CourseQuestion groupSlug={quiz.groupSlug} quizId={quiz.id} /></Suspense>
          {debate ? <ResultDebate debate={debate} guest={slotGuest} /> : null}
        </>
      ) : debate ? <ResultDebate debate={debate} guest={slotGuest} /> : null}
      {/* EXISTS (quiz-player.tsx K2 + K7, WIRING-MAP R117): the Discord line, and Brag on a good
          result (70% and up); BragButton hides itself while the flex webhook is unset. */}
      {/* Run C1: the Discord server of that line is the K-pop one, so only kpop shows it. */}
      {SITE.id === 'kpop' ? (
      <div className="p4-discord" data-testid="p4-discord">
        <DiscordResultsLine surface="quiz-result" text="Compare with the community on Discord" />
        {pct >= 70 ? <BragButton payload={{ kind: 'quiz', title: quiz.title, score: result.score, total: max, quizSlug: quiz.slug }} /> : null}
      </div>
      ) : null}

      {/* V12 G7: the This or that bonus (songs of the quiz's group). Flag off: not rendered. */}
      {/* Not after a General K-pop quiz: a category has no songs of its own to pick (owner, 2026-10-06). */}
      {isUxV12() && !isCategoryGroup(quiz.groupSlug) ? <ThisOrThatBonus groupSlug={quiz.groupSlug} groupName={quiz.groupName} /> : null}

      {/* ADS-3: under 1100 px, the 320 x 100 banner of the 2nd and the 3rd quiz of a visit (ad arm), here and nowhere else. Flag off at build: not rendered. */}
      {SIDE_AD_BUILT ? <QuizInlineAdMount quizId={quiz.id} /> : null}

      <section className="ux-sec">
        <P4Comments quizId={quiz.id} isClues={result.quizType === 'guess_from_clues'} count={quiz.commentCount} chip={`Your score ${chipScore} is shown`} pending={pendingComment} />
        {CommentsChatLine && quiz.communityEntry ? <CommentsChatLine entry={quiz.communityEntry} /> : null}
        <div className="p4-report-c"><P4ReportButton quizId={quiz.id} /></div>
      </section>
    </div>
  );
}

/** UX-1 Q1 (prototype A): "Keep your 3/7", one line on how, and a full-width 48 px "Save my score" (the sign-in sheet). */
/** UX-1 W15 (prototype D): the failed save says so and offers Retry (32 px, 44 px touch area). T2: also for guests. */
function SaveFailed({ onRetrySave, retrying }: { onRetrySave?: (() => void) | undefined; retrying?: boolean | undefined }): React.ReactElement {
  return (
    <>
      <Icon name="alert" className="p4-xp-warn" />
      <span>We could not save your score.</span>
      {onRetrySave ? (
        <button type="button" className="ux-btn ux-btn-ghost ux-btn-sm p4-retry" disabled={retrying} aria-busy={retrying || undefined} onClick={onRetrySave}>
          <Icon name="redo" size={14} />Retry
        </button>
      ) : null}
    </>
  );
}

function SaveScoreCard({ score, max, out, onSave }: { score: number; max: number; out: boolean; onSave: () => void }): React.ReactElement {
  return (
    <div className={`p4-save${out ? ' is-out' : ''}`} data-testid="p4-save" aria-hidden={out || undefined}>
      <div className="p4-save-in">
        <h2 className="p4-save-h">Keep your {score}/{max}</h2>
        <p>Free, no password. Google, Discord or an email link.</p>
        <UxButton variant="primary" size="lg" block onClick={onSave} disabled={out}>Save my score</UxButton>
      </div>
    </div>
  );
}

const ANON_LIKES_KEY = 'anon_liked_quizzes';
function anonLikes(): string[] {
  try { return JSON.parse(localStorage.getItem(ANON_LIKES_KEY) ?? '[]') as string[]; } catch { return []; }
}
function setAnonLiked(quizId: string, liked: boolean): void {
  try {
    const l = anonLikes().filter((x) => x !== quizId);
    if (liked) l.push(quizId);
    localStorage.setItem(ANON_LIKES_KEY, JSON.stringify(l));
  } catch { /* blocked */ }
}

/** Heart + count. Same GET / POST /api/quiz/[id]/like { action } and the same guest
 *  localStorage key as the EXISTS like-quiz-button.tsx; only the skin is new.
 *  The first read (live count, signed-in state) reconciles the ISR count, unless the user
 *  clicked while it was in flight: then the read predates the click and is dropped (the
 *  POST answer carries the newer count). C3-004. */
function P4LikePill({ quizId, initial }: { quizId: string; initial: number }): React.ReactElement {
  const [liked, setLiked] = useState(false);
  const [count, setCount] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [synced, setSynced] = useState(false);
  /** bumped by every click; a read started under an older value is stale */
  const clicks = useRef(0);
  useEffect(() => {
    if (anonLikes().includes(quizId)) setLiked(true);
    let cancelled = false;
    const startedAt = clicks.current;
    fetch(`${BASE_PATH}/api/quiz/${quizId}/like`, { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { liked: boolean; like_count: number } | null) => {
        if (cancelled || !d || clicks.current !== startedAt) return;
        setCount(d.like_count);
        if (d.liked) setLiked(true);
        else if (!anonLikes().includes(quizId)) setLiked(false);
      })
      .catch(() => {})
      .finally(() => { if (!cancelled) setSynced(true); });
    return () => { cancelled = true; };
  }, [quizId]);
  const toggle = async (): Promise<void> => {
    if (busy) return;
    clicks.current += 1;
    const next = !liked;
    setLiked(next);
    setCount((c) => Math.max(0, c + (next ? 1 : -1)));
    setBusy(true);
    try {
      const res = await fetch(`${BASE_PATH}/api/quiz/${quizId}/like`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: next ? 'like' : 'unlike' }) });
      const d = res.ok ? ((await res.json()) as { liked?: boolean; like_count?: number }) : null;
      if (!d || typeof d.liked !== 'boolean') {
        if (!res.ok) { setLiked(!next); setCount((c) => Math.max(0, c + (next ? -1 : 1))); }
        else setAnonLiked(quizId, next);
        return;
      }
      setLiked(d.liked);
      if (typeof d.like_count === 'number') setCount(d.like_count);
      setAnonLiked(quizId, d.liked);
    } catch {
      setLiked(!next);
      setCount((c) => Math.max(0, c + (next ? -1 : 1)));
    } finally {
      setBusy(false);
    }
  };
  return (
    <button type="button" className="p4-likeb" aria-pressed={liked} aria-label={`Like this quiz, ${count} ${count === 1 ? 'like' : 'likes'}`} onClick={() => { void toggle(); }} data-synced={synced ? '' : undefined}>
      <Icon name="heart" /><span className="ux-num">{count.toLocaleString('en-US')}</span>
    </button>
  );
}
