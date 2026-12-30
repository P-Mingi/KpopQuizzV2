import { modifiedOn, publishedArticles } from '@/lib/learn/korean/articles';
import { isKoreanCourseOn } from '@/lib/learn/korean/flag';
import { communitySitemapEntries } from '@/lib/community/seo/sitemap';
import { dailyHubOn } from '@/lib/daily-hub';
import { createServiceRoleClient, createPublicReadClient } from '@/lib/supabase/server';
import { STATIC_MODES } from '@/lib/blind-test-modes';
import { getSourcedTrivia } from '@/lib/trivia/sourced/store';
import { ARTICLES } from '@/lib/articles/registry';
import { slugify as verseSlugify } from '@/lib/verse/slug';
import { verseHidden, spaceUnpublished } from '@/lib/verse/visibility';
import { fetchAllRows } from '@/lib/db/fetch-all';
import { quizLastModified, readExplanationDates } from '@/lib/db/queries/quiz-explanations';
import { forSite } from '@/lib/site/scope';
import { LEGAL, legalIsComplete } from '@/lib/legal-notice';
import { getAdvertisablePlaylists, getPlayableStaticModes } from '@/lib/blind-test-playlists';
import { LANDING_PATH, indexableLandingLangs } from '@/lib/growth/bt-landing';
import { isDuplicateMode } from '@/lib/growth/bt-mode-pool';
import { isThemePage } from '@/lib/growth/bt-themes';
import { v12GrowthPaths } from '@/lib/growth/sitemap-v12';
import { getWmaGroupSlugs } from '@/lib/personality/data';
import { isUxV12 } from '@/lib/ux-v12';
import { GENERAL_THEMES, THEME_MIN_LISTED } from '@/lib/hubs/general-themes';
import { themeCounts } from '@/lib/hubs/theme-view';

import { isListNoindex } from '@/lib/seo/list-noindex';
import { isDemotedPath } from '@/lib/seo/demand-gate';
import { QUIZ_GONE, QUIZ_MERGES } from '@/lib/seo/quiz-redirects';
import { isTopClicksFrozen } from '@/lib/seo/top-clicks-freeze';
import { belowUgcFloor, floorQuestionCount, ugcFloorOn } from '@/lib/seo/ugc-quality-floor';
import { getTeamIds } from '@/lib/editorial/accounts';
import { renderedQuizTitle, type TitleGroupRow } from '@/lib/seo/rendered-quiz-title';

import type { MetadataRoute } from 'next';

const SITE_URL = 'https://kpopquiz.org';

// SEO (owner, 2026-10-13): the sitemap is rebuilt hourly, not only at deploy. A quiz
// created today is listed within the hour, with no deploy (it used to wait for the
// next one). Every read below is bounded, so a regeneration can never hang.
export const revalidate = 3600;

// Caps to prevent timeouts as the dataset grows. Google's sitemap limit is
// 50,000 URLs per file, so anything above these values should eventually be
// split into sub-sitemaps. For now a safe ceiling.
const QUIZZES_LIMIT = 10000;

// LASTMOD honesty (SEO audit v2): evergreen pages (legal/info) carry a STABLE
// date so we stop emitting `new Date()` every deploy - false "changed today"
// signals poison Google's recrawl prioritization. Catalog-driven pages instead
// carry `contentDate` = the newest quiz created_at (computed at request time),
// and each group page carries its own group's newest quiz date. Terms/Privacy
// keep their own real edit dates.
//
// created_at, never updated_at (owner, 2026-10-13): record_play bumps a quiz's
// updated_at on every play, so it said "changed" for every quiz played that day.
// A lastmod that is wrong that often is one Google learns to ignore site-wide.
const STATIC_DATE = new Date('2026-06-15');
const TERMS_DATE = new Date('2026-03-27');

// O1 audit 03 P1-1 (rulebook 9.6): a lastmod is the page's OWN content date, or absent.
// - NEWEST_QUIZ_PATHS list the newest quizzes, so they change when a quiz is created: the newest
//   quiz's created_at is their real content date.
// - Every other list or ranking page (popular, trending, most liked, easy, hard, true or false,
//   trivia hub, leaderboard, stats, the blind test index, the group directory...) moves with play
//   counts or likes, which must never bump a date: no lastmod. The knowledge report keeps the date
//   it was written. The 83 blind test group pages have no content date of their own: no lastmod.
// Until this change 104 entries shared the newest quiz date, which Google learns to ignore.
const NEWEST_QUIZ_PATHS = new Set<string>(['', '/quizzes', '/new'].map((p) => `${SITE_URL}${p}`));
const UNDATED_PATHS = new Set<string>([
  '/groups', '/quizzes/popular-today', '/quizzes/popular-this-week', '/quizzes/popular-this-month',
  '/trending', '/most-liked', '/trivia', '/leaderboard', '/easy-kpop-quizzes', '/hard-kpop-quizzes', '/kpop-quiz-2026',
  // SEO-2 T-07: /guess-the-kpop-idol is not here any more: its entry carries the real date of its 23 Nov change (a list above would delete it).
  '/kpop-true-or-false', '/blindtest', '/stats',
].map((p) => `${SITE_URL}${p}`));

/**
 * Dynamic sitemap. Queries are wrapped in try/catch so a database blip
 * returns the static pages only instead of a 500 - Google indexes what it
 * can and tries again later.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Catalog freshness. Defaults to STATIC_DATE so a DB outage still emits stable
  // (never future/now) lastmods; overwritten with the newest quiz date below.
  let contentDate = STATIC_DATE;
  const groupLatest = new Map<number, Date>();

  // Static pages - always returned, even if every dynamic query fails. Catalog
  // pages start at STATIC_DATE and get bumped to contentDate after the fetch.
  const staticPages: MetadataRoute.Sitemap = [
    { url: SITE_URL, lastModified: STATIC_DATE, changeFrequency: 'daily', priority: 1.0 },
    { url: `${SITE_URL}/quizzes`, lastModified: STATIC_DATE, changeFrequency: 'daily', priority: 0.9 },
    // W7b: the A-Z group directory. A real index page, indexable, so that no group hub
    // can be orphaned by the capped rails on the home page.
    { url: `${SITE_URL}/groups`, lastModified: STATIC_DATE, changeFrequency: 'weekly', priority: 0.8 },
    // W5: the K-pop Knowledge Report. The dataset route beside it is deliberately NOT listed:
    // it is a raw markdown file, not a page competing for a query.
    { url: `${SITE_URL}/data/knowledge-report-2026`, lastModified: new Date('2026-08-17'), changeFrequency: 'yearly', priority: 0.8 },
    // S2 #3 time-sliced popular index pages (P1-1: no lastmod, they move with play counts).
    { url: `${SITE_URL}/quizzes/popular-today`, lastModified: STATIC_DATE, changeFrequency: 'hourly', priority: 0.7 },
    { url: `${SITE_URL}/quizzes/popular-this-week`, lastModified: STATIC_DATE, changeFrequency: 'daily', priority: 0.7 },
    { url: `${SITE_URL}/quizzes/popular-this-month`, lastModified: STATIC_DATE, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${SITE_URL}/trending`, lastModified: STATIC_DATE, changeFrequency: 'daily', priority: 0.8 },
    { url: `${SITE_URL}/new`, lastModified: STATIC_DATE, changeFrequency: 'daily', priority: 0.8 },
    { url: `${SITE_URL}/most-liked`, lastModified: STATIC_DATE, changeFrequency: 'daily', priority: 0.7 },
    { url: `${SITE_URL}/trivia`, lastModified: STATIC_DATE, changeFrequency: 'weekly', priority: 0.6 },
    // Audit 01 P2-9: the daily hub, listed only while it is a page (DAILY_HUB=1); off, /daily is a redirect and never in the sitemap.
    ...(dailyHubOn() ? [{ url: `${SITE_URL}/daily`, lastModified: STATIC_DATE, changeFrequency: 'daily' as const, priority: 0.7 }] : []),
    { url: `${SITE_URL}/leaderboard`, lastModified: STATIC_DATE, changeFrequency: 'weekly', priority: 0.6 },
    { url: `${SITE_URL}/easy-kpop-quizzes`, lastModified: STATIC_DATE, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${SITE_URL}/hard-kpop-quizzes`, lastModified: STATIC_DATE, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${SITE_URL}/kpop-quiz-2026`, lastModified: STATIC_DATE, changeFrequency: 'daily', priority: 0.7 },
    // SEO-LAUNCH-1 (rule 3.5): this page and /kpop-games gained content in the lot (the link to Kpopdle, the games of the network): lastmod 2026-11-23, a real material change.
    { url: `${SITE_URL}/guess-the-kpop-idol`, lastModified: new Date('2026-11-23'), changeFrequency: 'weekly', priority: 0.6 },
    { url: `${SITE_URL}/kpop-true-or-false`, lastModified: STATIC_DATE, changeFrequency: 'weekly', priority: 0.6 },
    { url: `${SITE_URL}/blindtest`, lastModified: STATIC_DATE, changeFrequency: 'weekly', priority: 0.8 },
    // SEO Mission 2 (owner, 2026-10-15): every game of the site in one page. lastmod is the day
    // the page was written; its counts move every day and never bump it (rulebook 9.6).
    { url: `${SITE_URL}/kpop-games`, lastModified: new Date('2026-11-23'), changeFrequency: 'weekly', priority: 0.8 },
    // The Korean course: listed only while its switch is on. lastmod is the date of its content.
    ...(isKoreanCourseOn() ? [{ url: `${SITE_URL}/learn-hangul`, lastModified: new Date('2026-12-29'), changeFrequency: 'monthly' as const, priority: 0.7 }] : []),
    ...(isKoreanCourseOn() ? publishedArticles().map((a) => ({ url: `${SITE_URL}/learn-hangul/${a.slug}`, lastModified: new Date(modifiedOn(a)), changeFrequency: 'monthly' as const, priority: 0.6 })) : []),
    { url: `${SITE_URL}/stats`, lastModified: STATIC_DATE, changeFrequency: 'weekly', priority: 0.6 },
    { url: `${SITE_URL}/about`, lastModified: STATIC_DATE, changeFrequency: 'monthly', priority: 0.4 },
    // SEO Mission 1 (owner, 2026-10-14): the editorial policy and its dated corrections log.
    { url: `${SITE_URL}/editorial-policy`, lastModified: new Date('2026-10-15'), changeFrequency: 'monthly', priority: 0.4 },
    // SEO Mission 3, part F.2: the press kit. lastmod is its content date, never its live counts.
    { url: `${SITE_URL}/press`, lastModified: new Date('2026-10-15'), changeFrequency: 'monthly', priority: 0.4 },
    { url: `${SITE_URL}/faq`, lastModified: STATIC_DATE, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${SITE_URL}/contact`, lastModified: STATIC_DATE, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${SITE_URL}/terms`, lastModified: TERMS_DATE, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${SITE_URL}/privacy`, lastModified: TERMS_DATE, changeFrequency: 'yearly', priority: 0.3 },
    // The legal notice joins the sitemap once its [BRACKETED] facts are filled (until then the page is noindex).
    ...(legalIsComplete() ? [{ url: `${SITE_URL}/legal`, lastModified: new Date(LEGAL.written), changeFrequency: 'yearly' as const, priority: 0.3 }] : []),
    { url: `${SITE_URL}/dmca`, lastModified: TERMS_DATE, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${SITE_URL}/articles`, lastModified: STATIC_DATE, changeFrequency: 'weekly', priority: 0.7 },
    // O1 audit 03 P0-1: /news is noindex,follow (a list of outbound headlines), so it is not listed.
    // Workstream T0 monthly Pulse index. Per-month reports are appended below.
    { url: `${SITE_URL}/data/pulse`, lastModified: STATIC_DATE, changeFrequency: 'monthly', priority: 0.6 },

  ];

  const articlePages: MetadataRoute.Sitemap = ARTICLES.filter((a) => !a.noindex).map((a) => ({
    url: `${SITE_URL}/articles/${a.slug}`,
    lastModified: new Date(a.updatedAt),
    changeFrequency: 'monthly' as const,
    priority: 0.7,
  }));

  // Static blind test mode pages (from the in-code catalogue) - evergreen.
  // V12 (flag only): STATIC_MODES then also holds the themed modes; one under 10
  // playable songs is hidden everywhere (G2's rule), so it is not listed. If that
  // count cannot be read the themed modes are left out (never a URL that 404s).
  // Flag off: the list is STATIC_MODES itself and no query runs.
  let listedModes = STATIC_MODES;
  if (isUxV12()) {
    try {
      listedModes = await getPlayableStaticModes();
    } catch {
      listedModes = STATIC_MODES.filter((m) => !isThemePage(m.id));
    }
  }
  // The modes that play the classic pool (lib/growth/bt-mode-pool.ts DUPLICATE_MODES) are
  // not advertised, whatever the flags: one sitemap URL for one game. With the v12 flag their
  // canonical is /blindtest/classic; the pages themselves still answer.
  listedModes = listedModes.filter((m) => !isDuplicateMode(m.id));
  const blindTestModePages: MetadataRoute.Sitemap = listedModes.map((mode) => ({
    url: `${SITE_URL}/blindtest/${mode.id}`,
    lastModified: STATIC_DATE,
    changeFrequency: 'weekly' as const,
    priority: 0.6,
  }));

  // V12 (flag only): the blindtest landings (SYSTEM.md 4), one per language.
  // The hreflang cluster is in each page's own metadata. O1 audit 03 P1-7 (rulebook 10.3): a localized landing
  // is listed only once a native review is recorded (bt-landing.ts LANDING_REVIEW); today that is English only.
  const blindTestLandingPages: MetadataRoute.Sitemap = isUxV12()
    ? indexableLandingLangs().map((l) => ({
        url: `${SITE_URL}${LANDING_PATH[l]}`,
        lastModified: STATIC_DATE,
        changeFrequency: 'weekly' as const,
        priority: 0.8,
      }))
    : [];

  // V12 (flag only, requests G6 R2 and G5 R2): the Name them all pages, the KPop
  // Demon Hunters bridge quiz and one Which member are you page per group with a
  // profile set. Pretty URLs only, never /name-all/* or /personality/*. No lastmod:
  // these pages have no real edit date to report. Flag off: no read runs, no entry.
  let v12GrowthPages: MetadataRoute.Sitemap = [];
  if (isUxV12()) {
    // getWmaGroupSlugs() never throws (it answers [] on a failed read). Bounded like
    // the other reads so an unreachable database cannot hang the route.
    const WMA_TIMEOUT_MS = 5000;
    const wmaSlugs = await Promise.race([
      getWmaGroupSlugs(),
      new Promise<string[]>((resolve) => setTimeout(() => resolve([]), WMA_TIMEOUT_MS)),
    ]);
    // O1 audit 03 P1-6: a variant under the demand bar (rulebook 1.3) is not advertised; the list is empty today.
    v12GrowthPages = v12GrowthPaths(wmaSlugs).filter((path) => !isDemotedPath(path)).map((path) => ({
      url: `${SITE_URL}${path}`,
      changeFrequency: 'monthly' as const,
      priority: 0.6,
    }));
  }

  let quizPages: MetadataRoute.Sitemap = [];
  let themePages: MetadataRoute.Sitemap = [];
  let groupPages: MetadataRoute.Sitemap = [];
  // SEO crawl-budget concentration: /u/ profile pages are intentionally NOT in the
  // sitemap. They are thin, rarely rank, and diluted crawl budget away from the
  // quiz/group/trivia pages that actually earn traffic. Profiles stay indexable
  // (self-canonical, no noindex above the 3-quiz gate) and reachable via internal
  // links - we just stop advertising them so Google spends its budget on winners.
  let blindTestGroupPages: MetadataRoute.Sitemap = [];
  let pulsePages: MetadataRoute.Sitemap = [];

  try {
    // W7-CLOSE: the NON-VERSE sitemap runs on the ANON key. Measured table by table,
    // anon reads exactly what service role reads for everything this batch needs:
    // quizzes(published) 400=400, groups 88=88, games(published) 24=24,
    // tot_categories(published) 20=20, songs(active) 4120=4120. server.ts reserves the
    // service role client for admin routes, and a full RLS bypass sitting in a GitHub
    // runner is a permanent security cost, so it is not spent where anon suffices.
    const supabase = createPublicReadClient();

    // Hard 15s ceiling for the entire sitemap batch. Under a DB outage the
    // build would otherwise hang for 60s per attempt and fail the deploy.
    // 15s is generous (sitemap usually finishes <5s) and well under Vercel's
    // 60s per-page build cap. On timeout we emit just the static URLs below.
    type Row = { data: Array<Record<string, unknown>> | null };
    // SEO-2 A7-06: a failed read of the explanation dates is not 'no explanation' for the floor (lib/seo/ugc-quality-floor.ts).
    let explainedFailed = false;
    type QuizRow = { id: string; slug: string; created_at: string; group_id: number | null; questions: unknown; title: string; quiz_type?: string | null; difficulty?: string | null; question_count: number | null; play_count: number | null; like_count: number | null; total_completions: number | null; creator_id: string | null };
    const SITEMAP_BATCH_TIMEOUT_MS = 15000;
    const timeoutSentinel = Symbol('sitemap-batch-timeout');
    const raced = await Promise.race([
      Promise.all([
        // Paginated past the 1000-row PostgREST cap (recorded law): a plain .limit()
        // silently stopped at 1000 published quizzes. Ordered by a unique key so
        // pages never overlap.
        fetchAllRows<QuizRow>(
          () => forSite(supabase.from('quizzes').select('id, slug, created_at, group_id, questions, title, quiz_type, difficulty, question_count, play_count, like_count, total_completions, creator_id')).eq('status', 'published').order('created_at', { ascending: false }).order('slug', { ascending: true }),
        ).then((rows) => ({ data: rows.slice(0, QUIZZES_LIMIT) })),
        // SEO-2 R1-G5: the name and fandom name too, for the shown title of each quiz (the duplicate-title guard below).
        forSite(supabase.from('groups').select('id, slug, name, fandom_name')),
        // W7c: the advertisable playlist set (clip-ready AND able to fill a round),
        // the same one the /blindtest index links.
        getAdvertisablePlaylists(),
        // SEO phase 1: a quiz's lastmod moves when it gets a verified explanation (a material change).
        // A failed read keeps created_at for every quiz, never fails the sitemap.
        readExplanationDates(supabase).catch((err: unknown) => {
          explainedFailed = true;
          console.warn('[sitemap] explanation dates failed, created_at only:', err instanceof Error ? err.message : err);
          return new Map<string, number>();
        }),
      ]),
      new Promise<typeof timeoutSentinel>((resolve) => setTimeout(() => resolve(timeoutSentinel), SITEMAP_BATCH_TIMEOUT_MS)),
    ]);
    if (raced === timeoutSentinel) {
      console.warn('[sitemap] DB batch timed out - emitting static-only sitemap');
      throw new Error('sitemap batch timeout');
    }
    const [quizzesResult, groupsResult, advertisablePlaylists, explainedAt] =
      raced as [{ data: QuizRow[] }, Row, Awaited<ReturnType<typeof getAdvertisablePlaylists>>, Map<string, number>];

    // LASTMOD: quizzes are ordered created_at desc, so [0] is the newest content
    // on the site. Also fold the per-group newest date and the per-group count of
    // published quizzes for group pages.
    const quizRows = quizzesResult.data;
    if (quizRows[0]?.created_at) contentDate = new Date(quizRows[0].created_at);
    const publishedByGroup = new Map<number, number>();
    for (const q of quizRows) {
      if (q.group_id == null) continue;
      publishedByGroup.set(q.group_id, (publishedByGroup.get(q.group_id) ?? 0) + 1);
      if (!q.created_at) continue;
      const d = new Date(q.created_at);
      const prev = groupLatest.get(q.group_id);
      if (!prev || d > prev) groupLatest.set(q.group_id, d);
    }

    // Dynamic group blind test pages. W7c: this used to advertise every group with a
    // clip row, including 3 that cannot fill a 10-song round (the-boyz 9 songs, miss-a 0,
    // psy 0). Advertising a playlist that cannot produce a game is the (b) case from the
    // orphan principle: not worth advertising. It now reads the SAME advertisable set the
    // /blindtest index links, so the sitemap and the page cannot drift apart.
    const btGroupSlugs = advertisablePlaylists.groups.map((g) => g.slug);
    // P1-1: no lastmod. The page has no content date of its own, and the newest quiz date is not its date.
    blindTestGroupPages = btGroupSlugs.filter((slug) => !isDemotedPath(`/blindtest/group-${slug}`)).map((slug) => ({
      url: `${SITE_URL}/blindtest/group-${slug}`,
      changeFrequency: 'weekly' as const,
      priority: 0.5,
    }));

    groupPages = ((groupsResult.data ?? []) as Array<{ id: number; slug: string }>).flatMap((g) => {
      const entries: MetadataRoute.Sitemap = [];
      // Honest lastmod: the group page changes when one of its quizzes changes.
      const groupDate = groupLatest.get(g.id) ?? contentDate;

      // `-quiz` page renders an empty "be the first" state when the group has no
      // published quiz - thin content that Google soft-404s. Skip those. Counted
      // from the published rows above, not groups.quiz_count (a stored counter
      // that also counts drafts and removed quizzes).
      if ((publishedByGroup.get(g.id) ?? 0) > 0) {
        entries.push({
          url: `${SITE_URL}/${g.slug}-quiz`,
          lastModified: groupDate,
          changeFrequency: 'weekly' as const,
          priority: 0.9,
        });
      }

      // O1 audit 03 P0-2: only a trivia page with a sourced fact file is listed. It is the SAME gate
      // the route uses to pick the sourced (indexable) page; the fan facts derived from our own quizzes
      // are noindex,follow and never listed. Its lastmod is the day its fact file was reviewed.
      const sourcedTrivia = getSourcedTrivia(g.slug);
      if (sourcedTrivia) {
        entries.push({
          url: `${SITE_URL}/${g.slug}-trivia`,
          lastModified: new Date(sourcedTrivia.reviewed),
          changeFrequency: 'monthly' as const,
          priority: 0.6,
        });
      }

      return entries;
    });

    // Duplicate-title guard (SEO / check:metadata-dupes). Two published quizzes can
    // share an identical title and question count (e.g. a re-created "SEVENTEEN true
    // or false"), which renders a byte-identical <title> on two indexable URLs -
    // Google resolves that by dropping one from the snippet lottery. Advertise only
    // ONE per (title, question count): the most-played, tiebroken by likes then slug
    // for a stable URL. The dropped duplicate page still works and self-canonicals;
    // it just leaves the sitemap. This runs in the periodically generated sitemap, so
    // it adds no per-request cost.
    const bestByTitle = new Map<string, (typeof quizRows)[number]>();
    const groupById = new Map(((groupsResult.data ?? []) as unknown as TitleGroupRow[]).map((g) => [g.id, g] as const));
    // O1 audit 03 P1-9 (owner, 2026-11-09): a quiz merged into another (301) or removed (410) is never listed, even while its row is
    // still published (before L28 runs): the sitemap lists final URLs only (lib/seo/quiz-redirects.ts).
    const redirectedQuiz = new Set<string>([...Object.keys(QUIZ_MERGES), ...QUIZ_GONE]);
    for (const q of quizRows) {
      if (redirectedQuiz.has(q.slug)) continue;
      // SEO-2 R1-G5: the key is the <title> the page renders (its shown title, then its question count), not the raw creator title: the widened
      // generic-title test (A7-01) gives two un-numbered generic titles of one group ('Katseye', 'KATSEYE quiz') the same shown title.
      const key = renderedQuizTitle(q, groupById.get(q.group_id ?? -1));
      const cur = bestByTitle.get(key);
      // SEO-2 R1-G5: a page of top-clicks-freeze.ts keeps its sitemap entry (A1-01: nothing of a frozen page moves in SEO-2A): it wins its key over any other.
      const frozenQ = isTopClicksFrozen(`/q/${q.slug}`);
      const frozenCur = cur ? isTopClicksFrozen(`/q/${cur.slug}`) : false;
      const better =
        !cur
        || (frozenQ && !frozenCur)
        || (frozenQ === frozenCur && (q.play_count ?? 0) > (cur.play_count ?? 0))
        || (frozenQ === frozenCur && (q.play_count ?? 0) === (cur.play_count ?? 0) && (q.like_count ?? 0) > (cur.like_count ?? 0))
        || (frozenQ === frozenCur && (q.play_count ?? 0) === (cur.play_count ?? 0) && (q.like_count ?? 0) === (cur.like_count ?? 0) && q.slug < cur.slug);
      if (better) bestByTitle.set(key, q);
    }
    // General K-pop theme pages (SEO phase 1): only those listing at least THEME_MIN_LISTED published
    // quizzes (the others are noindex), dated by their newest listed quiz.
    const createdBySlug = new Map(quizRows.map((q) => [q.slug, q.created_at]));
    const counts = themeCounts(new Set(createdBySlug.keys()));
    themePages = GENERAL_THEMES.filter((t) => (counts.get(t.slug) ?? 0) >= THEME_MIN_LISTED).map((t) => {
      const dates = t.sections.flatMap((s) => s.slugs).map((slug) => createdBySlug.get(slug)).filter((d): d is string => typeof d === 'string');
      const newest = dates.reduce((m, d) => (d > m ? d : m), dates[0]!);
      return { url: `${SITE_URL}/${t.slug}`, lastModified: new Date(newest), changeFrequency: 'weekly' as const, priority: 0.7 };
    });
    // SEO-2 A7-06: the quality floor of the fan quizzes leaves the sitemap with the page's noindex (lib/seo/ugc-quality-floor.ts), behind NET_UGC_FLOOR (off:
    // this is the same list as before). A quiz of top-clicks-freeze.ts is never floored. A failed read of the Team accounts or of the explanation dates leaves rule (b) off for every quiz (rule (a) needs neither).
    const floorTeam = ugcFloorOn() ? await getTeamIds().catch(() => null) : null;
    const floored = (q: QuizRow): boolean => ugcFloorOn() && !isTopClicksFrozen(`/q/${q.slug}`) && belowUgcFloor({
      // The same count as the page (its questions column), not the question_count column, which the edit route does not keep up to date.
      slug: q.slug, questionCount: floorQuestionCount(q.questions, q.question_count), createdAt: q.created_at, completedPlays: q.total_completions ?? 0,
      team: floorTeam === null || floorTeam.size === 0 ? null : q.creator_id !== null && floorTeam.has(q.creator_id),
      verifiedExplanation: explainedFailed ? null : explainedAt.has(q.id),
    });
    quizPages = [...bestByTitle.values()].filter((q) => !floored(q)).map((q) => ({
      url: `${SITE_URL}/q/${q.slug}`,
      lastModified: quizLastModified(q.created_at, explainedAt.get(q.id)),
      changeFrequency: 'monthly' as const,
      priority: 0.6,
    }));
  } catch (err) {
    // Don't 500 the sitemap - log and return whatever we have.
    console.error('[sitemap] dynamic query failed, returning static pages only:', err);
  }

  // Lists of the newest quizzes carry the newest quiz date; ranking and list pages carry none
  // (P1-1). Evergreen + legal pages keep their stable dates.
  for (const page of staticPages) {
    if (NEWEST_QUIZ_PATHS.has(page.url)) page.lastModified = contentDate;
    else if (UNDATED_PATHS.has(page.url)) delete page.lastModified;
  }

  // Workstream T0: one URL per generated monthly Pulse report. Guarded on its
  // own so a failure here cannot drop the rest of the sitemap. lastmod is each
  // report's real updated_at (honest - it only changes when the cron reruns).
  try {
    // W7-CLOSE: anon reads pulse_reports identically (1 = 1).
    const supabase = createPublicReadClient();
    // Bound the read like the main batch: an anon read has no built-in timeout, so
    // if the DB is unreachable at build time (e.g. a CI runner that cannot reach
    // Supabase) an unbounded await would hang the whole /sitemap.xml route past the
    // build timeout. On timeout we skip the pulse URLs and keep the rest.
    const PULSE_TIMEOUT_MS = 5000;
    const pulseSentinel = Symbol('pulse-timeout');
    const pulseRaced = await Promise.race([
      supabase.from('pulse_reports').select('month, updated_at').order('month', { ascending: false }),
      new Promise<typeof pulseSentinel>((resolve) => setTimeout(() => resolve(pulseSentinel), PULSE_TIMEOUT_MS)),
    ]);
    if (pulseRaced === pulseSentinel) {
      console.warn('[sitemap] pulse query timed out - skipping pulse URLs');
      throw new Error('pulse query timeout');
    }
    const { data } = pulseRaced as { data: Array<{ month: string; updated_at: string }> | null };
    pulsePages = ((data ?? []) as Array<{ month: string; updated_at: string }>).map((r) => ({
      url: `${SITE_URL}/data/pulse/${r.month}`,
      lastModified: new Date(r.updated_at),
      changeFrequency: 'monthly' as const,
      priority: 0.6,
    }));
  } catch (err) {
    console.error('[sitemap] pulse query failed, skipping pulse month pages:', err);
  }

  // Verse: directory + each seeded space (+ its 5 tabs) + idol + album pages.
  // V-UPGRADE-1 Phase B: the shared-surface Verse MIRRORS (/verse/community,
  // /verse/me, /verse/u/[username], /verse/notifications) are deliberately NOT
  // listed here. They canonicalize to their Play originals (/leaderboard, /u/...)
  // or are auth-gated noindex, so advertising them would expose duplicate content.
  // Do not add them below - this sitemap is an allow-list, so omission is the fix.
  let versePages: MetadataRoute.Sitemap = [];
  try {
    const svc = createServiceRoleClient();
    // Bound the seed reads: if the DB is unreachable at build time these have no
    // built-in timeout and would hang the /sitemap.xml route past the build limit.
    // On timeout the whole verse block is skipped (the catch below empties it).
    const VERSE_TIMEOUT_MS = 8000;
    const verseSentinel = Symbol('verse-timeout');
    const verseRaced = await Promise.race([
      Promise.all([
        svc.from('verse_seed_ids').select('groups(slug)').not('checked_at', 'is', null),
        svc.from('idols').select('name, groups(slug)').eq('active', true),
        svc.from('albums').select('title, groups(slug)'),
      ]),
      new Promise<typeof verseSentinel>((resolve) => setTimeout(() => resolve(verseSentinel), VERSE_TIMEOUT_MS)),
    ]);
    if (verseRaced === verseSentinel) {
      console.warn('[sitemap] verse seed query timed out - skipping verse URLs');
      throw new Error('verse query timeout');
    }
    const [{ data: seeds }, { data: idols }, { data: albums }] = verseRaced as [
      { data: Array<{ groups: unknown }> | null },
      { data: Array<{ name: string; groups: unknown }> | null },
      { data: Array<{ title: string; groups: unknown }> | null },
    ];
    const gslug = (g: unknown): string | null => {
      const v = Array.isArray(g) ? g[0] : g;
      return v && typeof v === 'object' && 'slug' in v ? (v as { slug: string }).slug : null;
    };
    const seen = new Set<string>();
    const push = (path: string, priority: number, freq: 'daily' | 'weekly' | 'monthly') => {
      const url = `${SITE_URL}${path}`;
      if (seen.has(url)) return;
      seen.add(url);
      versePages.push({ url, lastModified: STATIC_DATE, changeFrequency: freq, priority });
    };
    // O1 audit 03 P0-3: the teaser is noindex while the Verse is hidden (verse/page.tsx), so it is listed
    // only once the Verse is public. The covenant stays.
    if (!verseHidden()) push('/verse', 0.8, 'daily');
    push('/verse/promises', 0.6, 'monthly'); // V-TRUST: the covenant is a real indexed trust page
    // PUSH-GATE-1: while the Verse is hidden, ONLY the teaser + covenant stay in the sitemap;
    // every other Verse URL is dropped (belt + braces on top of the 302) so Google stops
    // re-discovering them. Flag true -> the full sitemap returns, byte-identical to today.
    if (!verseHidden()) {
    const spaceSlugs = [...new Set(((seeds ?? []) as { groups: unknown }[]).map((s) => gslug(s.groups)).filter((x): x is string => !!x))];
    for (const slug of spaceSlugs) {
      push(`/verse/${slug}`, 0.7, 'weekly');
      for (const tab of ['members', 'discography', 'timeline', 'community', 'about']) push(`/verse/${slug}/${tab}`, 0.5, 'weekly');
    }
    for (const i of (idols ?? []) as { name: string; groups: unknown }[]) {
      const s = gslug(i.groups);
      if (s) push(`/verse/${s}/members/${verseSlugify(i.name)}`, 0.6, 'monthly');
    }
    for (const a of (albums ?? []) as { title: string; groups: unknown }[]) {
      const s = gslug(a.groups);
      if (s) push(`/verse/${s}/albums/${verseSlugify(a.title)}`, 0.5, 'monthly');
    }
    // V4: the song deck ships per space with albums (same gate as the tab), and
    // every track is a page. Awards enters only where rows exist (no empty pages).
    for (const a of (albums ?? []) as { groups: unknown }[]) {
      const s = gslug(a.groups);
      if (s) push(`/verse/${s}/songs`, 0.5, 'weekly');
    }
    const { data: awardGroups } = await svc.from('awards').select('groups(slug)');
    for (const a of (awardGroups ?? []) as { groups: unknown }[]) {
      const s = gslug(a.groups);
      if (s) push(`/verse/${s}/awards`, 0.5, 'monthly');
    }
    // Song pages: paginate past the 1000-row cap (recorded law).
    for (let pg = 0; pg < 20; pg++) {
      const { data: songRows } = await forSite(svc.from('songs').select('id, groups(slug)')).order('id').range(pg * 1000, pg * 1000 + 999);
      const rows = (songRows ?? []) as { id: string; groups: unknown }[];
      for (const r of rows) {
        const s = gslug(r.groups);
        if (s) push(`/verse/${s}/songs/${r.id}`, 0.4, 'monthly');
      }
      if (rows.length < 1000) break;
    }
    // The collectibles shelf SHELL is an indexable catalog page (the personal state is client-only/private);
    // its tab gates on published rows, so enter the shell only where a space has that catalog.
    const { data: colGroups } = await svc.from('collectibles').select('groups(slug)').eq('status', 'published');
    for (const r of (colGroups ?? []) as { groups: unknown }[]) { const s = gslug(r.groups); if (s) push(`/verse/${s}/collectibles`, 0.5, 'weekly'); }
    // V-ESSAYS-MAX: the magazine index (per space with a public essay) + each
    // featured essay page (indexable, Article LD). Series need no own URL (they
    // are shelves on the index). Drafts stay out (status='featured' filter).
    const { data: essayRows } = await forSite(svc.from('verse_essays').select('id, groups(slug)')).eq('status', 'featured').order('id');
    const magSlugs = new Set<string>();
    for (const r of (essayRows ?? []) as { id: number; groups: unknown }[]) {
      const s = gslug(r.groups);
      if (!s) continue;
      if (!magSlugs.has(s)) { magSlugs.add(s); push(`/verse/${s}/essays`, 0.5, 'weekly'); }
      push(`/verse/${s}/essays/${r.id}`, 0.5, 'monthly');
    }
    // V-PAGES: wiki pages enter the sitemap ONLY at published + non-stub (the
    // thin-page protection; stubs are also robots-noindexed at the leaf).
    const { data: wikiPages } = await svc.from('verse_pages')
      .select('slug, published_at, updated_at, groups(slug)')
      .eq('status', 'published').eq('is_stub', false);
    for (const w of (wikiPages ?? []) as { slug: string; updated_at: string; groups: unknown }[]) {
      const s = gslug(w.groups);
      if (!s) continue;
      push(`/verse/${s}/wiki/${w.slug}`, 0.5, 'weekly');
      push(`/verse/${s}/wiki`, 0.5, 'weekly');
    }

    // V-FOUNDATION F1: the page tree enters the sitemap at published + non-stub only
    // (C5 mechanical indexability - a stub is noindex at the leaf AND absent here).
    // Paginated past the 1000-row PostgREST cap (law: fetchAllRows). Portal + index
    // pages are structural, not documents, so they are excluded from the sitemap here.
    const treePages = await fetchAllRows<{ slug: string; type: string; groups: unknown }>(
      () => svc.from('pages').select('slug, type, groups!inner(slug)').eq('status', 'published').eq('is_stub', false).not('type', 'in', '("portal","index")'),
    );
    for (const p of treePages) {
      const s = gslug(p.groups);
      if (s && !spaceUnpublished(s)) push(`/verse/${s}/${p.slug}`, 0.6, 'weekly');  // R1: parked spaces stay out
    }
    } // end PUSH-GATE-1: non-allowlist Verse URLs only when the flag is on
  } catch (err) {
    console.error('[sitemap] verse query failed, skipping verse pages:', err);
    versePages = [];
  }

  // O1 audit 03 P1-5: a list page the owner moved to noindex is not advertised (empty list today: nothing changes).
  const listed = staticPages.filter((p) => !isListNoindex(p.url.replace(SITE_URL, '')));

  // COMMUNITY-1: featured, eligible community posts only, and only with NET_COMMUNITY_INDEXING on (lib/community/seo/sitemap.ts).
  const communityPages: MetadataRoute.Sitemap = (await communitySitemapEntries('kpop')).map((e) => ({ url: `${SITE_URL}${e.path}`, lastModified: e.lastModified, changeFrequency: e.changeFrequency, priority: e.priority }));

  // SEO-2 A7-15 (rule 9.6): STATIC_DATE is a stable placeholder, not the content date of the 25 pages that carried it (the blind test modes, /articles, /about,
  // /faq, /contact, /data/pulse, the landing, the Verse covenant). A lastmod that is not a real edit date is left out, so Google keeps trusting the others.
  const honest = (e: MetadataRoute.Sitemap[number]): MetadataRoute.Sitemap[number] => {
    if (!(e.lastModified instanceof Date) || e.lastModified.getTime() !== STATIC_DATE.getTime()) return e;
    const { lastModified: _placeholder, ...rest } = e;
    return rest;
  };

  return [
    ...listed,
    ...articlePages,
    ...blindTestModePages,
    ...blindTestLandingPages,
    ...v12GrowthPages,
    ...blindTestGroupPages,
    ...groupPages,
    ...quizPages,
    ...themePages,
    ...pulsePages,
    ...versePages,
    ...communityPages,
  ].map(honest);
}
