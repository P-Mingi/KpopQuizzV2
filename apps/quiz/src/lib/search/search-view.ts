// UX-1 T1: what the /search page shows for one query, decided here (pure) so the tests read it without a render. The page
// (app/(site)/search/page.tsx) only reads the data and draws this model with the values of prototype C.

import { initials } from '@/lib/ux-v1/p3/model';

import { aliasKey, alsoKnownAs, bestMatch, findGroups } from './group-match';

import type { GroupHit, GroupMatch } from './group-match';
import type { SearchGroup } from './group-search';

/** A quiz as the result rows need it. */
export interface SearchQuiz {
  id: string;
  title: string;
  slug: string;
  playCount: number;
  groupSlug: string;
  groupName: string;
  color: string;
  textColor: string;
}

export interface SearchView {
  match: GroupMatch<SearchGroup>;
  /** The "Best match" card, its "Also known as" names, and whether an alias (not the name) found it. */
  best: { group: SearchGroup; aka: string[]; viaAlias: boolean } | null;
  /** The Groups rows (the best match is the card, not a row). */
  groups: SearchGroup[];
  /** "No KARA quiz yet": the group the query names exactly, when it has no quiz (a title match elsewhere, "Karakura", does not hide it). */
  noQuizYet: SearchGroup | null;
  quizzes: SearchQuiz[];
  /** "See all 33 BTS quizzes", under the rows, with a best match only. */
  seeAll: { group: SearchGroup; count: number } | null;
}

/** Rows a matched group gives to the Quizzes section, and the most rows the section shows. */
export const QUIZZES_PER_GROUP = 3;
export const QUIZ_ROWS = 6;
export const GROUP_ROWS = 6;

/** The groups whose quizzes the page reads: the best match alone, else the first two group hits with a quiz. */
export function groupsToRead(match: GroupMatch<SearchGroup>): SearchGroup[] {
  const best = bestMatch(match);
  if (best) return [best.group];
  return match.hits.slice(0, 2).map((h) => h.group).filter((g) => g.quizzes > 0);
}

/**
 * The view of one search: the group match, then the quiz rows (the top 3 of each matched group first, then the title matches of
 * the other groups), 6 at most. `byGroup` holds the published quizzes of the groups of groupsToRead, most played first; `byTitle` the title matches.
 */
export function searchView(groups: readonly SearchGroup[], query: string, byGroup: readonly SearchQuiz[], byTitle: readonly SearchQuiz[]): SearchView {
  const match = findGroups(groups, query, GROUP_ROWS + 1);
  const hit: GroupHit<SearchGroup> | null = bestMatch(match);
  const best = hit ? { group: hit.group, aka: alsoKnownAs(hit.group, hit.alias), viaAlias: hit.alias !== null && aliasKey(hit.group.name) !== aliasKey(query) } : null;

  const seen = new Set<string>();
  const rows: SearchQuiz[] = [];
  const take = (q: SearchQuiz): void => {
    if (seen.has(q.id) || rows.length >= QUIZ_ROWS) return;
    seen.add(q.id);
    rows.push(q);
  };
  for (const g of groupsToRead(match)) byGroup.filter((q) => q.groupSlug === g.slug).slice(0, QUIZZES_PER_GROUP).forEach(take);
  // The best match group shows its top 3 and "See all": its other title matches would only repeat the hub.
  byTitle.filter((q) => q.groupSlug !== best?.group.slug).forEach(take);

  const first = match.hits[0] ?? null;
  const noQuizYet = !best && first && first.kind === 'exact' && first.group.quizzes === 0 ? first.group : null;
  const shownOfBest = best ? rows.filter((q) => q.groupSlug === best.group.slug).length : 0;

  return {
    match,
    best,
    groups: match.hits.map((h) => h.group).filter((g) => g.slug !== best?.group.slug).slice(0, GROUP_ROWS),
    noQuizYet,
    quizzes: rows,
    seeAll: best && best.group.quizzes > shownOfBest ? { group: best.group, count: best.group.quizzes } : null,
  };
}

/** The label of a quiz's square: a short name as it is ("BTS", "IVE"), else a short abbreviation ("SVT"), else the initials. */
export function thumbLabel(g: { name: string; aliases?: readonly { alias: string; kind: string }[] }): string {
  const compact = g.name.replace(/[^A-Za-z0-9]/g, '');
  if (compact.length > 0 && compact.length <= 4) return compact.toUpperCase();
  const abbr = (g.aliases ?? []).find((a) => a.kind === 'abbr' && /^[A-Za-z0-9]{2,4}$/.test(a.alias));
  return abbr ? abbr.alias.toUpperCase() : initials(g.name);
}

/** "1 person matches "bangtan"", "3 people match "bangtan"". */
export function peopleLine(n: number, query: string): string {
  return n === 1 ? `1 person matches "${query}"` : `${n.toLocaleString('en-US')} people match "${query}"`;
}

/** "ARMY · 3rd gen · 33 quizzes" (a part the data does not hold is left out). */
export function bestSubline(g: SearchGroup): string {
  return [g.fandom, g.generation, `${g.quizzes.toLocaleString('en-US')} ${g.quizzes === 1 ? 'quiz' : 'quizzes'}`].filter(Boolean).join(' · ');
}

/** A Groups row's second line: "BLINK · Open the BLACKPINK quiz hub", or "No quiz yet". */
export function groupRowLine(g: SearchGroup): string {
  if (g.quizzes === 0) return 'No quiz yet';
  return [g.fandom, `Open the ${g.name} quiz hub`].filter(Boolean).join(' · ');
}

/** "4,074 plays", "1 play". */
export function playsLabel(n: number): string {
  return `${n.toLocaleString('en-US')} ${n === 1 ? 'play' : 'plays'}`;
}
