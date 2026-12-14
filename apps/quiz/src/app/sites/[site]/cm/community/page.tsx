// Run O1 twin (rule 18) of apps/quiz/src/app/(site)/community/page.tsx, rows 23, H-15: the dispatcher of the kpop page, shared by OtakuQuiz and the hub.
import { notFound } from 'next/navigation';

import { CommunityHomePage } from '@/components/community/cm/pages/home-page';
import { HubCommunityHome } from '@/components/community/cm/pages/hub-home-page';
import { communityOn } from '@/lib/community/flags';
import { pageMetadata } from '@/lib/community/seo/meta';
import { SITE_ID } from '@/lib/site/registry';
import { UX_V1 } from '@/lib/ux-v1';

import LegacyCommunityPage, { generateMetadata as legacyMetadata } from './legacy-home';

import type { Metadata } from 'next';

// /community on OtakuQuiz (bunnyverse.org/anime/community) and on the hub (bunnyverse.org/community). One file for both builds (two parallel
// pages cannot resolve to the same path): anime renders today's page with NET_COMMUNITY off and the community home S03 with it on; the hub is a 404
// with it off and renders the hub community home S01 with it on. On any other build: a 404.
export const revalidate = 30;

export async function generateMetadata(): Promise<Metadata> {
  if (SITE_ID === 'hub') {
    if (!communityOn()) notFound();
    return pageMetadata({ title: 'Community', description: 'Fan spaces from both worlds. Each space lives on its own site.', path: '/community', type: 'home' });
  }
  if (!communityOn()) return legacyMetadata();
  if (!UX_V1) return {};
  return pageMetadata({ title: 'Community', description: 'Fan spaces, live chat and posts for anime fans on OtakuQuiz.', path: '/community', type: 'home' });
}

export default async function CommunityPage(): Promise<React.ReactElement> {
  if (SITE_ID === 'hub') {
    if (!communityOn()) notFound();
    return HubCommunityHome();
  }
  if (SITE_ID !== 'anime') notFound();
  if (!communityOn()) return LegacyCommunityPage();
  if (!UX_V1) notFound();
  return CommunityHomePage({ site: 'anime' });
}
