// SEO-2B, A4-04 (audit A4 sections 2 and 6; rulebook 1.4, 3.1, 3.7, 4.2, 5.4, 5.8): the opening paragraph of a group hub that has no curated
// seo_intro. It replaces the one sentence every hub shared, where only the name changed ("... from easy trivia to impossible deep cuts ...
// N plays and counting"), with three parts built from real, group-specific data:
//   1. what the act is: a sourced sentence (the five drafts of audit A4 for ILLIT, CORTIS, Stray Kids, BABYMONSTER and SEVENTEEN, checked
//      against Wikipedia and Wikidata; for every other act, the debut year, agency and kind its Wikipedia article and its Wikidata item agree
//      on, hub-intro-facts.json), with its sources linked next to it on the page;
//   2. what its quizzes cover: the topics read from the titles of its published quizzes (lib/hubs/topics.ts), and "from easy to hard" only
//      when they have two levels or more;
//   3. where to start: the most played quiz, the sourced trivia page and the group blind test, each only when it exists.
// The five curated hubs say parts 2 and 3 in the words of their own A4 draft too (check S2B-G6), so no two of them share a sentence; every
// claim in those words is still read from the data (a topic only when a title names it, a page only when it exists). The other hubs share
// the default wording of A4-04 step 2. A paragraph with a sourced act sentence that stays under 40 words (rulebook 3.1) gets one more true
// sentence: the published count, dated. A paragraph over 60 words cuts its topic list, then its range clause (check S2B-R1-01). A hub with one
// quiz speaks of it in the singular (S2B-R1-02).
// No superlative, no play count, no typed count: the only count is the published count through atLeast (the dated sentence of a hub with no
// checked fact, and the dated sentence of the 40-word floor). No sentence says every quiz was made by fans: Team quizzes are in the count.
// What stays under 40 words, because padding would mean inventing: a hub of 1 to 3 quizzes whose titles name no topic, and a hub whose act has
// no checked fact (the dated count, the start and "No account is needed to play.": 20 to 41 words); a sourced lead of 1 to 3 quizzes is
// 34 to 60 words, one of 4 or more 40 to 58 (measured over every act of hub-intro-facts.json, titles naming no topic); the PR body names them (S2B-R1-02).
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
  /** A page the paragraph names, linked on these exact words of `text` (SEVENTEEN's Which member page). */
  link?: { anchor: string; href: string };
}

/** The words the opening allows itself: 60 at most (rulebook 3.1). */
export const INTRO_MAX_WORDS = 60;
/** The words the opening aims for: 40 at least (rulebook 3.1), reached with the dated count when a sourced act sentence leaves it short. */
export const INTRO_MIN_WORDS = 40;

const wikiSources = (wikipedia: string, wikidata: string): IntroSource[] => [
  { label: 'Wikipedia', url: wikipedia },
  { label: 'Wikidata', url: `https://www.wikidata.org/wiki/${wikidata}` },
];

interface Curated {
  /** What the act is: the first sentence. */
  act: (name: string) => string;
  /** What the quizzes cover, in the draft's words; `topics` is the list their titles name ("members, songs and eras"), null when none. */
  cover: (name: string, topics: string | null, range: string) => string;
  /** Topic words of the draft that the topic reader of titles does not know ("units"), each said only when a quiz title names it. */
  extra?: ReadonlyArray<readonly [string, RegExp]>;
  /** Where to start: the first clause, then the sourced trivia and the blind test clauses, each only when that page exists. */
  start: { first: (name: string) => string; trivia: (name: string) => string; blind: (name: string) => string };
  /** The draft's closer that names the group's Which member page, said only when that page is served. */
  which?: (name: string) => { before: string; anchor: string; after: string };
}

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
 * The audit's fandom words ("made by GLLIT", "made by STAY", "made by CARAT", "fans are called MONSTIEZ") are not here: a fandom name is a
 * load-bearing fact (rulebook 5.4) and the hub already prints the stored one in its eyebrow and FAQ. Nor is "made by fans": the hub lists Team
 * quizzes too, so each draft says its quizzes are for fans (check S2B-ADV-06).
 * Parts 2 and 3 follow each draft in its own words; the topic words come from the titles, plus the draft's own extra word ("units",
 * "performances") only when a quiz title names it.
 */
const CURATED: Readonly<Record<string, Curated>> = {
  illit: {
    // Wikipedia: "Formed by Belift Lab, a sub-label of Hybe, through the 2023 JTBC survival competition show R U Next? ... debuted on March 25,
    // 2024, with the extended play (EP) Super Real Me. Their debut single, 'Magnetic' ..."; Wikidata: inception 2024-03-25, record label Belift Lab.
    act: (name) => `${name} is a Belift Lab girl group, formed through the survival show R U Next?, that debuted on March 25, 2024 with the EP Super Real Me and the single Magnetic.`,
    // Draft: "These ILLIT quizzes are made by GLLIT and cover the members, songs, albums and eras, from easy to hard. Start with the most
    // played quiz, or name ILLIT songs from a short clip in the ILLIT blind test."
    cover: (name, topics, range) => (topics ? `These ${name} quizzes for fans go over the ${topics}${range}.` : `These ${name} quizzes for fans test what you know${range}.`),
    start: { first: () => 'Start with the most played quiz', trivia: (name) => `read the sourced ${name} trivia`, blind: (name) => `name ${name} songs from a short clip in the ${name} blind test` },
  },
  cortis: {
    // Wikipedia: "a South Korean boy band formed by BigHit Music in 2025 ... BigHit Music's third group after BTS and Tomorrow X Together, Cortis
    // debuted on August 18, 2025 with the single 'What You Want'"; Wikidata: inception 2025-08-18, record label Big Hit Music.
    act: (name) => `${name} is a BigHit Music boy band, the label's third group after BTS and TOMORROW X TOGETHER, that debuted on August 18, 2025 with the single What You Want.`,
    // Draft: "These CORTIS quizzes are made by fans and cover the members, songs, performances and the debut era, from easy to hard. Start with
    // the most played quiz, read the sourced CORTIS trivia, or name their songs in the CORTIS blind test."
    extra: [['performances', /\b(performances?|stages?|choreo(graphy)?|dances?)\b/i]],
    cover: (name, topics, range) => (topics ? `These ${name} quizzes are written for fans and cover the ${topics}${range}.` : `These ${name} quizzes are written for fans to test what you know${range}.`),
    start: { first: (name) => `Begin with the most played ${name} quiz`, trivia: (name) => `read the sourced ${name} trivia`, blind: (name) => `name their songs in the ${name} blind test` },
  },
  'stray-kids': {
    // Wikipedia: "(often abbreviated to SKZ) is a South Korean boy band formed by JYP Entertainment in 2017 ... before filming the eponymous 2017
    // reality television show ... the main production team is 3Racha"; Wikidata: inception 2017, record label JYP Entertainment, alias SKZ.
    act: (name) => `${name}, often shortened to SKZ, is a boy band formed by JYP Entertainment in 2017 through a reality show of the same name, with its own production team, 3Racha.`,
    // Draft: "These Stray Kids quizzes are made by STAY and cover the members, units such as 3RACHA, songs, albums and eras, from easy to hard.
    // Start with the most played quiz or try the Stray Kids blind test."
    extra: [['units', /\b(units?|3racha|danceracha|vocalracha)\b/i]],
    cover: (name, topics, range) => (topics ? `Made for fans, these ${name} quizzes go through the ${topics}${range}.` : `Made for fans, these ${name} quizzes check what you know${range}.`),
    start: { first: (name) => `Pick the most played ${name} quiz first`, trivia: (name) => `read the sourced ${name} trivia`, blind: (name) => `try the ${name} blind test` },
  },
  babymonster: {
    // Wikipedia: "a South Korean girl group formed by YG Entertainment ... debuted as a full ensemble on April 1, 2024, with their eponymous
    // extended play (EP) Babymons7er"; Wikidata: record label YG Entertainment, no inception, work period from 2023; the EP item Babymons7er:
    // publication date 2024-04-01, performer BABYMONSTER. No debut date (the two disagree) and no member count.
    act: (name) => `${name} is a girl group formed by YG Entertainment, and its full lineup released the EP Babymons7er on April 1, 2024.`,
    // Draft: "These BABYMONSTER quizzes are made by fans and cover the members, songs, albums and eras, from easy to hard. Start with the most
    // played quiz, or name BABYMONSTER songs from a short clip in the blind test."
    cover: (name, topics, range) => (topics ? `For ${name} fans, these quizzes ask about the ${topics}${range}.` : `For ${name} fans, these quizzes ask what you know${range}.`),
    start: { first: () => 'Try the most played one first', trivia: (name) => `read the sourced ${name} trivia`, blind: (name) => `name ${name} songs from a short clip in the blind test` },
  },
  seventeen: {
    // Wikipedia: "Formed by Pledis Entertainment ... debuted on May 26, 2015, with the extended play (EP) 17 Carat ... divided into three
    // units: hip-hop, vocal, and performance"; Wikidata: inception 2015-05-26, record label Pledis Entertainment.
    act: (name) => `${name} is a Pledis Entertainment boy band that debuted on May 26, 2015 with the EP 17 Carat and also performs as three units: hip-hop, vocal and performance.`,
    // Draft: "These SEVENTEEN quizzes are made by CARAT and cover the members, units, songs, albums and eras, from easy to hard. Not sure where
    // to start? Find out which SEVENTEEN member you are." The closer links the Which member page; without that page, the most played quiz.
    extra: [['units', /\b(units?|bss|booseoksoon|hip-?hop team|vocal team|performance team)\b/i]],
    cover: (name, topics, range) => (topics ? `The ${name} quizzes here are for fans and cover the ${topics}${range}.` : `The ${name} quizzes here are for fans and test what you know${range}.`),
    start: { first: (name) => `Not sure where to start? Open the most played ${name} quiz`, trivia: (name) => `read the sourced ${name} trivia`, blind: (name) => `try the ${name} blind test` },
    which: (name) => ({ before: 'Not sure where to start? Find out ', anchor: `which ${name} member you are`, after: '.' }),
  },
};

/** True for a hub whose opening can end on its Which member page: the hub reads whether that page is served only for these. */
export function introLinksWhichMember(slug: string): boolean {
  return Boolean(CURATED[slug]?.which);
}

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
  const sentence = curated ? curated.act(name) : factSentence(name, f);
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

/** The covered topics plus a curated draft's own words, each only when a title names it, right after "members" (the drafts' order). */
function withExtra(words: readonly string[], titles: readonly string[], extra: Curated['extra']): string[] {
  const add = (extra ?? []).filter(([w, re]) => !words.includes(w) && titles.some((t) => re.test(t))).map(([w]) => w);
  if (add.length === 0) return [...words];
  const at = words.indexOf('members') + 1;
  return [...words.slice(0, at), ...add, ...words.slice(at)];
}

const list = (words: readonly string[]): string =>
  words.length <= 1 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;

export const wordCount = (s: string): number => s.split(/\s+/).filter(Boolean).length;

export interface HubIntroInput {
  slug: string;
  /** The display name (official stylization, lib/seo/official-name.ts). */
  name: string;
  /** KQ-FIX-1 P3: the name of the opening sentence when it differs ("i-dle (formerly (G)I-DLE)", lib/groups/renamed.ts); absent: `name`. */
  actName?: string;
  /** The published quizzes the hub lists (titles and levels). */
  quizzes: ReadonlyArray<{ title: string; difficulty: string }>;
  /** The group has a playable blind test (the hub's Blindtest button). */
  blindtest: boolean;
  /** /{slug}-trivia is a sourced page (lib/trivia/sourced/store.ts). */
  sourcedTrivia: boolean;
  /** The path of the group's Which member page when it is served (only read for a hub of introLinksWhichMember), else null. */
  whichMember?: string | null;
  /** The month of the count ("November 2026"), for the dated sentence of the 40-word floor. Absent or null: no floor sentence. */
  asOfMonth?: string | null;
}

/**
 * The opening paragraph of a hub with no curated seo_intro, 60 words at most (rulebook 3.1, check S2B-R1-01). The closers are tried, preferred
 * first, with the full topic list; when none fits, the topic list is cut to its first 5, 4 and 3 words (TOPIC_ORDER, the draft's extra word
 * after "members"), then the range clause goes and the list is cut further, and the closers are tried again each time. The act sentence is never
 * cut. Returns null for a hub that lists no quiz (the empty hub keeps its "be the first" text).
 */
export function buildHubIntro(input: HubIntroInput): HubIntro | null {
  const { slug, name, quizzes } = input;
  if (quizzes.length === 0) return null;
  // One quiz (check S2B-R1-02): the sentences are singular and the closer says "start with it", never "the most played one".
  const one = quizzes.length === 1;
  const act = actSentence(slug, input.actName ?? name);
  const curated = CURATED[slug];
  const titles = quizzes.map((q) => q.title);
  const topics = curated ? withExtra(coveredTopics(titles), titles, curated.extra) : coveredTopics(titles);
  const levels = new Set(quizzes.map((q) => q.difficulty).filter((d) => d === 'easy' || d === 'medium' || d === 'hard')).size;
  const range = levels >= 2 ? ', from easy to hard' : '';
  const month = input.asOfMonth ?? null;
  // The second sentence, for the topic words kept and the range clause kept. With a sourced first sentence it says what the quizzes are; without
  // one it carries the published count, dated when the month is known (rulebook 3.1: one number with its date). No sentence says the quizzes were
  // all made by fans: the published count holds Team quizzes too (check S2B-ADV-06; lib/seo/home-answer.ts).
  const second = (words: readonly string[], rng: string): string => {
    const named = words.length > 0 ? list(words) : null;
    if (!act) {
      const lists = month ? `As of ${month}, this page lists` : 'This page lists';
      const on = named ? ` on their ${named}` : '';
      return one ? `${lists} 1 free ${name} quiz${on}.` : `${lists} ${atLeast(quizzes.length)} free ${name} quizzes${on}${rng}.`;
    }
    if (one) return `This ${name} quiz ${named ? `covers their ${named}` : 'tests what you know'}.`;
    if (curated) return curated.cover(name, named, rng);
    return `These ${name} quizzes ${named ? `cover their ${named}` : 'test what you know'}${rng}.`;
  };
  const starts = [one ? 'Start with it' : curated ? curated.start.first(name) : 'Start with the most played one'];
  if (input.sourcedTrivia) starts.push(curated ? curated.start.trivia(name) : `read the sourced ${name} trivia`);
  if (input.blindtest) starts.push(curated ? curated.start.blind(name) : `name their songs in the ${name} blind test`);
  const third = (parts: readonly string[]): string =>
    parts.length === 1 ? `${parts[0]}.` : `${parts.slice(0, -1).join(', ')}, or ${parts[parts.length - 1]}.`;

  // The closers, preferred first: the draft's Which member closer when that page is served, then every start clause, then without the
  // trivia clause, then without the blind test clause, then the first clause alone.
  const closers: Array<{ text: string; link?: HubIntro['link'] }> = [];
  const which = curated?.which && input.whichMember ? curated.which(name) : null;
  if (which) closers.push({ text: `${which.before}${which.anchor}${which.after}`, link: { anchor: which.anchor, href: input.whichMember! } });
  closers.push({ text: third(starts) });
  if (starts.length === 3) closers.push({ text: third([starts[0]!, starts[2]!]) }, { text: third([starts[0]!, starts[1]!]) });
  if (starts.length > 1) closers.push({ text: third([starts[0]!]) });

  // The cuts of the second sentence, longest first: every topic word with the range clause, then the first 5, 4 and 3 words, then without the
  // range clause down to no topic word.
  const sizes = [...new Set([topics.length, 5, 4, 3, 2, 1, 0])].filter((k) => k <= topics.length).sort((a, b) => b - a);
  const keep = Math.min(3, topics.length);
  const cuts = [
    ...sizes.filter((k) => k >= keep).map((k) => second(topics.slice(0, k), range)),
    ...sizes.filter((k) => k <= keep).map((k) => second(topics.slice(0, k), '')),
  ];
  const assemble = (sentence: string, closer: string, count: string | null): string => [act?.sentence, sentence, count, closer].filter(Boolean).join(' ');
  let chosen: { sentence: string; closer: (typeof closers)[number] } | null = null;
  for (const sentence of cuts) {
    const closer = closers.find((c) => wordCount(assemble(sentence, c.text, null)) <= INTRO_MAX_WORDS);
    if (closer) { chosen = { sentence, closer }; break; }
  }
  // Nothing fits only if the act sentence alone is close to 60 words (none is): the shortest form then, which the tests keep within 60.
  chosen ??= { sentence: cuts[cuts.length - 1]!, closer: closers[closers.length - 1]! };
  let text = assemble(chosen.sentence, chosen.closer.text, null);
  // The 40-word floor (rulebook 3.1): a paragraph that states the act and stays short gets the published count with its month, the same
  // value the head prints through atLeast; still short, that sentence adds that the quizzes are free to play with no account (true of every
  // quiz of the site, the home answer block says it too; check S2B-R1-02). The default without an act carries the dated count in its second
  // sentence; still short, it ends with the same fact. Nothing else is added: padding would mean inventing.
  if (act && month && wordCount(text) < INTRO_MIN_WORDS) {
    const lists = one ? `As of ${month}, this page lists 1 ${name} quiz` : `As of ${month}, this page lists ${atLeast(quizzes.length)} of them`;
    text = assemble(chosen.sentence, chosen.closer.text, `${lists}.`);
    if (wordCount(text) < INTRO_MIN_WORDS) text = assemble(chosen.sentence, chosen.closer.text, `${lists}, free to play with no account.`);
  } else if (!act && wordCount(text) < INTRO_MIN_WORDS) {
    text = `${text} No account is needed to play.`;
  }
  const link = chosen.closer.link;
  return link ? { text, sources: act?.sources ?? [], link } : { text, sources: act?.sources ?? [] };
}
