// Audit 01 P2-9: the daily hub page at /daily. Server flag DAILY_HUB=1 (off by default): off, /daily redirects to today's quiz exactly as
// before (now through /daily/play); on, it is a page with the quiz and the blind test (and a link to Kpopdle where the hub serves it), the streak and a countdown.
import { DAILY_SONGS } from '@/lib/games/registry';

export function dailyHubOn(env: Record<string, string | undefined> = process.env): boolean {
  return env['DAILY_HUB'] === '1';
}

// SEO-LAUNCH-1 (lane C, owner 2026-11-23): this page owns the cluster "daily kpop quiz" (docs/seo/TARGETS.md). "Kpopdle" is not in its title, H1 or description: that name belongs to
// bunnyverse.org/kpopdle, and a second page on kpopquiz.org was competing for it. The page still links to Kpopdle in its list of games.
// UX-1 T7 (prototype C): "blind test" in two words (the glossary), and the page is "Today" (its crumb and its eyebrow, never the H1, so the phrase
// "daily K-pop quiz" stays shared by the title, the H1 and the description, rulebook 2.1). The prototype proposed "and Kpopdle" in the description;
// TARGETS.md row "daily kpop quiz" keeps that name out of it, so the description names the two games of kpopquiz.org.
export const DAILY_HUB_TITLE = 'Daily K-pop quiz and blind test';
export const DAILY_HUB_H1 = DAILY_HUB_TITLE;
export const DAILY_HUB_DESCRIPTION = 'Play the daily K-pop quiz and the daily blind test. One shared set a day for every fan, with your streak and a countdown to the next.';
/** The crumb and the eyebrow of the page (prototype C, T7). */
export const DAILY_HUB_NAME = 'Today';

const SMALL = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'] as const;
/** "ten": a count in words in running text, digits past twelve. */
export function countWord(n: number): string {
  return Number.isInteger(n) && n >= 0 && n < SMALL.length ? SMALL[n]! : String(n);
}

/** The answer block (kpopquiz-seo section 3): what the page is, and one number with its date. Real data or no number. The other games are named only
 *  when the page lists them: the daily blind test (its songs, DAILY_SONGS unless the page says null: no blind test on this build) and Kpopdle (only when the hub serves its page). */
export function dailyHubAnswer(f: { date: string; questions: number | null; songs?: number | null; kpopdle?: boolean }): string {
  const day = new Date(`${f.date}T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  const count = f.questions && f.questions > 0 ? ` On ${day}, it has ${f.questions} questions.` : '';
  const songs = f.songs === undefined ? DAILY_SONGS : f.songs;
  const bt = songs && songs > 0 ? `the daily blind test, ${countWord(songs)} song clips to name` : null;
  const dle = f.kpopdle ? 'Kpopdle, a guess-the-idol game on Bunnyverse' : null;
  const more = bt && dle ? ` Today also brings ${bt}, and ${dle}. All three change at midnight UTC.`
    : bt || dle ? ` Today also brings ${bt ?? dle}. Both change at midnight UTC.`
      : ' It changes at midnight UTC.';
  return `The daily K-pop quiz is one quiz that every fan plays on the same day.${count}${more} Keep your streak by playing one a day.`;
}

/** The status of the "Today's quiz" row: its real mean time ("1 min", from the home's "about 1 min"), else its questions, else nothing. */
export function todayQuizStatus(time: string | null, questions: number): string | null {
  const m = time ? /(\d+) min$/.exec(time) : null;
  if (m) return `${m[1]} min`;
  return questions > 0 ? `${questions} ${questions === 1 ? 'question' : 'questions'}` : null;
}
