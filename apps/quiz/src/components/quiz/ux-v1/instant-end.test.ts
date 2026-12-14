// UX-1 T2 (prototype A): the end screen shows at once after the last answer, from the score counted on the device; only
// the percentage, the rank and the XP wait for POST /play, as skeletons under "Saving...".
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { runReducer } from '@/lib/ux-v1/p4/engine';

import type { RunState } from '@/lib/ux-v1/p4/engine';

const read = (rel: string): string => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');

const settings = { timer: true, timer_seconds: 15, show_answers: true, shuffle_questions: false, shuffle_answers: false } as never;
function answered(): RunState {
  let s = runReducer({ phase: 'intro' }, { type: 'START', quizType: 'multiple_choice', settings, questions: [{ question: 'Who?', options: ['A', 'B'], correct: 0 }] as never });
  s = runReducer(s, { type: 'ANSWER', selectedAnswer: 0 });
  return s;
}

describe('the run reducer', () => {
  it('SHOW_RESULT with the device values, then SAVED fills in the server ones and keeps the rest', () => {
    const shown = runReducer(answered(), { type: 'SHOW_RESULT', percentile: null, passRate: null, timeTaken: 30, xpEarned: 0, leveledUp: false, newLevel: null, newLevelName: null });
    expect(shown.phase).toBe('result');
    const saved = runReducer(shown, { type: 'SAVED', percentile: 10, passRate: 52, xpEarned: 20, leveledUp: true, newLevel: 7, newLevelName: 'Stan' });
    expect(saved).toMatchObject({ phase: 'result', score: 1, totalQuestions: 1, timeTaken: 30, percentile: 10, passRate: 52, xpEarned: 20, leveledUp: true, newLevel: 7, newLevelName: 'Stan' });
  });
  it('SAVED outside the result phase changes nothing (a run reset while the save was on its way)', () => {
    const intro: RunState = { phase: 'intro' };
    expect(runReducer(intro, { type: 'SAVED', percentile: 10, passRate: null, xpEarned: 20, leveledUp: false, newLevel: null, newLevelName: null })).toBe(intro);
  });
});

describe('finish() and the results', () => {
  const run = read('./quiz-run.tsx');
  const results = read('./results.tsx');
  const css = read('../../../styles/ux-v1/p4.css');

  it('shows the result before POST /play, then dispatches SAVED with its answer', () => {
    const fin = run.slice(run.indexOf('const finish = useCallback(async () => {'));
    const show = fin.indexOf("dispatch({ type: 'SHOW_RESULT', percentile: null, passRate: null, timeTaken, xpEarned: 0, leveledUp: false, newLevel: null, newLevelName: null });");
    const post = fin.indexOf('const res = await fetch(`${BASE_PATH}/api/quiz/${quiz.id}/play`');
    const saved = fin.indexOf("dispatch({ type: 'SAVED', percentile, passRate, xpEarned, leveledUp, newLevel, newLevelName });");
    expect(show).toBeGreaterThan(-1);
    expect(post).toBeGreaterThan(show);
    expect(saved).toBeGreaterThan(post);
    expect(fin.slice(0, show)).toContain("setExtras({ playId: null, relaxed: relaxedRun, saved: false, saving: true, outcome, firstPlay: false });");
    // no 3 s toast on a failure any more, and no "Saving your score..." button: the game is gone at once
    expect(run).not.toContain("toast(\"Couldn't save your score. Your result is still valid!\")");
    expect(run).not.toContain('saving={saving}');
  });

  it('a save that failed offline goes again when the device is back online', () => {
    expect(run).toContain("offlineFail.current = typeof navigator !== 'undefined' && navigator.onLine === false;");
    expect(run).toContain('if (!retryable || !offlineFail.current) return undefined;');
    expect(run).toContain("window.addEventListener('online', back);");
  });

  it('skeletons for the percentage (120 px), the XP (56 px) and the rank (150 px); the rank is read after the save', () => {
    expect(results).toContain('<span className="p4-sk" style={{ width: 120 }} />');
    expect(results).toContain('<span className="p4-saving" role="status"><span className="p4-spin" aria-hidden="true" />Saving... <span className="p4-sk" aria-hidden="true" style={{ width: 56 }} /></span>');
    expect(results).toContain('<p className="p4-rankline" aria-hidden="true"><span className="p4-sk" style={{ width: 150 }} /></p>');
    expect(results).toContain('if (extras.outcome || signedIn === null || extras.saving) return;');
    expect(results).toContain('<b>Saved · +{extras.xp ?? result.xpEarned} XP</b>');
  });

  it('a failed save shows no percentage and no rank (the server does not hold the play) until Retry saves it', () => {
    expect(results).toContain('const saveFailed = !extras.saving && !extras.saved && !extras.refused && !claimed;');
    expect(results).toContain(': saveFailed ? <div className="p4-beat" aria-hidden="true" />');
    expect(results).toContain(') : !saveFailed && standing && line ? (');
  });

  it('a guest whose save failed reads it on the screen, with Retry', () => {
    expect(results).toContain('{guestCard && !extras.saving && !extras.saved && onRetrySave ? (');
    expect(results).toContain('<SaveFailed onRetrySave={onRetrySave} retrying={retrying} />');
  });

  it('the prototype values: 14 px spinner, 12 px skeletons, still under reduced motion', () => {
    expect(css).toContain('.p4-spin { width: 14px; height: 14px; border-radius: 50%; border: 2px solid #D9D3CC; border-top-color: #6B655E; animation: p4-spin .8s linear infinite; flex: none; }');
    expect(css).toContain('.p4-sk { display: inline-block; max-width: 100%; height: 12px; border-radius: 6px;');
    expect(css).toContain('.p4-spin, .p4-sk { animation: none; }');
  });
});
