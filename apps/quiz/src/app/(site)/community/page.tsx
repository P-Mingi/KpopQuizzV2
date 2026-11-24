import { siteAddress } from '@/lib/site/brand';
import { SITE } from '@/lib/site/registry';
import { CommunityHomePage } from '@/components/community/cm/pages/home-page';
import { communityOn } from '@/lib/community/flags';
import { pageMetadata } from '@/lib/community/seo/meta';
import { UX_V1 } from '@/lib/ux-v1';

import LegacyCommunityPage, { generateMetadata as legacyMetadata } from './legacy-home';
import { TeamStrip } from './team-strip';

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

// /community on kpopquiz.org. NET_COMMUNITY off: exactly today's page (legacy-home.tsx, the page moved unchanged). NET_COMMUNITY on: the
// community home S02 (spaces, today's daily debate panel, featured posts, events, requests, the labelled Team strip). noindex, follow.
export const revalidate = 30;

export async function generateMetadata(): Promise<Metadata> {
  if (!communityOn()) return legacyMetadata();
  if (!UX_V1) return {};
  return pageMetadata({ title: 'Community', description: `Fan spaces, live chat and posts for every K-pop fandom on ${siteAddress(SITE)}.`, path: '/community', type: 'home' });
}

export default async function CommunityPage(): Promise<React.ReactElement> {
  if (!communityOn()) return LegacyCommunityPage();
  if (!UX_V1) notFound();
  return CommunityHomePage({ site: 'kpop', team: <TeamStrip /> });
}
