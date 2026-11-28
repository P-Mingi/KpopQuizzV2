// SEO-2B, A6-09 and A6-15 (rulebook 1.3): the "{Group} games" section of the hubs where searchers ask for the group's games.
// Evidence, Search Console export of 2026-11-27 (3 months), audit A6:
//   illit       5 "game(s)" queries, 65 clicks, 988 impressions ("illit games" 388, "illit game online" 236): over the 300 of rule 1.3;
//   cortis      6 queries, 95 clicks, 839 impressions ("cortis games" 340, "cortis game" 323): over the 300 too;
//   stray-kids  73 Stray Kids queries, 7,498 impressions; the result pages reward name the members, which member and guess the song (A6-09).
// Two separate changes (check S2B-G7):
//   - A6-09 asks only for the order: on GAMES_LEAD the section opens with the formats the result pages reward (name all the members, the
//     group blind test, which member are you). Stray Kids keeps its section where it was.
//   - A6-15 is the owner's decision between option A (keep the section, move it up to the first screen of the hub body; the audit's
//     default) and option B (/illit-games and /cortis-games). The owner has not chosen yet (docs/seo/OWNER-SEO-2.md): option A, the
//     default, is what is built, on GAMES_FIRST only (the two hubs over the bar), and the in-place playable blind test of option A is not
//     (a product and speed decision). If the owner picks B, a worker replaces this with the two pages and a TARGETS row.
// BABYMONSTER (260) and every other group stay under the bar: their section keeps its place and its order.

import type { GroupGame } from '@/lib/games/registry';

/** A6-09: the hubs whose games section opens with the formats first. */
export const GAMES_LEAD: ReadonlySet<string> = new Set(['illit', 'cortis', 'stray-kids']);

/** A6-15 option A (the audit's default, pending the owner's choice of A or B): the hubs whose games section comes first under the hero. */
export const GAMES_FIRST: ReadonlySet<string> = new Set(['illit', 'cortis']);

/** The props of HubGrowth for one hub: the section first (A6-15 option A), its formats first only (A6-09), or the tree as it was. */
export function gamesSectionProps(slug: string): { gamesLead: true } | { gamesFormatsFirst: true } | Record<string, never> {
  if (GAMES_FIRST.has(slug)) return { gamesLead: true };
  if (GAMES_LEAD.has(slug)) return { gamesFormatsFirst: true };
  return {};
}

const FORMAT_ORDER = ['name-all', 'blindtest', 'which-member', 'this-or-that', 'live', 'quizzes'];

/** The games of a lead hub, the formats first (A6-09); a key this list does not know keeps its place after them. */
export function leadWithFormats(games: readonly GroupGame[]): GroupGame[] {
  const rank = (k: string): number => { const i = FORMAT_ORDER.indexOf(k); return i < 0 ? FORMAT_ORDER.length : i; };
  return [...games].sort((a, b) => rank(a.key) - rank(b.key));
}
