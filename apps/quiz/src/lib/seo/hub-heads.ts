// SEO-2B (owner's decision of 2026-11-27, the SEO-2 prompt; merged from Thursday 3 December 2026): the heads of the group hubs lifted from top-clicks-freeze.ts
// that audit A4 gave their own wording (A4 section 3: A4-02, A4-03, A4-05, A4-06, A4-07, A4-09; A1-04 and A1-06). Every other hub keeps the audit 04 builder
// (group-meta.ts). Pure, so one test pins them for fixture data.
// Rules: one primary phrase ("{Group} Quiz" in the title, "{Group} quizzes" or "{Group} quiz" in the description, the H1 is "{Group} Quiz - ...", rulebook 2.1);
// 60 characters with " | KpopQuiz" (TITLE_MAX, 2.2); a description of 120 to 160 characters (2.3), kept to the house range of the hub builder when a wording fits it;
// no year (2.6: no dated review is recorded for these hubs); no typed count (4.1): the count is the published count the hub body prints (lib/seo/hub-count.ts),
// through the shared atLeast helper, and no member count at all. That count holds Team quizzes too (lib/seo/team-byline.ts), so the description says the
// quizzes are for fans, never that fans made all of them (check S2B-ADV-06; lib/seo/home-answer.ts says the same; audit A4 wrote "made by fans"). The fandom comes from groups.fandom_name through realFandom, never typed here; "Easy to Hard" and
// "from easy to hard" only with two levels or more. The group name is the one the page reads (official-name.ts applies the official stylization).

import { atLeast } from '@/lib/stats/site-stats';
import { hubPlus } from '@/lib/hubs/hub-plus';
import { HUB_DESCRIPTION_MAX, HUB_DESCRIPTION_MIN, realFandom, type GroupMetaInput } from './group-meta';
import { fitTitle } from './title-fit';

/** Rulebook 2.3: the bounds of a meta description. */
export const RULE_DESCRIPTION_MIN = 120;
export const RULE_DESCRIPTION_MAX = 160;

interface HubHeadSpec {
  /** A word written before "Tests" in the title, and why it is there. */
  readonly testsWord?: { readonly word: string; readonly why: string };
  /** "for K-pop fans" in place of "for fans". */
  readonly kpopFans?: true;
  /** What the quizzes cover, after the colon of the description. */
  readonly topics: string;
  /** The closing words audit A4 wrote for this hub. */
  readonly closer: string;
}

/** The hubs audit A4 section 3 wrote a head for (BTS, the strengthened hub, has its own builder below; BABYMONSTER waits for the owner's E5 export, A1-05). */
const HUB_HEADS: Readonly<Record<string, HubHeadSpec>> = {
  // A4-02, A4-05, A1-06: no "(2026)"; albums and the levels for "illit discography quiz" and the long tail. The hub owns that cluster (TARGETS.md,
  // "{group} discography quiz": its #songs section; check S2B-ADV-02), so its head carries the words and no /q/ page is linked with them.
  illit: { topics: 'members, songs, albums and eras', closer: 'Free, no sign-up.' },
  // A1-04, A4-03: "cortis" is one letter from "cortisol" and the web results for "cortis quiz" were mostly cortisol tests, so the title and the description say K-pop.
  cortis: { testsWord: { word: 'K-pop', why: 'A4-03: tells a fan and a cortisol searcher which result this is' }, kpopFans: true, topics: 'members, songs and their debut era', closer: 'Free, no sign-up.' },
  // A4-06: "skz quiz" has as many impressions as "stray kids quiz". SKZ is the group's abbreviation: the Wikidata item of the act (the one lib/generations/group-generations.json
  // holds for stray-kids, never typed here, check S2B-ADV-07) lists it as the English alias, and Wikipedia's lead says "often abbreviated to SKZ"
  // (https://en.wikipedia.org/wiki/Stray_Kids; both read 2026-11-28, docs/o1/reports/SEO2/seo2b-content/fetch-log.txt).
  'stray-kids': { testsWord: { word: 'SKZ', why: 'A4-06: the abbreviation fans search for' }, topics: 'SKZ members, songs, albums and eras', closer: 'No sign-up.' },
  // A4-09: no typed "13"; units and albums are the fans' words ("seventeen discography quiz").
  seventeen: { topics: 'members, units, songs, albums and eras', closer: 'No sign-up.' },
  // A4-02, A1-06: no "(2026)" and no typed member count.
  aespa: { topics: 'members, songs, albums and eras', closer: 'Free, no sign-up.' },
  twice: { topics: 'members, songs, albums and eras', closer: 'Free, no sign-up.' },
};

export interface HubHead { title: string; description: string; ogDescription?: string }

const CLOSERS = ['Free, no sign-up.', 'No sign-up.', 'Free to play, no sign-up needed.', 'Free to play, no account needed, and each quiz takes a minute or two.'];

/** The first wording in the house range (140 to 155), else the first within the rule (120 to 160), else null. */
function pickDescription(wordings: readonly string[]): string | null {
  return wordings.find((w) => w.length >= HUB_DESCRIPTION_MIN && w.length <= HUB_DESCRIPTION_MAX)
    ?? wordings.find((w) => w.length >= RULE_DESCRIPTION_MIN && w.length <= RULE_DESCRIPTION_MAX)
    ?? null;
}

function specHead(spec: HubHeadSpec, g: GroupMetaInput): HubHead | null {
  const name = g.name.trim();
  if (g.quizCount < 2) return null; // the singular wording of the builder ("{Group} Quiz: Free Fan-Made Trivia Test") stays
  const n = atLeast(g.quizCount);
  const fandom = realFandom(g.fandomName, name);
  const levels = g.levels >= 2;
  const tests = `${n} Free ${spec.testsWord ? `${spec.testsWord.word} ` : ''}Tests`;
  const wordings: string[] = [];
  if (fandom && levels) wordings.push(`${name} Quiz: ${tests} for ${fandom}, Easy to Hard`);
  if (fandom) wordings.push(`${name} Quiz: ${tests} for ${fandom}`);
  if (levels) wordings.push(`${name} Quiz: ${tests}, Easy to Hard`);
  wordings.push(`${name} Quiz: ${tests}`);
  const lead = `Play ${n} free ${name} quizzes for ${spec.kpopFans ? 'K-pop fans' : 'fans'}${levels ? ', from easy to hard' : ''}: ${spec.topics}`;
  const prove = fandom ? `, then prove you are a real ${fandom}` : '';
  const closers = [spec.closer, ...CLOSERS.filter((c) => c !== spec.closer)];
  // The fandom sentence first; without it when no closer keeps the description within the range (a long fandom name).
  const description = pickDescription([...closers.map((c) => `${lead}${prove}. ${c}`), ...(prove ? closers.map((c) => `${lead}. ${c}`) : [])]);
  if (!description) return null;
  return { title: fitTitle(...(wordings as [string, ...string[]])), description };
}

/** A4-07: the strengthened BTS hub keeps no count in its head (the hub-plus rule: no number can differ from the page); the fandom word joins the title. */
function btsHead(g: GroupMetaInput): HubHead | null {
  const plus = hubPlus('bts');
  if (!plus) return null;
  const name = g.name.trim();
  const fandom = realFandom(g.fandomName, name);
  const levels = g.levels >= 2;
  const wordings: string[] = [];
  if (fandom && levels) wordings.push(`${name} Quiz for ${fandom}: Free Tests, Easy to Hard`);
  if (fandom) wordings.push(`${name} Quiz for ${fandom}: Free Tests`);
  if (levels) wordings.push(`${name} Quiz: Free Tests, Easy to Hard`);
  wordings.push(`${name} Quiz: Free Fan-Made Tests`);
  const title = fitTitle(...(wordings as [string, ...string[]]));
  // The fandom word first; "fans" when the fandom name is too long for the range.
  const words = (who: string): string => (levels
    ? `Take a ${name} quiz at your level, ${plus.scope}, ranked by how ${who} really score. Free, no sign-up, with sources.`
    : `Take a free ${name} quiz made by fans, from member questions to era deep cuts, ranked by how ${who} really score. No sign-up, with sources.`);
  const description = pickDescription([...(fandom ? [words(fandom)] : []), words('fans')]);
  if (!description) return null;
  return { title, description, ogDescription: `Pick a ${name} quiz by level, ranked by real fan scores. Can you pass them all?` };
}

/** The head audit A4 wrote for this hub, or null (the hub then takes the audit 04 builder of group-meta.ts). */
export function liftedHubHead(slug: string, g: GroupMetaInput): HubHead | null {
  if (slug === 'bts') return btsHead(g);
  const spec = HUB_HEADS[slug];
  return spec ? specHead(spec, g) : null;
}

/** The slugs with a head of their own here (a test checks each one is lifted from top-clicks-freeze.ts). */
export const LIFTED_HUB_SLUGS: readonly string[] = ['bts', ...Object.keys(HUB_HEADS)];
