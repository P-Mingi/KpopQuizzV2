// BUNNYVERSE-CONTENT-1: the "how it works" block of the OtakuQuiz home. The text is in the server HTML, its numbers are the constants of
// lib/quiz/scoring.ts, no dash, no ellipsis, no emoji, no superlative, and the block carries no FAQPage markup.
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';

import { maxPointsPerQuestion } from '@/lib/quiz/scoring';

import { AnimeHowItWorks, animeHowItems } from './home-how';

const html = renderToStaticMarkup(createElement(AnimeHowItWorks));
const plain = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

describe('the home block of OtakuQuiz', () => {
  it('has the three questions as H2, each answered in the server HTML', () => {
    expect(html.match(/<h2\b/g)).toHaveLength(3);
    expect(html).not.toMatch(/<h1\b/);
    for (const x of animeHowItems()) {
      expect(html).toContain(x.q);
      expect(plain).toContain(x.a);
    }
  });

  it('prints the points of the scoring code and nothing typed', () => {
    const a = animeHowItems()[0]!.a;
    expect(a).toContain(`worth ${maxPointsPerQuestion('multiple_choice')} point,`);
    expect(a).toContain(`up to ${maxPointsPerQuestion('guess_from_clues')} points`);
    expect(maxPointsPerQuestion('guess_from_clues')).toBe(3);
  });

  it('has no dash, ellipsis, emoji, superlative or FAQ markup', () => {
    expect(plain).not.toMatch(/[\u2013\u2014\u2026]|\.\.\./);
    expect(plain).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(plain).not.toMatch(/\b(best|greatest|ultimate|number one)\b/i);
    expect(html).not.toMatch(/FAQPage|application\/ld\+json/);
  });

  it('links to the FAQ, the series list and the editorial policy', () => {
    for (const href of ['/faq', '/series', '/editorial-policy']) expect(html).toContain(`href="${href}"`);
  });
});
