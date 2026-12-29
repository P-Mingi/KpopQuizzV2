import { notFound } from 'next/navigation';

import { getGroupBySlug } from '@/lib/db/queries/groups';
import { getQuizzesByGroup } from '@/lib/db/queries/quizzes';
import { hubPublishedCount } from '@/lib/seo/hub-count';
import { withOfficialName } from '@/lib/seo/official-name';
import { safeFetch } from '@/lib/error-handling';
import { getOverriddenFacts } from '@/lib/trivia/facts';
import { TRIVIA_MIN_FACTS } from '@/lib/db/queries/trivia';
import { GroupQuizPage, generateGroupQuizMetadata } from './group-quiz-page';
import { GroupTriviaPage, generateGroupTriviaMetadata } from './group-trivia-page';
import { SourcedTriviaPage, generateSourcedTriviaMetadata } from './sourced-trivia-page';
import { getSourcedTrivia } from '@/lib/trivia/sourced/store';
import { UX_V1 } from '@/lib/ux-v1';
import { GroupHubV11 } from '@/components/group/ux-v1/hub';
// UX-1 Q9: the hub's play row (components/group/ux-v1/play-row.tsx) is drawn by prototype C's sheet, under .kq-c.
import '@/styles/kpop/proto-c.css';
import { THEME_SLUGS } from '@/lib/hubs/general-themes';

import type { Metadata } from 'next';

interface SlugPageProps {
  params: Promise<{ slug: string }>;
}

const RESERVED_SLUGS = [
  'trending', 'new', 'most-liked', 'terms', 'privacy', 'login', 'settings',
  'admin', 'search', 'onboarding', 'banned', 'create', 'easy-kpop-quizzes',
  'hard-kpop-quizzes', 'kpop-quiz-2026', 'guess-the-kpop-idol', 'kpop-true-or-false',
  // General K-pop theme pages (SEO phase 1): their own routes, never a group hub.
  ...THEME_SLUGS,
];

// ISR: every 3 hours (COUTS-1; it was one hour, 5 minutes in fact because of a cache underneath). A quiz published, edited or removed
// refreshes its own hub at once (lib/seo/quiz-freshness.ts); the play counts, comments and ranks follow the time.
//
// FREE-VIABILITY: the child pages' reads are now cookie-free (getGroupBySlug and
// the group-hub queries moved to createPublicReadClient + unstable_cache), and the
// shared <TopNav> was already cookie-free, so the DYNAMIC_SERVER_USAGE that once
// forced this route dynamic is gone. A dynamic route segment renders per-request
// (Cache-Control: no-store) UNLESS it declares generateStaticParams, so declaring
// one is what flips this route from Dynamic to ISR: a crawl of a group hub now
// serves cached HTML with ZERO DB work instead of re-rendering every time.
//
// It returns [] on purpose: the PRESENCE of the export is what enables ISR (proven
// - the route builds as `●` and /bts-quiz serves MISS then HIT), while returning no
// params means the build prerenders NOTHING and so makes ZERO DB calls for this
// route. Every hub renders on-demand on first hit and caches thereafter. This is
// deliberate: prerendering the hubs made the build depend on the DB being healthy,
// and under the nano's crawl-load timeouts getGroupBySlug (a hard throw, unlike the
// fail-soft group-hub reads) killed the export. On-demand rendering keeps the build
// DB-independent AND avoids baking a 404 for a real group that timed out at build.
export const revalidate = 10800;

export async function generateStaticParams(): Promise<Array<{ slug: string }>> {
  return [];
}

function parseSlug(slug: string): { type: 'quiz' | 'trivia'; groupSlug: string } | null {
  if (RESERVED_SLUGS.includes(slug)) return null;
  if (slug.endsWith('-quiz')) return { type: 'quiz', groupSlug: slug.replace(/-quiz$/, '') };
  if (slug.endsWith('-trivia')) return { type: 'trivia', groupSlug: slug.replace(/-trivia$/, '') };
  return null;
}

/** The hub reads the entry its own address refreshes (CacheScope, lib/db/cache-policy.ts); the trivia page, no quiz change names it, keeps the shared one. */
function groupOf(p: { type: 'quiz' | 'trivia'; groupSlug: string }): ReturnType<typeof getGroupBySlug> {
  return getGroupBySlug(p.groupSlug, p.type === 'quiz' ? 'hub' : 'shared');
}

export async function generateMetadata({ params }: SlugPageProps): Promise<Metadata> {
  const { slug } = await params;
  const parsed = parseSlug(slug);
  if (!parsed) return {};

  const group = await groupOf(parsed);
  if (!group) return {};

  if (parsed.type === 'quiz') {
    // Audit 04 P1-1: "Easy to Hard" only when the group has two levels or more. The same cached read the page makes (getQuizzesByGroup popular, 10).
    // SEO-2 R1-G3: the count of the head is the one the v11 body prints, the published list of the hub (one shared helper, the same cached read).
    const [popular, published] = await Promise.all([
      safeFetch(getQuizzesByGroup(group.id, 'popular', 0, 10, 'hub'), [], '[group-quiz] metadata levels'),
      UX_V1 ? hubPublishedCount(group.id) : Promise.resolve(undefined),
    ]);
    return generateGroupQuizMetadata(group, new Set(popular.map((q) => q.difficulty)).size, published);
  }

  // SEO Mission 2, part E: a group with a sourced fact file (enough verified items) gets the
  // question and answer bank at the same URL; the others keep the fun facts page below.
  const sourced = getSourcedTrivia(group.slug);
  if (sourced) return generateSourcedTriviaMetadata(group, sourced);

  // Trivia eligibility gate at the route level. generateMetadata resolves
  // BEFORE the page body streams (the root loading.tsx shell would otherwise
  // commit a 200), so calling notFound() here for an ineligible / suppressed
  // group yields a TRUE 404 instead of a soft-404. getOverriddenFacts is
  // cache()'d, so the page render below reuses this result with no extra query.
  const facts = await getOverriddenFacts(group.id, group.slug);
  if (facts.length < TRIVIA_MIN_FACTS) notFound();

  return generateGroupTriviaMetadata(group, facts.length);
}

export default async function SlugPage({ params }: SlugPageProps): Promise<React.ReactElement> {
  const { slug } = await params;
  const parsed = parseSlug(slug);
  if (!parsed) notFound();

  const group = await groupOf(parsed);
  if (!group) notFound();

  // UX v11 (NEXT_PUBLIC_UX_V1, default off): the v11 hub, same metadata, H1, intro,
  // FAQ, JSON-LD and links. Flag off renders exactly today's page. The -trivia
  // pages keep today's content inside the v11 shell.
  // SEO-2B (A1-04, A4-03): the hub writes the group's official stylization, as its head does (lib/seo/official-name.ts), before and after the owner renames the row.
  if (parsed.type === 'quiz') return UX_V1 ? GroupHubV11({ group: withOfficialName(group) }) : GroupQuizPage({ group: withOfficialName(group) });
  const sourced = getSourcedTrivia(group.slug);
  if (sourced) return SourcedTriviaPage({ group, file: sourced });
  return GroupTriviaPage({ group });
}
