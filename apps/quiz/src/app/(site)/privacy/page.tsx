import type { Metadata } from 'next';
import Link from 'next/link';

import { CommunityLegalSections } from '@/components/community/legal/sections';
import { limitedAdsOn } from '@/lib/cards/ads';
import { legalDraftsOn } from '@/lib/community/flags';
import { fill, fillSections, legalNamesFor } from '@/lib/community/legal/names';
import { COMMUNITY_PRIVACY_SECTIONS, PRIVACY_ADS_AGE, PRIVACY_CHILDREN, PRIVACY_KPOP_RETENTION } from '@/lib/community/legal/privacy';
import { KPOP_ADS_PRIVACY, kpopAdsPrivacy } from '@/lib/privacy/kpop-ads-privacy';
import { REGISTRY } from '@/lib/site/registry';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  // SEO (owner, 2026-10-14): Bing flagged the description as too short; 130 to 155 characters.
  description: 'KpopQuiz privacy policy: the data we collect when you sign in and play, how we use it, what stays private, and how to see or delete your data.',
  robots: { index: true, follow: true },
  alternates: { canonical: '/privacy' },
};

export default function PrivacyPage(): React.ReactElement {
  // CM-1b MOD4 and MOD5: with NET_COMMUNITY on, the community text replaces the sentences that clash with it and four sections join the page; off, the page is today's.
  const community = legalDraftsOn();
  const names = legalNamesFor(REGISTRY.kpop);
  return (
    <div className="max-w-2xl mx-auto px-4 py-10">
      <h1 className="text-2xl font-medium mb-2">Privacy Policy</h1>
      <p className="text-sm text-secondary mb-8">Last updated: November 23, 2026</p>

      <p className="text-sm text-secondary leading-relaxed">
        KpopQuiz (kpopquiz.org) respects your privacy. This policy explains what data we collect, how we
        use it, and your rights.
      </p>

      <h2 className="text-lg font-medium mt-8 mb-3">Who is responsible</h2>
      <p className="text-sm text-secondary leading-relaxed">
        The data controller (responsable du traitement) is Louis Pecchia, entrepreneur individuel, 3560 chemin des Lauves,
        13100 Aix-en-Provence, France, SIREN 109 686 634. Contact:{' '}
        <a href="mailto:hello@kpopquiz.org" className="text-primary underline hover:no-underline">hello@kpopquiz.org</a>.
        See also the{' '}
        <Link href="/legal" className="text-primary underline hover:no-underline">legal notice</Link>.
      </p>

      <h2 className="text-lg font-medium mt-8 mb-3">1. What we collect</h2>
      <p className="text-sm text-secondary leading-relaxed">
        When you sign in with Google or Discord, we receive:
      </p>
      <ul className="list-disc pl-5 space-y-1 text-sm text-secondary leading-relaxed mt-2">
        <li>Your email address</li>
        <li>Your display name</li>
        <li>Your profile picture URL (if available)</li>
      </ul>
      <p className="text-sm text-secondary leading-relaxed mt-3">
        We do not receive or store your Google or Discord password.
      </p>
      <p className="text-sm text-secondary leading-relaxed mt-3">
        When you use KpopQuiz, we also collect:
      </p>
      <ul className="list-disc pl-5 space-y-1 text-sm text-secondary leading-relaxed mt-2">
        <li>Quizzes you create (questions, answers, settings)</li>
        <li>Quiz play records (score, time taken, date)</li>
        <li>Likes you give to quizzes</li>
        <li>Your username, display name, bio, and avatar URL (as set by you in Settings)</li>
        <li>Your XP, level, and badges (calculated from your activity)</li>
      </ul>

      <h2 className="text-lg font-medium mt-8 mb-3">2. How we use your data</h2>
      <p className="text-sm text-secondary leading-relaxed">We use your data to:</p>
      <ul className="list-disc pl-5 space-y-1 text-sm text-secondary leading-relaxed mt-2">
        <li>Display your profile and quizzes to other users</li>
        <li>Calculate scores, rankings, XP, and leaderboards</li>
        <li>Show quiz statistics (play counts, average scores, pass rates)</li>
        <li>Generate Quiz of the Day selections</li>
        <li>Improve the platform and fix bugs</li>
      </ul>
      <p className="text-sm text-secondary leading-relaxed mt-3">
        We do not sell, rent, or share your personal data with third parties for marketing purposes.
      </p>

      <h2 className="text-lg font-medium mt-8 mb-3">3. Cookies and local storage</h2>
      <p className="text-sm text-secondary leading-relaxed">KpopQuiz uses:</p>
      <ul className="list-disc pl-5 space-y-1 text-sm text-secondary leading-relaxed mt-2">
        <li>Authentication cookies (managed by Supabase) to keep you signed in</li>
        <li>No tracking cookies of our own</li>
        <li>No third-party analytics cookies</li>
        <li>Local storage for UI preferences (such as dismissed banners)</li>
      </ul>
      <p className="text-sm text-secondary leading-relaxed mt-3">
        Where ads run, Google sets its own cookies: see Advertising below.
      </p>

      <h2 className="text-lg font-medium mt-8 mb-3">Advertising</h2>
      {Object.values(kpopAdsPrivacy(limitedAdsOn(process.env.NET_QUIZ_SIDE_AD_CONSENT_REGIONS))).map((text) => (
        <p key={text.slice(0, 24)} className="text-sm text-secondary leading-relaxed mt-3">{community && text === KPOP_ADS_PRIVACY.p6 ? fill(PRIVACY_ADS_AGE, names) : text}</p>
      ))}

      <h2 className="text-lg font-medium mt-8 mb-3">4. Third-party services</h2>
      <p className="text-sm text-secondary leading-relaxed">
        We use the following third-party services:
      </p>
      <ul className="list-disc pl-5 space-y-1 text-sm text-secondary leading-relaxed mt-2">
        <li>Supabase (database and authentication) - stores your account and quiz data</li>
        <li>Vercel (hosting) - serves the website</li>
        <li>Google OAuth and Discord OAuth - for sign-in only</li>
        <li>Google AdSense - ads, once they run, and the consent message that goes with them</li>
      </ul>
      <p className="text-sm text-secondary leading-relaxed mt-3">
        Each of these services has their own privacy policy. We encourage you to review them.
      </p>

      <h2 className="text-lg font-medium mt-8 mb-3">5. Data visibility</h2>
      <p className="text-sm text-secondary leading-relaxed">
        By default, the following is publicly visible to all users:
      </p>
      <ul className="list-disc pl-5 space-y-1 text-sm text-secondary leading-relaxed mt-2">
        <li>Your username and display name</li>
        <li>Your avatar</li>
        <li>Quizzes you create</li>
        <li>Your XP level and badges</li>
        <li>Your play statistics</li>
      </ul>
      <p className="text-sm text-secondary leading-relaxed mt-3">
        The following is private and never shared:
      </p>
      <ul className="list-disc pl-5 space-y-1 text-sm text-secondary leading-relaxed mt-2">
        <li>Your email address</li>
        <li>Your OAuth provider details</li>
        <li>Your specific play-by-play history on other users&apos; quizzes</li>
      </ul>

      <h2 className="text-lg font-medium mt-8 mb-3">6. Data retention</h2>
      {community ? (
        <p className="text-sm text-secondary leading-relaxed">{fill(PRIVACY_KPOP_RETENTION, names)}</p>
      ) : (
        <p className="text-sm text-secondary leading-relaxed">
          Your data is retained as long as your account is active. We delete accounts by hand. Send a request
          from the{' '}
          <Link href="/contact" className="text-primary underline hover:no-underline">
            contact page
          </Link>{' '}
          or to{' '}
          <a href="mailto:hello@kpopquiz.org" className="text-primary underline hover:no-underline">
            hello@kpopquiz.org
          </a>{' '}
          and we delete your account within 30 days. Your published quizzes are deleted with it.
        </p>
      )}

      <h2 className="text-lg font-medium mt-8 mb-3">7. Children&apos;s privacy</h2>
      {community ? (
        <p className="text-sm text-secondary leading-relaxed">{fill(PRIVACY_CHILDREN, names)}</p>
      ) : (
        <p className="text-sm text-secondary leading-relaxed">
          KpopQuiz is not directed at children under 15. If you are under 15, please do not create an
          account. If we learn that we have collected data from a child under 15, we will delete it promptly.
        </p>
      )}

      {community ? <CommunityLegalSections sections={fillSections(COMMUNITY_PRIVACY_SECTIONS, names)} first={null} h2="text-lg font-medium mt-8 mb-3" p="text-sm text-secondary leading-relaxed" /> : null}

      <h2 className="text-lg font-medium mt-8 mb-3">8. Your rights</h2>
      <p className="text-sm text-secondary leading-relaxed">
        Depending on your location, you may have the right to:
      </p>
      <ul className="list-disc pl-5 space-y-1 text-sm text-secondary leading-relaxed mt-2">
        <li>Access the data we hold about you</li>
        <li>Request correction of inaccurate data</li>
        <li>Request deletion of your data</li>
        <li>Object to certain uses of your data</li>
      </ul>
      <p className="text-sm text-secondary leading-relaxed mt-3">
        To exercise these rights, contact us at{' '}
        <a href="mailto:hello@kpopquiz.org" className="text-primary underline hover:no-underline">
          hello@kpopquiz.org
        </a>
        .
      </p>

      <h2 className="text-lg font-medium mt-8 mb-3">9. Security</h2>
      <p className="text-sm text-secondary leading-relaxed">
        We use industry-standard security practices including encrypted connections (HTTPS), secure
        authentication (OAuth 2.0), and row-level security on our database. However, no system is 100%
        secure, and we cannot guarantee absolute security.
      </p>

      <h2 className="text-lg font-medium mt-8 mb-3">10. Changes to this policy</h2>
      <p className="text-sm text-secondary leading-relaxed">
        We may update this policy from time to time. Changes will be reflected by the &quot;Last
        updated&quot; date at the top of this page.
      </p>

      <h2 className="text-lg font-medium mt-8 mb-3">11. Contact</h2>
      <p className="text-sm text-secondary leading-relaxed">
        For privacy-related questions or data requests, contact us at{' '}
        <a href="mailto:hello@kpopquiz.org" className="text-primary underline hover:no-underline">
          hello@kpopquiz.org
        </a>
        .
      </p>
    </div>
  );
}
