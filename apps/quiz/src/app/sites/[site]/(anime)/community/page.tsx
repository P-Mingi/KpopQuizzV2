// Run O1 twin (rule 18) of apps/quiz/src/app/(site)/community/page.tsx, rows 23: the dispatcher of the kpop page; the OtakuQuiz bodies are shared components with the site's copy.
import { notFound } from 'next/navigation';

import { CommunityHomePage } from '@/components/community/cm/pages/home-page';
import { communityOn } from '@/lib/community/flags';
import { pageMetadata } from '@/lib/community/seo/meta';
import { UX_V1 } from '@/lib/ux-v1';

import LegacyCommunityPage, { generateMetadata as legacyMetadata } from './legacy-home';

import type { Metadata } from 'next';

// /community on OtakuQuiz (bunnyverse.org/anime/community). NET_COMMUNITY off: exactly today's page (legacy-home.tsx). On: the community home S03.
export const revalidate = 30;

export async function generateMetadata(): Promise<Metadata> {
  if (!communityOn()) return legacyMetadata();
  if (!UX_V1) return {};
  return pageMetadata({ title: 'Community', description: 'Fan spaces, live chat and posts for anime fans on OtakuQuiz.', path: '/community', type: 'home' });
}

export default async function CommunityPage(): Promise<React.ReactElement> {
  if (!communityOn()) return LegacyCommunityPage();
  if (!UX_V1) notFound();
  return CommunityHomePage({ site: 'anime' });
}
