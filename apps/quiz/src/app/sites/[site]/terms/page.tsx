// Run O1 twin (rule 18) of apps/quiz/src/app/(site)/terms/page.tsx, rows 26b and the hub's: one page file at the root of app/sites/[site] for both sites (not in the (anime) or (hub)
// group: one path cannot have two files, as /credits and /legal). It dispatches on SITE_ID: anime keeps its page below, hub renders components/hub/legal/hub-legal-pages.tsx, any other build is a 404.
import { notFound } from 'next/navigation';

import { CommunityLegalSections } from '@/components/community/legal/sections';
import { HubTerms, hubTermsMetadata } from '@/components/hub/legal/hub-legal-pages';
import { legalDraftsOn } from '@/lib/community/flags';
import { fill, fillSections, legalNamesFor } from '@/lib/community/legal/names';
import { COMMUNITY_TERMS_SECTIONS, TERMS_ACCOUNT_AGE, TERMS_MODERATION_SENTENCE } from '@/lib/community/legal/terms';
import { siteAddress } from '@/lib/site/brand';
import { robotsFor } from '@/lib/site/indexing';
import { SITE, SITE_ID } from '@/lib/site/registry';

import type { Metadata } from 'next';

const animeMetadata: Metadata = {
  title: 'Terms of Service',
  // SEO (owner, 2026-10-14): Bing flagged the description as too short; 130 to 155 characters.
  description: 'OtakuQuiz terms of service: who can play and create quizzes, what you may not publish, who owns your quizzes, how moderation works and how to contact us.',
  robots: robotsFor(true),
  alternates: { canonical: '/terms' },
};

function AnimeTermsPage(): React.ReactElement {
  // CM-1b MOD4 and MOD5: with NET_COMMUNITY on, the community text replaces the sentences that clash with it and two sections join the page; off, the page is today's.
  const community = legalDraftsOn();
  const names = legalNamesFor(SITE);
  return (
    <div className="max-w-2xl mx-auto px-4 py-10">
      <h1 className="text-2xl font-medium mb-2">Terms of Service</h1>
      <p className="text-sm text-secondary mb-8">Last updated: March 27, 2026</p>

      <p className="text-sm text-secondary leading-relaxed">
        {`Welcome to OtakuQuiz (${siteAddress(SITE)}). By using our platform, you agree to these terms.`}
      </p>

      <h2 className="text-lg font-medium mt-8 mb-3">1. What OtakuQuiz is</h2>
      <p className="text-sm text-secondary leading-relaxed">
        
        OtakuQuiz is a free, fan-powered platform where users can create, play, and share anime trivia
        quizzes. We are not affiliated with any anime artist, entertainment company, or music label.
      </p>

      <h2 className="text-lg font-medium mt-8 mb-3">2. Your account</h2>
      {community ? (
        <p className="text-sm text-secondary leading-relaxed">
          {`You can sign in using Google or Discord. You are responsible for your account activity. ${fill(TERMS_ACCOUNT_AGE, names)} If you are under 18, you confirm you have parental or guardian consent.`}
        </p>
      ) : (
        <p className="text-sm text-secondary leading-relaxed">
          
          You can sign in using Google or Discord. You are responsible for your account activity. You must
          be at least 13 years old to use OtakuQuiz. If you are under 18, you confirm you have parental or
          guardian consent.
        </p>
      )}

      <h2 className="text-lg font-medium mt-8 mb-3">3. Content you create</h2>
      <p className="text-sm text-secondary leading-relaxed">
        
        When you create a quiz on OtakuQuiz, you retain ownership of your original content. However, by
        publishing a quiz, you grant OtakuQuiz a worldwide, non-exclusive, royalty-free license to display,
        distribute, and promote your quiz on the platform and in marketing materials (such as social media
        posts and Open Graph previews).
      </p>
      <p className="text-sm text-secondary leading-relaxed mt-3">You agree not to create quizzes that:</p>
      <ul className="list-disc pl-5 space-y-1 text-sm text-secondary leading-relaxed mt-2">
        <li>Contain false or deliberately misleading information</li>
        <li>Include hate speech, harassment, or discriminatory content</li>
        <li>Contain sexually explicit or violent material</li>
        <li>Infringe on the intellectual property rights of others</li>
        <li>Spam or promote unrelated products or services</li>
        <li>Impersonate other users or public figures</li>
      </ul>
      <p className="text-sm text-secondary leading-relaxed mt-3">
        We reserve the right to remove any content that violates these guidelines and to suspend or ban
        accounts that repeatedly violate them.
      </p>

      <h2 className="text-lg font-medium mt-8 mb-3">4. Playing quizzes</h2>
      <p className="text-sm text-secondary leading-relaxed">
        Playing quizzes is free and does not require an account. Creating quizzes, liking, and earning XP
        require a free account. We do not charge for any features.
      </p>

      <h2 className="text-lg font-medium mt-8 mb-3">5. User conduct</h2>
      <p className="text-sm text-secondary leading-relaxed">You agree not to:</p>
      <ul className="list-disc pl-5 space-y-1 text-sm text-secondary leading-relaxed mt-2">
        <li>Attempt to manipulate play counts, likes, or XP through automated tools or fake accounts</li>
        <li>Exploit bugs or vulnerabilities in the platform</li>
        <li>Scrape or bulk-download quiz content</li>
        <li>Use the platform for commercial purposes without permission</li>
        <li>Harass other users</li>
      </ul>

      <h2 className="text-lg font-medium mt-8 mb-3">6. Intellectual property</h2>
      <p className="text-sm text-secondary leading-relaxed">
        
        anime series names, logos, character names, and song titles referenced in quizzes are the property of
        their respective owners. OtakuQuiz uses these references under fair use for fan-created trivia
        content. We do not claim ownership of any third-party intellectual property.
      </p>
      <p className="text-sm text-secondary leading-relaxed mt-3">
        
        If you believe content on OtakuQuiz infringes your intellectual property, please contact us and we
        will investigate promptly.
      </p>

      <h2 className="text-lg font-medium mt-8 mb-3">7. Moderation</h2>
      {community ? (
        <p className="text-sm text-secondary leading-relaxed">
          {`We moderate content to maintain quality and safety. We may remove quizzes, edit content, or ban users at our discretion. ${fill(TERMS_MODERATION_SENTENCE, names)}`}
        </p>
      ) : (
        <p className="text-sm text-secondary leading-relaxed">
          We moderate content to maintain quality and safety. We may remove quizzes, edit content, or ban
          users at our discretion. Moderation decisions are final.
        </p>
      )}

      <h2 className="text-lg font-medium mt-8 mb-3">8. Availability</h2>
      <p className="text-sm text-secondary leading-relaxed">
        
        OtakuQuiz is provided &quot;as is&quot; without guarantees of uptime or availability. We may modify,
        suspend, or discontinue any part of the service at any time.
      </p>

      <h2 className="text-lg font-medium mt-8 mb-3">9. Limitation of liability</h2>
      <p className="text-sm text-secondary leading-relaxed">
        
        OtakuQuiz is a free, community-driven platform. We are not liable for any damages arising from your
        use of the platform, including but not limited to incorrect quiz answers, account issues, or service
        interruptions.
      </p>

      <h2 className="text-lg font-medium mt-8 mb-3">10. Changes to these terms</h2>
      <p className="text-sm text-secondary leading-relaxed">
        
        We may update these terms from time to time. Continued use of OtakuQuiz after changes constitutes
        acceptance of the updated terms. We will indicate the date of the last update at the top of this
        page.
      </p>

      {community ? <CommunityLegalSections sections={fillSections(COMMUNITY_TERMS_SECTIONS, names)} first={11} h2="text-lg font-medium mt-8 mb-3" p="text-sm text-secondary leading-relaxed" /> : null}

      <h2 className="text-lg font-medium mt-8 mb-3">{`${community ? 13 : 11}. Contact`}</h2>
      <p className="text-sm text-secondary leading-relaxed">
        For questions about these terms, reach out to us at{' '}
        <a href="mailto:hello@kpopquiz.org" className="text-primary underline hover:no-underline">
          
          hello@kpopquiz.org
        </a>
        .
      </p>
    </div>
  );
}

export function generateMetadata(): Metadata {
  if (SITE_ID === 'hub') return hubTermsMetadata();
  if (SITE_ID !== 'anime') notFound();
  return animeMetadata;
}

export default function TermsPage(): React.ReactElement {
  if (SITE_ID === 'hub') return <HubTerms />;
  if (SITE_ID !== 'anime') notFound();
  return <AnimeTermsPage />;
}
