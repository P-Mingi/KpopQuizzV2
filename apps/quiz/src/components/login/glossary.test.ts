// UX-1 Glossary (prototype D, W1 HE10): "Account" where one signs in or saves, "Passport" only for the public page.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const read = (rel: string): string => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');

describe('account words', () => {
  it('/login: the lead says the free account is created, then one line says it is the same on KpopQuiz and KpopCards', () => {
    const s = read('./login-body.tsx');
    expect(s).toContain("'Sign in to save your progress. New here? Your free account is created for you.'");
    expect(s).toContain('{words ? null : <p className="auth-same"><Icon name="user" /><span>The same free account on KpopQuiz and KpopCards.</span></p>}');
    expect(s).not.toContain('An account is created automatically.');
  });

  it('the line is drawn as in the prototype: 14 px ink on the surface, radius 10, 12 px under the lead, 16 px over the buttons', () => {
    const css = read('../../styles/globals.css');
    expect(css).toContain('.auth-same { display: flex; gap: 8px; align-items: flex-start; font-size: 14px; line-height: 1.4; color: var(--ux-ink, #1F1B17); background: var(--ux-surface, #F1EFEA); border-radius: 10px; padding: 10px 12px; margin: -12px 0 16px; }');
    expect(css).toContain('.auth-same .ux-ico { width: 16px; height: 16px; margin-top: 1px; flex: none; stroke-width: 2; color: var(--ux-pink-ink, #C43565); }');
  });

  it('the end screen saves to the account, not the passport', () => {
    const s = read('../quiz/ux-v1/results.tsx');
    expect(s).toContain('<b>Saved to your account</b>');
    expect(s).not.toContain('Saved to your passport');
  });
});
