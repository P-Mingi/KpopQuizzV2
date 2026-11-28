// SEO-2B, A4-15 and A6-07 (kpopquiz.org) and B4-04 (OtakuQuiz on bunnyverse.org/anime), rulebook 3.1, 3.2 and 4: the answer block of a site
// home, 40 to 60 words in server HTML, under a question heading ("What is KpopQuiz?"), at the foot of the page so the owner-locked hero and
// first screen do not move (audit A4: "before Explore K-pop generations"). It says what the site is, with the numbers the rest of the page
// prints and their month (it says fans play and write quizzes, never that fans wrote them all: Team quizzes are the Team's, rulebook 0): the published quizzes through atLeast (the title and the description say the same value) and the directory count of
// the groups rail ("All N groups"). Without the stats it says the vague, true words of fillStats and no month. Pure module: no I/O.

import { atLeast } from '@/lib/stats/site-stats';

export interface HomeAnswerInput {
  /** The site's brand ("KpopQuiz", "OtakuQuiz"). */
  brand: string;
  /** Published quizzes of the site (the stats function), or null when it could not be read. */
  quizzes: number | null;
  /** The directory count the groups rail of the home prints ("All N groups"), or null. */
  topics: number | null;
  /** When the stats were read (ISO), for the month of the numbers. */
  asOf: string | null;
}

export const monthOf = (iso: string): string =>
  new Date(iso).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });

const counts = (quizzes: number | null, topics: number | null, noun: string): string => {
  const q = quizzes === null ? 'hundreds of quizzes' : `${atLeast(quizzes)} quizzes`;
  return topics === null ? q : `${q} and a directory of ${topics.toLocaleString('en-US')} ${noun}`;
};

/** kpopquiz.org: the groups the hubs carry most of the clicks for, written as the groups write them (lib/seo/official-name.ts for CORTIS). */
export function kpopHomeAnswer(i: HomeAnswerInput): string {
  const when = i.asOf && i.quizzes !== null ? `As of ${monthOf(i.asOf)} it has` : 'It has';
  return `${i.brand} is a free K-pop quiz site where fans play quizzes about their groups, from BTS and SEVENTEEN to ILLIT and CORTIS, and write their own. `
    + `${when} ${counts(i.quizzes, i.topics, 'groups')}, plus a daily quiz, a daily blind test and a weekly fandom leaderboard. `
    + 'No account is needed to play.';
}

/** OtakuQuiz: `series` are two series of the rail that have an indexable hub (the page names no series it does not cover). Long series names drop
 *  the closing sentence, then the two names, so the block stays within 60 words. */
export function animeHomeAnswer(i: HomeAnswerInput & { series: readonly string[] }): string {
  const when = i.asOf && i.quizzes !== null ? `As of ${monthOf(i.asOf)} it has` : 'It has';
  const build = (named: boolean, close: boolean): string => {
    const examples = named && i.series.length >= 2 ? `, from ${i.series[0]} to ${i.series[1]},` : '';
    return `${i.brand} is a free anime quiz site where fans play quizzes about their series${examples} and write their own. `
      + `${when} ${counts(i.quizzes, i.topics, 'series')}, a quiz of the day and a spoiler shield for what you have not watched or read.`
      + (close ? ' No account is needed to play.' : '');
  };
  const fits = (s: string): boolean => s.split(/\s+/).filter(Boolean).length <= 60;
  return [build(true, true), build(true, false), build(false, true)].find(fits) ?? build(false, false);
}
