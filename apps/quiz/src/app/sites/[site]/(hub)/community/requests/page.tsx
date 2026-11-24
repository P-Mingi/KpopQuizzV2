// bunnyverse.org/community/requests: the Bunnyverse Lounge row only (S23 crop 3).
import { notFound } from 'next/navigation';

import { RequestsPage } from '@/components/community/cm/pages/requests-page';
import { communityOn } from '@/lib/community/flags';
import { pageMetadata } from '@/lib/community/seo/meta';

import type { Metadata } from 'next';

export const revalidate = 30;

export function generateMetadata(): Metadata {
  if (!communityOn()) notFound();
  return pageMetadata({ title: 'Ask for the Bunnyverse Lounge', path: '/community/requests', type: 'requests' });
}

export default function Page(): Promise<React.ReactElement> {
  if (!communityOn()) notFound();
  return RequestsPage({ site: 'hub' });
}
