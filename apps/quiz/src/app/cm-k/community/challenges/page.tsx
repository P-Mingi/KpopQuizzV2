import { notFound } from 'next/navigation';

import { MyChallengesPage } from '@/components/community/cm/pages/my-challenges-page';
import { communityOn } from '@/lib/community/flags';
import { pageMetadata } from '@/lib/community/seo/meta';

import type { Metadata } from 'next';

// /community/challenges: My challenges, private to the signed-in viewer. noindex, nofollow, self canonical, never in a sitemap. A 404 with NET_COMMUNITY off.
export const dynamic = 'force-dynamic';

export function generateMetadata(): Metadata {
  return communityOn() ? pageMetadata({ title: 'My challenges', path: '/community/challenges', type: 'mine' }) : {};
}

export default function Page(): Promise<React.ReactElement> {
  if (!communityOn()) notFound();
  return MyChallengesPage();
}
