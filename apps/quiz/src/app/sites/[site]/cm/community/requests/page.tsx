// Run O1 twin (rule 18) of apps/quiz/src/app/(site)/community/requests/page.tsx, rows 23c, H-17: the same page on OtakuQuiz and on the hub.
import { notFound } from 'next/navigation';

import { RequestsPage } from '@/components/community/cm/pages/requests-page';
import { communityOn } from '@/lib/community/flags';
import { pageMetadata } from '@/lib/community/seo/meta';
import { SITE_ID } from '@/lib/site/registry';

import type { Metadata } from 'next';

// /community/requests: ask for a series space (OtakuQuiz) or for the Bunnyverse Lounge (hub, S23 crop 3). noindex, follow. A 404 with NET_COMMUNITY off.
export const revalidate = 30;

export function generateMetadata(): Metadata {
  if (!communityOn()) return {};
  return pageMetadata({ title: SITE_ID === 'hub' ? 'Ask for the Bunnyverse Lounge' : 'Ask for a series space', path: '/community/requests', type: 'requests' });
}

export default function Page(): Promise<React.ReactElement> {
  if (!communityOn() || (SITE_ID !== 'anime' && SITE_ID !== 'hub')) notFound();
  return RequestsPage({ site: SITE_ID });
}
