// Audit 04 section 2.4: the heads of the frozen top pages are exactly what main rendered before audit 04 (4d865c7). These are
// main's builders, kept under a legacy name and used for a frozen path only; the list is top-clicks-freeze.ts. Pure, so the tests
// can pin them for fixture data. Delete a line in the list and the page gets the audit 04 builder (group-meta.ts, index-pages-meta.ts),
// or the head audit A4 wrote for it (hub-heads.ts).
// SEO-2B (owner's decision of 2026-11-27, merged from 3 December 2026): the hubs lifted from the list lose their legacy wording here; the hubs still frozen
// keep main's wording, and their count is the published count the hub body prints (lib/seo/hub-count.ts, the S5 follow-up of requests/SEO2.md), through
// the shared atLeast helper (rulebook 4.2: one value per page).

import { atLeast } from '@/lib/stats/site-stats';
import { groupHubDescription, groupHubTitle, type GroupMetaInput } from './group-meta';
import { isTopClicksFrozen } from './top-clicks-freeze';
import type { PageMeta } from './index-pages-meta';

interface LegacyHubOverride { title: string; hook: string }

/** Main's per-group hub wordings (CTR sprint), as they were before audit 04 P1-1, for the hubs still frozen. */
const LEGACY_HUB_OVERRIDES: Readonly<Record<string, LegacyHubOverride>> = {
  babymonster: { title: 'BABYMONSTER Quiz: Free Tests for the YG Rookies', hook: "Test your knowledge of BABYMONSTER's members, songs, and eras" },
};

/** `quiz_count`: the count the page prints, the published list of the hub when it was read (generateGroupQuizMetadata passes it), else the counter. */
export interface HubHeadGroup { slug: string; name: string; fandom_name: string | null | undefined; quiz_count: number }

/** Main's group hub title and description (before audit 04 P1-1), every count through atLeast. `category`: the General K-pop category branch. */
export function legacyGroupHubMeta(group: HubHeadGroup, category: boolean, topicsText: string): PageMeta {
  const o = LEGACY_HUB_OVERRIDES[group.slug];
  const n = group.quiz_count;
  const c = atLeast(n);
  const title = o?.title ?? (n >= 2 ? `${group.name} Quiz: ${c} Free Fan-Made Tests` : `${group.name} Quiz: Free Fan-Made Trivia Test`);
  const description = category
    ? `Play ${c} free ${group.name} quizzes by topic: ${topicsText}. No sign-up.`
    : o
    ? `Play ${c} free ${group.name} quizzes made by fans. ${o.hook}. Start now, no sign-up.`
    : n >= 2
    ? `Play ${c} free ${group.name} quizzes made by fans. Test your knowledge of ${group.name}'s members, songs, eras, and history, then prove you are a real ${group.fandom_name}.`
    : `Play the free ${group.name} quiz made by fans. Test your knowledge of ${group.name}'s members, songs, eras, and history, then prove you are a real ${group.fandom_name}.`;
  return { title, description };
}

/**
 * The title and description of a hub: main's for a frozen /{slug}-quiz, else audit 04's. `fresh` is the audit 04 result for a group
 * (the category branch included), passed in so this module does not import the React page.
 */
export function groupHubHead(group: HubHeadGroup, category: boolean, topicsText: string, fresh: PageMeta): PageMeta {
  return isTopClicksFrozen(`/${group.slug}-quiz`) ? legacyGroupHubMeta(group, category, topicsText) : fresh;
}

/** Re-export so a caller builds the audit 04 pair in one place. */
export function freshGroupHubMeta(input: GroupMetaInput): PageMeta {
  return { title: groupHubTitle(input), description: groupHubDescription(input) };
}

/** Main's /quizzes head. `countLabel` is "450+ " (with its space) or "". */
export function legacyQuizzesMeta(countLabel: string): PageMeta {
  return {
    title: `K-pop Quizzes: ${countLabel}Free Fan-Made Tests`,
    description: `Browse ${countLabel}free K-pop quizzes made by fans. Filter by group or type, sort by trending, newest, or most played, and test your bias knowledge now.`,
  };
}

/** Main's /blindtest head. `line` is the catalog line ("450+ songs across 80+ groups" or the fallback). */
export function legacyBlindtestHead(line: string): { title: string; description: string; ogTitle: string; ogDescription: string; ogImageSubtitle: string } {
  const title = 'K-pop Blind Test - Guess the Song from a Clip';
  return {
    title,
    description: `Play the free K-pop blind test: hear a 10-second clip and guess the song. ${line}, from every generation. No sign-up.`,
    ogTitle: title,
    ogDescription: `Listen to a 10-second clip and guess the K-pop song. ${line}, every generation.`,
    ogImageSubtitle: `Guess the song from a 10-second clip. ${line}.`,
  };
}
