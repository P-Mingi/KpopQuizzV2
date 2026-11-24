// Run O1 twin (rule 18) of apps/quiz/src/app/(site)/community/welcome/page.tsx, rows 23d: the same page on the anime site.
import { notFound } from 'next/navigation';

import { WelcomePage } from '@/components/community/cm/pages/welcome-page';
import { communityOn } from '@/lib/community/flags';
import { pageMetadata } from '@/lib/community/seo/meta';

import type { Metadata } from 'next';

// /community/welcome: onboarding (S13 to S16), once per person. noindex, nofollow. NET_COMMUNITY off: a 404 like today.
export function generateMetadata(): Metadata {
  return communityOn() ? pageMetadata({ title: 'Join the community', path: '/community/welcome', type: 'welcome' }) : {};
}

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }): Promise<React.ReactElement> {
  if (!communityOn()) notFound();
  return WelcomePage({ site: 'anime', searchParams: await searchParams });
}
