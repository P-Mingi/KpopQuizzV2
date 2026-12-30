// Run O1 twin (rule 18) of apps/quiz/src/app/(site)/page.tsx: copied by scripts/o1/twins-codemod.mjs --one.
import { jsonLdString } from '@/lib/seo/json-ld';
import { Suspense } from 'react';
import Link from 'next/link';

import { getBrowseQuizzes, getNewQuizzes, getMostLikedQuizzes, getQuizOfTheDay } from '@/lib/db/queries/quizzes';
import { getAllGroups } from '@/lib/db/queries/groups';
import { safeFetch } from '@/lib/error-handling';
import { HomeHero } from '@/components/home/home-hero';
import { HomeStreakNudge } from '@/components/home/home-streak-nudge';
import { HomeQotd } from '@/components/home/home-qotd';
import { QuizCardHover } from '@/components/quiz/quiz-card-hover';
import { buildTeaser } from '@/lib/quiz/teaser';
import { DiscordCommunityStrip } from '@/components/discord/discord-community';
import { HomeGroupPills } from '@/components/home/home-group-pills';
import { ScrollRow } from '@/components/ui/scroll-row';
import { VerseHomeStrip } from '@/components/verse/verse-home-strip';
import { QuizCard } from '@/components/ui/quiz-card';
import { UxHome } from '@/components/home/ux-v1/ux-home';
import { AnimeHomeSurprise } from '@/components/anime/home-surprise';
import { HomeAnswer } from '@/components/home/ux-v1/home-answer';
import { AnimeHowItWorks } from '@/components/anime/home-how';
import { UX_V1 } from '@/lib/ux-v1';
import { DEFAULT_OG_IMAGE } from '@/lib/seo/og';
import { organizationId, websiteId } from '@/lib/site/jsonld';
import { REGISTRY, SITE } from '@/lib/site/registry';
import { releasedStats } from '@/lib/anime/released-counts';
import { GUIDE_SERIES } from '@/lib/anime/release/pages';
import { atLeast, getPublicStatsOrNull } from '@/lib/stats/site-stats';

import type { Metadata } from 'next';

// ISR: revalidate hourly. The home page already server-renders its quiz/game
// content as crawlable HTML. force-dynamic was added when NEXT_PUBLIC_SUPABASE_URL
// wasn't available at build prerender; that env is now wired in Production so
// we let Next.js decide: if any descendant reads cookies/headers it auto-dynamic
// (SSR), otherwise this revalidate window kicks in and Supabase load drops.
export const revalidate = 3600;

// Owner, 2026-10-14: the quiz count is live (lib/stats/site-stats.ts), the same number the
// rest of the site prints; it said "380+" for 455 published quizzes.
function homeCopy(quizzes: string | null): { title: string; social: string; description: string } {
  const n = quizzes ? `${quizzes} ` : '';
  return {
    title: `Anime Quiz - ${n}Free Fan-Made Quizzes for Every Series`,
    social: `Anime Quiz - ${n}Free Fan-Made Quizzes | OtakuQuiz`,
    description: `Play ${n}free anime quizzes made by real fans, with a spoiler shield that hides what you have not watched. Test your knowledge of your favourite series.`,
  };
}

export async function generateMetadata(): Promise<Metadata> {
  const stats = await releasedStats(await getPublicStatsOrNull());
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
    // The site url itself: a relative '/' joins the base path with a trailing slash (https://bunnyverse.org/anime/, a 308).
    url: SITE.url,
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: 'summary_large_image',
    title: copy.social,
    description: copy.description,
  },
  // English only: anime has no /pt (C3), so no hreflang.
  alternates: { canonical: SITE.url },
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
  // The quiz of the day (OtakuQuiz has no blind test, so no daily pair).
  const qotd = await safeFetch(getQuizOfTheDay(), null, '[home] getQuizOfTheDay');
  return (
    <section className="home-section">
      <div className="daily-twoup">
        {qotd && <HomeQotd quiz={qotd} />}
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

// SEO P2.3: a schema.org ItemList of the site's featured (trending) quizzes, so
// the home is eligible for a carousel/list rich result (it had WebSite only). Real
// data only - the same cached trending read the Trending rail uses, mapped to the
// crawlable /q/<slug> URLs. Renders nothing when there is no data. Emits a <script>
// only, no visible UI, so it stays out of the way of the static/ISR render.
async function HomeFeaturedJsonLd(): Promise<React.ReactElement | null> {
  // The same series as the Trending rail (lib/ux-v1/p1/home-data.ts): the ones with a guide.
  const read = await safeFetch(
    getBrowseQuizzes({ sort: 'trending', offset: 0, limit: 48 }),
    [],
    '[home] itemlist',
  );
  const quizzes = read.filter((q) => GUIDE_SERIES.includes(q.group_slug ?? '')).slice(0, 10);
  if (quizzes.length === 0) return null;
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: jsonLdString({
          '@context': 'https://schema.org',
          '@type': 'ItemList',
          name: 'Trending anime quizzes',
          itemListElement: quizzes.map((q, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            url: `${SITE.url}/q/${q.slug}`,
            name: q.title,
          })),
        }),
      }}
    />
  );
}

/* ---------- Page ---------- */

// The site's WebSite JSON-LD. One object for both homes so the UX v1 home emits byte-identical structured data. SEO-LAUNCH-1 lane A: no
// SearchAction (SKILL.md section 7) and no claim about players (an invented "played by thousands" is gone, rule 0): the description says
// only what the site is.
const WEBSITE_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  // SEO-LAUNCH-1 (lane C's entity graph): the stable @id of this WebSite and its publisher, OtakuQuiz's Organization (whose parent is Bunnyverse).
  '@id': websiteId(),
  publisher: { '@id': organizationId() },
  // SEO-2 S7: OtakuQuiz lives in a sub-folder of bunnyverse.org, so it is part of the Bunnyverse WebSite (Google does not support site names at the sub-folder level: the result line of /anime pages reads Bunnyverse).
  isPartOf: { '@id': websiteId(REGISTRY.hub) },
  inLanguage: 'en',
  name: SITE.brand.name,
  // Owner, 2026-10-14: the site name Google may show, and the brand fans type.
  alternateName: SITE.seo.organization.alternateName,
  url: SITE.url,
  description: 'Anime quizzes made by fans, with a spoiler shield.',
};

export default function HomePage(): React.ReactElement {
  if (UX_V1) {
    // UX v11 home (P1), behind NEXT_PUBLIC_UX_V1 (default off). Same metadata,
    // canonical, hreflang, JSON-LD, H1 and intro as the live home. Its client
    // islands sit behind next/dynamic (components/home/ux-v1/islands.tsx), so the
    // flag-off home ships none of their code.
    // Surprise me (owner, 2026-10-29 and 2026-10-30; TWINS row 1, code A8): under the hero buttons, anime quizzes only.
    return (
      <UxHome
        head={(
          <>
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(WEBSITE_JSON_LD) }} />
            <Suspense fallback={null}>
              <HomeFeaturedJsonLd />
            </Suspense>
          </>
        )}
        afterHeader={<AnimeHomeSurprise />}
        // SEO-2B (A4-15, A6-07, B4-04): the answer block of the home, at its foot (components/home/ux-v1/home-answer.tsx).
        foot={<><HomeAnswer /><AnimeHowItWorks /></>}
      />
    );
  }
  return (
    <div className="pt-1 pb-8">
      {/* Run O1: no Verse redirect on bunnyverse.org/anime (kpop only). */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLdString(WEBSITE_JSON_LD),
        }}
      />
      <Suspense fallback={null}>
        <HomeFeaturedJsonLd />
      </Suspense>

      {/* 1. Hero */}
      <HomeHero />

      {/* 1b. Streak surface (client island; home stays static/ISR) */}
      <HomeStreakNudge />

      {/* 2. The quiz of the day takes the
          high content slot directly under the hero. The retired tier-list launch
          band and the game/battle-of-the-day rows freed this space; the energy
          re-routes to the daily surface that remains (REFONTE P1). */}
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
