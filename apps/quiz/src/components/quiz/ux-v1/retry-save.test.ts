// UX-1 W15 (prototype D): a failed save of the score says so and offers Retry, which sends the same play again.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const read = (rel: string): string => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');

describe('the failed save line', () => {
  const results = read('./results.tsx');
  const run = read('./quiz-run.tsx');

  it('says "We could not save your score." with the alert icon and a Retry button', () => {
    expect(results).toContain('<Icon name="alert" className="p4-xp-warn" />');
    expect(results).toContain('<span>We could not save your score.</span>');
    expect(results).toContain('<button type="button" className="ux-btn ux-btn-ghost ux-btn-sm p4-retry" disabled={retrying} aria-busy={retrying || undefined} onClick={onRetrySave}>');
    expect(results).toContain('<Icon name="redo" size={14} />Retry');
    expect(results).not.toContain('Your score could not be saved this time.');
  });

  it('a save made on Retry shows its XP', () => {
    // UX-1 T2 (prototype A): the saved state reads "Saved · +N XP" after "Saving..."
    expect(results).toContain('(extras.xp ?? result.xpEarned) > 0 ? <b>Saved · +{extras.xp ?? result.xpEarned} XP</b>');
  });

  it('Retry sends the play kept from the finish, once at a time, and is offered only after a failed save', () => {
    expect(run).toContain('lastPlay.current = { payload, relaxed: relaxedRun };');
    expect(run).toContain('setRetryable(!saved && !refused);');
    expect(run).toMatch(/const retrySave = useCallback\(async \(\) => \{\s*const kept = lastPlay\.current;\s*if \(!kept \|\| savingRef\.current\) return;/);
    expect(run).toContain('body: JSON.stringify(kept.payload),');
    expect(run).toContain("const ex: RunExtras = { ...e, playId, saved: true, xp: d.xp_earned ?? 0 };");
    expect(run).toContain('onRetrySave={retryable ? () => { void retrySave(); } : undefined}');
    // a 429 on Retry is the slow-down line, like on the first save
    expect(run).toMatch(/else if \(isSlowDown\(res\.status\)\) \{\s*setRetryable\(false\);\s*setExtras\(\(e\) => \(\{ \.\.\.e, refused: true \}\)\);/);
  });

  it('the button is 32 px with a 44 px touch area; the icon is the no colour', () => {
    const css = read('../../../styles/ux-v1/p4.css');
    expect(css).toContain('.p4-xpline > .ux-ico.p4-xp-warn { width: 18px; height: 18px; color: var(--ux-no); stroke-width: 2; }');
    expect(css).toContain('.p4-xpline .p4-retry { position: relative; height: 32px; }');
    expect(css).toContain('.p4-xpline .p4-retry::before { content: ""; position: absolute; inset: -6px -2px; }');
    const a0 = read('../../../styles/ux-v1/a0.css');
    expect(a0).toContain('.ux-btn-sm { height: 32px; padding: 0 12px; font-size: 13px; }');
  });
});
