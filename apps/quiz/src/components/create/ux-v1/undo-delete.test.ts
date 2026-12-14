// UX-1 HE13 (prototype D): a deleted question comes back for 6 s with "Undo" in the toast, in its place.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { UxFeedbackProvider } from '@/components/ux-v1/toast';

import { UNDO_MS, restoreAt } from './questions';

import type { QuestionData } from '@/lib/quiz-question';

const read = (p: string): string => readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8');
const Q = (question: string): QuestionData => ({ question, options: ['a', 'b', 'c', 'd'], correct: 0, fun_fact: '', image_url: null });

describe('Undo after deleting a question', () => {
  it('puts the question back at its index with its text, answers and image', () => {
    const list = [Q('one'), Q('two'), Q('four')];
    const three = { ...Q('three'), image_url: 'data:image/png;base64,AAAA', fun_fact: 'a fact' };
    const r = restoreAt(list, 2, three);
    expect(r.at).toBe(2);
    expect(r.questions.map((q) => q.question)).toEqual(['one', 'two', 'three', 'four']);
    expect(r.questions[2]).toBe(three);
    expect(list).toHaveLength(3);
  });

  it('at the end when the list got shorter meanwhile', () => {
    expect(restoreAt([Q('one')], 3, Q('x'))).toEqual({ questions: [Q('one'), Q('x')], at: 1 });
  });

  it('6 s, "Question N deleted", one "Undo" action; the restore goes through setQuestions (the draft saves it)', () => {
    expect(UNDO_MS).toBe(6000);
    const src = read('./questions.tsx');
    expect(src).toContain("toast(`Question ${i + 1} deleted`, { action: { label: 'Undo', onClick: () => restore(i, q0) }, duration: UNDO_MS });");
    expect(src).toContain('cur.f.setQuestions(r.questions);');
  });

  it('a toast with no action renders as before', () => {
    const html = renderToStaticMarkup(createElement(UxFeedbackProvider, null, 'x'));
    expect(html).toContain('<div class="ux-toast" role="status" aria-live="polite" data-testid="ux-toast"></div>');
    expect(html).not.toContain('ux-toast-act');
  });

  it('the toast as drawn: 48 px, #1F1B17, white 15 px, "Undo" bold #FF9DBC in 44 px, a 3 px bar that drains', () => {
    const a0 = read('../../../styles/ux-v1/a0.css');
    expect(a0).toContain('.ux-toast.has-act { display: flex; align-items: center; gap: 8px; min-height: 48px; padding: 0 4px 0 16px; width: max-content; overflow: hidden; background: #1F1B17; color: #fff; font-size: 15px; font-weight: 400; }');
    expect(a0).toContain('.ux-toast.has-act.is-shown { pointer-events: auto; }');
    expect(a0).toContain('.ux-toast-act { display: grid; place-items: center; min-width: 64px; height: 44px; border-radius: 8px; color: #FF9DBC; font-weight: 700; }');
    expect(a0).toContain('.ux-toast-bar { position: absolute; left: 0; bottom: 0; width: 100%; height: 3px; background: #FF9DBC; transform-origin: 0 0; animation: ux-drain linear forwards; }');
    const toast = read('../../ux-v1/toast.tsx');
    expect(toast).toContain('style={{ animationDuration: `${duration}ms` }}');
  });

  it('the slot folds in 200 ms to an 18 px dashed sliver; the restored row is ringed in green', () => {
    const p5 = read('../../../styles/ux-v1/p5.css');
    expect(p5).toContain('.p5-qgone { height: 18px;');
    expect(p5).toContain('opacity: .35; animation: p5-fold .2s ease-out; }');
    expect(p5).toContain('.p5-qitem.is-back { box-shadow: 0 0 0 2px var(--ux-ok); }');
    expect(p5).toContain('body:has(.p5-bar) .ux-toast { position-anchor: --p5-bar; bottom: calc(anchor(top) + 12px); }');
  });
});
