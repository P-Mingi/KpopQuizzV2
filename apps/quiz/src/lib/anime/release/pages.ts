// ADSENSE-2 A3: which pages of OtakuQuiz stay in the index while Team quizzes are waiting. One definition, read by the series
// hub (robots) and the sitemap. Nothing pending (before the SQL, or after the last release): today's rule.

/** The 20 series of the 40 kept quizzes (ANIME-GARDER.csv): their hubs stay indexed whatever their count. */
export const KEPT_SERIES: readonly string[] = [
  'apothecary-diaries', 'attack-on-titan', 'bleach', 'blue-lock', 'chainsaw-man', 'death-note', 'demon-slayer', 'dragon-ball',
  'frieren', 'fullmetal-alchemist', 'haikyu', 'hunter-x-hunter', 'jojo', 'jujutsu-kaisen', 'my-hero-academia', 'naruto',
  'one-piece', 'solo-leveling', 'spy-x-family', 'tokyo-revengers',
];

/** The series with a written guide (lib/anime/guides). A hub joins the index with 3 released quizzes and its guide. */
export const GUIDE_SERIES: readonly string[] = [
  'apothecary-diaries', 'attack-on-titan', 'bleach', 'blue-lock', 'chainsaw-man', 'death-note', 'demon-slayer', 'dragon-ball',
  'frieren', 'fullmetal-alchemist', 'haikyu', 'hunter-x-hunter', 'jojo', 'jujutsu-kaisen', 'my-hero-academia', 'naruto',
  'one-piece', 'solo-leveling', 'spy-x-family', 'tokyo-revengers',
];

/** Released quizzes a series needs, with its guide, to join the kept ones. */
export const GUIDE_MIN_RELEASED = 3;

/**
 * Paths with Google clicks in the last 90 days (Search Console, the owner's export), as /q/{slug}, /{series}-quiz or
 * /{series}-trivia: never cut. An entry may be pasted as the export gives it (full URL, /anime/... or /...), see internalPath.
 * A quiz listed here also goes in v_keep of the SQL. Empty until the export is given.
 */
export const PATHS_WITH_CLICKS: ReadonlySet<string> = new Set<string>();

/** The internal path of a Search Console entry: no origin, no /anime base, no query, anchor or trailing slash. */
export function internalPath(entry: string): string {
  return entry.trim().replace(/^https?:\/\/[^/]+/i, '').replace(/[?#].*$/, '').replace(/\/+$/, '').replace(/^\/anime(?=\/)/, '');
}

/** True when the page at this internal path is among the entries with clicks, whatever their form. */
export function isClicked(path: string, clicked: ReadonlySet<string> = PATHS_WITH_CLICKS): boolean {
  for (const entry of clicked) if (internalPath(entry) === path) return true;
  return false;
}

/** The 50 trivia pages: noindex (owner, 2026-12-25), except those with clicks. False: they stay as before. */
export const CUT_TRIVIA_PAGES = true;

/**
 * The cut of the series hubs outside the kept ones (49 pages), on by the owner's waiver of 2026-12-25. It applies while quizzes
 * are pending: with none, every hub keeps the rule of its published count.
 */
export const CUT_SERIES_HUBS = true;

/** True when the hub /{slug}-quiz is indexed while quizzes are pending, with CUT_SERIES_HUBS on. */
export function keptHub(slug: string, released: number, guides: readonly string[] = GUIDE_SERIES, clicked: ReadonlySet<string> = PATHS_WITH_CLICKS): boolean {
  // A hub with nothing released is out, a kept series too, unless it has clicks.
  return isClicked(`/${slug}-quiz`, clicked) || (released > 0 && (KEPT_SERIES.includes(slug) || (released >= GUIDE_MIN_RELEASED && guides.includes(slug))));
}

/** True when the page /{slug}-trivia stays indexed. */
export function keptTrivia(slug: string, cut: boolean = CUT_TRIVIA_PAGES, clicked: ReadonlySet<string> = PATHS_WITH_CLICKS): boolean {
  return !cut || isClicked(`/${slug}-trivia`, clicked);
}

/** True while /trivia, the list of the trivia pages, is indexed: it needs one of them to stay (the sitemap lists it by the same pages). */
export function keptTriviaIndex(cut: boolean = CUT_TRIVIA_PAGES, clicked: ReadonlySet<string> = PATHS_WITH_CLICKS): boolean {
  return !cut || [...clicked].some((entry) => internalPath(entry).endsWith('-trivia'));
}
