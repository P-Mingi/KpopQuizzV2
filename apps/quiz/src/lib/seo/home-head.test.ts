// SEO-2B, A4-13 (owner's decision of 2026-11-27): the home keeps its title and gets a description that fits a phone. The expected strings are the audit's.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { homeCopy } from './home-head';

describe('the home head', () => {
  it('the title is unchanged, the description is audit A4-13 with the live count', () => {
    expect(homeCopy('620+')).toEqual({
      title: 'K-pop Quiz - 620+ Free Fan-Made Quizzes for Every Group',
      social: 'K-pop Quiz - 620+ Free Fan-Made Quizzes | KpopQuiz',
      // Audit A4-13 with one change: "for fans of" in place of "made by fans:", the published count holds Team quizzes (check S2B-ADV-06).
      description: 'Play 620+ free K-pop quizzes for fans of ILLIT, CORTIS, Stray Kids, BTS, BABYMONSTER and every group, plus a daily K-pop blind test. No sign-up.',
    });
  });
  it('fits 120 to 155 characters with and without a count (phones cut longer), shares "K-pop quiz" with the title, no dash, no typed number', () => {
    for (const n of ['620+', '9,000+', null]) {
      const c = homeCopy(n);
      expect(c.description.length, c.description).toBeGreaterThanOrEqual(120);
      expect(c.description.length, c.description).toBeLessThanOrEqual(155);
      expect(c.description).toContain('K-pop quiz');
      expect(c.title.startsWith('K-pop Quiz')).toBe(true);
      expect(`${c.title} ${c.description}`).not.toMatch(/[\u2013\u2014\u2026]/);
    }
    expect(homeCopy(null).description).not.toMatch(/\d/);
    expect(homeCopy('620+').description).not.toMatch(/made by|fan-made/i);
  });
  it('the home page reads it, with the count of the stats helper', () => {
    const page = readFileSync(fileURLToPath(new URL('../../app/(site)/page.tsx', import.meta.url)), 'utf8');
    expect(page).toContain("import { homeCopy } from '@/lib/seo/home-head';");
    expect(page).toContain('homeCopy(stats ? atLeast(stats.quizzes) : null)');
    expect(page).not.toContain('function homeCopy');
  });
});
