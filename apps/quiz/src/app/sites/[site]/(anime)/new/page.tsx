// Run O1 twin (rule 18) of apps/quiz/src/app/(site)/new/page.tsx, rows 32: copied by scripts/o1/twins-codemod.mjs; kpop modules imported, not copied.
import { getNewQuizzes } from '@/lib/db/queries/quizzes';
import { NEW_CAP, newWeekCut } from '@/lib/quiz/new-week';
import { InfiniteQuizList } from '@/components/home/infinite-quiz-list';
import { safeFetch } from '@/lib/error-handling';
import { DEFAULT_OG_IMAGE } from '@/lib/seo/og';

import { robotsFor } from '@/lib/site/indexing';

import type { Metadata } from 'next';

// ISR: refresh newest quiz list every 5 minutes.
export const revalidate = 300;

// BUNNYVERSE-CONTENT-1 (AdSense low value content, 2026-12-10): noindex, follow. Reason: a changing list of quiz titles with no text of its own (80 to 100 words live on 2026-12-12; the page of "most liked" had 16), the same quizzes are indexed on their series hubs and on /quizzes, and the page is in no sitemap. It stays playable and linked.
export const metadata: Metadata = {
  robots: robotsFor(false),
  title: 'New anime Quizzes',
  description: 'The newest fan-made anime quizzes just published, updated as they go live. Fresh trivia about your favorite series: be the first to play.',
  openGraph: {
    title: 'New anime Quizzes | OtakuQuiz',
    description: 'The newest fan-made anime quizzes just published.',
    url: '/new',
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: { card: 'summary_large_image' },
  alternates: { canonical: '/new' },
};

export default async function NewPage(): Promise<React.ReactElement> {
  // every quiz of the last 7 days in the server HTML (at least 10, at most 120): lib/quiz/new-week.ts
  const initialQuizzes = newWeekCut(await safeFetch(
    getNewQuizzes(0, NEW_CAP),
    [],
    '[new] getNewQuizzes',
  ), Date.now());

  return (
    <div className="py-6">
      <h1 className="text-xl font-medium text-primary mb-4">New quizzes</h1>
      {initialQuizzes.length > 0 ? (
        <InfiniteQuizList initialQuizzes={initialQuizzes} fetchUrl="/api/quizzes?tab=new" />
      ) : (
        <p className="text-sm text-secondary text-center py-8">No quizzes yet.</p>
      )}
    </div>
  );
}
