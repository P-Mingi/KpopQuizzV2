// SEO-2B, A6-15 (owner option A, the audit's default: no /{group}-games page) and A6-09 (rulebook 1.3): on the hubs where searchers ask for the
// group's games, the "{Group} games" section moves up to the first screen of the hub body, right under the hero, and opens with the formats the
// result pages reward: name all the members, the group blind test, which member are you. The quiz list it links stays the hub's own list.
// Evidence, Search Console export of 2026-11-27 (3 months), audit A6:
//   illit       5 "game(s)" queries, 65 clicks, 988 impressions ("illit games" 388, "illit game online" 236): over the 300 of rule 1.3;
//   cortis      6 queries, 95 clicks, 839 impressions ("cortis games" 340, "cortis game" 323);
//   stray-kids  73 Stray Kids queries, 7,498 impressions; the results show name the members, which member and guess the song (A6-09).
// BABYMONSTER (260) and every other group stay under the bar: their section keeps its place and its order.

import type { GroupGame } from '@/lib/games/registry';

export const GAMES_LEAD: ReadonlySet<string> = new Set(['illit', 'cortis', 'stray-kids']);

const FORMAT_ORDER = ['name-all', 'blindtest', 'which-member', 'this-or-that', 'live', 'quizzes'];

/** The games of a lead hub, the formats first (A6-09); a key this list does not know keeps its place after them. */
export function leadWithFormats(games: readonly GroupGame[]): GroupGame[] {
  const rank = (k: string): number => { const i = FORMAT_ORDER.indexOf(k); return i < 0 ? FORMAT_ORDER.length : i; };
  return [...games].sort((a, b) => rank(a.key) - rank(b.key));
}
