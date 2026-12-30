// Run O1 twin (rule 18) of apps/quiz/src/app/(site)/quizzes/page.tsx, rows 31: copied by scripts/o1/twins-codemod.mjs; kpop modules imported, not copied.
import { jsonLdString } from '@/lib/seo/json-ld';
import Link from 'next/link';

import { getBrowseQuizzes, getLanguageCounts, type BrowseSort } from '@/lib/db/queries/quizzes';
import { isLanguage } from '@/lib/languages';
import { getAllGroups } from '@/lib/db/queries/groups';
import { releasedStats } from '@/lib/anime/released-counts';
import { AnimeQuizzesGuide } from '@/components/anime/quizzes-guide';
import { atLeast, getPublicStatsOrNull } from '@/lib/stats/site-stats';
import { BrowseQuizzes, type BrowseGroup, type SortKey, type TypeKey } from '@/components/quiz/browse-quizzes';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { safeFetch } from '@/lib/error-handling';
import { DEFAULT_OG_IMAGE } from '@/lib/seo/og';
import { SITE } from '@/lib/site/registry';
import { quizzesFaqs } from '@/app/(site)/quizzes/faq';
import { quizzesIndexRule, quizzesLastPage, quizzesNeedsLastPage, readQuizzesUrl } from '@/app/(site)/quizzes/index-rule';

import type { Metadata } from 'next';

// Bunnyverse: this build's base path, inlined by Next at build time ('' on kpop and hub, so the code is today's; '/anime' on the anime build).
const BASE_PATH = process.env.__NEXT_ROUTER_BASEPATH || '';

// ISR: revalidate hourly (SEO Fix 1). This page already server-renders the quiz
// grid as crawlable HTML; the shared cookie-reading <TopNav> keeps it dynamic
// (SSR) today, so this window stays dormant until the nav goes cookie-free.
export const revalidate = 3600;

export async function generateMetadata(
  { searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> },
): Promise<Metadata> {
  const sp = await searchParams;

  // Faceted URL strategy, SEO (owner, 2026-10-13): the whole rule lives in
  // ./index-rule (pure, unit-tested). Only /quizzes, its pages 2..N (self
  // canonical) and the sole real group facet are indexable. Part B (cannibalization
  // fix) is unchanged: /quizzes?group=<valid> (and its pagination) canonicals to
  // /<slug>-quiz so the group page owns the "<group> quiz" query. Every other facet
  // (lang and level included), 2+ facets, unknown params, a malformed ?page and a
  // page past the end get noindex,follow and a canonical to the closest clean URL.
  const url = readQuizzesUrl(sp);

  let validGroup = false;
  if (url.soleGroup !== null) {
    const groups = await safeFetch(getAllGroups(), [], '[browse meta] getAllGroups');
    validGroup = groups.some((g) => g.slug === url.soleGroup);
  }

  // The result size, only for ?page=N (N > 1) of an indexable view: the published
  // facet rows the v11 render counts its pages from (same inner joins as the browse
  // query, 1 h cache, so this is the page's own count). Imported on demand so the
  // flag-off route loads it only for ?page=N. A failed read = size unknown (the
  // page is then taken to be in range, never noindexed on a DB blip).
  let lastPage: number | null = null;
  if (quizzesNeedsLastPage(url, validGroup)) {
    const { getP2FacetRows } = await import('@/lib/ux-v1/p2/queries');
    const rows = await safeFetch(getP2FacetRows(), [], '[browse meta] facet rows');
    if (rows.length > 0) {
      const total = validGroup ? rows.filter((r) => r.groupSlug === url.soleGroup).length : rows.length;
      lastPage = quizzesLastPage(total, PAGE_SIZE);
    }
  }

  const { canonical, index: isIndexable } = quizzesIndexRule(url, { validGroup, lastPage });

  // CTR sprint: lead the title with the real catalog size, rounded down by the shared
  // helper so "N+" is always true (owner, 2026-10-14: the live stats of
  // lib/stats/site-stats.ts; the old floor of 380 and a week-old cache said 430+ for 455).
  const stats = await releasedStats(await getPublicStatsOrNull());
  const countLabel = stats ? `${atLeast(stats.quizzes)} ` : '';

  return {
    // SEO (owner, 2026-10-14): within 60 characters with the suffix (", Every Group" dropped).
    title: `Anime Quizzes: ${countLabel}Free Fan-Made Tests`,
    description:
      `Browse ${countLabel}free anime quizzes made by fans. Filter by series or type, sort by trending, newest, or most played, and test your oshi knowledge now.`,
    openGraph: {
      title: 'Browse anime Quizzes | OtakuQuiz',
      description: 'Every anime quiz, filtered and sorted your way.',
      url: canonical,
      images: [DEFAULT_OG_IMAGE],
    },
    twitter: { card: 'summary_large_image' },
    alternates: { canonical },
    ...(isIndexable ? {} : { robots: { index: false, follow: true } }),
  };
}

const PAGE_SIZE = 48;

const SORT_KEYS: SortKey[] = ['all', 'trending', 'newest', 'most_played', 'top_rated'];
const TYPE_KEYS: TypeKey[] = ['classic', 'image', 'intruder', 'tf', 'clue'];

/** UI sort key → server BrowseSort ('all' = all-time popular default). */
function sortToBrowse(s: SortKey): BrowseSort {
  switch (s) {
    case 'newest': return 'new';
    case 'all': return 'most_played';
    case 'trending': return 'trending';
    case 'most_played': return 'most_played';
    case 'top_rated': return 'top_rated';
  }
}

/** UI type key → DB quiz_type. */
function typeToDb(t: TypeKey): string {
  switch (t) {
    case 'classic': return 'multiple_choice';
    case 'image': return 'image';
    case 'intruder': return 'intruder';
    case 'tf': return 'true_false';
    case 'clue': return 'guess_from_clues';
  }
}

function first(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function BrowseQuizzesPage({ searchParams }: PageProps): Promise<React.ReactElement> {
  const sp = await searchParams;

  // UX v11 (P2), flag on only: same URL, H1, intro, FAQ, JSON-LD and canonical logic.
  // The env test is written out (not UX_V1) so the bundler inlines it and, with the
  // flag off, drops this import and its client islands from the route: flag-off
  // /quizzes ships no P2 code at all.
  if (process.env.NEXT_PUBLIC_UX_V1 === '1' || process.env.NEXT_PUBLIC_UX_V1 === 'true') {
    const { renderP2Quizzes } = await import('@/app/(site)/quizzes/ux-page');
    return renderP2Quizzes(sp, AnimeQuizzesGuide);
  }

  const groups = await safeFetch(getAllGroups(), [], '[browse] getAllGroups');

  // Resolve & validate filters from the URL.
  const groupSlug = first(sp.group) ?? null;
  const groupOption = groupSlug ? groups.find((g) => g.slug === groupSlug) ?? null : null;
  const resolvedGroup = groupOption ? groupSlug : null; // unknown slug → no filter

  const typeParam = first(sp.type) as TypeKey | undefined;
  const initialType: TypeKey | null = typeParam && TYPE_KEYS.includes(typeParam) ? typeParam : null;

  const sortParam = first(sp.sort) as SortKey | undefined;
  // Default = "All" (all-time popular) so group/type filters never land on an
  // empty grid the way last-30-days "Trending" would.
  const initialSort: SortKey = sortParam && SORT_KEYS.includes(sortParam) ? sortParam : 'all';

  // Q-B2: language filter. Only real languages are offered; an unknown ?lang is ignored.
  const langParam = first(sp.lang);
  const languageCounts = await safeFetch(getLanguageCounts(), [], '[browse] getLanguageCounts');
  const initialLanguage =
    langParam && isLanguage(langParam) && languageCounts.some((lc) => lc.language === langParam)
      ? langParam
      : null;

  const initialQuizzes = await safeFetch(
    getBrowseQuizzes({
      groupId: groupOption?.id ?? null,
      quizType: initialType ? typeToDb(initialType) : null,
      language: initialLanguage,
      sort: sortToBrowse(initialSort),
      offset: 0,
      limit: PAGE_SIZE,
    }),
    [],
    '[browse] getBrowseQuizzes',
  );

  // SEO Fix 3 - crawlable pagination. `?page=N` server-renders that page's quiz
  // links in a <noscript> block (humans keep the JS "load more" above); crawlers
  // walk page 1 → 2 → … via real <a href> anchors + rel=next/prev.
  const page = Math.max(1, Number.parseInt(first(sp.page) ?? '1', 10) || 1);
  const pageQuizzes = page === 1
    ? initialQuizzes
    : await safeFetch(
        getBrowseQuizzes({
          groupId: groupOption?.id ?? null,
          quizType: initialType ? typeToDb(initialType) : null,
          language: initialLanguage,
          sort: sortToBrowse(initialSort),
          offset: (page - 1) * PAGE_SIZE,
          limit: PAGE_SIZE,
        }),
        [],
        '[browse] page slice',
      );
  const hasPrevPage = page > 1;
  const hasNextPage = pageQuizzes.length >= PAGE_SIZE;
  const pageHref = (n: number): string => {
    const p = new URLSearchParams();
    if (resolvedGroup) p.set('group', resolvedGroup);
    if (initialType) p.set('type', initialType);
    if (initialLanguage) p.set('lang', initialLanguage);
    if (initialSort !== 'all') p.set('sort', initialSort);
    if (n > 1) p.set('page', String(n));
    const qs = p.toString();
    return qs ? `${BASE_PATH}/quizzes?${qs}` : `${BASE_PATH}/quizzes`;
  };

  const groupsForFilter: BrowseGroup[] = groups
    .filter((g) => g.quiz_count > 0)
    .slice(0, 40)
    .map((g) => ({
      id: g.id,
      name: g.name,
      slug: g.slug,
      logo_url: g.logo_url,
      display_color: g.display_color,
      text_color: g.text_color,
    }));

  // SEO: a concise FAQ for the "K-pop quizzes" query - real content depth, long-tail
  // coverage, and internal links into the group hubs + /create. Shown only on the
  // canonical /quizzes view (no group facet, page 1) so it never duplicates onto the
  // group-canonicalized facet URLs.
  const showFaq = !resolvedGroup && page === 1;
  const faqLink: React.CSSProperties = { color: 'var(--brand)', fontWeight: 600 };
  const faqStats = await releasedStats(await getPublicStatsOrNull());
  const quizFaqs = quizzesFaqs((href, label) => <Link href={href} style={faqLink}>{label}</Link>, faqStats && faqStats.groupsWithQuizzes !== null ? { quizzes: atLeast(faqStats.quizzes), groups: atLeast(faqStats.groupsWithQuizzes) } : null);

  return (
    <div className="pt-4 md:pt-6 pb-8">
      <Breadcrumbs
        items={[
          { label: 'Home', href: '/' },
          { label: 'Browse All Quizzes' },
        ]}
      />

      {/* §3a - page header (matches the home hero's type treatment) */}
      <header style={{ margin: '4px 0' }}>
        <h1 style={{ fontSize: 'clamp(28px, 5vw, 40px)', fontWeight: 800, letterSpacing: '-0.025em', lineHeight: 1.05, margin: 0, color: 'var(--txt1)' }}>
          
          anime <span style={{ fontStyle: 'italic', fontWeight: 500, color: 'var(--brand)' }}>quizzes</span>
        </h1>
        <p style={{ marginTop: 10, fontSize: 14, color: 'var(--txt2)' }}>
          
          Browse every anime quiz on the site, filter by series or type, and sort by trending, newest, or most played.
        </p>
      </header>

      <BrowseQuizzes
        initialQuizzes={initialQuizzes}
        groups={groupsForFilter}
        languageCounts={languageCounts}
        initialGroup={resolvedGroup}
        initialType={initialType}
        initialLanguage={initialLanguage}
        initialSort={initialSort}
      />

      {/* SEO Fix 3 - crawlable page anchors for bots / no-JS (humans use "load more"). */}
      <noscript>
        <nav className="crawl-pagination" aria-label="Quiz pages">
          <ul>
            {pageQuizzes.map((q) => (
              <li key={q.id}>
                <a href={`${BASE_PATH}/q/${q.slug}`}>{q.title}</a>
              </li>
            ))}
          </ul>
          <p>
            {hasPrevPage && (
              <a rel="prev" href={pageHref(page - 1)}>← Previous</a>
            )}
            {' '}Page {page}{' '}
            {hasNextPage && (
              <a rel="next" href={pageHref(page + 1)}>Next →</a>
            )}
          </p>
        </nav>
      </noscript>

      {/* SEO P2.3: schema.org ItemList of the quizzes on this page (real data, the
          same set the noscript nav lists), so /quizzes is eligible for a list rich
          result. Crawlable /q/<slug> URLs + real titles. */}
      {pageQuizzes.length > 0 && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: jsonLdString({
              '@context': 'https://schema.org',
              '@type': 'ItemList',
              name: 'anime quizzes',
              itemListElement: pageQuizzes.map((q, i) => ({
                '@type': 'ListItem',
                position: i + 1,
                url: `${SITE.url}/q/${q.slug}`,
                name: q.title,
              })),
            }),
          }}
        />
      )}

      {showFaq && (
        <>
          <section aria-labelledby="quizzes-faq" style={{ marginTop: 36, maxWidth: 720 }}>
            <h2 id="quizzes-faq" style={{ fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em', color: 'var(--txt1)', marginBottom: 14 }}>anime quizzes: FAQ</h2>
            <dl style={{ display: 'flex', flexDirection: 'column', gap: 16, margin: 0 }}>
              {quizFaqs.map((f) => (
                <div key={f.q}>
                  <dt style={{ fontSize: 15, fontWeight: 700, color: 'var(--txt1)' }}>{f.q}</dt>
                  <dd style={{ margin: '4px 0 0', fontSize: 14, color: 'var(--txt2)', lineHeight: 1.55 }}>{f.a}</dd>
                </div>
              ))}
            </dl>
          </section>
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
              __html: jsonLdString({
                '@context': 'https://schema.org',
                '@type': 'FAQPage',
                mainEntity: quizFaqs.map((f) => ({
                  '@type': 'Question',
                  name: f.q,
                  acceptedAnswer: { '@type': 'Answer', text: f.text },
                })),
              }),
            }}
          />
        </>
      )}
    </div>
  );
}
