// Run O1 twin (rule 18) of apps/quiz/src/app/(site)/quizzes/popular-this-week/page.tsx, rows 31c: copied by scripts/o1/twins-codemod.mjs; kpop modules imported, not copied.
import { AnimePopularMore } from '@/components/anime/popular-more';
import { PopularPage, popularMeta } from '@/components/quiz/popular-page';
import { ANIME_MIN_PLAYS_SHOWN } from '@/lib/anime/plays';
import { getPopularQuizzes } from '@/lib/db/queries/popular';
import { safeFetch } from '@/lib/error-handling';

import type { Metadata } from 'next';

/** Quizzes with ANIME_MIN_PLAYS_SHOWN plays in the week that the list needs to be indexed. */
const MIN_RANKED = 10;

// S2 #3: most played in the last 7 days. ISR 1 hour.
export const revalidate = 3600;
// ADSENSE-2 (thin pages): noindex, follow while the week is thin, and when the plays cannot be read. The page stays full either way.
export async function generateMetadata(): Promise<Metadata> {
  const week = await safeFetch(getPopularQuizzes('week', Date.now()), null, '[popular-week] metadata');
  const enough = (week?.rows.filter((r) => r.windowPlays >= ANIME_MIN_PLAYS_SHOWN).length ?? 0) >= MIN_RANKED;
  if (!enough) return { ...popularMeta('week'), robots: { index: false, follow: true } };
  return popularMeta('week');
}

export default function PopularThisWeekPage(): React.ReactElement {
  return <PopularPage window="week" more={<AnimePopularMore />} />;
}
