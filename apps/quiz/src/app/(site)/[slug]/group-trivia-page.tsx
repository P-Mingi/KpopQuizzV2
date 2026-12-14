import { jsonLdString } from '@/lib/seo/json-ld';
import { notFound } from 'next/navigation';
import Link from 'next/link';

import { GroupLogo } from '@/components/ui/group-logo';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { TriviaShareButton } from '@/components/trivia/trivia-share-button';
import { formatCount } from '@/lib/utils';
import { AnswerFirst } from '@/components/group/answer-first';
import { getGroupNameAllGame, getGroupBlindtestInfo } from '@/lib/db/queries/group-hub';
import { getGroupContentDate, formatContentMonth } from '@/lib/db/queries/group-freshness';
import { hubPublishedCount } from '@/lib/seo/hub-count';
import { safeFetch } from '@/lib/error-handling';
import { getOverriddenFacts } from '@/lib/trivia/facts';
import { TRIVIA_MIN_FACTS } from '@/lib/db/queries/trivia';
import { fitTitle } from '@/lib/seo/title-fit';

import type { Metadata } from 'next';
import type { Group } from '@/lib/db/types';
import type { TriviaCategory, TriviaFact } from '@/lib/trivia/types';
import { verseSpaceOpen } from '@/lib/ux-v1/p3/verse';

/** A fact with the source it is printed with (a site whose facts are stored, sourced rows). */
export interface TriviaVariantFact extends TriviaFact {
  readonly sourceLabel: string;
  readonly sourceUrl: string | null;
}

/**
 * The differences of another site's trivia page (rule 18: one trivia page, a prop for each difference). Without it the
 * page is today's kpop page: its facts come from the group's quizzes, its texts and JSON-LD are kpop's. With it the
 * facts are the given ones, each printed with its source, and every text, link and JSON-LD URL is the site's.
 */
export interface TriviaVariant {
  readonly facts: readonly TriviaVariantFact[];
  readonly origin: string;
  readonly brand: string;
  readonly h1: string;
  readonly subline: string;
  readonly crumbQuiz: string;
  readonly crumbTrivia: string;
  readonly categoryTitles: Readonly<Record<TriviaCategory, string>>;
  readonly ctaText: string;
  readonly ctaLink: string;
  readonly sourcesTitle: string;
  /** A picture for the hero in place of the group logo. */
  readonly logo?: React.ReactNode;
  /** The schema.org type of what the page is about. */
  readonly aboutType: string;
}

// Fact types, categorization, dedup, fetching + the override layer now live in
// src/lib/trivia/* (shared with hasTriviaPage and the corpus extraction script).

// ------------------------------------------------------------------
// Category config
// ------------------------------------------------------------------

const CATEGORY_CONFIG: { key: TriviaCategory; title: string }[] = [
  { key: 'history', title: 'Origin story' },
  { key: 'members', title: 'About the members' },
  { key: 'music', title: 'Music and discography' },
  { key: 'achievements', title: 'Records and achievements' },
  { key: 'fun', title: 'Fun facts' },
];

// Each category gets one badge-token color (shared B0 badge palette) so the
// section chips read as a consistent, recognizable set.
const CATEGORY_CHIP: Record<TriviaCategory, string> = {
  history: 'b-classic',
  members: 'b-image',
  music: 'b-intruder',
  achievements: 'b-clues',
  fun: 'b-tf',
};

const CATEGORY_ICONS: Record<TriviaCategory, React.ReactElement> = {
  history: (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <path d="M2 3h9v11H2V3z" stroke="currentColor" strokeWidth="1.2" />
      <path d="M5 1v3M11 3h3v11h-3" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  ),
  members: (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <circle cx="6" cy="5" r="2.5" stroke="currentColor" strokeWidth="1.2" />
      <path d="M1 14c0-3 2.5-5 5-5s5 2 5 5" stroke="currentColor" strokeWidth="1.2" />
      <circle cx="11" cy="5" r="2" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  ),
  music: (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <path d="M6 12V3l8-2v9" stroke="currentColor" strokeWidth="1.2" />
      <circle cx="4" cy="12" r="2" stroke="currentColor" strokeWidth="1.2" />
      <circle cx="12" cy="10" r="2" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  ),
  achievements: (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <path d="M8 1l2 4h4l-3 3 1 4-4-2-4 2 1-4-3-3h4z" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  ),
  fun: (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <path d="M8 1v2M3 3l1.5 1.5M13 3l-1.5 1.5M1 8h2M13 8h2M3 13l1.5-1.5M13 13l-1.5-1.5M8 13v2" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
      <circle cx="8" cy="8" r="3" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  ),
};

// ------------------------------------------------------------------
// Fact card
// ------------------------------------------------------------------

function TriviaFactCard({ item, variant }: { item: TriviaFact; variant?: TriviaVariant | undefined }) {
  const src = variant ? (item as TriviaVariantFact) : null;
  return (
    <div className="trivia-fact-card">
      <p className="trivia-fact-text">{item.fact}</p>
      {src ? (
        <p className="trivia-fact-source">
          {src.sourceUrl ? <a href={src.sourceUrl} rel="nofollow noopener" target="_blank">{src.sourceLabel}</a> : src.sourceLabel}
        </p>
      ) : (
        <Link href={`/q/${item.sourceQuizSlug}`} className="trivia-fact-link">
          <span>Test yourself on this</span>
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
            <path d="M4 3l3 3-3 3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </Link>
      )}
    </div>
  );
}

/** The distinct sources of a site's facts (by label and URL), in order of first use. */
function sourceList(facts: readonly TriviaVariantFact[]): Array<{ key: string; label: string; url: string | null }> {
  const seen = new Map<string, { key: string; label: string; url: string | null }>();
  for (const f of facts) {
    const key = `${f.sourceLabel}|${f.sourceUrl ?? ''}`;
    if (!seen.has(key)) seen.set(key, { key, label: f.sourceLabel, url: f.sourceUrl });
  }
  return [...seen.values()];
}

// ------------------------------------------------------------------
// Metadata
// ------------------------------------------------------------------

// CTR sprint W1: factCount is the REAL number of facts this page renders (the
// caller already resolved it to run the TRIVIA_MIN_FACTS eligibility gate, and
// getOverriddenFacts is cache()'d, so this costs no extra query). Leading with
// it gives every trivia page a concrete, true reason to click instead of one
// generic title shared by all 37 of them. The gate guarantees >= TRIVIA_MIN_FACTS
// (9), so the count is always plural.
export function generateGroupTriviaMetadata(group: Group, factCount: number): Metadata {
  const ogImage = `https://kpopquiz.org/api/og/group/${group.slug}`;

  return {
    // SEO (owner, 2026-10-14): within 60 characters with the suffix (lib/seo/title-fit.ts).
    title: fitTitle(
      `${group.name} Trivia: ${factCount} Facts Only Real Fans Know`,
      `${group.name} Trivia: ${factCount} Facts for Real Fans`,
      `${group.name} Trivia: ${factCount} Facts`,
    ),
    description: `How well do you really know ${group.name}? ${factCount} surprising facts about the members, the music, and the records they broke, then test yourself with fan-made quizzes.`,
    alternates: { canonical: `/${group.slug}-trivia` },
    // O1 audit 03 P0-2 (rulebook 0, 5.5, 5.7, 6.1): this page lists fan facts derived from our own user
    // quizzes, with no visible source. A group with a sourced fact file never reaches this function
    // (the route serves the sourced page, which is indexable and listed). So every page built here is
    // noindex,follow and out of the sitemap: reachable, never advertised.
    robots: { index: false, follow: true },
    openGraph: {
      title: `${group.name} Trivia | KpopQuiz`,
      description: `Fun facts about ${group.name} that even hardcore fans might not know.`,
      url: `https://kpopquiz.org/${group.slug}-trivia`,
      siteName: 'KpopQuiz',
      type: 'article',
      images: [{ url: ogImage, width: 1200, height: 630, alt: `${group.name} Trivia` }],
    },
    twitter: {
      card: 'summary_large_image',
      images: [ogImage],
    },
  };
}

// ------------------------------------------------------------------
// Page
// ------------------------------------------------------------------

export async function GroupTriviaPage({ group, variant }: { group: Group; variant?: TriviaVariant }): Promise<React.ReactElement> {
  const [uniqueFacts, nameAllGame, blindtest, contentDate, published] = await Promise.all([
    variant ? Promise.resolve([...variant.facts] as TriviaFact[]) : safeFetch(getOverriddenFacts(group.id, group.slug), [] as TriviaFact[], '[group-trivia] getOverriddenFacts'),
    // W8: the same two live counts the quiz page uses, so both pages answer identically.
    variant ? Promise.resolve(null) : safeFetch(getGroupNameAllGame(group.id, group.slug), null, '[group-trivia] getGroupNameAllGame'),
    variant ? Promise.resolve({ qualifies: false, songs: 0 }) : safeFetch(getGroupBlindtestInfo(group.id), { qualifies: false, songs: 0 }, '[group-trivia] getGroupBlindtestInfo'),
    safeFetch(getGroupContentDate(group.id), null, '[group-trivia] getGroupContentDate'),
    // SEO-2 P1 (rulebook 4.2, one value per page): the quiz count is the published quizzes the hub lists and the share card of this page prints
    // (/api/og/group/{slug}: lib/seo/hub-count.ts, the length of getHubQuizzes), never groups.quiz_count (it also counts drafts and removed quizzes). A failed read is null.
    variant ? Promise.resolve(undefined) : hubPublishedCount(group.id),
  ]);

  // The same floor as the route's metadata gate and the sitemap (one constant, never a copy).
  if (uniqueFacts.length < TRIVIA_MIN_FACTS) {
    notFound();
  }

  const categorySections = CATEGORY_CONFIG
    .map(config => ({
      ...config,
      icon: CATEGORY_ICONS[config.key],
      facts: uniqueFacts.filter(f => f.category === config.key),
    }))
    .filter(section => section.facts.length >= 2);

  const singleCategory = categorySections.length === 1;
  const origin = variant?.origin ?? 'https://kpopquiz.org';
  const canonicalUrl = `${origin}/${group.slug}-trivia`;
  const heroTitle = variant?.h1 ?? `${group.name} trivia and fun facts`;

  return (
    <div className="trivia-page">
      <Breadcrumbs
        {...(variant ? { origin: variant.origin } : {})}
        items={[
          { label: 'Home', href: '/' },
          { label: variant?.crumbQuiz ?? `${group.name} Quiz`, href: `/${group.slug}-quiz` },
          { label: variant?.crumbTrivia ?? `${group.name} Trivia` },
        ]}
      />

      {/* Hero */}
      <header className="trivia-hero">
        {/* SEO-2 P1-G3 (rulebook 6.6, no group logo): the tile stays where the logo was (same layout), drawn as the group's initials. */}
        {variant?.logo ? <div className="trivia-hero-logo">{variant.logo}</div> : group.logo_url && (
          <div className="trivia-hero-logo">
            <GroupLogo
              groupName={group.name}
              displayColor={group.display_color}
              textColor={group.text_color}
              size={56}
            />
          </div>
        )}
        <h1 className="trivia-title">{heroTitle}</h1>
        {variant ? (
          <p className="trivia-subline">{variant.subline}</p>
        ) : (
          <p className="trivia-subline">
            {uniqueFacts.length} facts about {group.name} that even hardcore {group.fandom_name}s
            might not know - pulled from fan-made quizzes.
          </p>
        )}
        {formatContentMonth(contentDate) && (
          <p className="group-updated">
            Updated <time dateTime={(contentDate as string).slice(0, 10)}>{formatContentMonth(contentDate)}</time>
          </p>
        )}
        <div className="trivia-share">
          <TriviaShareButton url={canonicalUrl} title={heroTitle} />
        </div>
      </header>

      {/* W8 - answer-first + query fan-out, same module as the quiz page so the two
          pages cannot drift into different answers for the same group. */}
      {variant ? null : (
        // SEO-2 R1-G2 (rulebook 4.2, one value per page): the answer block says the same count as the stats row below and the share card, the
        // published quizzes the hub lists, never groups.quiz_count; a failed read prints no count (quizzesRead false), as on the hub (hub.tsx).
        <AnswerFirst
          group={published === undefined ? group : { ...group, quiz_count: published ?? 0 }}
          facts={{ memberCount: nameAllGame?.count ?? null, songCount: blindtest.songs, quizzesRead: published !== null }}
          seoIntro={group.seo_intro}
        />
      )}

      {/* Quick stats */}
      <div className="trivia-stats">
        {/* kpopquiz.org: the published count; a count the read cannot give, or 0, is left out, as on the share card. Another site's page (variant) keeps its row. */}
        {published === undefined ? (
          <div className="trivia-stat">
            <div className="trivia-stat-num">{formatCount(group.quiz_count)}</div>
            <div className="trivia-stat-label">quizzes</div>
          </div>
        ) : published !== null && published > 0 ? (
          <div className="trivia-stat">
            <div className="trivia-stat-num">{published.toLocaleString('en-US')}</div>
            <div className="trivia-stat-label">{published === 1 ? 'quiz' : 'quizzes'}</div>
          </div>
        ) : null}
        <div className="trivia-stat">
          <div className="trivia-stat-num">{formatCount(group.total_plays)}</div>
          <div className="trivia-stat-label">plays</div>
        </div>
        <div className="trivia-stat">
          <div className="trivia-stat-num">{uniqueFacts.length}</div>
          <div className="trivia-stat-label">facts</div>
        </div>
      </div>

      {/* Fact sections. A site with sources (variant) ends the same list with its sources section, so the page keeps its children. */}
      {[...categorySections.map(section => (
        <section key={section.key} className="trivia-section">
          {!singleCategory && (
            <div className="trivia-section-head">
              <span className="trivia-section-icon">{section.icon}</span>
              <h2 className="trivia-section-title">{variant ? variant.categoryTitles[section.key] : section.title}</h2>
              <span className={`trivia-chip ${CATEGORY_CHIP[section.key]}`}>
                {section.facts.length} {section.facts.length === 1 ? 'fact' : 'facts'}
              </span>
            </div>
          )}
          <ul className="trivia-grid">
            {section.facts.map((item, i) => (
              <li key={i} className="trivia-item" style={{ animationDelay: `${i * 40}ms` }}>
                <TriviaFactCard item={item} variant={variant} />
              </li>
            ))}
          </ul>
        </section>
      )), ...(variant ? [(
        <section key="sources" className="trivia-section" aria-labelledby="trivia-sources-h">
          <h2 id="trivia-sources-h" className="trivia-section-title">{variant.sourcesTitle}</h2>
          <ul className="trivia-sources">
            {sourceList(uniqueFacts as TriviaVariantFact[]).map((s) => (
              <li key={s.key}>{s.url ? <a href={s.url} rel="nofollow noopener" target="_blank">{s.label}</a> : s.label}</li>
            ))}
          </ul>
        </section>
      )] : [])]}

      {/* CTA */}
      <div className="trivia-cta">
        <p className="trivia-cta-title">Think you knew all of these?</p>
        {variant ? (
          <p className="trivia-cta-sub">{variant.ctaText}</p>
        ) : (
          <p className="trivia-cta-sub">
            Put your {group.name} knowledge to the test with fan-made quizzes.
          </p>
        )}
        {variant ? (
          <Link href={`/${group.slug}-quiz`} className="btn-primary w-full sm:w-auto">{variant.ctaLink}</Link>
        ) : (
          <Link href={`/${group.slug}-quiz`} className="btn-primary w-full sm:w-auto">
            Play {group.name} quizzes
          </Link>
        )}
      </div>

      {/* W-NAV step 5: crawlable cross-link into the group's Verse space (mirrors
          the quiz hub). Additive <a>, SEO-positive; closes the trivia -> Verse gap. */}
      {/* SEO (2026-10-13): only when the space is open; /verse/<slug> 302s while the Verse is closed. */}
      {!variant && verseSpaceOpen(group.slug) ? (
        <Link href={`/verse/${group.slug}`} className="trivia-entry mt-4">
          <span className="trivia-entry-icon">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 5a2 2 0 0 1 2-2h5v18H6a2 2 0 0 1-2-2z" /><path d="M20 5a2 2 0 0 0-2-2h-5v18h5a2 2 0 0 0 2-2z" />
            </svg>
          </span>
          <span className="trivia-entry-text">
            <span className="trivia-entry-title">Explore the {group.fandom_name} space on Verse</span>
            <span className="trivia-entry-sub">Members, discography, timeline and community for {group.name}</span>
          </span>
          <svg className="trivia-entry-arrow" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M6 4l4 4-4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </Link>
      ) : null}

      {/* JSON-LD */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLdString({
            '@context': 'https://schema.org',
            '@type': 'Article',
            headline: variant ? variant.h1 : `${group.name} Trivia - ${uniqueFacts.length} Fun Facts`,
            description: variant ? variant.subline : `Surprising facts about ${group.name} that even hardcore ${group.fandom_name}s might not know.`,
            url: canonicalUrl,
            publisher: {
              '@type': 'Organization',
              name: variant?.brand ?? 'KpopQuiz',
              url: origin,
            },
            about: {
              '@type': variant?.aboutType ?? 'MusicGroup',
              name: group.name,
            },
            datePublished: group.created_at,
            // W9b: was `new Date().toISOString()`, i.e. the build timestamp. That told
            // crawlers the page changed every deploy even when no fact on it had moved,
            // which is the freshness signal spent on nothing. Now the newest published
            // quiz date for this group, and omitted rather than faked when absent.
            ...(contentDate ? { dateModified: contentDate.slice(0, 10) } : {}),
          }),
        }}
      />
    </div>
  );
}
