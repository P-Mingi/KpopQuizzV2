import { describe, expect, it } from 'vitest';

import factsFile from './hub-intro-facts.json';
import { buildAnswerChunks, buildAnswerFirst, isSoloAct, sourcedDebutYear } from './answer-first';
import { factSentence } from './hub-intro';

import type { IntroFacts } from './hub-intro-facts';
import type { Group } from '@/lib/db/types';

// SEO-2B review fixes on the About answer and the answer chunks of a group hub (and of the fan facts /{group}-trivia page, which reads the
// same builders): the page never says two different things about the same act (rulebook 5.6).

const FACTS = (factsFile as { groups: Record<string, IntroFacts> }).groups;
const group = (over: Partial<Group> & { slug: string; name: string } & { inception_date?: string | null; origin_country?: string | null }): Group =>
  ({ quiz_count: 3, fandom_name: 'fan', generation: null, ...over }) as unknown as Group;

describe('a solo act is an artist in the About answer too (check S2B-R1-03)', () => {
  it('the solo acts of the generations file are the solo artists of hub-intro-facts.json', () => {
    const fromFacts = Object.entries(FACTS).filter(([, f]) => f.kind === 'solo artist').map(([s]) => s).sort();
    expect(fromFacts.length).toBeGreaterThan(10);
    for (const slug of fromFacts) expect(isSoloAct(slug), slug).toBe(true);
    for (const slug of ['illit', 'bts', 'stray-kids', 'mamamoo']) expect(isSoloAct(slug), slug).toBe(false);
  });

  it('IU: "a K-pop artist", as the hub lead says, never "a K-pop group" or "the group"', () => {
    const iu = group({ slug: 'iu', name: 'IU', origin_country: 'South Korea' });
    const lead = buildAnswerFirst(iu, { memberCount: null, songCount: 0 });
    expect(lead.startsWith('IU is a K-pop artist.')).toBe(true);
    expect(lead).toContain('IU is from South Korea.');
    expect(lead).not.toMatch(/K-pop group|The group/);
    expect(factSentence('IU', FACTS.iu!)).toMatch(/^IU is a K-pop artist\b/);
    // A members figure, if a roster ever existed for a solo act, is not turned into a group sentence or a members question.
    const withRoster = buildAnswerFirst(iu, { memberCount: 1, songCount: 0 });
    expect(withRoster).not.toMatch(/members|K-pop group/);
    expect(buildAnswerChunks(iu, { memberCount: 1, songCount: 0 }).map((c) => c.question)).not.toContain('How many members does IU have?');
  });

  it('every solo act of the file gets the artist sentence; a group keeps the group sentence', () => {
    for (const slug of Object.keys(FACTS).filter(isSoloAct)) {
      expect(buildAnswerFirst(group({ slug, name: 'NAME' }), { memberCount: null, songCount: 0 }), slug).toMatch(/^NAME is a K-pop artist\./);
    }
    const twice = buildAnswerFirst(group({ slug: 'twice', name: 'TWICE', origin_country: 'South Korea' }), { memberCount: 9, songCount: 0 });
    expect(twice.startsWith('TWICE is a K-pop group with 9 members.')).toBe(true);
    expect(twice).toContain('The group is from South Korea.');
  });
});

describe('the debut year is stated only where Wikidata and the generations file agree (check S2B-ADV-01, audit A4-06)', () => {
  // The stored values the weekly refresh writes from Wikidata P571 (fixture dates of the right years; the four acts of the review).
  const P571: Record<string, string> = { 'stray-kids': '2017-03-25', artms: '2023-04-01', dreamcatcher: '2016-11-29', 'purple-kiss': '2020-01-01' };

  it('Stray Kids, ARTMS, Dreamcatcher and PURPLE KISS: no debut year, in the About answer or as a question', () => {
    for (const [slug, inception_date] of Object.entries(P571)) {
      const g = group({ slug, name: 'NAME', inception_date });
      expect(sourcedDebutYear(g), slug).toBeNull();
      expect(buildAnswerFirst(g, { memberCount: 8, songCount: 0 }), slug).not.toMatch(/debuted/);
      expect(buildAnswerChunks(g, { memberCount: 8, songCount: 0 }).map((c) => c.question), slug).not.toContain('When did NAME debut?');
    }
  });

  it('an act whose two sources agree keeps its year; an act the generations file does not cover keeps today\'s year; no date, no year', () => {
    const illit = group({ slug: 'illit', name: 'ILLIT', inception_date: '2024-03-25' });
    expect(sourcedDebutYear(illit)).toBe(2024);
    expect(buildAnswerFirst(illit, { memberCount: null, songCount: 0 })).toContain('They debuted in 2024.');
    expect(buildAnswerChunks(illit, { memberCount: null, songCount: 0 }).find((c) => c.question === 'When did ILLIT debut?')?.answer).toBe('ILLIT debuted in 2024.');
    expect(sourcedDebutYear(group({ slug: 'not-in-the-file', name: 'NEW', inception_date: '2021-05-01' }))).toBe(2021);
    expect(sourcedDebutYear(group({ slug: 'illit', name: 'ILLIT', inception_date: null }))).toBeNull();
  });
});
