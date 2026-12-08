// O1 audit 03 P2-3: two pieces of the Quiz JSON-LD of /q/[slug], pure so they are tested (quiz-jsonld.test.ts).

import { quizLastModified } from '@/lib/db/queries/quiz-explanations';
import { isSoloist, musicGroupEntity } from '@/lib/seo/wikidata';
import { CATCH_ALL_SLUG } from '@/lib/ux-v1/p3/model';

/** dateModified: the very value the sitemap gives this quiz as lastmod (creation, or the newest verified explanation when later). */
export function quizDateModified(createdAt: string, explainedAt: number | undefined): string {
  return quizLastModified(createdAt, explainedAt).toISOString();
}

/**
 * `about` of a quiz: the MusicGroup of the quiz, except for the General K-pop category, which is not a music group (no `about` then). Spread it into the JSON-LD object.
 * SEO-2 S3: the entity is the group itself, with its fetched Wikidata and Wikipedia items in `sameAs` (lib/seo/wikidata.ts, never a typed id), and no `url`: the old value was our own hub page,
 * which said that the group's address is a page of ours. A group with no fetched item is its name alone.
 */
export function quizAbout(groupSlug: string, groupName: string): { about?: Record<string, unknown> } {
  if (groupSlug === CATCH_ALL_SLUG) return {};
  return { about: musicGroupEntity(groupSlug, groupName) ?? { '@type': isSoloist(groupSlug) ? 'Person' : 'MusicGroup', name: groupName } };
}
