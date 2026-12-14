import { describe, expect, it } from 'vitest';

import { evaluateIndexability, postSchemaType, rowIndexable, seoTitle, titleIsCluster } from './indexability';

import type { IndexFacts } from './indexability';

const NOW = Date.parse('2026-11-24T12:00:00Z');
const words = (n: number): string => Array.from({ length: n }, (_, i) => `w${i}`).join(' ');
const GOOD: IndexFacts = {
  status: 'visible', featured: true, lockedForModeration: false, authorKind: 'fan', authorBand: '18p', authorIsTeam: false, searchOptIn: true,
  wordCount: 312, summary: words(50), createdAtMs: NOW - 8 * 86400_000, nowMs: NOW, openReports: 0, animeSpoilerLine: false, lyricsFlag: false, indexingOn: true,
};
const T = 'Why ODDINARY is the turning point of the discography';

describe('indexability: the seven conditions', () => {
  it('a post that meets all seven is eligible', () => {
    expect(evaluateIndexability(GOOD, T)).toEqual({ eligible: true, failed: [], qualifyTitle: false });
  });
  const alone: Array<[string, Partial<IndexFacts>, string]> = [
    ['1 not featured', { featured: false }, 'featured'],
    ['1 hidden', { status: 'hidden' }, 'featured'],
    ['1 held', { status: 'held' }, 'featured'],
    ['1 locked for moderation', { lockedForModeration: true }, 'featured'],
    ['2 author under 18', { authorBand: '15_17' }, 'adult_opt_in'],
    ['2 band unknown', { authorBand: null }, 'adult_opt_in'],
    ['2 no opt-in', { searchOptIn: false }, 'adult_opt_in'],
    ['2 a system post', { authorKind: 'system' }, 'adult_opt_in'],
    ['2 a Team account', { authorIsTeam: true }, 'adult_opt_in'],
    ['3 under 300 words', { wordCount: 299 }, 'long_enough'],
    ['3 no summary', { summary: null }, 'long_enough'],
    ['3 summary under 40 words', { summary: words(39) }, 'long_enough'],
    ['3 summary over 60 words', { summary: words(61) }, 'long_enough'],
    ['4 under 7 days old', { createdAtMs: NOW - 6 * 86400_000 }, 'settled'],
    ['4 an open report', { openReports: 1 }, 'settled'],
    ['6 an anime spoiler line', { animeSpoilerLine: true }, 'spoiler_lyrics'],
    ['6 a lyrics flag', { lyricsFlag: true }, 'spoiler_lyrics'],
    ['7 flag off', { indexingOn: false }, 'flag_on'],
  ];
  for (const [name, over, cond] of alone) {
    it(`${name} alone: not eligible, only that condition fails`, () => {
      const v = evaluateIndexability({ ...GOOD, ...over }, T);
      expect(v.eligible).toBe(false);
      expect(v.failed).toEqual([cond]);
    });
  }
  it('boundaries: 300 words, 40 and 60 word summary, exactly 7 days are eligible', () => {
    expect(evaluateIndexability({ ...GOOD, wordCount: 300, summary: words(40), createdAtMs: NOW - 7 * 86400_000 }, T).eligible).toBe(true);
    expect(evaluateIndexability({ ...GOOD, summary: words(60) }, T).eligible).toBe(true);
  });
  it('5: a title that names a cluster stays eligible but asks for a qualified SEO title', () => {
    const v = evaluateIndexability(GOOD, 'Stray Kids quiz');
    expect(v).toEqual({ eligible: true, failed: [], qualifyTitle: true });
    expect(titleIsCluster('Kpop games')).toBe(true);
    expect(titleIsCluster('BTS Trivia')).toBe(true);
    expect(titleIsCluster('Why ODDINARY changed everything')).toBe(false);
    expect(seoTitle('Stray Kids quiz', true, 'STAY space', 'Quiz talk')).toBe('STAY space quiz talk: Stray Kids quiz');
    expect(seoTitle(T, false, 'STAY space', 'Blog')).toBe(T);
    expect(seoTitle('x '.repeat(60), false, 'S', 'Blog').length).toBeLessThanOrEqual(60);
  });
  it('the row check fails closed without the stored column and without the flag', () => {
    const row = { indexable: true, featured: true, status: 'visible' as const, locked: false, searchOptIn: true, authorKind: 'fan' as const };
    expect(rowIndexable(row, true)).toBe(true);
    expect(rowIndexable(row, false)).toBe(false);
    expect(rowIndexable({ ...row, indexable: false }, true)).toBe(false);
    expect(rowIndexable({ ...row, featured: false }, true)).toBe(false);
    expect(rowIndexable({ ...row, locked: true }, true)).toBe(false);
  });
  it('schema types by flair', () => {
    expect(postSchemaType('Blog')).toBe('BlogPosting');
    for (const f of ['Discussion', 'Question', 'Theory', 'Analysis']) expect(postSchemaType(f)).toBe('DiscussionForumPosting');
    expect(postSchemaType('Meta')).toBeNull();
    expect(postSchemaType('Daily thread')).toBeNull();
  });
});
