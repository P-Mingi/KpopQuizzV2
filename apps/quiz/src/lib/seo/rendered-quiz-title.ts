// SEO-2 R1-G5 (check:metadata-dupes; rulebook 1.5 and 2.3): the <title> a /q/ page renders, computed from a sitemap row with the page's own
// functions, so the duplicate-title guard of app/sitemap.ts compares what Google sees. The widened generic-title test (A7-01) can give two
// un-numbered generic creator titles of one group ("Katseye", "KATSEYE quiz") the same shown title ("KATSEYE members quiz"); with the same
// question count they render the same <title>. The sitemap then advertises one of them, as it already did for two equal raw titles.

import { quizShownTitle } from './quiz-meta';
import { isQuizHeadFrozen, quizPageTitle } from './quiz-title-overrides';
import { floorQuestionCount } from './quiz-floor';

/** The group columns the title reads (groups.name and fandom_name, as the quiz page reads them through getQuizBySlug). */
export interface TitleGroupRow { id: number; slug: string; name?: string | null; fandom_name?: string | null }

export interface TitleQuizRow {
  slug: string;
  title: string;
  quiz_type?: string | null;
  difficulty?: string | null;
  questions: unknown;
  question_count: number | null;
}

/**
 * The page part of the <title> of /q/{slug} (the layout adds the brand): quizShownTitle (the H1), then quizPageTitle with the page's question
 * count (the length of its questions; the question_count column only without them). Without its group row: the raw title and the count, the key
 * the sitemap used before.
 */
export function renderedQuizTitle(q: TitleQuizRow, g: TitleGroupRow | undefined): string {
  const count = floorQuestionCount(q.questions, q.question_count);
  if (!g?.name) return `${q.title}\u0000${count ?? ''}`;
  const shown = quizShownTitle({
    title: q.title, groupName: g.name, groupSlug: g.slug, fandomName: g.fandom_name ?? null,
    quizType: q.quiz_type ?? '', difficulty: q.difficulty ?? '', questions: q.questions, frozen: isQuizHeadFrozen(q.slug),
  });
  return quizPageTitle(q.slug, shown, count ?? 0, { name: g.name, slug: g.slug });
}
