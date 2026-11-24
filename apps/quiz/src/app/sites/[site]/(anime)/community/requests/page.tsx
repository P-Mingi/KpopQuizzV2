// Run O1 twin (rule 18) of apps/quiz/src/app/(site)/community/requests/page.tsx, rows 23c: the same page on the anime site.
import { notFound } from 'next/navigation';

import { RequestsPage } from '@/components/community/cm/pages/requests-page';
import { communityOn } from '@/lib/community/flags';
import { pageMetadata } from '@/lib/community/seo/meta';

import type { Metadata } from 'next';

// /community/requests: ask for a fan space (S23). noindex, follow. NET_COMMUNITY off: a 404 like today.
export const revalidate = 30;

export function generateMetadata(): Metadata {
  return communityOn() ? pageMetadata({ title: 'Ask for a fan space', path: '/community/requests', type: 'requests' }) : {};
}

export default function Page(): Promise<React.ReactElement> {
  if (!communityOn()) notFound();
  return RequestsPage({ site: 'anime' });
}
