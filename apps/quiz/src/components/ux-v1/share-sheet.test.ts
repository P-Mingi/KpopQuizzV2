// UX-1 Q16 (prototype D): the share sheet with the challenge link as its link. Copy link is the pink tile, a 13 px line
// replaces the Challenge link block, the thumbnail can be the run's own end card.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('./story-image', () => ({ storyCardFile: async () => null, downloadFile: () => {} }));

import { ShareSheet } from './share-sheet';

const base = { open: true, onClose: () => {}, inline: true, url: 'https://kpopquiz.org/q/x?c=ab12', preview: { image: 'blob:card', card: true, line1: '3/7 on How well do you know IVE?', line2: 'You beat 7% of players · #42 of 42' } };
const css = readFileSync(fileURLToPath(new URL('../../styles/ux-v1/a0.css', import.meta.url)), 'utf8');
const rule = (sel: string): string => {
  const at = css.indexOf(`${sel} {`);
  expect(at, sel).toBeGreaterThan(-1);
  return css.slice(at, css.indexOf('}', at));
};

describe('ShareSheet, challenge link as the link', () => {
  it('Copy link is the pink tile, the note replaces the Challenge link block, the end card is the thumbnail', () => {
    const html = renderToStaticMarkup(h(ShareSheet, { ...base, copy: { text: 'I got 3/7 on How well do you know IVE? Beat me: https://kpopquiz.org/q/x?c=ab12', toast: 'Challenge link copied. Valid 48 h', primary: true }, note: 'Your friends play your exact questions and see your score.' }));
    expect(html).toContain('class="ux-sheet ux-share"');
    expect(html).toContain('<button type="button" class="ux-shbtn is-on">');
    expect(html).toContain('<p class="ux-sh-note">Your friends play your exact questions and see your score.</p>');
    expect(html).not.toContain('Challenge link');
    expect(html).toContain('class="ux-minicard-pv is-card"');
  });

  it('without copy and note: the sheet of before (plain Copy link, the block when a challenge is given)', () => {
    const html = renderToStaticMarkup(h(ShareSheet, { ...base, preview: { line1: 'A quiz' }, challenge: { url: 'https://kpopquiz.org/q/x?c=ab12' } }));
    expect(html).toContain('<button type="button" class="ux-shbtn">');
    expect(html).not.toContain('ux-sh-note');
    expect(html).toContain('Challenge link');
    expect(html).toContain('class="ux-minicard-pv"');
  });

  it('draws the prototype: 72 x 96 card with its shadow, 48 px rounds, 13.5 px labels, the pink ring, 13 px note, 19/700 title', () => {
    expect(rule('.ux-minicard')).toContain('gap: 14px');
    expect(rule('.ux-minicard-pv.is-card')).toContain('box-shadow: 0 2px 8px rgba(31, 27, 23, .18)');
    expect(rule('.ux-shgrid')).toContain('gap: 4px; margin-top: 18px');
    const btn = rule('.ux-shbtn');
    for (const v of ['gap: 6px', 'font-size: 13.5px', 'line-height: 1.25']) expect(btn).toContain(v);
    expect(rule('.ux-shbtn i')).toContain('width: 48px; height: 48px');
    expect(rule('.ux-shbtn.is-on i')).toContain('background: var(--ux-pink-soft); color: var(--ux-pink-ink); box-shadow: 0 0 0 2px var(--ux-pink-line)');
    expect(rule('.ux-sh-note')).toContain('font-size: 13px; line-height: 1.45; color: var(--ux-muted); margin-top: 16px');
    expect(rule('.ux-share .ux-sh-h h2')).toContain('font-size: 19px; font-weight: 700');
    expect(rule('.ux-toast.has-ic')).toContain('gap: 10px; padding: 12px 16px');
  });

  it('the end screen hands the challenge link, the sentence and the end-card thumbnail to the sheet', () => {
    const src = readFileSync(fileURLToPath(new URL('../quiz/ux-v1/quiz-run.tsx', import.meta.url)), 'utf8');
    expect(src).toContain('copy: resultShareCopy({ score: result.score, max, title: quiz.title, challengeUrl, quizUrl: shareUrl })');
    expect(src).toContain('note: challengeUrl ? CHALLENGE_NOTE : undefined');
    expect(src).toContain('url: challengeUrl ?? undefined');
    expect(src).toContain('ui.storyFile(resultStory)');
    expect(src).toContain('image: thumb, card: true');
  });
});
