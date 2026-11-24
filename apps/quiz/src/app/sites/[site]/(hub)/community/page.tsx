// bunnyverse.org/community: the hub community home (board S01), both worlds. NET_COMMUNITY off: a 404, as any unknown URL.
import { notFound } from 'next/navigation';

import { HubCommunityHome } from '@/components/community/cm/pages/hub-home-page';
import { communityOn } from '@/lib/community/flags';
import { pageMetadata } from '@/lib/community/seo/meta';

import type { Metadata } from 'next';

export const revalidate = 30;

export function generateMetadata(): Metadata {
  if (!communityOn()) notFound();
  return pageMetadata({ title: 'Community', description: 'Fan spaces from both worlds. Each space lives on its own site.', path: '/community', type: 'home' });
}

export default function Page(): Promise<React.ReactElement> {
  if (!communityOn()) notFound();
  return HubCommunityHome();
}
