import { jsonLdString } from '@/lib/seo/json-ld';
import { Suspense } from 'react';
import Link from 'next/link';

import { getBrowseQuizzes, getNewQuizzes, getMostLikedQuizzes, getQuizOfTheDay } from '@/lib/db/queries/quizzes';
import { getAllGroups } from '@/lib/db/queries/groups';
import { safeFetch } from '@/lib/error-handling';
import { HomeHero } from '@/components/home/home-hero';
import { ActivityTicker } from '@/components/home/activity-ticker';
import { HomeStreakNudge } from '@/components/home/home-streak-nudge';
import { HomeQotd } from '@/components/home/home-qotd';
import { HomeBtotd } from '@/components/home/home-btotd';
import { QuizCardHover } from '@/components/quiz/quiz-card-hover';
import { buildTeaser } from '@/lib/quiz/teaser';
import { DiscordCommunityStrip } from '@/components/discord/discord-community';
import { HomeGroupPills } from '@/components/home/home-group-pills';
import { ScrollRow } from '@/components/ui/scroll-row';
import { VerseHomeStrip } from '@/components/verse/verse-home-strip';
import { QuizCard } from '@/components/ui/quiz-card';
import { WorldHomeRedirect } from '@/components/layout/world-home-redirect';
import { KpopHomeSurprise } from '@/components/home/ux-v1/kpop-home-surprise';
import { HomeAnswer } from '@/components/home/ux-v1/home-answer';
import { UxHome } from '@/components/home/ux-v1/ux-home';
import { UX_V1 } from '@/lib/ux-v1';
import { DEFAULT_OG_IMAGE } from '@/lib/seo/og';
import { ORGANIZATION_ID, WEBSITE_ID } from '@/lib/seo/org';
import { atLeast, getPublicStatsOrNull } from '@/lib/stats/site-stats';
import { cardAnchorOf } from '@/lib/seo/card-title';

// Imported here, not added to the UX sheet: every page links that one sheet, and this block belongs to this page (CR-015).
import '@/styles/kpop/home-surprise.css';
import '@/styles/kpop/home-ux2.css';

import type { Metadata } from 'next';

// ISR: revalidate hourly. The home page already server-renders its quiz/game
// content as crawlable HTML. force-dynamic was added when NEXT_PUBLIC_SUPABASE_URL
// wasn't available at build prerender; that env is now wired in Production so
// we let Next.js decide: if any descendant reads cookies/headers it auto-dynamic
// (SSR), otherwise this revalidate window kicks in and Supabase load drops.
export const revalidate = 3600;
// P3 (outage of 2026-12-20): a render or a call that waits on a database that no longer answers ends at 30 s, not at the platform's 300 s.
export const maxDuration = 30;

// Owner, 2026-10-14: the quiz count is live (lib/stats/site-stats.ts), the same number the
// rest of the site prints; it said "380+" for 455 published quizzes.
function homeCopy(quizzes: string | null): { title: string; social: string; description: string } {
  const n = quizzes ? `${quizzes} ` : '';
  return {
    title: `K-pop Quiz - ${n}Free Fan-Made Quizzes for Every Group`,
    social: `K-pop Quiz - ${n}Free Fan-Made Quizzes | KpopQuiz`,
    description: `Play ${n}free K-pop quizzes made by real fans. Test your knowledge of BTS, BLACKPINK, Stray Kids, aespa, NewJeans, ILLIT and every K-pop group. No sign-up.`,
  };
}

export async function generateMetadata(): Promise<Metadata> {
  const stats = await getPublicStatsOrNull();
  const copy = homeCopy(stats ? atLeast(stats.quizzes) : null);
  return {
  // SEO P1.1: the home is the #1 page and it is what ranks for the head term
  // "kpop quiz" (5127 impr, pos 9.14, CTR 4.21%). A plain string title gets the
  // root template `%s | KpopQuiz` appended, which doubled the brand
  // ("KpopQuiz ... | KpopQuiz"). `title.absolute` bypasses the template (the
  // template stays correct for every OTHER page), leading with the head term and a
  // benefit, with the brand carried once by the site name / OG. No hardcoded
  // suffix (see the quiz-metadata-title-template gotcha).
  title: { absolute: copy.title },
  description: copy.description,
  openGraph: {
    title: copy.social,
    description: copy.description,
    url: '/',
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: 'summary_large_image',
    title: copy.social,
    description: copy.description,
  },
  alternates: {
    canonical: '/',
    languages: {
      en: '/',
      'x-default': '/',
    },
  },
  };
}

const SEE_ALL: React.CSSProperties = {
  fontSize: 12, fontWeight: 600, color: 'var(--brand)', textDecoration: 'none', whiteSpace: 'nowrap',
};
const HEAD: React.CSSProperties = {
  display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 14,
};

// Reserved-space skeletons for each streamed section. Heights are measured
// from the resolved content (mobile via PerformanceObserver, desktop via CSS
// grid rules) so the layout shifts neither up nor down when async data lands.
function SkelDaily(): React.ReactElement {
  return (
    <section className="home-section" aria-hidden="true">
      <div className="daily-twoup">
        <div className="home-skel home-skel-card" />
        <div className="home-skel home-skel-card" />
      </div>
    </section>
  );
}
function SkelTrending(): React.ReactElement {
  return (
    <section className="home-section" aria-hidden="true">
      <div className="home-skel home-skel-trending" />
    </section>
  );
}
function SkelGroups(): React.ReactElement {
  return (
    <section className="home-section" aria-hidden="true">
      <div className="home-skel home-skel-groups" />
    </section>
  );
}

/* ---------- Async streaming sections ---------- */

async function QotdSection(): Promise<React.ReactElement> {
  // Premium daily pair: Quiz of the day + Blindtest of the day. BToTD is a
  // client island (always present), so this section always renders.
  const qotd = await safeFetch(getQuizOfTheDay(), null, '[home] getQuizOfTheDay');
  return (
    <section className="home-section">
      <div className="daily-twoup">
        {qotd && <HomeQotd quiz={qotd} />}
        <HomeBtotd />
      </div>
    </section>
  );
}

async function TrendingSection(): Promise<React.ReactElement> {
  const quizzes = await safeFetch(
    getBrowseQuizzes({ sort: 'trending', offset: 0, limit: 6 }),
    [],
    '[home] trending',
  );
  if (quizzes.length === 0) return <></>;

  return (
    <section className="home-section home-section-tight">
      <div style={HEAD}>
        <p className="sec-label" style={{ marginBottom: 0 }}>Trending this week</p>
        <Link href="/quizzes/popular-this-week" style={SEE_ALL}>See all →</Link>
      </div>

      <ScrollRow scrollerClassName="trending-carousel">
        {quizzes.map((q, i) => {
          const teaser = buildTeaser(q);
          return (
            <div className="trending-item" key={q.id}>
              {teaser
                ? <QuizCardHover teaser={teaser}><QuizCard quiz={q} index={i} showScore={false} /></QuizCardHover>
                : <QuizCard quiz={q} index={i} showScore={false} />}
            </div>
          );
        })}
      </ScrollRow>
    </section>
  );
}

async function NewQuizzesSection(): Promise<React.ReactElement> {
  const quizzes = await safeFetch(
    getNewQuizzes(0, 6),
    [],
    '[home] new quizzes',
  );
  if (quizzes.length === 0) return <></>;

  return (
    <section className="home-section home-section-tight">
      <div style={HEAD}>
        <p className="sec-label" style={{ marginBottom: 0 }}>New quizzes</p>
        <Link href="/new" style={SEE_ALL}>See all &#8594;</Link>
      </div>
      <ScrollRow scrollerClassName="trending-carousel">
        {quizzes.map((q, i) => {
          const teaser = buildTeaser(q);
          return (
            <div className="trending-item" key={q.id}>
              {teaser
                ? <QuizCardHover teaser={teaser}><QuizCard quiz={q} index={i} showScore={false} /></QuizCardHover>
                : <QuizCard quiz={q} index={i} showScore={false} />}
            </div>
          );
        })}
      </ScrollRow>
    </section>
  );
}

async function AllTimeBestSection(): Promise<React.ReactElement> {
  const quizzes = await safeFetch(
    getMostLikedQuizzes(0, 6),
    [],
    '[home] all-time best',
  );
  if (quizzes.length === 0) return <></>;

  return (
    <section className="home-section">
      <div style={HEAD}>
        <p className="sec-label" style={{ marginBottom: 0 }}>All-time best</p>
        <Link href="/most-liked" style={SEE_ALL}>See all &#8594;</Link>
      </div>
      <ScrollRow scrollerClassName="trending-carousel">
        {quizzes.map((q, i) => {
          const teaser = buildTeaser(q);
          return (
            <div className="trending-item" key={q.id}>
              {teaser
                ? <QuizCardHover teaser={teaser}><QuizCard quiz={q} index={i} showScore={false} /></QuizCardHover>
                : <QuizCard quiz={q} index={i} showScore={false} />}
            </div>
          );
        })}
      </ScrollRow>
    </section>
  );
}

async function GroupSection(): Promise<React.ReactElement> {
  const groups = await safeFetch(getAllGroups(), [], '[home] getAllGroups');
  return <HomeGroupPills groups={groups} />;
}

// SEO P2.3: a schema.org ItemList of the site's featured (trending) quizzes. SEO-2 S12: this is
// semantics for Bing and AI readers only. Google's carousel result exists for Course, Movie, Recipe
// and Restaurant lists, so no rich result is expected from it. Real
// data only - the same cached trending read the Trending rail uses, mapped to the
// crawlable /q/<slug> URLs. Renders nothing when there is no data. Emits a <script>
// only, no visible UI, so it stays out of the way of the static/ISR render.
async function HomeFeaturedJsonLd(): Promise<React.ReactElement | null> {
  const quizzes = await safeFetch(
    getBrowseQuizzes({ sort: 'trending', offset: 0, limit: 10 }),
    [],
    '[home] itemlist',
  );
  if (quizzes.length === 0) return null;
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: jsonLdString({
          '@context': 'https://schema.org',
          '@type': 'ItemList',
          name: 'Trending K-pop quizzes',
          itemListElement: quizzes.map((q, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            url: `https://kpopquiz.org/q/${q.slug}`,
            // SEO-2 R1-G1 (rulebook 7, A7-02): the anchor the Trending cards show (cardAnchorOf), never the raw creator title.
            name: cardAnchorOf(q),
          })),
        }),
      }}
    />
  );
}

/* ---------- Page ---------- */

// The site's WebSite JSON-LD. SEO-2 S8: no SearchAction any more (rulebook section 7: no investment in it; Google retired the
// sitelinks search box in October 2024; OtakuQuiz already dropped it). One object for both homes so the
// UX v1 home emits byte-identical structured data.
const WEBSITE_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  '@id': WEBSITE_ID,
  name: 'KpopQuiz',
  // Owner, 2026-10-14: the site name Google may show, and the brand fans type.
  alternateName: 'kpopquiz.org',
  url: 'https://kpopquiz.org',
  description: 'K-pop quizzes made by fans, for fans: play and create quizzes about BTS, BLACKPINK, Stray Kids, aespa, NewJeans and many more groups.',
  publisher: { '@id': ORGANIZATION_ID },
  inLanguage: 'en',
};

export default function HomePage(): React.ReactElement {
  if (UX_V1) {
    // UX v11 home (P1), behind NEXT_PUBLIC_UX_V1 (default off). Same metadata,
    // canonical, hreflang, JSON-LD, H1 and intro as the live home. Its client
    // islands sit behind next/dynamic (components/home/ux-v1/islands.tsx), so the
    // flag-off home ships none of their code.
    return (
      <UxHome
        head={(
          <>
            <WorldHomeRedirect />
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(WEBSITE_JSON_LD) }} />
            <Suspense fallback={null}>
              <HomeFeaturedJsonLd />
            </Suspense>
          </>
        )}
        afterTrending={<KpopHomeSurprise />}
        // SEO-2B (A4-15, A6-07, B4-04): the answer block of the home, at its foot (components/home/ux-v1/home-answer.tsx).
        foot={<HomeAnswer mascot />}
      />
    );
  }
  return (
    <div className="pt-1 pb-8">
      {/* W-NAV: returning Verse-preferrers may be opened at /verse (client-side,
          cookie-gated, crawler-safe - see WorldHomeRedirect). No-op for everyone
          else, so the games home stays the games home for crawlers + new visitors. */}
      <WorldHomeRedirect />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLdString(WEBSITE_JSON_LD),
        }}
      />
      <Suspense fallback={null}>
        <HomeFeaturedJsonLd />
      </Suspense>

      {/* 0. Activity ticker (Option A; client island; home stays static/ISR;
          renders nothing when the feed is quiet) */}
      <ActivityTicker />

      {/* 1. Hero */}
      <HomeHero />

      {/* 1b. Streak surface (client island; home stays static/ISR) */}
      <HomeStreakNudge />

      {/* 2. The daily pair (quiz of the day + blindtest of the day) now takes the
          high content slot directly under the hero. The retired tier-list launch
          band and the game/battle-of-the-day rows freed this space; the energy
          re-routes to the two daily surfaces that remain (REFONTE P1). */}
      <Suspense fallback={<SkelDaily />}>
        <QotdSection />
      </Suspense>

      {/* 3. Trending this week */}
      <Suspense fallback={<SkelTrending />}>
        <TrendingSection />
      </Suspense>

      {/* 3b. New quizzes */}
      <Suspense fallback={<SkelTrending />}>
        <NewQuizzesSection />
      </Suspense>

      {/* 3c. All-time best */}
      <Suspense fallback={<SkelTrending />}>
        <AllTimeBestSection />
      </Suspense>

      {/* 4. Verse spaces (portal v1, Option A: additive body strip, no head change) */}
      <VerseHomeStrip />

      {/* 5. Browse by group - the group hubs take the freed mid-page slot the
          games teaser held (REFONTE P1 energy re-route to group hubs). */}
      <Suspense fallback={<SkelGroups />}>
        <GroupSection />
      </Suspense>

      {/* 6. Discord community strip (K4 - subtle, below the fold) */}
      <div className="home-section" style={{ marginTop: 8 }}>
        <DiscordCommunityStrip />
      </div>
    </div>
  );
}
