// The head of the kpopquiz.org home (title, Open Graph title, meta description). Owner, 2026-10-14: the quiz count is live (lib/stats/site-stats.ts),
// the same number the rest of the site prints, through atLeast; it said "380+" for 455 published quizzes.
// SEO-2B, A4-13 (owner's decision of 2026-11-27, merged from 3 December 2026): the title stays (10.46% CTR at 4.88); the description fits a phone (146
// characters with "620+", it was 156 and phones cut "No sign-up."), names the groups that carry the clicks (ILLIT, CORTIS, Stray Kids, BTS, BABYMONSTER) and
// the daily blind test of the home. CORTIS is written as the group writes it (lib/seo/official-name.ts). The count holds Team quizzes too, so the description
// says the quizzes are for fans of the groups, never that fans made all of them (check S2B-ADV-06; the answer block of lib/seo/home-answer.ts says the same).

/** `quizzes`: atLeast of the published quizzes ("620+"), or null when the stats cannot be read (no number is printed then). */
export function homeCopy(quizzes: string | null): { title: string; social: string; description: string } {
  const n = quizzes ? `${quizzes} ` : '';
  return {
    title: `K-pop Quiz - ${n}Free Fan-Made Quizzes for Every Group`,
    social: `K-pop Quiz - ${n}Free Fan-Made Quizzes | KpopQuiz`,
    description: `Play ${n}free K-pop quizzes for fans of ILLIT, CORTIS, Stray Kids, BTS, BABYMONSTER and every group, plus a daily K-pop blind test. No sign-up.`,
  };
}
