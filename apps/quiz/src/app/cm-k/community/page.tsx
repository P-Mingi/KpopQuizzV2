import { siteAddress } from '@/lib/site/brand';
import { SITE } from '@/lib/site/registry';
import { SpacesHubPage } from '@/components/community/cm/pages/spaces-hub-page';
import { communityOn } from '@/lib/community/flags';
import { endAtUtcMidnight } from '@/lib/isr/page-revalidate';
import { pageMetadata } from '@/lib/community/seo/meta';
import { UX_V1 } from '@/lib/ux-v1';

import LegacyCommunityPage, { generateMetadata as legacyMetadata } from './legacy-home';

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

// /community on kpopquiz.org. NET_COMMUNITY off: exactly today's page (legacy-home.tsx, the page moved unchanged). NET_COMMUNITY on: the
// community home S02 (spaces, today's daily debate panel, featured posts, events, requests, the labelled Team strip). noindex, follow.
// COUTS-1 (owner, 2026-12-27): 10 minutes, not 30 s, and never past 00:00 UTC (the daily debate panel), like app/(site)/community. The
// daily debate cron and the p8 posts expire it (lib/ux-v1/p8/refresh.ts); the community is not open yet: before NET_COMMUNITY goes on, the
// routes of the Spaces posts must call refreshCommunityHome too, or a new post there waits up to 10 minutes.
export const revalidate = 600;

export async function generateMetadata(): Promise<Metadata> {
  if (!communityOn()) return legacyMetadata();
  if (!UX_V1) return {};
  return pageMetadata({ title: 'Community', description: `Fan spaces, live chat and posts for every K-pop fandom on ${siteAddress(SITE)}.`, path: '/community', type: 'home' });
}

export default async function CommunityPage(): Promise<React.ReactElement> {
  if (!communityOn()) return LegacyCommunityPage();
  if (!UX_V1) notFound();
  await endAtUtcMidnight(revalidate);
  return SpacesHubPage();
}
