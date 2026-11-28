// SEO-2B (owner's decision of 2026-11-27, the SEO-2 prompt; merged from 3 December 2026): the heads audit A4 section 3 wrote for the lifted hubs. The expected
// strings are written out from the audit (A4-02, A4-03, A4-05, A4-06, A4-07, A4-09), at the audit's counts of 27 Nov, not computed by the code under test,
// with one change: "for fans" in place of the audit's "made by fans", since the published count holds Team quizzes (check S2B-ADV-06); where that
// leaves a description under the house range of 140, the builder takes its next closer ("Free to play, no sign-up needed.").
import { describe, expect, it } from 'vitest';

import { LIFTED_HUB_SLUGS, RULE_DESCRIPTION_MAX, RULE_DESCRIPTION_MIN, liftedHubHead } from './hub-heads';
import { TITLE_MAX } from './quiz-meta';
import { LIFTED_2026_11_27, isTopClicksFrozen } from './top-clicks-freeze';

const head = (slug: string, name: string, fandomName: string | null, quizCount: number, levels = 3) => liftedHubHead(slug, { name, fandomName, quizCount, levels });

describe('the texts of audit A4, section 3', () => {
  const cases: Array<[string, string, string | null, number, string, string]> = [
    ['illit', 'ILLIT', 'GLLIT', 21, 'ILLIT Quiz: 21 Free Tests for GLLIT, Easy to Hard',
      'Play 21 free ILLIT quizzes for fans, from easy to hard: members, songs, albums and eras, then prove you are a real GLLIT. Free to play, no sign-up needed.'],
    ['cortis', 'CORTIS', 'COER', 15, 'CORTIS Quiz: 15 Free K-pop Tests for COER',
      'Play 15 free CORTIS quizzes for K-pop fans, from easy to hard: members, songs and their debut era, then prove you are a real COER. Free, no sign-up.'],
    ['stray-kids', 'Stray Kids', 'STAY', 42, 'Stray Kids Quiz: 42 Free SKZ Tests for STAY',
      'Play 42 free Stray Kids quizzes for fans, from easy to hard: SKZ members, songs, albums and eras, then prove you are a real STAY. No sign-up.'],
    ['seventeen', 'SEVENTEEN', 'CARAT', 14, 'SEVENTEEN Quiz: 14 Free Tests for CARAT',
      'Play 14 free SEVENTEEN quizzes for fans, from easy to hard: members, units, songs, albums and eras, then prove you are a real CARAT. No sign-up.'],
    ['aespa', 'aespa', 'MY', 20, 'aespa Quiz: 20 Free Tests for MY, Easy to Hard',
      'Play 20 free aespa quizzes for fans, from easy to hard: members, songs, albums and eras, then prove you are a real MY. Free to play, no sign-up needed.'],
    ['twice', 'TWICE', 'ONCE', 20, 'TWICE Quiz: 20 Free Tests for ONCE, Easy to Hard',
      'Play 20 free TWICE quizzes for fans, from easy to hard: members, songs, albums and eras, then prove you are a real ONCE. Free to play, no sign-up needed.'],
    ['bts', 'BTS', 'ARMY', 40, 'BTS Quiz for ARMY: Free Tests, Easy to Hard',
      'Take a BTS quiz at your level, from easy member questions to hard era deep cuts, ranked by how ARMY really score. Free, no sign-up, with sources.'],
  ];
  for (const [slug, name, fandom, n, title, description] of cases) {
    it(`/${slug}-quiz`, () => {
      expect(head(slug, name, fandom, n)).toMatchObject({ title, description });
    });
  }
  it('BTS keeps its Open Graph line and no count anywhere in its head (the hub-plus rule)', () => {
    const h = head('bts', 'BTS', 'ARMY', 457)!;
    expect(h.ogDescription).toBe('Pick a BTS quiz by level, ranked by real fan scores. Can you pass them all?');
    for (const v of [h.title, h.description, h.ogDescription!]) expect(v).not.toMatch(/\d/);
  });
});

describe('the rules hold for every lifted hub, at every count, fandom and level', () => {
  const names: Record<string, string> = { illit: 'ILLIT', cortis: 'CORTIS', 'stray-kids': 'Stray Kids', seventeen: 'SEVENTEEN', aespa: 'aespa', twice: 'TWICE', bts: 'BTS' };
  it('title of 49 characters or fewer before " | KpopQuiz" (60 with it), description of 120 to 160, one primary phrase, no year, no dash, no typed count', () => {
    for (const slug of LIFTED_HUB_SLUGS) {
      const name = names[slug]!;
      for (const fandom of ['GLLIT', 'Fan', 'FANDOM', null]) for (const n of [2, 9, 14, 21, 99, 100, 457]) for (const levels of [1, 2, 3]) {
        const h = head(slug, name, fandom, n, levels)!;
        expect(h, `${slug} ${n}`).not.toBeNull();
        expect(h.title.length, h.title).toBeLessThanOrEqual(TITLE_MAX);
        expect(h.description.length, h.description).toBeGreaterThanOrEqual(RULE_DESCRIPTION_MIN);
        expect(h.description.length, h.description).toBeLessThanOrEqual(RULE_DESCRIPTION_MAX);
        expect(h.title.startsWith(`${name} Quiz`), h.title).toBe(true);
        expect(h.description.toLowerCase(), h.description).toContain(`${name.toLowerCase()} quiz`);
        for (const v of [h.title, h.description]) {
          expect(v).not.toMatch(/\b20\d\d\b|[\u2013\u2014\u2026]/);
          expect(v).not.toMatch(/\bAll \d+\b|\b\d+ members\b/i);
        }
        if (n === 457) expect(`${h.title} ${h.description}`).not.toContain(String(n));
        if (levels < 2) expect(`${h.title} ${h.description}`.toLowerCase()).not.toContain('easy to hard');
        if (fandom === 'Fan' || fandom === 'FANDOM' || fandom === null) expect(h.description).not.toMatch(/real (Fan|FANDOM)\b/);
      }
    }
  });
  it('no description says the counted quizzes were all made by fans: the published count holds Team quizzes (check S2B-ADV-06)', () => {
    for (const slug of LIFTED_HUB_SLUGS) for (const n of [2, 21, 457]) {
      expect(head(slug, names[slug]!, 'GLLIT', n)!.description, slug).not.toMatch(/made by|fan-made/i);
    }
  });
  it('the count is the shared atLeast helper: 457 quizzes read 450+', () => {
    expect(head('illit', 'ILLIT', 'GLLIT', 457)!.title).toBe('ILLIT Quiz: 450+ Free Tests for GLLIT');
    expect(head('illit', 'ILLIT', 'GLLIT', 457)!.description).toContain('Play 450+ free ILLIT quizzes');
  });
  it('a placeholder fandom (the CORTIS row today) drops the fandom words, and the title keeps the level words when they fit', () => {
    expect(head('cortis', 'CORTIS', 'FANDOM', 15)).toMatchObject({
      title: 'CORTIS Quiz: 15 Free K-pop Tests, Easy to Hard',
      description: 'Play 15 free CORTIS quizzes for K-pop fans, from easy to hard: members, songs and their debut era. Free to play, no sign-up needed.',
    });
  });
  it('a hub with fewer than two quizzes keeps the builder (no head here)', () => {
    expect(head('illit', 'ILLIT', 'GLLIT', 1)).toBeNull();
    expect(head('blackpink', 'BLACKPINK', 'BLINK', 20)).toBeNull();
  });
  it('every hub with a head here is lifted from top-clicks-freeze.ts by the owner decision of 2026-11-27', () => {
    for (const slug of LIFTED_HUB_SLUGS) {
      expect(isTopClicksFrozen(`/${slug}-quiz`), slug).toBe(false);
      expect(LIFTED_2026_11_27, slug).toContain(`/${slug}-quiz`);
    }
  });
});
