import { unstable_cache } from 'next/cache';

import { createServiceRoleClient, createPublicReadClient } from '@/lib/supabase/server';
import { CACHE_TTL, quizTag, ownPageTags } from '@/lib/db/cache-policy';
import { avgScorePct } from '@/lib/quiz/scoring';
import { SITE } from '@/lib/site/registry';
import { forSite } from '@/lib/site/scope';
import { recordedPhotoOrNull } from '@/lib/ux-v1/a0/unrecorded-photos';
import { listed, quizPage } from '@/lib/anime/release/state';

import type { QuizCardData, QuizWithGroup } from '@/lib/db/types';
import type { SiteId } from '@/lib/site/types';
import type { CacheScope } from '@/lib/db/cache-policy';

// M1.14: first_question is a JSON projection of the first question's PROMPT
// text (questions->0->>question) for the desktop hover preview. Same query, no
// extra round trip; adds ~50 bytes/card (avg 47 chars, p95 82). Spoiler-safe:
// answers/options/clues/fun_fact are sibling keys and are never projected.
const QUIZ_CARD_SELECT = `
  id, title, slug, quiz_type, difficulty, language, play_count, total_score_sum, total_completions, like_count, question_count, created_at, cover_image_url,
  first_question:questions->0->>question,
  groups!inner (name, slug, display_color, text_color, fandom_name, logo_url),
  profiles!quizzes_creator_id_fkey!inner (username, avatar_url, avatar_bg, avatar_text, xp)
`;

/** M1.14: trim + truncate a first-question prompt for the hover teaser. */
export const TEASER_MAX = 120;
export function teaserText(raw: string | null | undefined): string | undefined {
  const t = (raw ?? '').trim();
  return t ? t.slice(0, TEASER_MAX) : undefined;
}

const QUIZ_FULL_SELECT = `
  *,
  groups!inner (name, slug, display_color, text_color, fandom_name, logo_url),
  profiles!quizzes_creator_id_fkey!inner (username, avatar_url, avatar_bg, avatar_text, xp)
`;

interface RawQuizRow {
  id: string;
  title: string;
  slug: string;
  quiz_type: string;
  difficulty: string;
  language?: string;
  play_count: number;
  total_score_sum: number;
  total_completions: number;
  like_count: number;
  question_count: number;
  created_at: string;
  cover_image_url: string | null;
  questions?: unknown[];
  first_question?: string | null;
  groups: { name: string; slug: string; display_color: string; text_color: string; fandom_name: string; logo_url: string | null };
  profiles: { username: string; avatar_url: string | null; avatar_bg: string; avatar_text: string; xp?: number | null };
  [key: string]: unknown;
}

function toQuizCardData(row: RawQuizRow): QuizCardData {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    quiz_type: row.quiz_type as QuizCardData['quiz_type'],
    difficulty: row.difficulty as QuizCardData['difficulty'],
    language: (row.language as QuizCardData['language']) ?? 'en',
    play_count: row.play_count,
    total_score_sum: row.total_score_sum,
    total_completions: row.total_completions,
    like_count: row.like_count ?? 0,
    created_at: row.created_at,
    group_name: row.groups.name,
    group_slug: row.groups.slug,
    display_color: row.groups.display_color,
    text_color: row.groups.text_color,
    logo_url: row.groups.logo_url,
    fandom_name: row.groups.fandom_name,
    creator_username: row.profiles.username,
    creator_avatar_url: row.profiles.avatar_url,
    creator_avatar_bg: row.profiles.avatar_bg,
    creator_avatar_text: row.profiles.avatar_text,
    creator_xp: row.profiles.xp ?? null,
    question_count: row.question_count ?? 0,
    // SEO-2 P1 (A7-04): a cover that names a file of public/idols (no recorded source) is read as no cover, so no card draws it.
    cover_image_url: recordedPhotoOrNull(row.cover_image_url),
    first_question: teaserText(row.first_question),
  };
}

/**
 * Fetch published card data for a set of quiz ids (S2 popular pages). Order is
 * not guaranteed by the DB; the caller re-sorts. Reuses QUIZ_CARD_SELECT so
 * first_question rides along for the M1.14 hover teaser.
 */
export async function getQuizCardsByIds(ids: string[]): Promise<QuizCardData[]> {
  if (ids.length === 0) return [];
  const supabase = createPublicReadClient();
  const { data } = await forSite(supabase
    .from('quizzes')
    .select(QUIZ_CARD_SELECT))
    .in('id', ids)
    .eq('status', 'published');
  return (await listed((data ?? []) as unknown as RawQuizRow[])).map(toQuizCardData);
}

// FREE-VIABILITY: the quiz-row read behind /q/[slug]. Called TWICE per page
// (generateMetadata + the page body), so caching by slug collapses that into one
// DB read AND lets a crawl wave on the same URL share the row within the TTL. This
// is the top table in the baseline (/rest/v1/quizzes 17,548 GET). Kept at the
// stats TTL (1h) so a creator's edit still surfaces within the hour, exactly as
// today's hourly page revalidate did. Tag: the quiz's own (quizTag), which onQuizChanged expires when THIS quiz changes. Not
// 'quizzes': every publish, edit or removal of any quiz expires that one, and it used to drop the cached row of every quiz.
export function getQuizBySlug(slug: string): Promise<QuizWithGroup | null> {
  return unstable_cache(() => readQuizBySlug(slug), ['db:quizzes:getQuizBySlug:v1', slug], { revalidate: CACHE_TTL.stats, tags: [quizTag(slug)] })();
}

async function readQuizBySlug(slug: string): Promise<QuizWithGroup | null> {
    const supabase = createPublicReadClient();

    const { data, error } = await forSite(supabase
      .from('quizzes')
      .select(QUIZ_FULL_SELECT))
      .eq('slug', slug)
      .eq('status', 'published')
      .single();

    if (error) {
      if (error.code === 'PGRST116') return null;
      throw new Error(`Failed to fetch quiz: ${error.message}`);
    }

    const row = data as unknown as RawQuizRow;
    return {
      ...data,
      // SEO-2 P1 (A7-04): the page, its embed and its share sheet never draw a cover that names a file of public/idols (no recorded source).
      cover_image_url: recordedPhotoOrNull(row.cover_image_url),
      group_name: row.groups.name,
      group_slug: row.groups.slug,
      display_color: row.groups.display_color,
      text_color: row.groups.text_color,
      logo_url: row.groups.logo_url,
      fandom_name: row.groups.fandom_name,
      creator_username: row.profiles.username,
      creator_avatar_url: row.profiles.avatar_url,
      creator_avatar_bg: row.profiles.avatar_bg,
      creator_avatar_text: row.profiles.avatar_text,
      creator_xp: row.profiles.xp ?? null,
    } as QuizWithGroup;
}

export async function getQuizById(id: string): Promise<QuizWithGroup | null> {
  const supabase = createPublicReadClient();

  const { data, error } = await forSite(supabase
    .from('quizzes')
    .select(QUIZ_FULL_SELECT))
    .eq('id', id)
    .eq('status', 'published')
    .single();

  if (error) {
    if (error.code === 'PGRST116') return null;
    throw new Error(`Failed to fetch quiz: ${error.message}`);
  }

  const row = data as unknown as RawQuizRow;
  return {
    ...data,
    group_name: row.groups.name,
    group_slug: row.groups.slug,
    display_color: row.groups.display_color,
    text_color: row.groups.text_color,
    logo_url: row.groups.logo_url,
    fandom_name: row.groups.fandom_name,
    creator_username: row.profiles.username,
    creator_avatar_url: row.profiles.avatar_url,
    creator_avatar_bg: row.profiles.avatar_bg,
    creator_avatar_text: row.profiles.avatar_text,
    creator_xp: row.profiles.xp ?? null,
  } as QuizWithGroup;
}

export async function getAllQuizzes(offset: number, limit: number): Promise<QuizCardData[]> {
  const supabase = createPublicReadClient();

  const { data, error } = await quizPage<RawQuizRow>(forSite(supabase
    .from('quizzes')
    .select(QUIZ_CARD_SELECT))
    .eq('status', 'published')
    .order('play_count', { ascending: false }), offset, limit);

  if (error) throw new Error(`Failed to fetch all quizzes: ${error.message}`);
  return (data as unknown as RawQuizRow[]).map(toQuizCardData);
}

export type BrowseSort = 'trending' | 'new' | 'most_played' | 'top_rated';

export interface BrowseQuizzesParams {
  groupId?: number | null;
  quizType?: string | null;
  language?: string | null;
  sort?: BrowseSort;
  offset: number;
  limit: number;
}

/**
 * Combined browse query for /quizzes - group + type + sort in one call.
 * Single source of truth shared by the SSR page and the /api/quizzes route so
 * server render and client load-more never diverge.
 */
// FREE-VIABILITY: shared by the /quizzes SSR page, the home browse rails and the
// /api/quizzes load-more route, so the same params are requested repeatedly under
// the crawl wave. unstable_cache keys on the params object, so each distinct
// filter/sort/page is one hot entry for the TTL. stats TTL (1h) - the catalog is
// public and the 30-day "trending" window does not need sub-hour precision.
export const getBrowseQuizzes = unstable_cache(
  fetchBrowseQuizzes,
  ['db:quizzes:getBrowseQuizzes:v1'],
  { revalidate: CACHE_TTL.stats, tags: ['quizzes'] },
);

async function fetchBrowseQuizzes({
  groupId = null,
  quizType = null,
  language = null,
  sort = 'trending',
  offset,
  limit,
}: BrowseQuizzesParams): Promise<QuizCardData[]> {
  // Public catalog browse - cookie-free so home/quizzes pages stay ISR-cacheable.
  const supabase = createPublicReadClient();

  let query = forSite(supabase
    .from('quizzes')
    .select(QUIZ_CARD_SELECT))
    .eq('status', 'published');

  if (groupId != null) query = query.eq('group_id', groupId);
  if (quizType) query = query.eq('quiz_type', quizType);
  if (language) query = query.eq('language', language);

  switch (sort) {
    case 'new':
      query = query.order('created_at', { ascending: false });
      break;
    case 'most_played':
      query = query.order('play_count', { ascending: false });
      break;
    case 'trending': {
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
      query = query.gte('created_at', thirtyDaysAgo).order('play_count', { ascending: false });
      break;
    }
    case 'top_rated':
    default:
      // Pull a popular slice, then rank by avg score client-side below.
      query = query.order('play_count', { ascending: false });
      break;
  }

  const { data, error } = await quizPage<RawQuizRow>(query, offset, limit);
  if (error) throw new Error(`Failed to fetch browse quizzes: ${error.message}`);

  const cards = (data as unknown as RawQuizRow[]).map(toQuizCardData);

  if (sort === 'top_rated') {
    cards.sort((a, b) => {
      return (avgScorePct(b, true) ?? 0) - (avgScorePct(a, true) ?? 0);
    });
  }

  return cards;
}

/**
 * Q-B2: real published-quiz counts per language, for the browse filter. Only
 * languages that actually exist are returned (so the filter never offers an
 * empty option), ordered most-common first. English is always the majority and
 * is handled as the "All / default" case by the caller.
 */
export async function getLanguageCounts(): Promise<{ language: string; count: number }[]> {
  const supabase = createPublicReadClient();
  // Pull just the language column for published quizzes and tally in JS. The set
  // is small (hundreds of rows) and this avoids an RPC for a group-by count.
  const { data, error } = await forSite(supabase
    .from('quizzes')
    .select('language'))
    .eq('status', 'published');
  if (error) throw new Error(`Failed to fetch language counts: ${error.message}`);

  const tally = new Map<string, number>();
  for (const row of (data ?? []) as { language: string | null }[]) {
    const lang = row.language ?? 'en';
    tally.set(lang, (tally.get(lang) ?? 0) + 1);
  }
  return [...tally.entries()]
    .map(([language, count]) => ({ language, count }))
    .sort((a, b) => b.count - a.count);
}

export async function getTrendingQuizzes(offset: number, limit: number): Promise<QuizCardData[]> {
  const supabase = createPublicReadClient();

  // Try last 7 days first
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await quizPage<RawQuizRow>(forSite(supabase
    .from('quizzes')
    .select(QUIZ_CARD_SELECT))
    .eq('status', 'published')
    .gte('created_at', sevenDaysAgo)
    .order('play_count', { ascending: false }), offset, limit);

  if (error) throw new Error(`Failed to fetch trending quizzes: ${error.message}`);

  // If fewer than limit from 7 days, try 30 days
  if ((data as unknown[]).length < limit && offset === 0) {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const { data: extendedData, error: extendedError } = await forSite(supabase
      .from('quizzes')
      .select(QUIZ_CARD_SELECT))
      .eq('status', 'published')
      .gte('created_at', thirtyDaysAgo)
      .order('play_count', { ascending: false })
      .range(offset, offset + limit - 1);

    if (extendedError) throw new Error(`Failed to fetch trending quizzes: ${extendedError.message}`);
    return (extendedData as unknown as RawQuizRow[]).map(toQuizCardData);
  }

  return (data as unknown as RawQuizRow[]).map(toQuizCardData);
}

export async function getNewQuizzes(offset: number, limit: number): Promise<QuizCardData[]> {
  const supabase = createPublicReadClient();

  const { data, error } = await quizPage<RawQuizRow>(forSite(supabase
    .from('quizzes')
    .select(QUIZ_CARD_SELECT))
    .eq('status', 'published')
    .order('created_at', { ascending: false }), offset, limit);

  if (error) throw new Error(`Failed to fetch new quizzes: ${error.message}`);
  return (data as unknown as RawQuizRow[]).map(toQuizCardData);
}

export async function getHardestQuizzes(offset: number, limit: number): Promise<QuizCardData[]> {
  const supabase = createPublicReadClient();

  const { data, error } = await quizPage<RawQuizRow>(forSite(supabase
    .from('quizzes')
    .select(QUIZ_CARD_SELECT))
    .eq('status', 'published')
    .gte('total_completions', 10)
    .order('difficulty', { ascending: false })
    .order('total_completions', { ascending: false }), offset, limit);

  if (error) throw new Error(`Failed to fetch hardest quizzes: ${error.message}`);

  // Sort by avg score ascending client-side (Supabase can't do computed column sorting)
  const cards = (data as unknown as RawQuizRow[]).map(toQuizCardData);
  cards.sort((a, b) => (avgScorePct(a, true) ?? 50) - (avgScorePct(b, true) ?? 50));

  return cards;
}

export async function getMostLikedQuizzes(offset: number, limit: number): Promise<QuizCardData[]> {
  const supabase = createPublicReadClient();

  const { data, error } = await quizPage<RawQuizRow>(forSite(supabase
    .from('quizzes')
    .select(QUIZ_CARD_SELECT))
    .eq('status', 'published')
    .gt('like_count', 0)
    .order('like_count', { ascending: false })
    .order('play_count', { ascending: false }), offset, limit);

  if (error) throw new Error(`Failed to fetch most liked quizzes: ${error.message}`);
  return (data as unknown as RawQuizRow[]).map(toQuizCardData);
}

// FREE-VIABILITY: the per-group quiz lists (group hub popular+newest strips, quiz
// page "more quizzes"). Cookie-free public read; cached at the stats TTL (1h) so a
// newly published quiz still appears within the hour, keyed by (groupId,tab,page).
const sharedByGroup = unstable_cache(
  fetchQuizzesByGroup,
  ['db:quizzes:getQuizzesByGroup:v1'],
  { revalidate: CACHE_TTL.stats, tags: ['quizzes'] },
);

/** The same lists for the group's own hub (CacheScope, lib/db/cache-policy.ts). */
const hubByGroup = unstable_cache(
  fetchQuizzesByGroup,
  ['db:quizzes:getQuizzesByGroup:hub:v1'],
  { revalidate: CACHE_TTL.slow, tags: ownPageTags(['quizzes']) },
);

export function getQuizzesByGroup(groupId: number, tab: 'popular' | 'newest' | 'most_liked' | 'hardest', offset: number, limit: number, scope: CacheScope = 'shared'): Promise<QuizCardData[]> {
  return (scope === 'hub' ? hubByGroup : sharedByGroup)(groupId, tab, offset, limit);
}

async function fetchQuizzesByGroup(
  groupId: number,
  tab: 'popular' | 'newest' | 'most_liked' | 'hardest',
  offset: number,
  limit: number,
): Promise<QuizCardData[]> {
  const supabase = createPublicReadClient();

  let query = forSite(supabase
    .from('quizzes')
    .select(QUIZ_CARD_SELECT))
    .eq('status', 'published')
    .eq('group_id', groupId);

  if (tab === 'popular') {
    query = query.order('play_count', { ascending: false });
  } else if (tab === 'newest') {
    query = query.order('created_at', { ascending: false });
  } else if (tab === 'most_liked') {
    query = query.gt('like_count', 0).order('like_count', { ascending: false }).order('play_count', { ascending: false });
  } else {
    query = query.gte('total_completions', 10).order('difficulty', { ascending: false });
  }

  const { data, error } = await quizPage<RawQuizRow>(query, offset, limit);

  if (error) throw new Error(`Failed to fetch group quizzes: ${error.message}`);

  const cards = (data as unknown as RawQuizRow[]).map(toQuizCardData);

  if (tab === 'hardest') {
    cards.sort((a, b) => (avgScorePct(a, true) ?? 50) - (avgScorePct(b, true) ?? 50));
  }

  return cards;
}

// SEO phase 1, PR 16b: the cards of given quizzes (the next quizzes of a General K-pop theme page), published
// only, in the order asked. Cached at the stats TTL like the group lists, keyed by the slug list.
export const getQuizCardsBySlugs = unstable_cache(
  async (slugs: string[]): Promise<QuizCardData[]> => {
    if (slugs.length === 0) return [];
    const { data, error } = await forSite(createPublicReadClient()
      .from('quizzes')
      .select(QUIZ_CARD_SELECT))
      .eq('status', 'published')
      .in('slug', slugs);
    if (error) throw new Error(`Failed to fetch quiz cards: ${error.message}`);
    const bySlug = new Map((await listed(data as unknown as RawQuizRow[])).map(toQuizCardData).map((c) => [c.slug, c]));
    return slugs.map((s) => bySlug.get(s)).filter((c): c is QuizCardData => c !== undefined);
  },
  ['db:quizzes:getQuizCardsBySlugs:v1'],
  { revalidate: CACHE_TTL.stats, tags: ['quizzes'] },
);

/**
 * Lightweight {slug, title} list of EVERY published quiz in a group, ordered by
 * popularity. Used to expose crawlable <a href="/q/{slug}"> links for all of a
 * group's quizzes (SEO Fix 3 - internal linking) without loading full card data.
 */
// FREE-VIABILITY: the noscript crawl list of EVERY quiz slug in a group. Read on
// every group hub render; the slug list changes rarely, so it holds the catalog
// TTL (6h). Cookie-free public read.
export const getGroupQuizLinks = unstable_cache(
  fetchGroupQuizLinks,
  ['db:quizzes:getGroupQuizLinks:v1'],
  { revalidate: CACHE_TTL.catalog, tags: ['quizzes'] },
);

async function fetchGroupQuizLinks(
  groupId: number,
): Promise<Array<{ slug: string; title: string }>> {
  const supabase = createPublicReadClient();

  const { data, error } = await forSite(supabase
    .from('quizzes')
    .select('slug, title'))
    .eq('status', 'published')
    .eq('group_id', groupId)
    .order('play_count', { ascending: false });

  if (error) return [];
  return listed((data ?? []) as Array<{ slug: string; title: string }>);
}

export async function getQuizzesByCreator(
  creatorId: string,
  offset: number,
  limit: number,
): Promise<QuizCardData[]> {
  const supabase = createPublicReadClient();

  const { data, error } = await quizPage<RawQuizRow>(forSite(supabase
    .from('quizzes')
    .select(QUIZ_CARD_SELECT))
    .eq('status', 'published')
    .eq('creator_id', creatorId)
    .order('created_at', { ascending: false }), offset, limit);

  if (error) throw new Error(`Failed to fetch creator quizzes: ${error.message}`);
  return (data as unknown as RawQuizRow[]).map(toQuizCardData);
}

export async function getQuizzesByDifficulty(
  difficulty: 'easy' | 'medium' | 'hard',
  offset: number,
  limit: number,
): Promise<QuizCardData[]> {
  const supabase = createPublicReadClient();

  const { data, error } = await quizPage<RawQuizRow>(forSite(supabase
    .from('quizzes')
    .select(QUIZ_CARD_SELECT))
    .eq('status', 'published')
    .eq('difficulty', difficulty)
    .order('play_count', { ascending: false }), offset, limit);

  if (error) throw new Error(`Failed to fetch ${difficulty} quizzes: ${error.message}`);
  return (data as unknown as RawQuizRow[]).map(toQuizCardData);
}

export async function getQuizzesByYear(
  year: number,
  offset: number,
  limit: number,
): Promise<QuizCardData[]> {
  const supabase = createPublicReadClient();

  const { data, error } = await quizPage<RawQuizRow>(forSite(supabase
    .from('quizzes')
    .select(QUIZ_CARD_SELECT))
    .eq('status', 'published')
    .gte('created_at', `${year}-01-01`)
    .lt('created_at', `${year + 1}-01-01`)
    .order('created_at', { ascending: false }), offset, limit);

  if (error) throw new Error(`Failed to fetch ${year} quizzes: ${error.message}`);
  return (data as unknown as RawQuizRow[]).map(toQuizCardData);
}

export async function getQuizzesByType(
  quizType: 'multiple_choice' | 'true_false' | 'guess_from_clues',
  offset: number,
  limit: number,
): Promise<QuizCardData[]> {
  const supabase = createPublicReadClient();

  const { data, error } = await quizPage<RawQuizRow>(forSite(supabase
    .from('quizzes')
    .select(QUIZ_CARD_SELECT))
    .eq('status', 'published')
    .eq('quiz_type', quizType)
    .order('play_count', { ascending: false }), offset, limit);

  if (error) throw new Error(`Failed to fetch ${quizType} quizzes: ${error.message}`);
  return (data as unknown as RawQuizRow[]).map(toQuizCardData);
}

// FREE-VIABILITY: the home Quiz of the Day. This used to call the ensure_daily_quiz
// WRITE RPC on every render (329 calls/24h, 38% failing under nano load) - a DB
// write on every home request. That write moved to /api/cron/ensure-daily-quiz
// (daily, idempotent); this function is now a pure READ, wrapped in unstable_cache
// so the home reads it from the data cache instead of hitting the DB per render.
// The `today` arg IS the cache key, so the pick rolls over at the UTC date change
// and is cached for the stats TTL within the day. If the cron has not published
// today's bank quiz yet (brief post-midnight window), the deterministic rotation
// fallback covers it - a valid QOTD, no write, no blank slot.
//
// Run O1 (K1): one quiz of the day per site. `site` defaults to this build's site; the reads go through forSite (a no-op on
// the kpop build while SITE_SCOPE is off, so kpop sends today's queries; the anime build always filters on site_id).
export async function getQuizOfTheDay(site: SiteId = SITE.id): Promise<QuizCardData | null> {
  const today = new Date().toISOString().split('T')[0]!;
  return getQuizOfTheDayForDate(today, site);
}

// Audit 01 P0-4: the published pick of the day is cached for the stats TTL (the cron busts the `quizzes` tag at 23:50 UTC, once
// tomorrow's quiz is published); the replay FALLBACK is cached for 5 minutes at most, so a pick published late shows up fast and a
// fallback is never kept for an hour.
const FALLBACK_TTL = 300;

const getPublishedQotdForDate = unstable_cache(
  async (today: string, site: SiteId): Promise<QuizCardData | null> => {
    const admin = createServiceRoleClient();
    const { data, error } = await forSite(admin
      .from('quizzes')
      .select(QUIZ_CARD_SELECT), site)
      .eq('status', 'published')
      .eq('is_quiz_of_the_day', true)
      .eq('quiz_of_the_day_date', today)
      .maybeSingle();
    if (error) console.error('[getQuizOfTheDay]', error.message);
    // ADSENSE-2: today's own pick is served even while it waits for its release: the daily quiz is played as the quiz of the day.
    return data ? toQuizCardData(data as unknown as RawQuizRow) : null;
  },
  ['db:quizzes:getPublishedQotd:v1'],
  { revalidate: CACHE_TTL.stats, tags: ['quizzes'] },
);

const getReplayQotdForDate = unstable_cache(
  async (today: string, site: SiteId): Promise<QuizCardData | null> => {
    const admin = createServiceRoleClient();
    // Fallback: bank empty (or today not published yet). Re-cycle through the quizzes that were ALREADY published from the
    // original bank (any row with quiz_of_the_day_date IS NOT NULL was a QOTD at some point). No new rows are inserted.
    // Ordering: by the original quiz_of_the_day_date ASC, anchored to a fixed restart date so the rotation stays stable.
    try {
      const { data: pool, error: poolErr } = await forSite(admin
        .from('quizzes')
        .select(QUIZ_CARD_SELECT), site)
        .eq('status', 'published')
        .not('quiz_of_the_day_date', 'is', null)
        .order('quiz_of_the_day_date', { ascending: true });
      if (poolErr || !pool || pool.length === 0) return null;
      let kept = await listed(pool as unknown as RawQuizRow[]);
      if (kept.length === 0) {
        // ADSENSE-2: every quiz ever featured is still pending: the day rotates over the released catalog instead.
        const all = await quizPage<RawQuizRow>(forSite(admin.from('quizzes').select(QUIZ_CARD_SELECT), site)
          .eq('status', 'published').order('id', { ascending: true }), 0, 1000);
        kept = all.data ?? [];
      }
      if (kept.length === 0) return null;

      // Day 0 of the restart = 2026-06-18 (the day the original bank ran out).
      const RESTART_ANCHOR_MS = Date.parse('2026-06-18T00:00:00Z');
      const daysSinceAnchor = Math.max(0, Math.floor((Date.parse(`${today}T00:00:00Z`) - RESTART_ANCHOR_MS) / 86_400_000));
      const pick = kept[daysSinceAnchor % kept.length];
      return pick ? toQuizCardData(pick) : null;
    } catch (err) {
      console.error('[getQuizOfTheDay] fallback failed:', err);
      return null;
    }
  },
  ['db:quizzes:getReplayQotd:v1'],
  { revalidate: FALLBACK_TTL, tags: ['quizzes'] },
);

const getQuizOfTheDayForDate = async (today: string, site: SiteId): Promise<QuizCardData | null> =>
  (await getPublishedQotdForDate(today, site)) ?? (await getReplayQotdForDate(today, site));

// Audit 01 P1-8: a past quiz of the day, by its UTC date. Read-only, cached with the stats TTL under the `quizzes` tag. Null when that
// day had no pick (the "Missed yesterday?" line then does not show).
const getQuizOfDateCached = unstable_cache(
  async (date: string, site: SiteId): Promise<{ slug: string; title: string } | null> => {
    const admin = createServiceRoleClient();
    const { data, error } = await forSite(admin.from('quizzes').select('slug, title'), site)
      .eq('status', 'published')
      .eq('is_quiz_of_the_day', true)
      .eq('quiz_of_the_day_date', date)
      .limit(1)
      .maybeSingle();
    if (error || !data) return null;
    const [pick] = await listed([data as { slug: string; title: string }]);
    return pick ?? null;
  },
  ['db:quizzes:getQuizOfDate:v1'],
  { revalidate: CACHE_TTL.stats, tags: ['quizzes'] },
);

export async function getQuizOfDate(date: string, site: SiteId = SITE.id): Promise<{ slug: string; title: string } | null> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  return getQuizOfDateCached(date, site);
}

// Audit 01 P1-5: the day the quiz of the day started (the oldest pick), for the "Daily #N" of the share text. Null when unknown.
const getFirstQotdDateCached = unstable_cache(
  async (site: SiteId): Promise<string | null> => {
    const admin = createServiceRoleClient();
    const { data, error } = await forSite(admin.from('quizzes').select('quiz_of_the_day_date'), site)
      .eq('is_quiz_of_the_day', true)
      .not('quiz_of_the_day_date', 'is', null)
      .order('quiz_of_the_day_date', { ascending: true })
      .limit(1)
      .maybeSingle();
    if (error || !data) return null;
    return (data as { quiz_of_the_day_date: string | null }).quiz_of_the_day_date;
  },
  ['db:quizzes:getFirstQotdDate:v1'],
  { revalidate: CACHE_TTL.catalog, tags: ['quizzes'] },
);

export async function getFirstQotdDate(site: SiteId = SITE.id): Promise<string | null> {
  return getFirstQotdDateCached(site);
}

// Not scoped on purpose: quizzes.slug is unique across the whole network (one unique index, no site_id in it), so
// a slug taken by another site is taken here too. A forSite filter would answer "free" and the insert would then
// fail on the index.
export async function checkSlugExists(slug: string): Promise<boolean> {
  const supabase = createPublicReadClient();

  const { data, error } = await supabase
    // site-scope: slug uniqueness is network-wide (one unique index on quizzes.slug)
    .from('quizzes')
    .select('id')
    .eq('slug', slug)
    .maybeSingle();

  if (error) throw new Error(`Failed to check slug: ${error.message}`);
  return data !== null;
}
