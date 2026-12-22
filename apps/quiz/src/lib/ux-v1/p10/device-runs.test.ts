// UX-1 T9 (prototype C): the guest passport's "On this device" card counts what a sign-in keeps.
import { describe, expect, it } from 'vitest';

import {
  DEVICE_RUNS_LIMIT, KEEP_ACTION, KEEP_FAILED, NO_DEVICE_RUNS, isDeviceRuns, keepLabel, keptToast, playedFigure, summarizeDeviceRuns,
} from './device-runs';

import type { DevicePlayRow, DeviceQuizRow } from './device-runs';

const QUIZZES: DeviceQuizRow[] = [
  { id: 'q1', title: 'Synthetic Era quiz', slug: 'synthetic-era-quiz', quiz_type: 'multiple_choice' },
  { id: 'q2', title: 'Synthetic debut quiz', slug: 'synthetic-debut-quiz', quiz_type: 'true_false' },
  { id: 'q3', title: 'Synthetic clues quiz', slug: 'synthetic-clues-quiz', quiz_type: 'guess_from_clues' },
  { id: 'q4', title: 'Synthetic fourth quiz', slug: 'synthetic-fourth-quiz', quiz_type: null },
];
const row = (quiz_id: string, score: number | null, total: number | null, at: string): DevicePlayRow => ({ quiz_id, score, total_questions: total, created_at: at });

describe('summarizeDeviceRuns', () => {
  it('counts the runs of quizzes on this site, the best share of the maximum, the latest quizzes newest first', () => {
    const rows = [
      row('q2', 2, 3, '2026-12-14T10:00:00Z'),
      row('elsewhere', 9, 10, '2026-12-14T09:00:00Z'), // a quiz of another site (or not published): left out
      row('q1', 3, 3, '2026-12-13T10:00:00Z'),
      row('q2', 1, 3, '2026-12-12T10:00:00Z'), // the same quiz again: counted, listed once
    ];
    expect(summarizeDeviceRuns(rows, QUIZZES)).toEqual({
      plays: 3,
      more: false,
      best: { score: 3, max: 3 },
      recent: [
        { title: 'Synthetic debut quiz', slug: 'synthetic-debut-quiz', score: 2, max: 3 },
        { title: 'Synthetic Era quiz', slug: 'synthetic-era-quiz', score: 3, max: 3 },
      ],
    });
  });

  it('a clue quiz is scored out of 3 points a question (maxScoreFor); a missing type is a plain quiz', () => {
    const d = summarizeDeviceRuns([row('q3', 20, 8, '2026-12-14T10:00:00Z'), row('q4', 4, 5, '2026-12-13T10:00:00Z')], QUIZZES);
    expect(d.recent.map((r) => `${r.score}/${r.max}`)).toEqual(['20/24', '4/5']);
    // 20 of 24 (83%) beats 4 of 5 (80%): the share of the maximum, not the raw score
    expect(d.best).toEqual({ score: 20, max: 24 });
  });

  it('the newest run wins a tie for best; at most 3 quizzes are listed', () => {
    const d = summarizeDeviceRuns([
      row('q1', 2, 4, '2026-12-14T10:00:00Z'),
      row('q2', 1, 2, '2026-12-14T09:00:00Z'),
      row('q3', 6, 12, '2026-12-14T08:00:00Z'),
      row('q4', 1, 2, '2026-12-14T07:00:00Z'),
    ], QUIZZES);
    expect(d.best).toEqual({ score: 2, max: 4 });
    expect(d.recent.map((r) => r.slug)).toEqual(['synthetic-era-quiz', 'synthetic-debut-quiz', 'synthetic-clues-quiz']);
  });

  it('runs without a score or with no question are left out; a score above the maximum is held to it', () => {
    const d = summarizeDeviceRuns([row('q1', null, 3, 'a'), row('q1', 2, 0, 'b'), row('q2', 7, 3, 'c')], QUIZZES);
    expect(d).toEqual({ plays: 1, more: false, best: { score: 3, max: 3 }, recent: [{ title: 'Synthetic debut quiz', slug: 'synthetic-debut-quiz', score: 3, max: 3 }] });
  });

  it('nothing left: the empty answer; a full read says there may be more', () => {
    expect(summarizeDeviceRuns([], QUIZZES)).toBe(NO_DEVICE_RUNS);
    expect(summarizeDeviceRuns([row('nope', 1, 1, 'a')], QUIZZES)).toBe(NO_DEVICE_RUNS);
    const full = Array.from({ length: DEVICE_RUNS_LIMIT }, (_, i) => row('q1', 1, 3, String(i)));
    expect(summarizeDeviceRuns(full, QUIZZES)).toMatchObject({ plays: DEVICE_RUNS_LIMIT, more: true });
  });
});

describe('the words of the card', () => {
  const two = summarizeDeviceRuns([row('q1', 3, 3, 'a'), row('q2', 2, 3, 'b')], QUIZZES);
  const one = summarizeDeviceRuns([row('q1', 3, 3, 'a')], QUIZZES);

  it('the prototype values: "2" quizzes played, "Keep these 2 quizzes, sign in"', () => {
    expect(playedFigure(two)).toEqual({ value: '2', label: 'quizzes played' });
    expect(keepLabel(two)).toBe('Keep these 2 quizzes, sign in');
    expect(playedFigure(one)).toEqual({ value: '1', label: 'quiz played' });
    expect(keepLabel(one)).toBe('Keep this quiz, sign in');
    const many = { ...two, plays: DEVICE_RUNS_LIMIT, more: true };
    expect(playedFigure(many)).toEqual({ value: '200+', label: 'quizzes played' });
    expect(keepLabel(many)).toBe('Keep these 200+ quizzes, sign in');
  });

  it('the toast after the claim, the failure line, the action id; no dash, curly quote or ellipsis', () => {
    expect(keptToast(1)).toBe('Signed in. Your quiz is saved');
    expect(keptToast(3)).toBe('Signed in. Your 3 quizzes are saved');
    expect(KEEP_FAILED).toBe('Could not attach your quizzes right now.');
    expect(KEEP_ACTION).toBe('p10-keep');
    const all = [keepLabel(two), keepLabel(one), keptToast(1), keptToast(3), KEEP_FAILED, playedFigure(two).label].join(' ');
    expect(all).not.toMatch(/[\u2013\u2014\u2026\u2018\u2019\u201C\u201D]/);
  });
});

describe('isDeviceRuns', () => {
  it('trusts only the shape the route answers', () => {
    expect(isDeviceRuns(NO_DEVICE_RUNS)).toBe(true);
    expect(isDeviceRuns(summarizeDeviceRuns([row('q1', 3, 3, 'a')], QUIZZES))).toBe(true);
    expect(isDeviceRuns(null)).toBe(false);
    expect(isDeviceRuns({ error: 'claim_failed' })).toBe(false);
    expect(isDeviceRuns({ plays: -1, more: false, best: null, recent: [] })).toBe(false);
    expect(isDeviceRuns({ plays: 1.5, more: false, best: null, recent: [] })).toBe(false);
    expect(isDeviceRuns({ plays: 1, more: false, best: { score: 1, max: 0 }, recent: [] })).toBe(false);
    expect(isDeviceRuns({ plays: 1, more: false, best: null, recent: [{ title: 1 }] })).toBe(false);
  });
});
