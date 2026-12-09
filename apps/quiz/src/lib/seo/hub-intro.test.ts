import { describe, expect, it } from 'vitest';

import gen from '@/lib/generations/group-generations.json';

import factsFile from './hub-intro-facts.json';
import { actKind, agencyAgrees, agreeFacts, labelKey } from './hub-intro-facts';
import { INTRO_MAX_WORDS, INTRO_MIN_WORDS, actSentence, buildHubIntro, coveredTopics, factSentence, introLinksWhichMember, wordCount } from './hub-intro';

import type { IntroFacts } from './hub-intro-facts';

// SEO-2B, A4-04 (audit A4 sections 2 and 6): every group hub without a curated seo_intro opens with its own paragraph, never the shared
// template where only the name changed; its facts are the ones Wikipedia and Wikidata agree on, linked next to them; no superlative, no
// play count, no typed number, no dash.

const DASHES = /[\u2013\u2014\u2026]/;
const FACTS = (factsFile as { groups: Record<string, IntroFacts> }).groups;
const GEN = (gen as { groups: Record<string, { wikidata: string; wikipedia: string }> }).groups;

const quizzes = (titles: string[], levels = ['easy', 'medium', 'hard']): Array<{ title: string; difficulty: string }> =>
  titles.map((title, i) => ({ title, difficulty: levels[i % levels.length]! }));

const ILLIT_TITLES = ['are u a real GLLIT?!!', 'ILLIT members quiz', 'Guess the ILLIT song', 'ILLIT albums and EPs', 'ILLIT debut era quiz'];

describe('the checked facts (hub-intro-facts.ts)', () => {
  it('compares company names without the words two sources drop or add', () => {
    expect(labelKey('Big Hit Entertainment')).toBe(labelKey('Big Hit Music'));
    expect(labelKey('YG Entertainment')).toBe('yg');
    expect(agencyAgrees('WakeOne and Swing Entertainment', [{ label: 'WakeOne', aliases: [] }, { label: 'Swing Entertainment', aliases: [] }])).toBe(true);
    expect(agencyAgrees('WakeOne and Swing Entertainment', [{ label: 'WakeOne', aliases: [] }])).toBe(false);
    expect(agencyAgrees('A Cube Entertainment', [{ label: 'IST Entertainment', aliases: [] }])).toBe(false);
    expect(agencyAgrees('RBW', [{ label: 'Rainbow Bridge World', aliases: ['RBW'] }])).toBe(true);
  });

  it('keeps a fact only when both sources give it', () => {
    const f = agreeFacts(
      { debutYear: 2018, agency: 'JYP Entertainment', wikipedia: 'https://en.wikipedia.org/wiki/Stray_Kids', wikidata: 'Q1' },
      { instanceOf: ['boy band'], years: [2017], labels: [{ label: 'JYP Entertainment', aliases: ['JYP'] }] },
    );
    expect(f).toEqual({ kind: 'boy band', agency: 'JYP Entertainment', debutYear: null, wikipedia: 'https://en.wikipedia.org/wiki/Stray_Kids', wikidata: 'Q1' });
    expect(actKind(['human'])).toBe('solo artist');
    expect(actKind(['musical group', 'female idol group'])).toBe('girl group');
    expect(actKind(['musical group'])).toBe('group');
  });

  it('hub-intro-facts.json was written from the generations file: the same acts, the same Wikidata items and Wikipedia articles', () => {
    expect(Object.keys(FACTS).sort()).toEqual(Object.keys(GEN).sort());
    for (const [slug, f] of Object.entries(FACTS)) {
      expect(f.wikidata, slug).toBe(GEN[slug]!.wikidata);
      expect(f.wikipedia, slug).toBe(GEN[slug]!.wikipedia);
    }
  });
});

describe('the opening sentence of each act', () => {
  it('the five drafts of audit A4 are the curated sentences, with Wikipedia and Wikidata linked', () => {
    const want: Record<string, string> = {
      illit: 'ILLIT is a Belift Lab girl group, formed through the survival show R U Next?, that debuted on March 25, 2024 with the EP Super Real Me and the single Magnetic.',
      cortis: 'CORTIS is a BigHit Music boy band, the label\'s third group after BTS and TOMORROW X TOGETHER, that debuted on August 18, 2025 with the single What You Want.',
      'stray-kids': 'Stray Kids, often shortened to SKZ, is a boy band formed by JYP Entertainment in 2017 through a reality show of the same name, with its own production team, 3Racha.',
      babymonster: 'BABYMONSTER is a girl group formed by YG Entertainment, and its full lineup released the EP Babymons7er on April 1, 2024.',
      seventeen: 'SEVENTEEN is a Pledis Entertainment boy band that debuted on May 26, 2015 with the EP 17 Carat and also performs as three units: hip-hop, vocal and performance.',
    };
    const names: Record<string, string> = { illit: 'ILLIT', cortis: 'CORTIS', 'stray-kids': 'Stray Kids', babymonster: 'BABYMONSTER', seventeen: 'SEVENTEEN' };
    for (const [slug, sentence] of Object.entries(want)) {
      const a = actSentence(slug, names[slug]!);
      expect(a?.sentence, slug).toBe(sentence);
      expect(a?.sources.map((s) => s.label), slug).toEqual(['Wikipedia', 'Wikidata']);
      expect(a?.sources[1]!.url, slug).toBe(`https://www.wikidata.org/wiki/${GEN[slug]!.wikidata}`);
    }
  });

  it('no curated sentence types a member count, and a debut date only where Wikipedia and the Wikidata inception agree (check S2B-G1)', () => {
    const MEMBER_COUNT = /\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|\d+)[- ]members?\b/i;
    for (const slug of ['illit', 'cortis', 'stray-kids', 'babymonster', 'seventeen']) {
      expect(actSentence(slug, 'NAME')!.sentence, slug).not.toMatch(MEMBER_COUNT);
    }
    // BABYMONSTER: Wikidata has no inception and starts the work period in 2023 (so do the generations file and hub-intro-facts.json),
    // Wikipedia dates the full debut 2024: the sentence states no debut, only the label and the EP release both sides give.
    const bm = actSentence('babymonster', 'BABYMONSTER')!.sentence;
    expect(bm).not.toMatch(/debut/i);
    expect(bm).toContain('YG Entertainment');
    expect(FACTS.babymonster!.debutYear).toBe(2023);
    expect((gen as { groups: Record<string, { debutYear: number }> }).groups.babymonster!.debutYear).toBe(2023);
  });

  it('every other act says only what both sources agree on, and differs from the next act by more than its name', () => {
    const sentences = new Map<string, string>();
    for (const [slug, f] of Object.entries(FACTS)) {
      const s = factSentence('NAME', f);
      if (!s) { expect(f.agency === null && f.debutYear === null, slug).toBe(true); continue; }
      if (f.debutYear) expect(s, slug).toContain(String(f.debutYear));
      if (f.agency) expect(s, slug).toContain(f.agency);
      expect(s, slug).not.toMatch(DASHES);
      sentences.set(slug, s);
    }
    // The template of before produced one sentence for every hub; here no more than a few acts share a sentence (same agency, kind and year).
    const counts = new Map<string, number>();
    for (const s of sentences.values()) counts.set(s, (counts.get(s) ?? 0) + 1);
    expect(Math.max(...counts.values())).toBeLessThanOrEqual(3);
    expect(sentences.size).toBeGreaterThan(80);
  });

  it('a solo act is an artist (several first debuted in a group), never a kind it is not', () => {
    expect(factSentence('Jimin', { kind: 'solo artist', agency: 'Big Hit Entertainment', debutYear: 2013, wikipedia: '', wikidata: 'Q1' }))
      .toBe('Jimin is a K-pop artist who debuted in 2013 with Big Hit Entertainment.');
  });
});

describe('the hub opening paragraph', () => {
  it('ILLIT: the sourced sentence, the topics its quiz titles name, the levels, the start, 60 words at most', () => {
    const intro = buildHubIntro({ slug: 'illit', name: 'ILLIT', quizzes: quizzes(ILLIT_TITLES), blindtest: true, sourcedTrivia: true })!;
    expect(intro.text.startsWith('ILLIT is a Belift Lab girl group')).toBe(true);
    // The second sentence follows the ILLIT draft of audit A4 (check S2B-G6), its topics read from the titles.
    expect(intro.text).toContain('These ILLIT quizzes for fans go over the members, songs, albums and eras, from easy to hard.');
    expect(wordCount(intro.text)).toBeLessThanOrEqual(INTRO_MAX_WORDS);
    expect(wordCount(intro.text)).toBeGreaterThanOrEqual(40);
    expect(intro.sources).toHaveLength(2);
  });

  it('drops the optional clauses, never the facts, to stay within 60 words', () => {
    for (const slug of ['illit', 'cortis', 'stray-kids', 'babymonster', 'seventeen']) {
      const intro = buildHubIntro({ slug, name: slug.toUpperCase(), quizzes: quizzes(ILLIT_TITLES), blindtest: true, sourcedTrivia: true })!;
      expect(wordCount(intro.text), slug).toBeLessThanOrEqual(INTRO_MAX_WORDS);
      // Each curated hub says "start with the most played quiz" in its own draft's words (check S2B-G6); the act sentence is never dropped.
      expect(intro.text, slug).toMatch(/most played/);
      expect(intro.text.startsWith(actSentence(slug, slug.toUpperCase())!.sentence), slug).toBe(true);
    }
  });

  const CURATED_NAMES: Record<string, string> = { illit: 'ILLIT', cortis: 'CORTIS', 'stray-kids': 'Stray Kids', babymonster: 'BABYMONSTER', seventeen: 'SEVENTEEN' };
  const sentencesOf = (text: string, name: string): string[] =>
    text.replaceAll(name, 'NAME').split(/(?<=[.?])\s+(?=[A-Z])/).map((x) => x.trim()).filter(Boolean);

  it('the five curated hubs say parts 2 and 3 in their own A4 draft\'s words: no two of them share a sentence (check S2B-G6)', () => {
    const inputs = [
      { quizzes: quizzes(ILLIT_TITLES), blindtest: true, sourcedTrivia: true },
      { quizzes: quizzes(['fixture quiz 1', 'fixture quiz 2', 'fixture quiz 3']), blindtest: false, sourcedTrivia: false },
      { quizzes: quizzes(['members quiz', 'songs quiz'], ['easy']), blindtest: true, sourcedTrivia: false },
    ];
    for (const extra of inputs) {
      const seen = new Map<string, string>();
      for (const [slug, name] of Object.entries(CURATED_NAMES)) {
        const intro = buildHubIntro({ slug, name, ...extra, asOfMonth: 'November 2026' })!;
        expect(wordCount(intro.text), slug).toBeLessThanOrEqual(INTRO_MAX_WORDS);
        expect(intro.text, slug).not.toMatch(DASHES);
        for (const sentence of sentencesOf(intro.text, name)) {
          expect(seen.get(sentence), `${slug}: "${sentence}"`).toBeUndefined();
          seen.set(sentence, slug);
        }
      }
    }
  });

  it('a curated draft word ("units", "performances") is said only when a quiz title names it', () => {
    const plain = buildHubIntro({ slug: 'seventeen', name: 'SEVENTEEN', quizzes: quizzes(['SEVENTEEN members quiz', 'SEVENTEEN songs']), blindtest: false, sourcedTrivia: false })!;
    expect(plain.text).toContain('The SEVENTEEN quizzes here are for fans and cover the members and songs, from easy to hard.');
    const units = buildHubIntro({ slug: 'seventeen', name: 'SEVENTEEN', quizzes: quizzes(['SEVENTEEN members quiz', 'BSS unit quiz', 'SEVENTEEN songs']), blindtest: false, sourcedTrivia: false })!;
    expect(units.text).toContain('cover the members, units and songs, from easy to hard.');
    const cortis = buildHubIntro({ slug: 'cortis', name: 'CORTIS', quizzes: quizzes(['CORTIS members', 'CORTIS performance quiz']), blindtest: false, sourcedTrivia: false })!;
    expect(cortis.text).toContain('These CORTIS quizzes are written for fans and cover the members and performances, from easy to hard.');
    // A hub without a draft never takes a draft's word.
    const aespa = buildHubIntro({ slug: 'aespa', name: 'aespa', quizzes: quizzes(['aespa members', 'aespa unit quiz']), blindtest: false, sourcedTrivia: false })!;
    expect(aespa.text).not.toMatch(/units/);
  });

  it('SEVENTEEN ends on its draft\'s Which member closer, linked, only when that page is served', () => {
    expect(introLinksWhichMember('seventeen')).toBe(true);
    expect(introLinksWhichMember('illit')).toBe(false);
    const base = { slug: 'seventeen', name: 'SEVENTEEN', quizzes: quizzes(ILLIT_TITLES), blindtest: true, sourcedTrivia: false };
    const served = buildHubIntro({ ...base, whichMember: '/which-seventeen-member-are-you' })!;
    expect(served.text.endsWith('Not sure where to start? Find out which SEVENTEEN member you are.')).toBe(true);
    expect(served.link).toEqual({ anchor: 'which SEVENTEEN member you are', href: '/which-seventeen-member-are-you' });
    expect(wordCount(served.text)).toBeLessThanOrEqual(INTRO_MAX_WORDS);
    const notServed = buildHubIntro({ ...base, whichMember: null })!;
    expect(notServed.text.endsWith('Not sure where to start? Open the most played SEVENTEEN quiz.')).toBe(true);
    expect(notServed.link).toBeUndefined();
    // With room left, the closer keeps the blind test clause.
    const shortList = buildHubIntro({ ...base, quizzes: quizzes(['SEVENTEEN members quiz', 'SEVENTEEN songs'], ['easy']), whichMember: null })!;
    expect(shortList.text.endsWith('Not sure where to start? Open the most played SEVENTEEN quiz, or try the SEVENTEEN blind test.')).toBe(true);
    expect(wordCount(shortList.text)).toBeLessThanOrEqual(INTRO_MAX_WORDS);
    // Another hub given a Which member path does not take the closer: only the SEVENTEEN draft has it.
    expect(buildHubIntro({ slug: 'twice', name: 'TWICE', quizzes: quizzes(ILLIT_TITLES), blindtest: false, sourcedTrivia: false, whichMember: '/which-twice-member-are-you' })!.link).toBeUndefined();
  });

  it('a lead with a sourced act sentence under 40 words gets the dated published count, the head\'s value through atLeast (rulebook 3.1)', () => {
    const titles = Array.from({ length: 20 }, (_, i) => `TWICE fixture quiz ${i + 1}`);
    const short = buildHubIntro({ slug: 'twice', name: 'TWICE', quizzes: quizzes(titles), blindtest: false, sourcedTrivia: false })!;
    // No sentence says every quiz was made by fans: the published count holds Team quizzes too (check S2B-ADV-06).
    expect(short.text).toBe('TWICE is a girl group launched by JYP Entertainment that debuted in 2015. These TWICE quizzes test what you know, from easy to hard. Start with the most played one.');
    const floored = buildHubIntro({ slug: 'twice', name: 'TWICE', quizzes: quizzes(titles), blindtest: false, sourcedTrivia: false, asOfMonth: 'November 2026' })!;
    expect(floored.text).toBe('TWICE is a girl group launched by JYP Entertainment that debuted in 2015. These TWICE quizzes test what you know, from easy to hard. As of November 2026, this page lists 20 of them. Start with the most played one.');
    expect(wordCount(floored.text)).toBeGreaterThanOrEqual(INTRO_MIN_WORDS);
    // 120 published quizzes print as the head prints them: atLeast, "120+".
    const many = buildHubIntro({ slug: 'twice', name: 'TWICE', quizzes: quizzes(Array.from({ length: 120 }, (_, i) => `q ${i}`)), blindtest: false, sourcedTrivia: false, asOfMonth: 'November 2026' })!;
    expect(many.text).toContain('this page lists 120+ of them.');
    // A sourced lead still short after the count says the quizzes are free to play with no account, true of every quiz (check S2B-R1-02).
    const iu = buildHubIntro({ slug: 'iu', name: 'IU', quizzes: quizzes(Array.from({ length: 9 }, (_, i) => `IU fixture quiz ${i + 1}`)), blindtest: false, sourcedTrivia: false, asOfMonth: 'November 2026' })!;
    expect(iu.text).toBe('IU is a K-pop artist who debuted in 2008. These IU quizzes test what you know, from easy to hard. As of November 2026, this page lists 9 of them, free to play with no account. Start with the most played one.');
    expect(wordCount(iu.text)).toBeGreaterThanOrEqual(INTRO_MIN_WORDS);
    // A lead already over 40 words gets nothing more; the default with no act carries its count in its own, dated, sentence (check
    // S2B-R1-02), never twice.
    const illit = buildHubIntro({ slug: 'illit', name: 'ILLIT', quizzes: quizzes(ILLIT_TITLES), blindtest: true, sourcedTrivia: true, asOfMonth: 'November 2026' })!;
    expect(illit.text).not.toMatch(/As of/);
    const none = buildHubIntro({ slug: 'not-in-the-file', name: 'NEWGROUP', quizzes: quizzes(['NEWGROUP members']), blindtest: true, sourcedTrivia: false, asOfMonth: 'November 2026' })!;
    expect(none.text.startsWith('As of November 2026, this page lists 1 free NEWGROUP quiz on their members.')).toBe(true);
    expect(none.text.match(/As of/g)).toHaveLength(1);
  });

  it('says "from easy to hard" only with two levels or more, and names no topic no title names', () => {
    const one = buildHubIntro({ slug: 'aespa', name: 'aespa', quizzes: quizzes(['aespa quiz', 'aespa test'], ['easy']), blindtest: false, sourcedTrivia: false })!;
    expect(one.text).not.toMatch(/easy to hard/);
    expect(one.text).toContain('These aespa quizzes test what you know.');
    expect(one.text).toContain('Start with the most played one.');
    expect(coveredTopics(['aespa quiz', 'aespa test'])).toEqual([]);
  });

  it('an act with no checked fact gets the published count through atLeast, dated when the month is known (audit A4 step 2, rulebook 3.1)', () => {
    const intro = buildHubIntro({ slug: 'not-in-the-file', name: 'NEWGROUP', quizzes: quizzes(['NEWGROUP members']), blindtest: true, sourcedTrivia: false })!;
    // Still under 40 words, it ends on a fact true of every quiz of the site (check S2B-R1-02); nothing else is added.
    expect(intro.text).toBe('This page lists 1 free NEWGROUP quiz on their members. Start with it, or name their songs in the NEWGROUP blind test. No account is needed to play.');
    expect(intro.sources).toEqual([]);
    const dated = buildHubIntro({ slug: 'not-in-the-file', name: 'NEWGROUP', quizzes: quizzes(['NEWGROUP members', 'NEWGROUP songs', 'NEWGROUP debut era']), blindtest: true, sourcedTrivia: false, asOfMonth: 'November 2026' })!;
    expect(dated.text).toBe('As of November 2026, this page lists 3 free NEWGROUP quizzes on their members, songs and eras, from easy to hard. Start with the most played one, or name their songs in the NEWGROUP blind test. No account is needed to play.');
    // 120 published quizzes print as the head prints them, and no sentence says they were all made by fans (check S2B-ADV-06).
    const many = buildHubIntro({ slug: 'not-in-the-file', name: 'NEWGROUP', quizzes: quizzes(Array.from({ length: 120 }, (_, i) => `q ${i}`)), blindtest: false, sourcedTrivia: false, asOfMonth: 'November 2026' })!;
    expect(many.text).toContain('this page lists 120+ free NEWGROUP quizzes');
    expect(many.text).not.toMatch(/made by fans|fan-made/i);
  });

  it('a hub with one quiz speaks of it in the singular and never says "the most played one" (check S2B-R1-02)', () => {
    const aespa = buildHubIntro({ slug: 'aespa', name: 'aespa', quizzes: quizzes(['aespa quiz']), blindtest: true, sourcedTrivia: false, asOfMonth: 'November 2026' })!;
    expect(aespa.text).toBe('aespa is a group launched by SM Entertainment that debuted in 2020. This aespa quiz tests what you know. As of November 2026, this page lists 1 aespa quiz. Start with it, or name their songs in the aespa blind test.');
    for (const slug of [...Object.keys(CURATED_NAMES), 'twice', 'not-in-the-file']) {
      const intro = buildHubIntro({ slug, name: 'NAME', quizzes: quizzes(['NAME members quiz']), blindtest: true, sourcedTrivia: true, asOfMonth: 'November 2026' })!;
      expect(intro.text, slug).not.toMatch(/most played|these .*quizzes|of them/i);
      expect(intro.text, slug).toMatch(/Start with it\b/);
      expect(wordCount(intro.text), slug).toBeLessThanOrEqual(INTRO_MAX_WORDS);
    }
  });

  // Every topic the titles can name, the curated drafts' extra words included (check S2B-R1-01: the review reached 63 words on SEVENTEEN).
  const EVERY_TOPIC = ['NAME members quiz', 'NAME unit quiz BSS 3RACHA', 'NAME songs quiz', 'NAME albums and EPs', 'NAME debut era quiz', 'NAME solo work quiz', 'NAME records and awards', 'NAME concerts and tours', 'NAME performance and stages'];

  it('keeps every opening within 60 words when the titles name every topic: the topic list is cut, never the act sentence (check S2B-R1-01)', () => {
    const hubs: Array<[string, string]> = [...Object.entries(CURATED_NAMES), ['twice', 'TWICE'], ['not-in-the-file', 'NEWGROUP']];
    for (const [slug, name] of hubs) {
      for (const whichMember of [null, `/which-${slug}-member-are-you`]) {
        const titles = EVERY_TOPIC.map((t) => t.replace('NAME', name));
        const intro = buildHubIntro({ slug, name, quizzes: quizzes(titles), blindtest: true, sourcedTrivia: true, whichMember, asOfMonth: 'November 2026' })!;
        expect(wordCount(intro.text), `${slug} ${whichMember}`).toBeLessThanOrEqual(INTRO_MAX_WORDS);
        expect(wordCount(intro.text), `${slug} ${whichMember}`).toBeGreaterThanOrEqual(INTRO_MIN_WORDS - 10);
        const act = actSentence(slug, name);
        if (act) expect(intro.text.startsWith(act.sentence), slug).toBe(true);
        expect(intro.text, slug).toMatch(/members/);
      }
    }
    // SEVENTEEN, the review's case: the list keeps its first five words (members, units, songs, albums and eras) and the range, then its closer.
    const seventeen = buildHubIntro({ slug: 'seventeen', name: 'SEVENTEEN', quizzes: quizzes(EVERY_TOPIC.map((t) => t.replace('NAME', 'SEVENTEEN'))), blindtest: true, sourcedTrivia: true })!;
    expect(seventeen.text).toContain('members, units, songs, albums and eras, from easy to hard.');
    expect(seventeen.text.endsWith('Not sure where to start? Open the most played SEVENTEEN quiz.')).toBe(true);
    expect(wordCount(seventeen.text)).toBeLessThanOrEqual(INTRO_MAX_WORDS);
    // Every act of the facts file, given every topic: within 60 words.
    for (const slug of Object.keys(FACTS)) {
      const intro = buildHubIntro({ slug, name: 'NAME', quizzes: quizzes(EVERY_TOPIC), blindtest: true, sourcedTrivia: true, asOfMonth: 'November 2026' })!;
      expect(wordCount(intro.text), slug).toBeLessThanOrEqual(INTRO_MAX_WORDS);
    }
  });

  it('no superlative, no play count, no dash, and no paragraph for a hub without a quiz', () => {
    for (const slug of Object.keys(FACTS)) {
      const intro = buildHubIntro({ slug, name: 'NAME', quizzes: quizzes(ILLIT_TITLES), blindtest: true, sourcedTrivia: true, asOfMonth: 'November 2026' })!;
      expect(intro.text, slug).not.toMatch(/impossible|deep cuts|and counting|plays|best|ultimate/i);
      // The published count holds Team quizzes: no sentence says the quizzes were made by fans (check S2B-ADV-06).
      expect(intro.text, slug).not.toMatch(/made by fans|fan-made|fans wrote|fans made|come from fans/i);
      expect(intro.text, slug).not.toMatch(DASHES);
      expect(wordCount(intro.text), slug).toBeLessThanOrEqual(INTRO_MAX_WORDS);
    }
    expect(buildHubIntro({ slug: 'illit', name: 'ILLIT', quizzes: [], blindtest: true, sourcedTrivia: true })).toBeNull();
  });
});
