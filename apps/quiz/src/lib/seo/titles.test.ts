import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { ARTICLES } from '@/lib/articles/registry';
import { LIFTED_HUB_SLUGS, liftedHubHead } from './hub-heads';
import { TITLE_MAX } from './quiz-meta';
import { fitTitle } from './title-fit';

// SEO (owner, 2026-10-14): rulebook 2.2. Bing reported titles over 60 characters with the
// " | KpopQuiz" suffix the root layout adds; the page's own part stays within TITLE_MAX (49).

const SUFFIX = ' | KpopQuiz';

describe('fitTitle', () => {
  it('keeps the richest wording that fits', () => {
    expect(fitTitle('BTS Trivia: 120 Facts Only Real Fans Know', 'BTS Trivia: 120 Facts')).toBe('BTS Trivia: 120 Facts Only Real Fans Know');
  });
  it('falls back to a shorter wording, never a cut word', () => {
    expect(fitTitle(
      'General K-pop Trivia: 622 Facts Only Real Fans Know',
      'General K-pop Trivia: 622 Facts for Real Fans',
      'General K-pop Trivia: 622 Facts',
    )).toBe('General K-pop Trivia: 622 Facts for Real Fans');
    expect(fitTitle(
      'Which LE SSERAFIM member are you? Personality quiz',
      'Which LE SSERAFIM member are you? Take the quiz',
      'Which LE SSERAFIM member are you?',
    )).toBe('Which LE SSERAFIM member are you? Take the quiz');
  });
  it('returns the plainest wording when none fits', () => {
    const long = 'x'.repeat(TITLE_MAX + 5);
    expect(fitTitle(`${long} a`, long)).toBe(long);
  });
  it('the limit is 60 with the suffix', () => {
    expect(TITLE_MAX + SUFFIX.length).toBe(60);
  });
});

describe('typed titles fit', () => {
  it('every indexable article title', () => {
    for (const a of ARTICLES.filter((x) => !x.noindex)) {
      expect(a.title.length, `${a.slug}: ${a.title}`).toBeLessThanOrEqual(TITLE_MAX);
    }
  });

  it('every group hub override title', () => {
    // SEO-2B (owner's decision of 2026-11-27, A4-07 and A4 section 3): the overrides left group-quiz-page.tsx for lib/seo/hub-heads.ts, where each is built
    // from the row (the name, the fandom, the published count, the levels). No literal override is left in the page: each built title fits at the widest
    // inputs it can get (a three-digit count, the longest fandom realFandom keeps, two levels).
    const src = readFileSync(fileURLToPath(new URL('../../app/(site)/[slug]/group-quiz-page.tsx', import.meta.url)), 'utf8');
    expect(src).not.toContain('const GROUP_SEO_OVERRIDES');
    const names: Record<string, string> = { illit: 'ILLIT', cortis: 'CORTIS', 'stray-kids': 'Stray Kids', seventeen: 'SEVENTEEN', aespa: 'aespa', twice: 'TWICE', bts: 'BTS' };
    expect(LIFTED_HUB_SLUGS.length).toBeGreaterThanOrEqual(1);
    for (const slug of LIFTED_HUB_SLUGS) {
      for (const fandomName of ['X'.repeat(24), 'GLLIT', null]) for (const quizCount of [2, 99, 999, 9999]) for (const levels of [1, 2]) {
        const t = liftedHubHead(slug, { name: names[slug]!, fandomName, quizCount, levels })!.title;
        expect(t.length, t).toBeLessThanOrEqual(TITLE_MAX);
      }
    }
  });
});
