// COMMUNITY-1, lane C (CMC). When a community post is indexable (plan 10): one function, unit-tested, also read by the sitemap.
// Default: nothing in the community is indexable. A post becomes indexable only when all seven conditions hold.

import { wordsOf } from './doc-schema';

import type { AgeBand, ContentStatus } from './types';

export const INDEXABILITY_CONDITIONS = [
  'featured', 'adult_opt_in', 'long_enough', 'settled', 'title_cluster', 'spoiler_lyrics', 'flag_on',
] as const;
export type IndexCondition = (typeof INDEXABILITY_CONDITIONS)[number];

export const MIN_BODY_WORDS = 300;
export const SUMMARY_WORDS = { min: 40, max: 60 } as const;
export const MIN_AGE_DAYS = 7;

export interface IndexFacts {
  status: ContentStatus;
  /** `featured_at` is set (by a space admin, global admin or the owner). */
  featured: boolean;
  /** Comments locked by moderation (`locked_at` set). */
  lockedForModeration: boolean;
  authorKind: 'fan' | 'system';
  /** The author's band, or null when unknown. Only 18+ ever qualifies. Never shown to anyone. */
  authorBand: AgeBand | null;
  authorIsTeam: boolean;
  searchOptIn: boolean;
  /** Words of the body text (GIF blocks count 0). */
  wordCount: number;
  summary: string | null;
  createdAtMs: number;
  nowMs: number;
  openReports: number;
  /** The space is an anime space and the post carries a spoiler line. */
  animeSpoilerLine: boolean;
  /** A lyrics flag is open or was upheld on this post. */
  lyricsFlag: boolean;
  /** NET_COMMUNITY_INDEXING is on (and NET_COMMUNITY). */
  indexingOn: boolean;
}

export interface IndexVerdict {
  eligible: boolean;
  /** Conditions that fail. Condition 5 (the title cluster) never fails the post: it asks for a qualified SEO title instead. */
  failed: IndexCondition[];
  /** Condition 5: the fan's title names a cluster the site owns, so the SEO title gets a qualifier (the H1 stays the fan's). */
  qualifyTitle: boolean;
}

/** The queries a title may not take on its own (docs/seo/TARGETS.md): "{group} quiz", "{group} trivia", "kpop games" and kin. */
const CLUSTER_WORD = /^(?:the |a |best )?[a-z0-9]+(?: [a-z0-9]+){0,3} (?:quiz|quizzes|trivia|test|games|blindtest|blind test)$/;
const CLUSTER_EXACT = new Set(['kpop quiz', 'k pop quiz', 'kpop games', 'kpop trivia', 'kpop test', 'kpop blind test', 'blind test kpop', 'guess the kpop song', 'anime quiz', 'anime trivia']);

export function normaliseTitle(t: string): string {
  return t.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/** True when the fan's title, as a search query, is a cluster owned in TARGETS.md. */
export function titleIsCluster(title: string): boolean {
  const n = normaliseTitle(title);
  return CLUSTER_EXACT.has(n) || CLUSTER_WORD.test(n);
}

/** The seven conditions, in the order of plan 10. */
export function evaluateIndexability(f: IndexFacts, title: string): IndexVerdict {
  const failed: IndexCondition[] = [];
  if (!(f.featured && f.status === 'visible' && !f.lockedForModeration)) failed.push('featured');
  if (!(f.authorKind === 'fan' && !f.authorIsTeam && f.authorBand === '18p' && f.searchOptIn)) failed.push('adult_opt_in');
  const sw = f.summary ? wordsOf(f.summary) : 0;
  if (!(f.wordCount >= MIN_BODY_WORDS && sw >= SUMMARY_WORDS.min && sw <= SUMMARY_WORDS.max)) failed.push('long_enough');
  if (!(f.nowMs - f.createdAtMs >= MIN_AGE_DAYS * 86400_000 && f.openReports === 0)) failed.push('settled');
  if (f.animeSpoilerLine || f.lyricsFlag) failed.push('spoiler_lyrics');
  if (!f.indexingOn) failed.push('flag_on');
  return { eligible: failed.length === 0, failed, qualifyTitle: titleIsCluster(title) };
}

/**
 * What a page can check without the author's band: the stored `indexable` column (written by `cm_daily` from conditions 1 to 4
 * and 6, which include the band) plus the facts the row shows. Fail closed: a missing column is not indexable.
 */
export function rowIndexable(p: { indexable: boolean; featured: boolean; status: ContentStatus; locked: boolean; searchOptIn: boolean; authorKind: 'fan' | 'system' }, indexingOn: boolean): boolean {
  return indexingOn && p.indexable && p.featured && p.status === 'visible' && !p.locked && p.searchOptIn && p.authorKind === 'fan';
}

/** The SEO title, cut at a word, with a flair and space qualifier when the title names a cluster. The page title and the suffix the site adds
 *  (" | KpopQuiz") stay within 60 characters together: pass the suffix length, the cut is 60 minus it. */
export function seoTitle(title: string, qualify: boolean, spaceName: string, flair: string, suffixLength = 0): string {
  const max = 60 - suffixLength;
  const raw = qualify ? `${spaceName} ${flair.toLowerCase()}: ${title}` : title;
  if (raw.length <= max) return raw;
  const cut = raw.slice(0, max);
  const at = cut.lastIndexOf(' ');
  return (at > 30 - suffixLength ? cut.slice(0, at) : cut).replace(/[\s:,;-]+$/, '');
}

/** The Schema.org type of a featured post by flair (plan 10): Blog is a BlogPosting, the talk flairs a DiscussionForumPosting. */
export function postSchemaType(flair: string): 'BlogPosting' | 'DiscussionForumPosting' | null {
  if (flair === 'Blog') return 'BlogPosting';
  return ['Discussion', 'Question', 'Theory', 'Analysis'].includes(flair) ? 'DiscussionForumPosting' : null;
}
