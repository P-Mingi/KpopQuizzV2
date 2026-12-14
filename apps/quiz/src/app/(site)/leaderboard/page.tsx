import { CommunityContent } from '@/components/community/community-content';
import { LeaderboardV11 } from '@/components/leaderboard/ux-v1/leaderboard';
import { UX_V1 } from '@/lib/ux-v1';
import { DEFAULT_OG_IMAGE } from '@/lib/seo/og';

import type { Metadata } from 'next';

// ISR: the community hub serves cached HTML between hits. Public sections are
// baked here; personal bits (Your standing, follow buttons) are client islands,
// so the page stays static/ISR + crawlable.
export const revalidate = 300;

export const metadata: Metadata = {
  title: 'K-pop Fandom Leaderboard: Who Wins This Week',
  // UX-1 glossary (prototype C): no "fandom war map"; the H1 is "K-pop fandom leaderboard" (components/leaderboard/ux-v1/leaderboard.tsx).
  description: 'See which K-pop fandom leads this week on the fandom leaderboard, follow the top players and quiz creators, and climb the ranked season.',
  // site-scope: app/(site) is the kpop build only; the share text names the site as it is written (SEO-2 A4-18).
  openGraph: { title: 'K-pop Fandom Leaderboard: Who Wins This Week | KpopQuiz', description: 'See which K-pop fandom leads this week on the fandom leaderboard, follow the top players and quiz creators, and climb the ranked season.', url: '/leaderboard', images: [DEFAULT_OG_IMAGE] },
  twitter: { card: 'summary_large_image' },
  alternates: {
    canonical: '/leaderboard',
    languages: { en: '/leaderboard', 'x-default': '/leaderboard' },
  },
};

// V-UPGRADE-1 Phase B: the Play-world Community route. Content lives in the
// world-agnostic <CommunityContent> so the Verse route renders the identical
// community under Verse chrome. This route stays the SEO canonical (/leaderboard).
export default function CommunityPage(): React.ReactElement {
  // UX v11 (NEXT_PUBLIC_UX_V1, default off): the leaderboard redesign. Same metadata and canonical; the H1 and the
  // intro are the UX-1 glossary's ("K-pop fandom leaderboard"); flag off renders CommunityContent as before.
  if (UX_V1) return <LeaderboardV11 />;
  return <CommunityContent />;
}
