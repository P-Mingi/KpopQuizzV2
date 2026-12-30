// Server reads for the v11 home (P1). Every read here is PUBLIC and cookie-free
// (anon client, or the service role for server-only admin data), wrapped in
// unstable_cache, so the home stays static/ISR (verse-laws 6). Callers wrap each
// read in safeFetch: a DB blip hides a section, it never 500s the page. Real data
// only (worker rule 7): nothing here is a sample; every count is a real count.

import { unstable_cache } from 'next/cache';

import { CACHE_TTL } from '@/lib/db/cache-policy';
import { fetchAllRows } from '@/lib/db/fetch-all';
import { pgList, teamIdsToExclude } from '@/lib/db/queries/profiles';
import { getTeamIds } from '@/lib/editorial/accounts';
import { teamCacheKey } from '@/lib/editorial/surfaces/team';
import { listed, quizPage } from '@/lib/anime/release/state';
import { GUIDE_SERIES } from '@/lib/anime/release/pages';
import { ANIME_MIX_SLUG } from '@/lib/anime/types';
import { getBrowseQuizzes, getMostLikedQuizzes, getQuizOfTheDay } from '@/lib/db/queries/quizzes';
import { createPublicReadClient } from '@/lib/supabase/server';
import { groupPhotoUrl } from '@/lib/ux-v1/a0/group-photos';
import { SITE_AVATAR_SRC } from '@/lib/ux-v1/a0/site-avatar';
import { isCategoryGroup } from '@/lib/ux-v1/p3/model';
import { avgScorePct } from '@/lib/quiz/scoring';
import { getEssayPage } from '@/lib/verse/essays';
import { getVerseDirectory } from '@/lib/verse/space-data';
import { listThreads } from '@/lib/verse/threads';
import { spaceUnpublished, verseHidden } from '@/lib/verse/visibility';

import { aboutMinutes, comma, groupInitials, isVisibleGroupSlug, meanRunSeconds, spreadBy, utcDay } from './format';
import { homeRailOrder } from './hubs';

import type { QuizCardData } from '@/lib/db/types';
import { isUxV12 } from '@/lib/ux-v12';
import { SITE_ID } from '@/lib/site/registry';
import { forSite } from '@/lib/site/scope';

/** A read that failed must THROW inside unstable_cache: a thrown read is not
 *  cached (the caller's safeFetch hides the section for this render only and the
 *  next render retries), while a returned empty value would be cached for the
 *  whole TTL and hide real data after a transient DB error. */
function must<T extends { error: { message: string } | null }>(res: T, what: string): T {
  if (res.error) throw new Error(`[ux-home] ${what}: ${res.error.message}`);
  return res;
}

/* ---------------------------------------------------------------- QOTD --- */

export interface HomeQotd {
  id: string;
  slug: string;
  title: string;
  quizType: string;
  difficulty: string;
  questionCount: number;
  /** Real average score in % (null under 3 completions). */
  averagePct: number | null;
  /** "about 3 min" from quiz_time_stats (null when there is no timing yet). */
  time: string | null;
  /** The day this quiz was picked as the quiz of the day (quizzes.quiz_of_the_day_date). */
  featuredDate: string | null;
  /** UTC day of this read. A pick first made on an older day is a replay (see getHomeQotd). */
  servedDate: string;
  /** UX-2: what the Today card needs for its cover (the live pick carries them; the throwing fallback read does not, then the card shows its typographic cover). */
  coverUrl: string | null;
  groupSlug: string | null;
  groupName: string | null;
}

async function readQotdExtras(id: string): Promise<{ featuredDate: string | null; seconds: number | null }> {
  const db = createPublicReadClient();
  const [dateRes, statsRes] = await Promise.all([
    forSite(db.from('quizzes').select('quiz_of_the_day_date')).eq('id', id).maybeSingle(),
    db.from('quiz_time_stats').select('attempt_count, avg_time_seconds, total_questions').eq('quiz_id', id).limit(200),
  ]);
  const featuredDate = (must(dateRes, 'qotd date').data as { quiz_of_the_day_date: string | null } | null)?.quiz_of_the_day_date ?? null;
  const stats = must(statsRes, 'quiz_time_stats').data as { attempt_count: number; avg_time_seconds: number; total_questions: number }[] | null;
  return { featuredDate, seconds: meanRunSeconds(stats ?? []) };
}

const readQotdExtrasCached = unstable_cache(readQotdExtras, ['ux-v1:p1:qotd-extras:v2'], { revalidate: CACHE_TTL.stats, tags: ['quizzes'] });

type QotdSource = Pick<QuizCardData, 'id' | 'slug' | 'title' | 'quiz_type' | 'difficulty' | 'question_count' | 'total_score_sum' | 'total_completions'>;
const QOTD_COLS = 'id, slug, title, quiz_type, difficulty, question_count, total_score_sum, total_completions';
/** Runs before the average shows (the default of p1/format.ts averagePct). */
const QOTD_AVG_MIN_RUNS = 3;
/** Day 0 of the live replay rotation (lib/db/queries/quizzes.ts getQuizOfTheDay). */
const REPLAY_ANCHOR_MS = Date.parse('2026-06-18T00:00:00Z');

/**
 * The same pick as getQuizOfTheDay, from reads that THROW on error. The live read
 * answers null when its reads fail and caches that null for the day's TTL; the home
 * must not render (and then cache) a missing quiz of the day after a DB blip, so on
 * null it asks this: today's published pick (exactly one), else the live replay
 * rotation (every past pick ordered by quiz_of_the_day_date, index = days since
 * 2026-06-18 modulo the pool size). null only when there is truly no pick.
 */
async function readQotdPick(today: string): Promise<QotdSource | null> {
  const db = createPublicReadClient();
  const todayRes = must(await forSite(db.from('quizzes').select(QOTD_COLS)).eq('status', 'published')
    .eq('is_quiz_of_the_day', true).eq('quiz_of_the_day_date', today).limit(2), 'qotd today');
  // ADSENSE-2: as getQuizOfTheDay, today's own pick is served even while it waits for its release.
  const picked = (todayRes.data ?? []) as QotdSource[];
  if (picked.length === 1) return picked[0]!;
  const poolRes = must(await forSite(db.from('quizzes').select(QOTD_COLS)).eq('status', 'published')
    .not('quiz_of_the_day_date', 'is', null).order('quiz_of_the_day_date', { ascending: true }), 'qotd pool');
  let pool = await listed((poolRes.data ?? []) as QotdSource[]);
  if (pool.length === 0 && (poolRes.data ?? []).length > 0) {
    // ADSENSE-2: the same rotation over the released catalog as getQuizOfTheDay.
    const all = await quizPage<QotdSource>(forSite(db.from('quizzes').select(QOTD_COLS)).eq('status', 'published').order('id', { ascending: true }), 0, 1000);
    pool = all.data ?? [];
  }
  if (pool.length === 0) return null;
  const days = Math.max(0, Math.floor((Date.parse(`${today}T00:00:00Z`) - REPLAY_ANCHOR_MS) / 86_400_000));
  return pool[days % pool.length] ?? null;
}

const readQotdPickCached = unstable_cache(readQotdPick, ['ux-v1:p1:qotd-pick:v1'], { revalidate: CACHE_TTL.stats, tags: ['quizzes'] });

/**
 * The quiz of the day the whole site serves today: the SAME read as the live home
 * and /daily (getQuizOfTheDay), so both homes, the daily ritual and the streak agree.
 * It is today's pick when one was published for today; while the rotation is
 * stopped it is that read's replay of a past pick (a different one each UTC day),
 * and featuredDate says on which day it was first picked, so the UI labels it a
 * replay instead of presenting it as a new pick. When the live read answers null
 * (its failure value) the same pick is read again with reads that throw.
 */
export async function getHomeQotd(now: Date = new Date()): Promise<HomeQotd | null> {
  const q: QotdSource | null = (await getQuizOfTheDay()) ?? (await readQotdPickCached(utcDay(now)));
  if (!q) return null;
  const { featuredDate, seconds } = await readQotdExtrasCached(q.id);
  const questions = q.question_count ?? 0;
  return {
    id: q.id,
    slug: q.slug,
    title: q.title,
    quizType: q.quiz_type,
    difficulty: q.difficulty,
    questionCount: questions,
    averagePct: (q.total_completions ?? 0) >= QOTD_AVG_MIN_RUNS ? avgScorePct({ total_score_sum: q.total_score_sum, total_completions: q.total_completions, question_count: questions, quiz_type: q.quiz_type }) : null,
    time: aboutMinutes(seconds),
    featuredDate,
    servedDate: utcDay(now),
    coverUrl: (q as Partial<QuizCardData>).cover_image_url ?? null,
    groupSlug: (q as Partial<QuizCardData>).group_slug ?? null,
    groupName: (q as Partial<QuizCardData>).group_name ?? null,
  };
}

/* ---------------------------------------------------------- groups rail --- */

export interface RailGroup {
  slug: string;
  name: string;
  photo: string | null;
  initials: string;
  /** Published quizzes of the group (not groups.quiz_count, which is stale). */
  quizzes: number;
  /** Shown with "New quiz" (a quiz published in the last 7 days). */
  isNew: boolean;
}

export interface HomeGroups { groups: RailGroup[]; visibleGroups: number }

const NEW_DAYS = 7;
const MAX_EXTRA = 3;

type GroupRow = { id: number; slug: string; name: string };

async function readGroups(): Promise<HomeGroups> {
  const db = createPublicReadClient();
  // OtakuQuiz counts released quizzes only, and its rail shows the series with a guide.
  const anime = SITE_ID === 'anime';
  const [rows, groupsRes] = await Promise.all([
    fetchAllRows<{ id?: string; group_id: number | null; created_at: string }>(
      () => forSite(db.from('quizzes').select(anime ? 'id, group_id, created_at' : 'group_id, created_at')).eq('status', 'published').order('id'),
    ),
    forSite(db.from('groups').select('id, slug, name')),
  ]);
  must(groupsRes, 'groups');
  // General K-pop is a category, not a group: out of the rail and of the count (owner, 2026-10-06).
  const groups = ((groupsRes.data ?? []) as GroupRow[]).filter((g) => isVisibleGroupSlug(g.slug) && !isCategoryGroup(g.slug));
  const stats = new Map<number, { quizzes: number; newest: string }>();
  for (const r of anime ? await listed(rows) : rows) {
    if (r.group_id == null) continue;
    const st = stats.get(r.group_id) ?? { quizzes: 0, newest: '' };
    st.quizzes += 1;
    if (r.created_at > st.newest) st.newest = r.created_at;
    stats.set(r.group_id, st);
  }
  const since = new Date(Date.now() - NEW_DAYS * 86_400_000).toISOString();
  const bySlug = new Map(groups.map((g) => [g.slug, g]));
  const toRail = (g: GroupRow): RailGroup => {
    const st = stats.get(g.id) ?? { quizzes: 0, newest: '' };
    return {
      slug: g.slug, name: g.name, photo: groupPhotoUrl(g.slug), initials: groupInitials(g.name),
      quizzes: st.quizzes, isNew: st.newest !== '' && st.newest >= since,
    };
  };
  // Every live hub, in the live order (as on the live home), then up to 3 more
  // groups with a quiz published in the last 7 days. On anime, the famous series first (hubs.ts).
  const released = (g: GroupRow): boolean => (stats.get(g.id)?.quizzes ?? 0) > 0;
  const inRail = (g: GroupRow): boolean => !anime || (GUIDE_SERIES.includes(g.slug) && released(g));
  const live = homeRailOrder(SITE_ID).map((slug) => bySlug.get(slug)).filter((g): g is GroupRow => !!g && inRail(g));
  const inLive = new Set(live.map((g) => g.slug));
  const extra = groups
    .filter((g) => !inLive.has(g.slug) && inRail(g) && (stats.get(g.id)?.newest ?? '') >= since)
    .sort((a, b) => (stats.get(b.id)?.newest ?? '').localeCompare(stats.get(a.id)?.newest ?? ''))
    .slice(0, MAX_EXTRA);
  // The count beside the rail is the list it links: on OtakuQuiz every series with a released quiz (the Anime Mix is not a series).
  const visibleGroups = anime ? groups.filter((g) => g.slug !== ANIME_MIX_SLUG && released(g)).length : groups.length;
  return { groups: [...live, ...extra].map(toRail), visibleGroups };
}

export const getHomeGroups = unstable_cache(readGroups, ['ux-v1:p1:groups:v4'], { revalidate: CACHE_TTL.stats, tags: ['groups', 'quizzes'] });

/* ------------------------------------------------------------ quiz rows --- */

export interface HomeLists {
  trending: QuizCardData[];
  best: QuizCardData[];
  fresh: QuizCardData[];
}

/** Six of each, as the live home: it links 6 trending, 6 most liked and 6 new quizzes. */
export const LIST_SIZE = 6;
/** v12 (owner, 2026-10-10): Trending this week shows two rows of four (styles/ux-v12/home.css). */
export const TRENDING_SIZE_V12 = 8;

const getMostLikedCached = unstable_cache(
  () => getMostLikedQuizzes(0, 12),
  ['ux-v1:p1:most-liked:v1'],
  { revalidate: CACHE_TTL.stats, tags: ['quizzes'] },
);

/**
 * The three quiz lists, from the SAME queries as the live home's rails (WIRING-MAP
 * section 1: EXISTS, same query), so the v11 home links every quiz the live home
 * links: Trending this week (the live trending read: quizzes of the last 30 days by
 * plays), All time best (the live "All-time best": most liked), New quizzes
 * (newest). No quiz appears twice (16.7): a quiz already shown (the quiz of the day,
 * then an earlier list) is skipped and the list takes the next one.
 */
export async function getHomeLists(exclude: string[] = []): Promise<HomeLists> {
  const [trendingRead, likedSrc, newestSrc] = await Promise.all([
    // OtakuQuiz reads more, then keeps the series with a guide.
    getBrowseQuizzes({ sort: 'trending', offset: 0, limit: SITE_ID === 'anime' ? 48 : 12 }),
    getMostLikedCached(),
    getBrowseQuizzes({ sort: 'new', offset: 0, limit: 12 }),
  ]);
  const seen = new Set(exclude);
  const take = (list: QuizCardData[], size: number = LIST_SIZE): QuizCardData[] => {
    const out: QuizCardData[] = [];
    for (const q of list) {
      if (out.length >= size) break;
      if (seen.has(q.id)) continue;
      seen.add(q.id);
      out.push(q);
    }
    return out;
  };
  // 16.8: never the same photo twice side by side. A card without its own cover
  // shows its group's photo (or its typographic cover), so group = photo.
  const trendingSrc = SITE_ID === 'anime' ? trendingRead.filter((q) => GUIDE_SERIES.includes(q.group_slug ?? '')) : trendingRead;
  const trending = spreadBy(take(trendingSrc, isUxV12() ? TRENDING_SIZE_V12 : LIST_SIZE), (q) => q.cover_image_url ?? `group:${q.group_slug}`);
  const best = take(likedSrc);
  const fresh = take(newestSrc);
  return { trending, best, fresh };
}

/* -------------------------------------------------------- community rows --- */

export interface VerseSpaceLink { slug: string; label: string; name: string }

/** The live home's Verse strip, kept while the Verse is public (verse-home-strip.tsx):
 *  its sentence and its space links, only the spaces that are published. */
export interface HomeVerse { spaces: VerseSpaceLink[] }

export interface HomeCommunity {
  rows: CommunityRow[];
  /** null when the live home shows no Verse strip (the Verse is hidden, or under 3 spaces). */
  verse: HomeVerse | null;
}

export interface CommunityRow {
  kind: 'debate' | 'thread' | 'blog';
  title: string;
  href: string;
  sub: string;
  at: string;
  avatar: { name: string; photo: string | null; initials: string };
  /** V12 F5b: the author's name when the author is an editorial account (the row shows
   *  the Team badge after it). Never set with the flag off or while nobody is editorial. */
  teamAuthor?: string;
}

async function readCommunity(today: string): Promise<HomeCommunity> {
  const db = createPublicReadClient();
  const rows: CommunityRow[] = [];

  // Daily debate (read only: never ensure_daily_debate, which writes). The debate tables have no site_id (they are the K-pop
  // debate), so a world site never reads them: its community row would be a K-pop question under the KpopQuiz rabbit.
  const { data: dd } = SITE_ID !== 'kpop' ? { data: null } : must(await db.from('daily_debates').select('date, question_id').lte('date', today)
    .order('date', { ascending: false }).limit(1).maybeSingle(), 'daily_debates');
  const debate = dd as { date: string; question_id: string } | null;
  if (debate) {
    const [qRes, votesRes] = await Promise.all([
      db.from('debate_questions').select('question').eq('id', debate.question_id).maybeSingle(),
      db.from('debate_votes').select('id', { count: 'exact', head: true }).eq('date', debate.date),
    ]);
    const q = must(qRes, 'debate_questions').data;
    const count = must(votesRes, 'debate_votes').count;
    const question = (q as { question: string } | null)?.question;
    if (question) {
      const votes = count ?? 0;
      rows.push({
        kind: 'debate', title: question, href: '/community', at: `${debate.date}T00:00:00Z`,
        sub: `Debate · ${comma(votes)} ${votes === 1 ? 'vote' : 'votes'}`,
        // What KpopQuiz itself posts: the brand rabbit, not a "K" tile (owner, 2026-10-06).
        avatar: { name: 'KpopQuiz', photo: SITE_AVATAR_SRC, initials: 'K' },
      });
    }
  }

  // Verse content only while the Verse is public (VERSE_PUBLIC, the same switch as
  // the live home's Verse strip: no Verse entry point on the Play home before that).
  if (verseHidden()) return { rows, verse: null };

  // The live home's "Fandom spaces on Verse" strip (components/verse/verse-home-strip.tsx):
  // shown when the directory has at least 3 spaces. No dead doors (C2-005): only
  // published spaces are linked (lib/verse/visibility spaceUnpublished; a parked
  // space answers 404), up to 4.
  const tiles = await getVerseDirectory();
  const verse: HomeVerse | null = tiles.length >= 3
    ? { spaces: tiles.filter((t) => !spaceUnpublished(t.slug)).slice(0, 4).map((t) => ({ slug: t.slug, label: t.fandom_name || t.name, name: t.name })) }
    : null;

  // Verse threads and essays: only spaces that opted into the cross-space feed
  // (the same gate as lib/verse/feed.ts) and are published (no link to a parked space).
  const { data: opted } = must(await db.from('verse_spaces').select('group_id').eq('feed_opt_in', true).limit(500), 'verse_spaces');
  const optedIds = [...new Set(((opted ?? []) as { group_id: number }[]).map((r) => r.group_id))];
  const { data: optedGroups } = optedIds.length > 0
    ? must(await forSite(db.from('groups').select('id, slug, name')).in('id', optedIds), 'groups')
    : { data: [] };
  const published = ((optedGroups ?? []) as { id: number; slug: string; name: string }[]).filter((g) => !spaceUnpublished(g.slug));
  const groupIds = published.map((g) => g.id);
  if (groupIds.length > 0) {
    // V12 F5b: editorial authors get the Team badge. Empty (no read) with the flag off.
    const team = await getTeamIds();
    const [threadRes, essayRes] = await Promise.all([
      forSite(db.from('verse_threads').select('id, group_id, slug, title, created_at')).in('group_id', groupIds).eq('status', 'visible')
        .order('created_at', { ascending: false }).limit(1).maybeSingle(),
      forSite(db.from('verse_essays').select('id, group_id, featured_at')).in('group_id', groupIds).eq('status', 'featured')
        .order('featured_at', { ascending: false, nullsFirst: false }).limit(1).maybeSingle(),
    ]);
    const thread = must(threadRes, 'verse_threads').data;
    const essay = must(essayRes, 'verse_essays').data;
    const bySlug = new Map(published.map((g) => [g.id, g]));

    const t = thread as { id: number; group_id: number; slug: string; title: string; created_at: string } | null;
    const tg = t ? bySlug.get(t.group_id) : undefined;
    if (t && tg) {
      // listThreads swallows read errors (returns []): a thread that is visible
      // but missing from its own list means that read failed, so do not cache it.
      const summary = (await listThreads(t.group_id)).find((x) => x.id === t.id);
      if (!summary) throw new Error('[ux-home] verse thread list unavailable');
      const author = summary.author?.displayName;
      const replies = summary.replyCount;
      const row: CommunityRow = {
        kind: 'thread', title: t.title, href: `/verse/${tg.slug}/community/${t.slug}`, at: t.created_at,
        sub: ['Thread', author, `${comma(replies)} ${replies === 1 ? 'reply' : 'replies'}`].filter(Boolean).join(' · '),
        avatar: { name: tg.name, photo: groupPhotoUrl(tg.slug), initials: groupInitials(tg.name) },
      };
      if (author && summary.createdBy && team.has(summary.createdBy)) row.teamAuthor = author;
      rows.push(row);
    }

    const e = essay as { id: number; group_id: number; featured_at: string | null } | null;
    const eg = e ? bySlug.get(e.group_id) : undefined;
    if (e && eg) {
      const page = await getEssayPage(e.id);
      if (page && page.status === 'featured') {
        const author = page.author?.displayName || page.author?.username || null;
        const row: CommunityRow = {
          kind: 'blog', title: page.title, href: `/verse/${eg.slug}/essays/${e.id}`, at: e.featured_at ?? page.createdAt,
          sub: ['Blog', author, `${page.readingMin} min read`].filter(Boolean).join(' · '),
          avatar: { name: eg.name, photo: groupPhotoUrl(eg.slug), initials: groupInitials(eg.name) },
        };
        if (author && team.has(page.authorId)) row.teamAuthor = author;
        rows.push(row);
      }
    }
  }

  return { rows: rows.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 3), verse };
}

// V12 F5b: flag off, the same key; flag on, its own entry (rows carry teamAuthor).
const readCommunityCached = unstable_cache(readCommunity, teamCacheKey(['ux-v1:p1:community:v3']), { revalidate: CACHE_TTL.stats, tags: ['community'] });

/** Up to 3 real community rows (daily debate; while the Verse is public, the latest
 *  thread and featured essay too), newest first, plus the live Verse strip. Empty =
 *  the section hides (min-gate). */
export function getHomeCommunity(now: Date = new Date()): Promise<HomeCommunity> {
  return readCommunityCached(utcDay(now));
}

/* --------------------------------------------------------- blindtest band --- */

export interface BandInfo { date: string; fans: number }

async function readBand(today: string): Promise<BandInfo> {
  const db = createPublicReadClient();
  // V12 (G9 R5e): editorial accounts are not fans. Flag off: null, no read, same query.
  const team = await teamIdsToExclude();
  let q = db.from('daily_blindtest_scores').select('user_id', { count: 'exact', head: true }).eq('date', today);
  if (team) q = q.not('user_id', 'in', pgList(team));
  const { count } = must(await q, 'daily_blindtest_scores');
  return { date: today, fans: count ?? 0 };
}

const readBandCached = unstable_cache(readBand, ['ux-v1:p1:band:v1'], { revalidate: 600, tags: ['daily-blindtest'] });

/** Fans who played today's blindtest (daily_blindtest_scores). The date travels
 *  with the count so the client drops it after the UTC rollover. */
export function getHomeBand(now: Date = new Date()): Promise<BandInfo> {
  return readBandCached(utcDay(now));
}
