// Audit 04 section 2.4 (owner validated): the pages with the most clicks keep the head they have on main (title, meta
// description, Open Graph and Twitter title and description) until the owner lifts them.
// Source: Search Console export of 2026-11-09, Web, 3 months; audit 04 section 2.4; the owner lifts a page by deleting its line.
// The lifting is one line at a time: delete a line, the page gets the audit 04 head at once. No click count belongs in this file.
// Wired in: group hubs (group-quiz-page.tsx), /quizzes, /blindtest and /q/ pages (quiz-title-overrides.ts) through frozen-heads.ts.
// The pages that no audit 04 template changes (the articles, the trivia pages) are listed too; the numbers are the ranks of the top 20.
//
// Lifted on the owner's decision of 2026-11-27 (the SEO-2 prompt, lot SEO-2B; merged from Thursday 3 December 2026, the "(2026)" titles before
// Sunday 20 December 2026), with the heads of audits A4 and A1 (lib/seo/hub-heads.ts and the audit 04 builders):
//   '/' 1 (A4-13: the description only, lib/seo/home-head.ts; the title stays), '/illit-quiz' 2 (A4-02, A4-05, A1-06), '/cortis-quiz' 3 (A1-04, A4-03),
//   '/seventeen-quiz' 5 (A4-09), '/stray-kids-quiz' 6 (A4-06), '/bts-quiz' 8 (A4-07), '/aespa-quiz' 12 (A4-02, A1-06),
//   '/twice-quiz' 17 (A4-02, A1-06), '/enhypen-quiz' 19 (A4-14: the discography wording of the builder),
//   '/quizzes' 15 (A4-11: the audit 04 browse head, so the page stops being a weaker twin of the home for "kpop quizzes").
// Still frozen: /babymonster-quiz and /q/babymonster-quiz wait for the owner's Search Console export E5 (A1-05, A4-08).

export const TOP_CLICKS_FROZEN: readonly string[] = [
  '/blindtest', // 4
  '/articles/guess-the-kpop-idol-guide', // 7
  '/q/babymonster-quiz', // 9
  '/cortis-trivia', // 10
  '/babymonster-quiz', // 11
  '/newjeans-quiz', // 13
  '/q/illit-quiz', // 14
  '/ateez-quiz', // 16
  '/ive-quiz', // 18
  '/q/cortis-quiz', // 20
];

/** The pages lifted by the owner's decision of 2026-11-27 (SEO-2B), for the tests and the IndexNow list of the deploy. */
export const LIFTED_2026_11_27: readonly string[] = [
  '/', '/illit-quiz', '/cortis-quiz', '/seventeen-quiz', '/stray-kids-quiz', '/bts-quiz', '/aespa-quiz', '/twice-quiz', '/enhypen-quiz', '/quizzes',
];

/** True when the path (no query, no trailing slash except "/") is on the list above. */
export function isTopClicksFrozen(path: string): boolean {
  return TOP_CLICKS_FROZEN.includes(path);
}
