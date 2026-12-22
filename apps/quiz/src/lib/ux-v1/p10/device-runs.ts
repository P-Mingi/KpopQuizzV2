// UX-1 T9 (prototype C, "Passport invite"): the guest passport's "On this device" card. What it counts is exactly
// what a sign-in keeps: the quiz runs POST /api/claim-runs would move, i.e. the plays carrying this browser's
// proven id (the httpOnly nq_anon cookie) and no player yet. GET /api/claim-runs reads them (read only) and
// answers with summarizeDeviceRuns(); the card and the resume after sign-in use the words below.
//
// No "XP pending": the claim only puts a name on the runs (claim-runs/route.ts sets player_id), and XP is
// credited by record_play at the time of a signed-in play (087_passport_writes.sql), so nothing would add it.

import { maxScoreFor } from '@/lib/ux-v1/p4/engine';

import type { QuizType } from '@/lib/db/types';

/** The pending action the card stores before the sign-in sheet; /me resumes it once signed in. */
export const KEEP_ACTION = 'p10-keep';
/** At most this many runs are read; a browser with more says "200+". */
export const DEVICE_RUNS_LIMIT = 200;
/** The latest quizzes listed in the card (one row per quiz, newest first). */
export const DEVICE_RECENT = 3;

export interface DeviceRun { title: string; slug: string; score: number; max: number }

export interface DeviceRuns {
  /** Runs of this browser on this site still without a player. */
  plays: number;
  /** True when the read hit DEVICE_RUNS_LIMIT: there may be more. */
  more: boolean;
  /** The best of those runs (highest share of the maximum; the newest wins a tie). */
  best: { score: number; max: number } | null;
  recent: DeviceRun[];
}

export const NO_DEVICE_RUNS: DeviceRuns = { plays: 0, more: false, best: null, recent: [] };

export interface DevicePlayRow { quiz_id: string; score: number | null; total_questions: number | null; created_at: string }
export interface DeviceQuizRow { id: string; title: string; slug: string; quiz_type: string | null }

/** Rows newest first (the route orders them). Runs of a quiz that is not on this site, or not shown, are left out. */
export function summarizeDeviceRuns(rows: DevicePlayRow[], quizzes: DeviceQuizRow[], limit: number = DEVICE_RUNS_LIMIT): DeviceRuns {
  const byId = new Map(quizzes.map((q) => [q.id, q]));
  let plays = 0;
  let best: DeviceRuns['best'] = null;
  const recent: DeviceRun[] = [];
  const listed = new Set<string>();
  for (const r of rows) {
    const q = byId.get(r.quiz_id);
    if (!q || typeof r.score !== 'number' || typeof r.total_questions !== 'number' || r.total_questions <= 0) continue;
    const max = maxScoreFor((q.quiz_type ?? 'multiple_choice') as QuizType, r.total_questions);
    const score = Math.max(0, Math.min(r.score, max));
    plays += 1;
    if (!best || score / max > best.score / best.max) best = { score, max };
    if (recent.length < DEVICE_RECENT && !listed.has(q.id)) {
      listed.add(q.id);
      recent.push({ title: q.title, slug: q.slug, score, max });
    }
  }
  return plays > 0 ? { plays, more: rows.length >= limit, best, recent } : NO_DEVICE_RUNS;
}

/** A GET answer the card can trust (anything else shows no card). */
export function isDeviceRuns(v: unknown): v is DeviceRuns {
  if (!v || typeof v !== 'object') return false;
  const d = v as Partial<DeviceRuns>;
  return Number.isInteger(d.plays) && (d.plays as number) >= 0 && typeof d.more === 'boolean' && Array.isArray(d.recent)
    && (d.best === null || (typeof d.best === 'object' && typeof d.best?.score === 'number' && typeof d.best?.max === 'number' && d.best.max > 0))
    && d.recent.every((r) => r && typeof r.title === 'string' && typeof r.slug === 'string' && typeof r.score === 'number' && typeof r.max === 'number');
}

const count = (d: DeviceRuns): string => (d.more ? `${d.plays}+` : String(d.plays));

/** The first figure of the card: "2" over "quizzes played". */
export function playedFigure(d: DeviceRuns): { value: string; label: string } {
  return { value: count(d), label: d.plays === 1 && !d.more ? 'quiz played' : 'quizzes played' };
}

/** The card's button (prototype: "Keep these 2 quizzes, sign in"). */
export function keepLabel(d: DeviceRuns): string {
  return d.plays === 1 && !d.more ? 'Keep this quiz, sign in' : `Keep these ${count(d)} quizzes, sign in`;
}

/** The toast once the runs are on the account (the quiz page says "Signed in. Your 7/8 is saved"). */
export function keptToast(moved: number): string {
  return moved === 1 ? 'Signed in. Your quiz is saved' : `Signed in. Your ${moved} quizzes are saved`;
}

export const KEEP_FAILED = 'Could not attach your quizzes right now.';
