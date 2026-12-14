// UX-1 Q5 (prototype A): the system back during a run opens the same "Leave this quiz?" sheet as the X, timer paused;
// Keep playing goes on, Leave keeps the run in Continue playing (guests too) and goes on back.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const read = (rel: string): string => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');

describe('back during a game', () => {
  const run = read('./quiz-run.tsx');
  const game = read('./game.tsx');
  const sheet = read('../../ux-v1/confirm-sheet.tsx');
  const home = read('../../home/ux-v1/continue-playing.tsx');
  const css = read('../../../styles/ux-v1/p4.css');

  it('a run adds one history entry on the same URL; its popstate is the back', () => {
    expect(run).toContain("window.history.pushState({ kqRun: 1 }, '', window.location.href);");
    expect(run).toContain("window.addEventListener('popstate', onPop);");
    // the back opens the sheet (after an answer) and pauses; with no answer the run just ends, as with the X
    expect(run).toContain('if (s.answers.length === 0) { dispatch({ type: \'RESET\' }); return; }');
    expect(run).toContain('viaBack.current = true;');
    expect(run).toContain('setConfirmOpen(true);');
  });

  it('the timer stands still while the sheet is open, and the paused time is not counted', () => {
    // UX-1 T3 adds the wait for the question's pictures to the same guard
    expect(run).toContain('if (!timerOn || confirmOpen || !questionReady) return;');
    expect(run).toContain('questionStart.current += Date.now() - pausedAt.current;');
    expect(game).toContain("else if (paused) { ringCls += ' is-paused'; ringLabel = 'Paused'; }");
    expect(game).toContain('{paused && !answered ? <p className="p4-ringcap" aria-hidden="true">Paused</p>');
    expect(css).toContain('.p4-tring.is-paused .p4-fg { stroke: var(--ux-muted); transition: none; }');
  });

  it('Keep playing puts the entry back; Leave keeps the run and goes on back; the end of a run takes the entry off', () => {
    expect(run).toContain('onCancel={keepPlaying}');
    expect(run).toContain('if (viaBack.current) { viaBack.current = false; window.history.back(); } else dropRunEntry();');
    expect(run).toContain("if (stashRun()) toast('Saved to Continue playing');");
    expect(run).toMatch(/dispatch\(\{ type: 'SHOW_RESULT'[^\n]*\n\s*dropRunEntry\(\);/);
    // a hidden tab or a closed page keeps the run without asking
    expect(run).toContain("window.addEventListener('pagehide', onHide);");
    expect(run).toContain("if (document.visibilityState === 'hidden') onHide();");
    // and when the game goes away inside the app (a second back with the sheet open, a link)
    expect(run).toMatch(/document\.removeEventListener\('visibilitychange', onVis\);\n[^\n]*\n\s*onHide\(\);/);
  });

  it('the sheet: Keep playing first, full width (stacked)', () => {
    expect(run).toContain('stacked\n          className="p4-leave"');
    expect(sheet).toMatch(/\{stacked \? \(\s*<div className="ux-sh-foot">\s*<button type="button" ref=\{keep\} className="ux-btn ux-btn-primary"/);
    expect(css).toContain('.ux-sheet.p4-leave .ux-sh-foot { flex-direction: column; gap: 8px; margin-top: 16px; }');
  });

  it('Continue playing shows for guests too: "Question 7 of 7 · 3 correct" and Resume', () => {
    expect(home).not.toContain('useUxMe');
    expect(home).toContain('if (runs.length === 0) return null;');
    expect(home).toContain('Question {Math.min(r.answered + 1, r.total)} of {r.total} · {r.score} correct');
    expect(home).toContain('<span className="ux-btn ux-btn-primary p1-cgo" aria-hidden="true">Resume</span>');
  });
});
