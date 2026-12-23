import { notFound } from 'next/navigation';

import { jsonLdScript } from '@/lib/verse/jsonld';
import Link from 'next/link';

import { getQuizBySlug, getQuizzesByGroup, getBrowseQuizzes, getQuizCardsBySlugs } from '@/lib/db/queries/quizzes';
import { getRelatedQuizzes } from '@/lib/db/queries/related-quizzes';
import { RELATED_GROUPS } from '@/lib/related-groups';
import { getQuizExtraStats } from '@/lib/db/queries/plays';
import { RANKING_UNLOCK_VOTES } from '@/lib/constants';
import { hasTriviaPage } from '@/lib/db/queries/trivia';
import { getOverriddenFacts } from '@/lib/trivia/facts';
import { getStoredGroupTrivia } from '@/lib/trivia/stored-facts';
import { normalizeFactKey } from '@/lib/trivia/fact-key';
import { stableIndex } from '@/lib/trivia/pick-fact';
import { getQuizHallOfFame } from '@/lib/db/queries/community';
import { getQuizSocialCounts } from '@/lib/db/queries/quiz-social';
import { getQuizExplanations, getQuizExplainedAt } from '@/lib/db/queries/quiz-explanations';
import { ORGANIZATION_ID, WEBSITE_ID } from '@/lib/seo/org';
import { quizAbout, quizDateModified } from '@/lib/seo/quiz-jsonld';
import { buildAnswerRows, noStatedAnswer, questionsJsonLd } from '@/lib/quiz/answers';
import { AboutQuizDrawer, QuizPlayer, EmbedQuizToggle } from '@/components/quiz/legacy-islands';
import { QuizOwnerActions } from '@/components/quiz/quiz-owner-actions';
import { QuizHallOfFame } from '@/components/quiz/quiz-hall-of-fame';
import { QuizStatsBlock } from '@/components/quiz/quiz-stats-block';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { isNextInternalError, safeFetch } from '@/lib/error-handling';
import { READ_RETRY_DELAY_MS } from '@/lib/ux-v1/p3/reads';
import { getHubQuizzes } from '@/lib/ux-v1/p3/data';
import { CATCH_ALL_SLUG } from '@/lib/ux-v1/p3/model';
import { primaryTheme, themeCounts, themeNext } from '@/lib/hubs/theme-view';
import { seriesSiblings } from '@/lib/seo/quiz-series';
import { getGroupArticleLinks } from '@/lib/articles/group-links';
import { scoreIsPerQuestion } from '@/lib/quiz/scoring';
import { averageText, quizAverage } from '@/lib/quiz/quiz-average';
import { buildQuizIntro } from '@/lib/quiz/quiz-about';
import { getGroupEntities } from '@/lib/db/queries/quiz-entities';
import { buildInThisQuiz } from '@/lib/quiz/in-this-quiz';
import { sanitizeCreatorNote } from '@/lib/quiz/creator-note';
import { UX_V1 } from '@/lib/ux-v1';
import { SITE_ID } from '@/lib/site/registry';
import { renderUxQuizPage } from './ux-page';
import { loadAlsoFor } from '@/lib/groups/play-formats-server';
// UX-1 Q9: the "Also for {Group}:" line (components/quiz/ux-v1/also-for.tsx) is drawn by prototype C's sheet, under .kq-c.
import '@/styles/kpop/proto-c.css';

import { playedText, quizAuthorJsonLd, quizDescription, quizShownTitle, TEAM_BYLINE } from '@/lib/seo/quiz-meta';
import { belowUgcFloor, floorQuestionCount, ugcFloorOn } from '@/lib/seo/ugc-quality-floor';
import { cardAnchorTitle } from '@/lib/seo/card-title';
import { quizCoverAlt } from '@/lib/seo/cover-alt';
import { isQuizHeadFrozen, quizPageTitle } from '@/lib/seo/quiz-title-overrides';
import { getTeamIds, isTeamQuizCreator } from '@/lib/editorial/accounts';

import type { Metadata } from 'next';
import type { BreadcrumbItem } from '@/components/ui/breadcrumbs';
import type { GroupEntities } from '@/lib/quiz/quiz-about';
import type { QuizCardData } from '@/lib/db/types';
import type { UgcFloorInput } from '@/lib/seo/ugc-quality-floor';

// The About sentence without entities (no group, or the read failed): today's plain sentence.
const NO_ENTITIES: GroupEntities = { members: [], songs: [], albums: [] };

// ISR: cached HTML revalidates hourly. The TOP_PRERENDER most-played slugs
// pre-render at build time so Googlebot hits cold-cache static HTML with
// zero DB queries - direct relief for the crawl wave that saturates the
// NANO instance. Anything outside the top N still works via on-demand ISR
// (Next caches on first request, served from cache thereafter).
export const revalidate = 3600;
// P3 (outage of 2026-12-20): a render or a call that waits on a database that no longer answers ends at 30 s, not at the platform's 300 s.
export const maxDuration = 30;
const TOP_PRERENDER = 1000;
export async function generateStaticParams(): Promise<Array<{ slug: string }>> {
  // BUILD-DB: the anime and hub builds rewrite every public path to /sites/<site>/ (beforeFiles catch-all of lib/site/routing.ts), so this page is
  // never reached there, and its scoped reads find no row. Prerendering the kpop top list there only cost database reads: on demand it
  // renders the same page, so nothing served changes. The kpop build lists what it always listed.
  if (SITE_ID !== 'kpop') return [];
  // Fail-soft: if the DB is saturated at build time, fall back to [] (every
  // slug becomes on-demand ISR like before). A degraded build is better
  // than a failed build.
  try {
    const { createPublicReadClient } = await import('@/lib/supabase/server');
    const supabase = createPublicReadClient();
    const BUILD_QUERY_TIMEOUT_MS = 10000;
    const sentinel = Symbol('top-slugs-timeout');
    const raced = await Promise.race([
      supabase
        .from('quizzes')
        .select('slug')
        .eq('status', 'published')
        .order('play_count', { ascending: false })
        .limit(TOP_PRERENDER),
      new Promise<typeof sentinel>((resolve) =>
        setTimeout(() => resolve(sentinel), BUILD_QUERY_TIMEOUT_MS),
      ),
    ]);
    if (raced === sentinel) {
      console.warn('[q/[slug]] generateStaticParams timed out - on-demand ISR only for this build');
      return [];
    }
    const data = (raced as { data: Array<{ slug: string }> | null }).data;
    return (data ?? []).map((row) => ({ slug: row.slug }));
  } catch (err) {
    console.warn('[q/[slug]] generateStaticParams failed:', (err as Error)?.message ?? err);
    return [];
  }
}

interface QuizPageProps {
  params: Promise<{ slug: string }>;
}

/**
 * SEO Mission 2 (rulebook 1.5): the title the page shows in its <title>, H1 and Quiz JSON-LD.
 * The creator's own title, unless it is a generic "{group} quiz" that competes with the hub:
 * then a qualifier read from the questions (lib/seo/quiz-meta.ts qualifiedQuizTitle, through
 * quizShownTitle, which the share card /api/og/{slug} calls too: SEO-2 A7-10).
 */
function shownTitle(quiz: NonNullable<Awaited<ReturnType<typeof getQuizBySlug>>>): string {
  return quizShownTitle({
    title: quiz.title, groupName: quiz.group_name, groupSlug: quiz.group_slug, fandomName: quiz.fandom_name,
    quizType: quiz.quiz_type, difficulty: quiz.difficulty, questions: quiz.questions,
    // SEO-2 A7-01: the widened test never touches a page of the freeze list (its title and H1 stay main's until the owner lifts it).
    frozen: isQuizHeadFrozen(quiz.slug),
  });
}

/** True when an active editorial (Team) account made the quiz: its search snippet and JSON-LD say "the KpopQuiz Team", never a handle that reads like a fan (audit 04 P0-2). A failed read means "not a Team quiz". */
async function isTeamQuiz(quiz: NonNullable<Awaited<ReturnType<typeof getQuizBySlug>>>): Promise<boolean> {
  return isTeamQuizCreator((quiz as { creator_id?: string }).creator_id ?? null);
}

/**
 * The quiz row, or a true 404 when no published quiz has this slug. SEO (owner, 2026-10-13):
 * at request time a failed or slow read is tried once more, then THROWS instead of falling back to null. With the null
 * fallback a database blip became a cached "not found" (noindex) for an hour on a real,
 * indexed quiz; thrown, the render fails uncached and ISR keeps serving the last good page.
 *
 * At build (the TOP_PRERENDER pages) a throw fails the whole deploy: a CI build died on one
 * slow read (2026-10-14). There the read gets 25 s and one retry, and if it still fails the
 * page falls back to the 404 it had before this change, which ISR replaces within the hour.
 */
const BUILDING = process.env.NEXT_PHASE === 'phase-production-build';
async function quizOr404(slug: string): Promise<NonNullable<Awaited<ReturnType<typeof getQuizBySlug>>>> {
  const TIMEOUT = Symbol('timeout');
  const read = (ms: number): Promise<Awaited<ReturnType<typeof getQuizBySlug>> | typeof TIMEOUT> => Promise.race([
    getQuizBySlug(slug),
    new Promise<typeof TIMEOUT>((resolve) => setTimeout(() => resolve(TIMEOUT), ms)),
  ]);
  if (BUILDING) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const quiz = await read(25000);
        if (quiz === TIMEOUT) continue;
        if (!quiz) notFound();
        return quiz;
      } catch (err) {
        if (isNextInternalError(err)) throw err;
      }
    }
    console.warn(`[q/[slug]] build: the quiz read failed twice for ${slug}; on-demand ISR re-renders it`);
    notFound();
  }
  // Request time: two tries, 750 ms apart (owner, 2026-10-25: the bursts of reads after a
  // deploy). A quiz that still cannot be read throws: never a cached 404 on a real quiz.
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, READ_RETRY_DELAY_MS));
    try {
      const quiz = await read(8000);
      if (quiz === TIMEOUT) continue;
      if (!quiz) notFound();
      return quiz;
    } catch (err) {
      if (isNextInternalError(err)) throw err;
    }
  }
  throw new Error(`[q/[slug]] getQuizBySlug failed twice for ${slug}`);
}

/** What the floor reads of a quiz (SEO-2 A7-06). A failed or slow read gives null (unknown), never 'no explanation' or 'not Team': ISR must not cache a noindex made of a read that failed. */
async function floorInput(quiz: NonNullable<Awaited<ReturnType<typeof getQuizBySlug>>>, slug: string): Promise<UgcFloorInput> {
  const unknown = Symbol('unknown');
  const explained = await safeFetch<number | undefined | typeof unknown>(getQuizExplainedAt(quiz.id, quiz.slug), unknown, '[q/[slug]] floor explained at');
  const team = await getTeamIds().catch(() => null);
  const creator = (quiz as { creator_id?: string }).creator_id ?? null;
  return {
    slug, questionCount: floorQuestionCount(quiz.questions, null), createdAt: quiz.created_at, completedPlays: quiz.total_completions ?? 0,
    team: team === null || team.size === 0 ? null : creator !== null && team.has(creator),
    verifiedExplanation: explained === unknown ? null : explained !== undefined,
  };
}

export async function generateMetadata({ params }: QuizPageProps): Promise<Metadata> {
  const { slug } = await params;
  const quiz = await quizOr404(slug);

  const questionLen = (quiz.questions as unknown[]).length;

  // SEO indexguard PART 4 + 2026-10-13: the creator's note when it says something, else a
  // sentence from the quiz's real data; the title never cut inside a word (lib/seo/quiz-meta.ts).
  const creatorNote = sanitizeCreatorNote(quiz.settings?.creator_note);
  const shown = shownTitle(quiz);
  const creatorIsTeam = await isTeamQuiz(quiz);
  const description = quizDescription({
    title: shown, difficulty: quiz.difficulty, questionCount: questionLen, groupName: quiz.group_name,
    creator: quiz.creator_username, creatorIsTeam, plays: quiz.play_count, creatorNote: creatorNote ?? null, quizType: quiz.quiz_type,
  });
  const title = quizPageTitle(slug, shown, questionLen, { name: quiz.group_name, slug: quiz.group_slug });
  const ogImageUrl = `/api/og/${slug}`;

  // SEO-2 A7-06: the quality floor of the fan quizzes, behind NET_UGC_FLOOR (off: nothing here runs and the head is today's). A page of the freeze list is never floored.
  const underFloor = ugcFloorOn() && !isQuizHeadFrozen(slug) && belowUgcFloor(await floorInput(quiz, slug));

  return {
    title,
    description,
    ...(underFloor ? { robots: { index: false, follow: true } } : {}),
    openGraph: {
      title: `${title} | KpopQuiz`,
      description,
      url: `/q/${slug}`,
      type: 'article',
      // SEO-2 A7-10: the alt the cover of the page carries (the shown title, then what the picture is about), not the raw title.
      images: [{ url: ogImageUrl, width: 1200, height: 630, alt: quizCoverAlt(shown, quiz.group_name, quiz.group_slug, creatorIsTeam) }],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${title} | KpopQuiz`,
      description,
      images: [ogImageUrl],
    },
    alternates: { canonical: `/q/${slug}` },
  };
}

export default async function QuizPage({ params }: QuizPageProps): Promise<React.ReactElement> {
  const { slug } = await params;
  const quiz = await quizOr404(slug);

  const questionCount = (quiz.questions as unknown[]).length;
  const teamQuiz = await isTeamQuiz(quiz);

  // SEO-3 U1: extra stats not on the quiz row (fastest time, perfect scores,
  // passing count, total plays-table rows). Only fetched when there is at
  // least one play - saves a DB round trip on brand-new quizzes.
  //
  // C3: pass rate is derived from what this call already returns
  // (passingPlays / totalPlaysWithScore), so we do NOT also call
  // getPassRate here. Two fewer round trips per render and the pass rate
  // is mathematically guaranteed to share its denominator with the Plays
  // cell. Leave getPassRate in place for its other callers.
  const extraStats = quiz.play_count > 0
    ? await safeFetch(
        getQuizExtraStats(quiz.id, questionCount),
        { fastestTimeSeconds: null, perfectScoreCount: 0, passingPlays: 0, totalPlaysWithScore: 0 },
        '[q/[slug]] getQuizExtraStats',
      )
    : { fastestTimeSeconds: null, perfectScoreCount: 0, passingPlays: 0, totalPlaysWithScore: 0 };

  const passRate = extraStats.totalPlaysWithScore > 0
    ? Math.round((extraStats.passingPlays / extraStats.totalPlaysWithScore) * 100)
    : null;

  // SEO Fix 1: spoiler-safe question list rendered into the server HTML so the
  // unique quiz content (questions, options, fun facts) is crawlable. The
  // `correct` index is deliberately NOT read or rendered here - options are
  // listed plainly so the answer is never given away in the markup.
  const seoQuestions = (quiz.questions as Array<{
    question?: string;
    options?: string[];
    fun_fact?: string;
    clues?: string[];
    correct?: number | boolean;
  }>) ?? [];

  // SEO-3 U2: dynamic intro with variation branches. Sentence STRUCTURE
  // changes with data availability so pages do not read identical.
  //
  // R3: the plays TABLE is the source of truth. Use extra.totalPlaysWithScore
  // when it is available; fall back to quiz.play_count (the counter row) when
  // the extra query was skipped or degraded. The stats block quotes the same
  // number, so the page reads consistently top to bottom.
  //
  // C2: gate on the same base as the display (plays), using the shared
  // RANKING_UNLOCK_VOTES constant. Zero numeric literals for the threshold.
  //
  // C4: score-derived metrics only render for quiz types where `score` is
  // per-question (perfect run == qcount). guess_from_clues awards multiple
  // points per question by speed, so its avg %, pass rate, and perfect
  // count are all meaningless under the qcount model. The same predicate
  // gates the stats block below.
  const perQuestionScore = scoreIsPerQuestion(quiz.quiz_type);
  const plays =
    extraStats.totalPlaysWithScore > 0
      ? extraStats.totalPlaysWithScore
      : quiz.play_count;
  // One average for the whole page (owner, 2026-10-28): from 30 completed plays, per-question scoring
  // only, always written with its denominator (lib/quiz/quiz-average.ts, rulebook 4.3 exception).
  const pageAverage = quizAverage({ total_score_sum: quiz.total_score_sum, total_completions: quiz.total_completions, question_count: questionCount, quiz_type: quiz.quiz_type });
  const introAvg = pageAverage?.pct ?? null;
  // C4: perfect count is only meaningful when a perfect run == qcount;
  // otherwise the underlying rows do not match "perfect" as a user reads it.
  const introPerfCount = perQuestionScore ? extraStats.perfectScoreCount : 0;
  // SEO phase 1: the lead sentence names what this quiz is about, from its own questions and options
  // (lib/quiz/quiz-about.ts): the group's members, songs and albums it cites, and its years.
  const entities = quiz.group_id != null
    ? await safeFetch(getGroupEntities(quiz.group_id), NO_ENTITIES, '[q/[slug]] entities')
    : NO_ENTITIES;
  const base = buildQuizIntro({
    groupName: quiz.group_name, quizType: quiz.quiz_type, questionCount, difficulty: quiz.difficulty, creator: teamQuiz ? TEAM_BYLINE : quiz.creator_username,
    texts: seoQuestions
      .filter((q) => typeof q.question === 'string' && !noStatedAnswer(q.question))
      .flatMap((q) => [q.question, ...(q.options ?? []), ...(q.clues ?? [])])
      .filter((t): t is string => typeof t === 'string'),
    entities,
  });
  let socialProof: string;
  if (plays === 0) {
    // Branch A: brand new
    socialProof = 'Be one of the first to take it on and set the score to beat.';
  } else if (plays < RANKING_UNLOCK_VOTES) {
    // Branch B: honest smallness - never fake community activity
    socialProof = playedText(plays);
  } else if (plays < 1000) {
    // Branch C: standard social proof (avg is gated by threshold-30 above
    // AND by perQuestionScore below). A play is not a person: the count says "played", never "fans" (audit 04 P0-3).
    socialProof = pageAverage
      ? `${playedText(plays)} ${averageText(pageAverage)}. Think you can beat that?`
      : playedText(plays);
  } else {
    // Branch D: popular quiz - vary the framing by score profile.
    // R5: no editorial. State the perfect-count figure without judgement.
    // C4: falls through to the generic arm when perQuestionScore is false,
    // since introAvg and introPerfCount are both suppressed for those types.
    if (introPerfCount > 0 && pageAverage && pageAverage.pct < 60) {
      socialProof = `${playedText(plays)} ${averageText(pageAverage)}, with ${introPerfCount.toLocaleString('en-US')} perfect ${introPerfCount === 1 ? 'score' : 'scores'}.`;
    } else if (pageAverage) {
      socialProof = `${playedText(plays)} ${averageText(pageAverage)}. See where you land.`;
    } else {
      socialProof = playedText(plays);
    }
  }
  const intro = `${base} ${socialProof}`;

  // SEO Fix 3: related quizzes - same group first (by plays), topped up with
  // popular quizzes so every quiz page exposes 4-6 crawlable <a href> links.
  // SEO (2026-10-13): half most played, half newest. Every quiz page of a group then links
  // the group's newest quizzes, so a new quiz is reached from pages Google already knows
  // (with the most played only, every page of a group showed the same six cards).
  // SEO phase 1, PR 16b: a General K-pop quiz on a theme page shows the quizzes that follow it on that page
  // first (wrapping), and its "More" header links the theme page. PR 12: any other group's quiz shows up to 3
  // quizzes of its series first (lib/seo/quiz-series.ts, titles of the group's published quizzes), so a new
  // quiz is linked from its series on its first render. A failed read falls back to the lists below.
  const theme = quiz.group_slug === CATCH_ALL_SLUG ? primaryTheme(quiz.slug) : null;
  let moreFrom: { title: string; href: string; count: number } | null = null;
  const leadCards: QuizCardData[] = [];
  const groupPublished = theme || quiz.group_slug !== CATCH_ALL_SLUG ? await safeFetch(getHubQuizzes(quiz.group_id), [], '[q/[slug]] group published') : [];
  if (theme) {
    const published = new Set(groupPublished.map((q) => q.slug));
    const next = themeNext(theme, quiz.slug, published, 6);
    leadCards.push(...(next.length > 0 ? await safeFetch(getQuizCardsBySlugs(next), [], '[q/[slug]] theme related') : []));
    const count = themeCounts(published).get(theme.slug) ?? 0;
    if (leadCards.length > 0 && count > 0) moreFrom = { title: `More ${theme.h1.replace(/quiz$/, 'quizzes')}`, href: `/${theme.slug}`, count };
  } else if (quiz.group_slug !== CATCH_ALL_SLUG) {
    const siblings = seriesSiblings(quiz, groupPublished, { name: quiz.group_name, fandom: quiz.fandom_name }, 3);
    leadCards.push(...(siblings.length > 0 ? await safeFetch(getQuizCardsBySlugs(siblings), [], '[q/[slug]] series related') : []));
  }
  const [sameGroup, newestInGroup] = leadCards.length >= 6 ? [[], []] : await Promise.all([
    safeFetch(getQuizzesByGroup(quiz.group_id, 'popular', 0, 8), [], '[q/[slug]] related sameGroup'),
    safeFetch(getQuizzesByGroup(quiz.group_id, 'newest', 0, 8), [], '[q/[slug]] related newest'),
  ]);
  const related: QuizCardData[] = [...leadCards];
  {
    const seen = new Set<string>([quiz.id, ...leadCards.map((q) => q.id)]);
    const popularPick = sameGroup.filter((q) => !seen.has(q.id));
    const newestPick = newestInGroup.filter((q) => !seen.has(q.id));
    for (let i = 0; related.length < 6 && (i < popularPick.length || i < newestPick.length); i++) {
      for (const q of [popularPick[i], newestPick[i]]) {
        if (q && !seen.has(q.id) && related.length < 6) { related.push(q); seen.add(q.id); }
      }
    }
  }
  if (related.length < 4) {
    const popular = await safeFetch(
      getBrowseQuizzes({ sort: 'most_played', offset: 0, limit: 12 }),
      [],
      '[q/[slug]] related popular',
    );
    const have = new Set<string>([quiz.id, ...related.map((q) => q.id)]);
    for (const q of popular) {
      if (related.length >= 6) break;
      if (!have.has(q.id)) {
        related.push(q);
        have.add(q.id);
      }
    }
  }

  // Conditional trivia entry point: only shown when this group actually has a
  // trivia page (>= TRIVIA_MIN_FACTS facts post-override), so ineligible groups link nowhere.
  const triviaAvailable = await safeFetch(
    hasTriviaPage(quiz.group_id, quiz.group_slug),
    false,
    '[q/[slug]] hasTriviaPage',
  );

  // SEO-4 (O3) + SEO-5 (B): ONE real fact, distinct + stable per quiz, for the inline
  // "Did you know?" card. The pool merges the DERIVED group fun-facts (getOverriddenFacts,
  // React-cache()'d so it dedupes with hasTriviaPage above) with the entity-level STORED
  // trivia (migration 149, sourced + covenant-checked), deduped by the shared fact key
  // (derived wins on a tie). One fact is then picked stably; 0 in both -> nothing.
  const [derivedFacts, storedFacts] = await Promise.all([
    safeFetch(getOverriddenFacts(quiz.group_id, quiz.group_slug), [], '[q/[slug]] dykFacts'),
    safeFetch(getStoredGroupTrivia(quiz.group_id), [], '[q/[slug]] storedTrivia'),
  ]);
  const dykPool: typeof derivedFacts = [];
  const seenFactKeys = new Set<string>();
  for (const f of [...derivedFacts, ...storedFacts]) {
    const key = normalizeFactKey(f.fact);
    if (seenFactKeys.has(key)) continue;
    seenFactKeys.add(key);
    dykPool.push(f);
  }
  const dykFact = dykPool.length ? dykPool[stableIndex(quiz.id, dykPool.length)] : null;

  // M1.19 - per-quiz hall of fame (top scorers), ISR-baked + crawlable.
  // (UX v11 reads its own board, without relaxed runs: skip this read when the flag is on.)
  const hallOfFame = UX_V1 ? [] : await safeFetch(getQuizHallOfFame(quiz.id, 10), [], '[q/[slug]] hallOfFame');
  // W2b C2 - ONE page-level query for the whole leaderboard (3 bounded reads,
  // constant in the number of rows). A per-row lookup would be N+1.

  // SEO (audit v2): crawlable reactions + comments counts (the live widgets are
  // a client island shown post-play, so the COUNTS render into the server HTML).
  const social = await safeFetch(
    getQuizSocialCounts(quiz.id),
    { comments: 0, reactions: 0 },
    '[q/[slug]] social',
  );

  const quizIntro = {
    id: quiz.id,
    title: quiz.title,
    slug: quiz.slug,
    quizType: quiz.quiz_type,
    difficulty: quiz.difficulty,
    playCount: quiz.play_count,
    totalCompletions: quiz.total_completions,
    totalScoreSum: quiz.total_score_sum,
    questionCount,
    groupName: quiz.group_name,
    groupSlug: quiz.group_slug,
    displayColor: quiz.display_color,
    textColor: quiz.text_color,
    coverImageUrl: quiz.cover_image_url ?? null,
    fandomName: quiz.fandom_name,
    creatorId: (quiz as { creator_id?: string }).creator_id ?? null,
    creatorUsername: quiz.creator_username,
    creatorIsTeam: teamQuiz,
    creatorXp: (quiz as { creator_xp?: number | null }).creator_xp ?? null,
    creatorAvatarUrl: quiz.creator_avatar_url,
    creatorAvatarBg: quiz.creator_avatar_bg,
    creatorAvatarText: quiz.creator_avatar_text,
    passRate,
    likeCount: quiz.like_count ?? 0,
  };

  const inThisQuiz = buildInThisQuiz(quiz);
  const creatorNote = sanitizeCreatorNote(quiz.settings?.creator_note);

  // Shared by both renders so the flag-on page emits the same breadcrumb trail and
  // the same Quiz JSON-LD object as today (SEO lock: H1, intro, JSON-LD unchanged).
  const breadcrumbItems: BreadcrumbItem[] = [
    { label: 'Home', href: '/' },
    { label: `${quiz.group_name} Quiz`, href: `/${quiz.group_slug}-quiz` },
    { label: quiz.title },
  ];
  // QA class 4: quiz.title (user-authored) escaped at the sink.
  // SEO-3 Step 4: enriched Quiz JSON-LD.
  // - `about`: MusicGroup (correct type for K-pop groups)
  // - `assesses`: group name (what the quiz measures knowledge of)
  // - `educationalLevel`: difficulty (real value from quiz row)
  // - `hasPart`: Question array with `name` only, no suggestedAnswer
  //   (structured question inventory without exposing correct answers)
  // - `interactionStatistic`: play count + a second counter for
  //   completions when total_completions > 0
  // - Multiple crawlable stats already inline in DOM via QuizStatsBlock.
  const heading = shownTitle(quiz);
  // O1 audit 03 P2-3: dateModified is the sitemap's lastmod for this quiz (creation, or its newest verified explanation when later).
  const modified = quizDateModified(quiz.created_at, await safeFetch(getQuizExplainedAt(quiz.id, quiz.slug), undefined, '[q/[slug]] explained at'));
  const quizJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Quiz',
    // The H1 (the qualified title for a generic "{group} quiz", else the creator's title).
    name: heading,
    // SEO-2 S11 (A5 section 6.5): the quiz belongs to the site graph (the stable @ids of lib/seo/org.ts).
    isPartOf: { '@id': WEBSITE_ID },
    publisher: { '@id': ORGANIZATION_ID },
    description: `A ${quiz.group_name} quiz created by ${teamQuiz ? TEAM_BYLINE : quiz.creator_username} on KpopQuiz`,
    educationalAlignment: {
      '@type': 'AlignmentObject',
      alignmentType: 'educationalSubject',
      targetName: 'K-pop',
    },
    educationalLevel: quiz.difficulty,
    assesses: quiz.group_name,
    keywords: `${quiz.group_name}, K-pop, ${quiz.difficulty} quiz`,
    // Audit 04 P0-2: a Team quiz is authored by the Team (an Organization), never by a handle that reads like a fan.
    author: quizAuthorJsonLd(quiz.creator_username, teamQuiz),
    dateCreated: quiz.created_at,
    // Not updated_at: record_play bumps it on every play (a play is not an edit). Same value as the sitemap lastmod.
    dateModified: modified,
    interactionStatistic: [
      {
        '@type': 'InteractionCounter',
        interactionType: 'https://schema.org/PlayAction',
        userInteractionCount: quiz.play_count,
      },
      ...(quiz.total_completions > 0
        ? [
            {
              '@type': 'InteractionCounter',
              interactionType: 'https://schema.org/CompleteAction',
              userInteractionCount: quiz.total_completions,
            },
          ]
        : []),
      ...(quiz.like_count && quiz.like_count > 0
        ? [
            {
              '@type': 'InteractionCounter',
              interactionType: 'https://schema.org/LikeAction',
              userInteractionCount: quiz.like_count,
            },
          ]
        : []),
    ],
    // The General K-pop category is not a music group: no MusicGroup (O1 audit 03 P2-3).
    ...quizAbout(quiz.group_slug, quiz.group_name),
    hasPart: seoQuestions
      .map((q) => q.question)
      .filter((text): text is string => typeof text === 'string' && text.length > 0)
      .map((text) => ({ '@type': 'Question', name: text })),
    numberOfQuestions: questionCount,
    inLanguage: quiz.language && /^[a-z]{2}$/.test(quiz.language) ? quiz.language : 'en',
    url: `https://kpopquiz.org/q/${quiz.slug}`,
  };

  // UX v11 (P4): the redesigned quiz page, game and results, behind the flag. Same
  // H1, intro paragraph, question list, links and JSON-LD; server rendered like today.
  if (UX_V1) {
    // Answers & explanations (SEO phase 1): every question of the quiz, its right answer and one
    // explanation (verified with its source, else the creator's fun fact); the JSON-LD Questions
    // carry the same answers. Only the UX page shows the block, so only its JSON-LD gets them.
    const shown = seoQuestions.map((q, qIndex) => ({ q, qIndex }));
    const answers = buildAnswerRows(shown, await safeFetch(getQuizExplanations(quiz.id, quiz.slug), [], '[q/[slug]] explanations'));
    // UX-1 Q9 (prototype C): "Also for {Group}:", the group's blind test, Name them all, Which member and cards, when it has them. A
    // group quiz of kpopquiz.org only (General K-pop is a category, not a group); a failed read is no line.
    const alsoFor = SITE_ID === 'kpop' && quiz.group_slug && quiz.group_slug !== CATCH_ALL_SLUG
      ? await safeFetch(loadAlsoFor({ id: quiz.group_id, slug: quiz.group_slug, name: quiz.group_name }), [], '[q/[slug]] also for')
      : [];
    return renderUxQuizPage({
      quiz,
      heading,
      // SEO-2 A7-10: the cover alt, the same text as og:image:alt.
      coverAlt: quizCoverAlt(heading, quiz.group_name, quiz.group_slug, teamQuiz),
      questionCount,
      intro,
      introAvg,
      perQuestionScore,
      extraStats,
      passRate,
      seoQuestions,
      related,
      // UX-1 Q8: the group's other quizzes the lists above read (not rendered), and the "Fans also play" top quizzes
      moreSameGroup: [...sameGroup, ...newestInGroup],
      alsoPlay: RELATED_GROUPS[quiz.group_slug] ? await safeFetch(getRelatedQuizzes(RELATED_GROUPS[quiz.group_slug]!), [], '[q/[slug]] also play') : [],
      moreFrom,
      triviaAvailable,
      dykFact: dykFact ? { fact: dykFact.fact, category: dykFact.category } : null,
      social,
      inThisQuiz,
      creatorNote: creatorNote ?? null,
      breadcrumbItems,
      quizJsonLd: { ...quizJsonLd, hasPart: questionsJsonLd(shown, answers) },
      answers,
      ...(alsoFor.length > 0 ? { alsoFor } : {}),
    });
  }

  return (
    <div className="py-4 md:py-6">
      <Breadcrumbs
        items={breadcrumbItems}
      />

      <QuizPlayer quiz={quizIntro} />

      {/* Owner / admin actions (Edit, Delete, Remove). Renders nothing for
          everyone else - client island so the page shell stays cacheable. */}
      <QuizOwnerActions quizId={quiz.id} creatorId={quizIntro.creatorId} />

      {/* SEO Mission 3, part F.1: the public embed generator (a client island). */}
      <EmbedQuizToggle slug={quiz.slug} title={quiz.title} />

      {/* UI-1 zone 5 - every server-rendered SEO block below the player now
          lives inside one "About this quiz" drawer. Server renders it OPEN, so
          the crawler and a cold visitor get all of it exactly as before; it
          only collapses client-side for a visitor who has just played. Not one
          crawlable string is edited, reworded or removed here: the drawer is a
          container, its children are byte-identical to what shipped before. */}
      <AboutQuizDrawer
        title="About this quiz"
        summary="Stats, leaderboard, the questions, and more"
      >
      {/* SEO indexguard PART 4 - the creator's own note, a crawlable human intro
          under the title (unique per page). Sanitized at write + read. */}
      {creatorNote && (
        <p className="text-[15px] text-primary leading-relaxed mt-6 max-w-2xl font-medium">{creatorNote}</p>
      )}

      {/* SEO Fix 2 - unique server-rendered intro paragraph (crawlable lead text). */}
      <p className="quiz-about-lead mt-6">{intro}</p>
      {/* SEO-2 A7-03 (rulebook 8.2): one in-body link to the hub, right under the intro, with the hub's own words. */}
      {SITE_ID === 'kpop' ? (
        <p className="quiz-about-hub mt-2">Every {quiz.group_name} fan quiz in one place: <Link href={`/${quiz.group_slug}-quiz`}>{quiz.group_name} quiz</Link>.</p>
      ) : null}

      {/* SEO indexguard PART 3 - cold-start "In this quiz" block. Crawlable, unique by
          construction (derived only from THIS quiz's data), spoiler-safe (prompts only).
          It sits BELOW the QuizPlayer, so the play CTA stays above the fold.
          UI-1 polish: carded, same tokens as the rest; the text is unchanged. */}
      {inThisQuiz && (
        <section className="quiz-inthis" aria-label="In this quiz">
          <h2 className="quiz-inthis-h">In this quiz</h2>
          <p className="quiz-inthis-sub">
            {inThisQuiz.contextLine}. {inThisQuiz.topicsLine.charAt(0).toUpperCase() + inThisQuiz.topicsLine.slice(1)}.
          </p>
          {inThisQuiz.sampleQuestions.length > 0 && (
            <>
              <p className="quiz-inthis-taste">A taste of the questions (no answers):</p>
              <ul className="quiz-inthis-qs">
                {inThisQuiz.sampleQuestions.map((q, i) => (
                  <li key={i}><span>{q}</span></li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      {/* SEO (audit v2) - crawlable engagement counts. The live reaction/comment
          widgets are a post-play client island; these counts render server-side. */}
      {(social.reactions > 0 || social.comments > 0 || quizIntro.likeCount > 0) && (
        <p className="quiz-about-counts">
          {[
            quizIntro.likeCount > 0 && `${quizIntro.likeCount.toLocaleString('en-US')} like${quizIntro.likeCount === 1 ? '' : 's'}`,
            social.reactions > 0 && `${social.reactions.toLocaleString('en-US')} reaction${social.reactions === 1 ? '' : 's'}`,
            social.comments > 0 && `${social.comments.toLocaleString('en-US')} comment${social.comments === 1 ? '' : 's'}`,
          ].filter(Boolean).join(' · ')}
        </p>
      )}

      {/* SEO-3 U1 - real per-quiz stats block. Crawlable numbers, threshold
          gates ranking-ish metrics (hidden below the shared unlock line).
          Renders nothing on zero-play quizzes. C4: quiz-type-aware -
          score-derived cells are suppressed for types where score is not
          per-question (guess_from_clues today). */}
      <QuizStatsBlock
        playCount={quiz.play_count}
        quizType={quiz.quiz_type}
        avgScorePercent={introAvg}
        passRatePercent={passRate}
        likeCount={quiz.like_count ?? 0}
        extra={extraStats}
      />

      {/* M1.19 - per-quiz Hall of Fame (public, ISR-baked; personal rank is an island) */}
      <QuizHallOfFame quizId={quiz.id} entries={hallOfFame} isClues={quiz.quiz_type === 'guess_from_clues'} />


      {/* SEO-4 (O3) - inline "Did you know?" card: ONE real fact, distinct per quiz.
          Shows a taste on the page itself; the trivia-entry below links to the full
          page. Honest emptiness: no fact -> nothing. */}
      {dykFact && (
        <aside className="quiz-dyk mt-6 max-w-2xl" aria-label="Did you know?">
          <span className="quiz-dyk-icon" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
              <path d="M9 1.5a5 5 0 00-3 9v1.75c0 .41.34.75.75.75h4.5c.41 0 .75-.34.75-.75V10.5a5 5 0 00-3-9z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
              <path d="M7 15.5h4M7.5 17h3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
            </svg>
          </span>
          <div className="quiz-dyk-body">
            <span className="quiz-dyk-eyebrow">Did you know{dykFact.category ? ` · ${dykFact.category}` : ''}</span>
            <p className="quiz-dyk-fact">{dykFact.fact}</p>
          </div>
        </aside>
      )}

      {/* J3 - entry point: learn the group's trivia before playing (conditional). */}
      {triviaAvailable && (
        <Link href={`/${quiz.group_slug}-trivia`} className="trivia-entry mt-6 max-w-2xl">
          <span className="trivia-entry-icon">
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
              <path d="M3 4A1.5 1.5 0 014.5 2.5H9V14H4.5A1.5 1.5 0 003 15.5V4z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
              <path d="M15 4A1.5 1.5 0 0013.5 2.5H9V14h4.5A1.5 1.5 0 0115 15.5V4z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
            </svg>
          </span>
          <span className="trivia-entry-text">
            <span className="trivia-entry-title">Learn before you play: {quiz.group_name} trivia</span>
            <span className="trivia-entry-sub">Fun facts even hardcore {quiz.fandom_name}s might not know</span>
          </span>
          <svg className="trivia-entry-arrow" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M6 4l4 4-4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </Link>
      )}

      {/* SEO Fix 1 - server-rendered, crawlable review of every question.
          Spoiler-safe: options are listed plainly with NO correct answer marked. */}
      {seoQuestions.length > 0 && (
        <details className="quiz-review">
          <summary className="quiz-review-summary">
            Show the {seoQuestions.length} questions in this quiz
          </summary>
          <div className="quiz-review-body">
            <p className="quiz-review-note">
              A preview of every question in this {quiz.group_name} quiz. The correct
              answers are revealed only when you play.
            </p>
            <ol className="quiz-review-list">
              {seoQuestions.map((q, i) => {
                const options =
                  q.options && q.options.length > 0
                    ? q.options
                    : typeof q.correct === 'boolean'
                      ? ['True', 'False']
                      : [];
                return (
                  <li key={i} className="quiz-review-item">
                    <p className="quiz-review-q">{q.question}</p>
                    {q.clues && q.clues.length > 0 && (
                      <ul className="quiz-review-clues">
                        {q.clues.map((c, j) => (
                          <li key={j}>{c}</li>
                        ))}
                      </ul>
                    )}
                    {options.length > 0 && (
                      <ul className="quiz-review-options">
                        {options.map((opt, j) => {
                          // Image-option quiz types store { label, image_url }
                          // instead of plain strings. Render the label so React
                          // doesn't crash trying to render the object directly.
                          const text =
                            typeof opt === 'string'
                              ? opt
                              : (opt as { label?: string })?.label ?? '';
                          return <li key={j}>{text}</li>;
                        })}
                      </ul>
                    )}
                    {q.fun_fact && (
                      <p className="quiz-review-fact">
                        <span>Fun fact:</span> {q.fun_fact}
                      </p>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>
        </details>
      )}

      {/* SEO Fix 3 - related quizzes: real crawlable <a href> links. */}
      {related.length > 0 && (
        <section className="related-quizzes" aria-label="Related quizzes">
          <h2 className="related-quizzes-title">More quizzes to play</h2>
          <ul className="related-quizzes-list">
            {related.map((rq) => (
              <li key={rq.id}>
                <a href={`/q/${rq.slug}`} className="related-quiz-link">
                  <span className="related-quiz-name">{cardAnchorTitle({ title: rq.title, groupName: rq.group_name, groupSlug: rq.group_slug, fandomName: rq.fandom_name, quizType: rq.quiz_type, difficulty: rq.difficulty })}</span>
                  <span className="related-quiz-meta">
                    {rq.group_name} · {rq.play_count.toLocaleString('en-US')} plays
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* SEO-3 Step 3 - link back to enriched group articles when they exist.
          Extends the group-links.ts pattern that powers /[slug]-quiz pages.
          Passes link equity from every /q/* page to the /articles/ hub. */}
      {(() => {
        const articleLinks = getGroupArticleLinks(quiz.group_slug);
        if (articleLinks.length === 0) return null;
        return (
          <section className="related-quizzes" aria-label={`Read more about ${quiz.group_name}`}>
            <h2 className="related-quizzes-title">Read more about {quiz.group_name}</h2>
            <ul className="quiz-article-links">
              {articleLinks.map((link) => (
                <li key={link.slug}>
                  <a href={`/articles/${link.slug}`} className="quiz-article-link">
                    {link.label}
                  </a>
                </li>
              ))}
              <li>
                <a href={`/${quiz.group_slug}-quiz`} className="quiz-article-link">
                  All {quiz.group_name} quizzes
                </a>
              </li>
            </ul>
          </section>
        );
      })()}
      </AboutQuizDrawer>

      {/* QA class 4 / SEO-3 Step 4: the enriched Quiz JSON-LD (built above, shared
          with the UX v11 render so both emit the same object). */}
      {jsonLdScript(quizJsonLd)}
      {/* BreadcrumbList JSON-LD is emitted by <Breadcrumbs> above (Home › Group › Quiz). */}
    </div>
  );
}
