// SEO-2B, A4-04 (audit A4 sections 2 and 6; rulebook 1.4, 3.1, 3.7, 4.2, 5.4, 5.8): the opening paragraph of a group hub that has no curated
// seo_intro. It replaces the one sentence every hub shared, where only the name changed ("... from easy trivia to impossible deep cuts ...
// N plays and counting"), with three parts built from real, group-specific data:
//   1. what the act is: a sourced sentence (the five drafts of audit A4 for ILLIT, CORTIS, Stray Kids, BABYMONSTER and SEVENTEEN, checked
//      against Wikipedia and Wikidata; for every other act, the debut year, agency and kind its Wikipedia article and its Wikidata item agree
//      on, hub-intro-facts.json), with its sources linked next to it on the page;
//   2. what its quizzes cover: the topics read from the titles of its published quizzes (lib/hubs/topics.ts), and "from easy to hard" only
//      when they have two levels or more;
//   3. where to start: the most played quiz, the sourced trivia page and the group blind test, each only when it exists.
// No superlative, no play count, no typed number: the only number (an act with no checked fact) is the published count through atLeast.
// Members are never named: stage names and roles live on the pages that source them (rulebook 6.1 and 6.2). Pure module: no I/O.

import { TOPIC_ORDER, topicOf } from '@/lib/hubs/topics';
import { atLeast } from '@/lib/stats/site-stats';

import factsFile from './hub-intro-facts.json';

import type { IntroFacts } from './hub-intro-facts';
import type { QuizTopic } from '@/lib/hubs/topics';

export interface IntroSource { label: string; url: string }

export interface HubIntro {
  /** The paragraph, plain text: the visible lead and the CollectionPage description. */
  text: string;
  /** The sources of the first sentence, linked next to it. Empty when the paragraph states no fact about the act. */
  sources: IntroSource[];
}

/** The words the opening allows itself: 60 at most (rulebook 3.1). */
export const INTRO_MAX_WORDS = 60;

const wikiSources = (wikipedia: string, wikidata: string): IntroSource[] => [
  { label: 'Wikipedia', url: wikipedia },
  { label: 'Wikidata', url: `https://www.wikidata.org/wiki/${wikidata}` },
];

/**
 * The five drafts of audit A4 section 6, each fact checked on 2026-11-28 (Wikipedia read through its API with the lane User-Agent, the
 * Wikidata item of the generations file): the debut dates of ILLIT, CORTIS and SEVENTEEN against the Wikidata inception (P571), the
 * agencies against its record labels (P264), "SKZ" against its English alias. Where the two did not agree, the sentence keeps only what
 * both say (rulebook 5.4, a vaguer true sentence):
 *   - Stray Kids: the official debut is 2018 on Wikipedia, Wikidata dates the group from its 2017 formation, so the sentence says
 *     "formed in 2017" and claims no debut date;
 *   - BABYMONSTER: the Wikidata item has no inception (P571) and starts the work period (P2031) in 2023, like the generations file
 *     (debutYear 2023, "full group from 2024"), while Wikipedia dates the full debut April 1, 2024. The sentence claims no debut date: it
 *     says what both sides give, the label (P264 YG Entertainment) and the EP Babymons7er of the full lineup on April 1, 2024 (Wikipedia, and
 *     the publication date P577 of the EP's own Wikidata item, read 2026-11-28). So the hub never states a debut the About section (the
 *     groups row) could contradict (rulebook 5.6).
 * No member count is typed: the hub prints the members figure of its Name them all roster in the facts strip (rulebook 4.1).
 * The audit's fandom words ("made by GLLIT", "fans are called MONSTIEZ") are not here: a fandom name is a load-bearing fact (rulebook 5.4)
 * and the hub already prints the stored one in its eyebrow and FAQ.
 */
const CURATED: Readonly<Record<string, (name: string) => string>> = {
  // Wikipedia: "Formed by Belift Lab, a sub-label of Hybe, through the 2023 JTBC survival competition show R U Next? ... debuted on March 25,
  // 2024, with the extended play (EP) Super Real Me. Their debut single, 'Magnetic' ..."; Wikidata: inception 2024-03-25, record label Belift Lab.
  illit: (name) => `${name} is a Belift Lab girl group, formed through the survival show R U Next?, that debuted on March 25, 2024 with the EP Super Real Me and the single Magnetic.`,
  // Wikipedia: "a South Korean boy band formed by BigHit Music in 2025 ... BigHit Music's third group after BTS and Tomorrow X Together, Cortis
  // debuted on August 18, 2025 with the single 'What You Want'"; Wikidata: inception 2025-08-18, record label Big Hit Music.
  cortis: (name) => `${name} is a BigHit Music boy band, the label's third group after BTS and TOMORROW X TOGETHER, that debuted on August 18, 2025 with the single What You Want.`,
  // Wikipedia: "(often abbreviated to SKZ) is a South Korean boy band formed by JYP Entertainment in 2017 ... before filming the eponymous 2017
  // reality television show ... the main production team is 3Racha"; Wikidata: inception 2017, record label JYP Entertainment, alias SKZ.
  'stray-kids': (name) => `${name}, often shortened to SKZ, is a boy band formed by JYP Entertainment in 2017 through a reality show of the same name, with its own production team, 3Racha.`,
  // Wikipedia: "a South Korean girl group formed by YG Entertainment ... debuted as a full ensemble on April 1, 2024, with their eponymous
  // extended play (EP) Babymons7er"; Wikidata: record label YG Entertainment, no inception, work period from 2023; the EP item Babymons7er:
  // publication date 2024-04-01, performer BABYMONSTER. No debut date (the two disagree) and no member count.
  babymonster: (name) => `${name} is a girl group formed by YG Entertainment, and its full lineup released the EP Babymons7er on April 1, 2024.`,
  // Wikipedia: "Formed by Pledis Entertainment ... debuted on May 26, 2015, with the extended play (EP) 17 Carat ... divided into three
  // units: hip-hop, vocal, and performance"; Wikidata: inception 2015-05-26, record label Pledis Entertainment.
  seventeen: (name) => `${name} is a Pledis Entertainment boy band that debuted on May 26, 2015 with the EP 17 Carat and also performs as three units: hip-hop, vocal and performance.`,
};

const FACTS = (factsFile as { groups: Record<string, IntroFacts> }).groups;

/** The kind of act in words ("girl group"). A solo act is "artist": several solo acts of the directory first debuted in a group. */
const KIND_WORDS: Record<IntroFacts['kind'], string> = {
  'girl group': 'girl group', 'boy band': 'boy band', duo: 'duo', 'solo artist': 'artist', group: 'group',
};

/** The first sentence from the checked facts of hub-intro-facts.json, or null when the two sources agree on nothing. */
export function factSentence(name: string, f: IntroFacts): string | null {
  if (!f.agency && !f.debutYear) return null;
  if (f.kind === 'solo artist') {
    if (f.debutYear && f.agency) return `${name} is a K-pop artist who debuted in ${f.debutYear} with ${f.agency}.`;
    return f.debutYear ? `${name} is a K-pop artist who debuted in ${f.debutYear}.` : `${name} is a K-pop artist who debuted with ${f.agency}.`;
  }
  const kind = KIND_WORDS[f.kind];
  const article = /^[aeiou]/i.test(kind) ? 'an' : 'a';
  const by = f.agency ? ` launched by ${f.agency}` : '';
  const year = f.debutYear ? ` that debuted in ${f.debutYear}` : '';
  return `${name} is ${article} ${kind}${by}${year}.`;
}

/** What the act is, with its sources: a curated sentence, else the checked facts, else nothing. */
export function actSentence(slug: string, name: string): { sentence: string; sources: IntroSource[] } | null {
  const f = FACTS[slug];
  if (!f) return null;
  const curated = CURATED[slug];
  const sentence = curated ? curated(name) : factSentence(name, f);
  return sentence ? { sentence, sources: wikiSources(f.wikipedia, f.wikidata) } : null;
}

const TOPIC_WORD: Partial<Record<QuizTopic, string>> = {
  members: 'members', songs: 'songs', eras: 'eras', solo: 'solo work', records: 'records', tours: 'tours',
};
const ALBUMS = /\b(albums?|discography|eps?)\b/i;

/** The topics of the published quizzes, in words, from their titles: "members, songs, albums and eras". Empty when no title names one. */
export function coveredTopics(titles: readonly string[]): string[] {
  const seen = new Set(titles.map(topicOf));
  const words: string[] = [];
  for (const t of TOPIC_ORDER) {
    const w = TOPIC_WORD[t];
    if (!w || !seen.has(t)) continue;
    words.push(w);
    if (t === 'songs' && titles.some((x) => ALBUMS.test(x))) words.push('albums');
  }
  return words;
}

const list = (words: readonly string[]): string =>
  words.length <= 1 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;

export const wordCount = (s: string): number => s.split(/\s+/).filter(Boolean).length;

export interface HubIntroInput {
  slug: string;
  /** The display name (official stylization, lib/seo/official-name.ts). */
  name: string;
  /** The published quizzes the hub lists (titles and levels). */
  quizzes: ReadonlyArray<{ title: string; difficulty: string }>;
  /** The group has a playable blind test (the hub's Blindtest button). */
  blindtest: boolean;
  /** /{slug}-trivia is a sourced page (lib/trivia/sourced/store.ts). */
  sourcedTrivia: boolean;
}

/**
 * The opening paragraph of a hub with no curated seo_intro. Optional clauses are dropped, last first, until it fits 60 words.
 * Returns null for a hub that lists no quiz (the empty hub keeps its "be the first" text).
 */
export function buildHubIntro(input: HubIntroInput): HubIntro | null {
  const { slug, name, quizzes } = input;
  if (quizzes.length === 0) return null;
  const act = actSentence(slug, name);
  const topics = coveredTopics(quizzes.map((q) => q.title));
  const levels = new Set(quizzes.map((q) => q.difficulty).filter((d) => d === 'easy' || d === 'medium' || d === 'hard')).size;
  const range = levels >= 2 ? ', from easy to hard' : '';
  const cover = topics.length > 0 ? ` cover their ${list(topics)}` : '';
  // With a sourced first sentence the second one says what the quizzes are; without one it carries the count (A4-04 step 2).
  const second = act
    ? `These fan-made ${name} quizzes${cover || ' test what you know'}${range}.`
    : `${name} quizzes made by fans: ${atLeast(quizzes.length)} free ${quizzes.length === 1 ? 'test' : 'tests'}${topics.length > 0 ? ` on their ${list(topics)}` : ''}${range}.`;
  const starts = ['Start with the most played one'];
  if (input.sourcedTrivia) starts.push(`read the sourced ${name} trivia`);
  if (input.blindtest) starts.push(`name their songs in the ${name} blind test`);
  const third = (parts: readonly string[]): string =>
    parts.length === 1 ? `${parts[0]}.` : `${parts.slice(0, -1).join(', ')}, or ${parts[parts.length - 1]}.`;
  const assemble = (parts: readonly string[]): string => [act?.sentence, second, third(parts)].filter(Boolean).join(' ');
  let parts = starts;
  let text = assemble(parts);
  // Drop the trivia clause, then the blind test clause, while the paragraph is over the limit.
  while (wordCount(text) > INTRO_MAX_WORDS && parts.length > 1) {
    parts = parts.length === 3 ? [parts[0]!, parts[2]!] : [parts[0]!];
    text = assemble(parts);
  }
  return { text, sources: act?.sources ?? [] };
}
