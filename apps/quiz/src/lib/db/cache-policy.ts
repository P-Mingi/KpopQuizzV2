// FREE-VIABILITY (branch perf/free-viability). Shared TTLs for unstable_cache on
// PUBLIC server-render reads.
//
// The measured baseline (Supabase edge_logs, 24h): 75,651 API requests, 83.6%
// DYNAMIC (per-render Postgres hits), anon role 65%, nano CPU pinned at 50% with
// only 17/60 connections = COMPUTE saturation from read VOLUME, not the pooler.
// The mechanism: bot- and user-triggered ISR re-renders of ~500 crawlable URLs,
// each doing ~10-14 uncached public reads, so the crawl wave multiplies straight
// onto Postgres. Wrapping each per-render PUBLIC read in unstable_cache means the
// DB is touched once per TTL per cache key instead of once per render; shared-arg
// reads (getAllGroups, getFandomWarMap) collapse from once-per-hub to once total.
//
// RULE: only cookie-free, same-for-everyone reads live behind these TTLs. Anything
// session- or user-specific keeps createServerClient and is never cached here, so
// a signed-in user's own state is unchanged. The live social widgets already
// reconcile client-side on mount, so a baked count going up to `stats` seconds
// stale is the pre-existing, intended behaviour - not a regression.
import { SITE_ID } from '@/lib/site/registry';

export const CACHE_TTL = {
  /** Catalog + group facts that change rarely (group row, rosters, quiz link
   *  lists, related quizzes, trivia corpus). 6h. */
  catalog: 21600,
  /** Play-derived stats, social counts and leaderboards: tolerate ~1h staleness,
   *  and the live islands reconcile on mount. 1h (parity with today's page
   *  revalidate, so nothing becomes more stale than it already was). */
  stats: 3600,
  /** Play-derived blocks of the ISR pages with many addresses (group hubs, passports, personality): 3h. A page takes the SHORTEST
   *  revalidate of the caches it reads, so one entry under this tier brings the whole page back to that shorter time. What a visitor
   *  must see at once (a quiz published, edited or removed; a profile edit) comes from revalidatePath, not from this time. */
  slow: 10800,
} as const;

/**
 * The tag of the facts of a group no quiz changes: its name, its members, its songs. 'groups' is expired by every quiz published or
 * removed (lib/seo/quiz-freshness.ts), and a page carries the tags of all the caches it reads: a read of facts tagged 'groups' made
 * each new quiz regenerate every page that names a group.
 */
export const GROUP_FACTS_TAG = 'group-facts';

/**
 * COUTS-1: which entry of a cached read a page asks for. 'hub' is the one of the group hubs, with ownPageTags; the default is the shared one.
 *
 * A page carries the tags of every cache it reads. The hub of a group read its lists under 'quizzes' and 'groups', which every publish, edit and
 * removal of ANY quiz expires (lib/seo/quiz-freshness.ts): one new BTS quiz regenerated the 90 hubs. The same function also calls
 * revalidatePath('/bts-quiz'), and Next then reads again every cached entry the render of that address asks for (the path is a "soft tag" of each
 * entry, next/dist/server/lib/incremental-cache). So the hub of the quiz is as fresh as before, at once, and the other hubs keep their copy until
 * their own time. What another hub says about this group (its count under "Fans also play") follows within CACHE_TTL.slow.
 *
 * kpop only: the anime build serves its hubs from /sites/anime/<slug>-quiz, an address revalidatePath('/<slug>-quiz') does not reach, so its reads
 * keep the tags they had.
 */
export type CacheScope = 'shared' | 'hub';

/** Expired by nothing in the code: a tag to purge every hub by hand. */
export const OWN_PAGE_TAG = 'own-page';

export function ownPageTags(siteWide: readonly string[]): string[] {
  return SITE_ID === 'kpop' ? [OWN_PAGE_TAG] : [...siteWide];
}

/**
 * The cache tag of ONE quiz, by slug: its row (getQuizBySlug) and its explanations carry it, and onQuizChanged expires it. They no
 * longer carry 'quizzes', the tag of the lists, which every publish, edit and removal expires: one quiz changing used to drop the cached
 * row of every quiz, and the next crawl read them all again (outage of 2026-12-20).
 *
 * The slug can be the raw one of a URL (/q/<anything>), read before the quiz is known to exist, and Next writes the tags of a
 * page in a response header (x-next-cache-tags): a character outside ASCII, or a line break, makes that header invalid and the
 * page a 500 instead of a 404. So the slug is percent-encoded, which leaves a real slug (a-z, 0-9, hyphen) as it is, and cut
 * so that the tag stays far under Next's limit of 256 characters. Two very long slugs may then share a tag: the price is one
 * extra re-read, never a wrong page (the cache KEY holds the whole slug).
 */
/**
 * COUTS-1: the cache tag of the published quizzes of ONE group, by slug. The "Fans also play" rail of a kpop hub (getRelatedQuizzes, scope
 * 'hub') shows the top quiz of each related group and carries this tag for each of them; onQuizChanged expires it for the quiz's group when a
 * quiz appears or goes. Without it that rail, tagged 'own-page' only, kept a removed quiz for up to CACHE_TTL.slow: the page tag alone
 * (carryTags of the quiz tags) would have re-rendered the hub from the same cached rail.
 */
export function groupQuizzesTag(groupSlug: string): string {
  return `group-quizzes:${quizTag(groupSlug).slice('quiz:'.length)}`;
}

export function quizTag(slug: string): string {
  let safe: string;
  try {
    safe = encodeURIComponent(slug);
  } catch {
    // A lone surrogate (half of a character) makes encodeURIComponent throw: it is replaced, never a crash for a tag.
    safe = encodeURIComponent(slug.replace(/[\uD800-\uDFFF]/g, "\uFFFD"));
  }
  return `quiz:${safe.slice(0, 200)}`;
}
