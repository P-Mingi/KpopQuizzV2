// Small formatters for the v11 quiz page and results (prototype wording: "6 hours
// ago", "About 2 min", "251 perfect scores · fastest 0:17"). Pure.

import { RANKING_UNLOCK_VOTES } from '@/lib/constants';
import { avgScorePct, scoreIsPerQuestion } from '@/lib/quiz/scoring';

import type { QuizType } from '@/lib/db/types';

const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/** "just now", "5 minutes ago", "6 hours ago", "2 days ago", "3 weeks ago", else "Mar 4, 2026". */
export function relativeTime(iso: string | null | undefined, now: number = Date.now()): string {
  if (!iso) return '';
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  const s = Math.max(0, Math.floor((now - t) / 1000));
  if (s < 60) return 'just now';
  const m = Math.floor(s / 60);
  if (m < 60) return `${plural(m, 'minute')} ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${plural(h, 'hour')} ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${plural(d, 'day')} ago`;
  if (d < 35) return `${plural(Math.floor(d / 7), 'week')} ago`;
  return new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/** "About 2 min" from the real timer (timer_seconds x questions), 15 s a question without one. */
export function aboutMinutes(questionCount: number, timerOn: boolean, timerSeconds: number): string {
  const perQ = timerOn && timerSeconds > 0 ? timerSeconds : 15;
  return `About ${Math.max(1, Math.round((questionCount * perQ) / 60))} min`;
}

/** A text card's "average 64%": only past the ranking unlock and for per-question scores
 *  (the same C2 / C4 gates as the page intro), else null. */
export function cardAverage(q: { quiz_type: QuizType; play_count: number; total_score_sum: number; total_completions: number; question_count: number }): number | null {
  if (!scoreIsPerQuestion(q.quiz_type) || q.play_count < RANKING_UNLOCK_VOTES) return null;
  return avgScorePct(q);
}

/** Verdict stamp from getResultLabel(): "올킬!" + "Perfect!". UX-1 Q10 (prototype A): the words as the tier says them, "!"
 *  kept ("Not bad!", "So close!"), in normal case; was upper case without the "!" (14.4). */
export function stampWords(label: { kr: string; en: string }): { kr: string; en: string } {
  return { kr: label.kr, en: label.en };
}

/**
 * UX-1 Q7 (prototype A, after P6's floor): the Hall of fame's fastest time. Under 1 s per question it cannot be a real run,
 * so it is not shown (null); under 10 s it reads "4.2 s"; from 10 s "0:17".
 */
export function fastestLabel(seconds: number | null, questionCount: number): string | null {
  if (seconds === null || !Number.isFinite(seconds) || seconds < Math.max(1, questionCount)) return null;
  const tenth = Number(seconds.toFixed(1));
  if (tenth < 10) return `${tenth} s`;
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * UX-1 Q7 (prototype A): the plays and the average in one line under the meta row. The average keeps the rulebook's
 * wording (4.3, owner 2026-10-28: "X% average of N completed plays"); when the plays are those completed plays (the
 * same number) it is said once: "81% average of 5,217 completed plays"; without an average, "5,217 plays".
 */
export function introStatLine(plays: number, average: string | null, completions: number | null): string {
  const p = `${plays.toLocaleString('en-US')} ${plays === 1 ? 'play' : 'plays'}`;
  if (!average) return p;
  return completions === plays ? average : `${p} · ${average}`;
}
