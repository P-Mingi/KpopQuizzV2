// UX-1 T7 (prototype C): the rows of the Today block, from what this build serves. Server side: the counts come from the games' own modules
// (DAILY_SONGS, the songs of the daily blind test; KPOPDLE_CLUES, the 8 columns of a Kpopdle guess), never typed into the copy.
import { KPOPDLE_CLUES } from '@/components/home/ux-v1/kpopdle-home';
import { DAILY_SONGS } from '@/lib/games/registry';

import type { TodayRow } from './today-block';

/** The quiz of the day (the home's read), the daily blind test, Kpopdle where the hub serves its page; a missing one is no row. */
export function todayRows(f: { quiz: { slug: string; title: string; status: string | null } | null; blindTest: boolean; kpopdleHref: string | null }): TodayRow[] {
  const rows: TodayRow[] = [];
  if (f.quiz) rows.push({ kind: 'quiz', title: "Today's quiz", sub: f.quiz.title, status: f.quiz.status, href: `/q/${f.quiz.slug}?daily=quiz&from=hub` });
  if (f.blindTest) rows.push({ kind: 'blindtest', title: "Today's song test", sub: 'Ten songs, same for everyone', status: `${DAILY_SONGS} songs`, href: '/blindtest?daily=true&from=hub' });
  if (f.kpopdleHref) rows.push({ kind: 'kpopdle', title: "Today's idol (Kpopdle)", sub: 'on Bunnyverse', status: `${KPOPDLE_CLUES} clues`, href: f.kpopdleHref, external: true });
  return rows;
}
