// UX-1 Q1 (prototype A): a guest keeps the score through a "Keep your 3/7" card with a 48 px "Save my score" button,
// under the score card; the 104 x 24 px "Sign in to save" link is gone. Signed in, the XP line stays.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const read = (rel: string): string => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');

describe('the guest save card', () => {
  const results = read('./results.tsx');
  const run = read('./quiz-run.tsx');
  const css = read('../../../styles/ux-v1/p4.css');

  it('says "Keep your {score}/{max}", one line on how, and "Save my score" as a full-width large primary', () => {
    expect(results).toContain('<h2 className="p4-save-h">Keep your {score}/{max}</h2>');
    expect(results).toContain('<p>Free, no password. Google, Discord or an email link.</p>');
    expect(results).toContain('<UxButton variant="primary" size="lg" block onClick={onSave} disabled={out}>Save my score</UxButton>');
    expect(results).not.toContain('>Sign in to save</button>');
    expect(results).not.toContain('and start a streak.</span>');
  });

  it('opens the same sign-in sheet with the p4-save action, for guests only, and the XP line stays for the signed in', () => {
    expect(results).toContain('const guestCard = signedIn === false && !claimed && !extras.refused;');
    expect(results).toContain("action: { id: 'p4-save', payload: { quizId: quiz.id } }");
    expect(results).toContain('{guestCard ? null : (\n      <div className="p4-xpline" data-testid="p4-xpline">');
    // the claim flow on the way back is unchanged, its toast says where the score went
    expect(run).toContain('fetch(`${BASE_PATH}/api/claim-runs`');
    expect(run).toContain("toast('Saved to your account');");
  });

  it('is drawn with the mockup values and folds in 200 ms once saved', () => {
    expect(css).toContain('.p4-save { display: grid; grid-template-rows: 1fr; max-width: 440px; margin: 22px auto 0; padding: 16px; background: var(--ux-card-fill); border: 1px solid var(--ux-line); border-radius: 16px; text-align: left; }');
    expect(css).toContain('.p4-save-h { font-size: 17px; line-height: 1.35; font-weight: 700; letter-spacing: 0; }');
    expect(css).toContain('.p4-save p { font-size: 14px; line-height: 1.45; color: var(--ux-muted); margin: 2px 0 12px; }');
    expect(css).toContain('.p4-save .ux-btn-primary { padding: 0 22px; background: #C43565; border-color: #C43565; }');
    expect(css).toContain('.p4-save.is-out { animation: p4-save-out .2s var(--ux-ease) forwards; pointer-events: none; }');
    expect(results).toContain('const t = window.setTimeout(() => setSaveOut(false), 200);');
  });
});
