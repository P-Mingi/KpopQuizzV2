import { jsonLdString } from '@/lib/seo/json-ld';
import Link from 'next/link';

import { getTriviaEligibleGroups } from '@/lib/db/queries/trivia';
import { GroupLogo } from '@/components/ui/group-logo';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { safeFetch } from '@/lib/error-handling';
import { DEFAULT_OG_IMAGE } from '@/lib/seo/og';
import { triviaHubAnswer } from '@/lib/seo/trivia-hub';

import type { Metadata } from 'next';
import type { TriviaEligibleGroup } from '@/lib/db/queries/trivia';

// ISR: matches the group trivia pages (cookie-reading children force SSR today;
// this window stays dormant until those reads are made cookie-free).
export const revalidate = 3600;

// SEO-2B, A6-16 (owner's decision of 2026-11-27; rulebook 2.1 to 2.3): the searchers of "kpop trivia" read lists of questions with their answers
// (every result of the SERP is a "N K-pop Trivia Questions and Answers" page), so the title, the H1 and the description say "K-pop trivia questions
// and answers"; the description says what the pages really are (sourced banks with a source next to each answer, and fun facts from fan quizzes).
// No count in the head: the answer block below prints the two counts of the list, read on the page.
const H1 = 'K-pop trivia questions and answers';

export const metadata: Metadata = {
  title: 'K-pop Trivia: Questions and Answers by Group',
  description:
    'K-pop trivia questions and answers by group: sourced question banks with a source link next to each answer, and fun facts from fan quizzes. Free, no sign-up.',
  alternates: { canonical: '/trivia' },
  openGraph: {
    title: 'K-pop Trivia: Questions and Answers by Group | KpopQuiz',
    description: 'K-pop trivia questions and answers by group, each sourced answer linked to its source.',
    url: 'https://kpopquiz.org/trivia',
    siteName: 'KpopQuiz',
    type: 'website',
    images: [DEFAULT_OG_IMAGE],
  },
};

export default async function TriviaHubPage(): Promise<React.ReactElement> {
  const eligible = await safeFetch(
    getTriviaEligibleGroups(),
    [] as TriviaEligibleGroup[],
    '[trivia-hub] getTriviaEligibleGroups',
  );
  const answer = triviaHubAnswer(eligible.length, eligible.filter((e) => e.sourced).length, new Date());

  return (
    <div className="trivia-hub">
      <Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Trivia' }]} />

      <header className="trivia-hub-head">
        <h1 className="trivia-hub-title">{H1}</h1>
        <p className="trivia-hub-intro">{answer}</p>
      </header>

      {eligible.length > 0 ? (
        <ul className="trivia-hub-grid">
          {eligible.map(({ group, factCount, sourced }) => (
            <li key={group.id}>
              <Link href={`/${group.slug}-trivia`} className="trivia-hub-card">
                <GroupLogo
                  groupName={group.name}
                  displayColor={group.display_color}
                  textColor={group.text_color}
                  size={40}
                />
                <div className="trivia-hub-card-body">
                  <p className="trivia-hub-card-name">{group.name}</p>
                  <p className="trivia-hub-card-meta">{sourced ? `${factCount} sourced questions` : `${factCount} fun facts`}</p>
                </div>
                <svg
                  className="trivia-hub-card-arrow"
                  width="16"
                  height="16"
                  viewBox="0 0 16 16"
                  fill="none"
                  aria-hidden="true"
                >
                  <path d="M6 4l4 4-4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="trivia-hub-intro" style={{ marginTop: 24 }}>
          Trivia pages are coming soon. Check back shortly.
        </p>
      )}

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLdString({
            '@context': 'https://schema.org',
            '@type': 'CollectionPage',
            // SEO-2B, A6-16 (rulebook 7): the H1 and the answer block of the page, word for word.
            name: H1,
            description: answer,
            url: 'https://kpopquiz.org/trivia',
            mainEntity: {
              '@type': 'ItemList',
              numberOfItems: eligible.length,
              itemListElement: eligible.map(({ group }, i) => ({
                '@type': 'ListItem',
                position: i + 1,
                url: `https://kpopquiz.org/${group.slug}-trivia`,
                name: `${group.name} Trivia`,
              })),
            },
          }),
        }}
      />
    </div>
  );
}
