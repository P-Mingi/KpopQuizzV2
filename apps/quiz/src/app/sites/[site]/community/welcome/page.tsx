// Run O1 twin (rule 18) of apps/quiz/src/app/(site)/community/welcome/page.tsx, rows 23d, H-18: the same page on OtakuQuiz and on the hub.
import { notFound } from 'next/navigation';

import { WelcomePage } from '@/components/community/cm/pages/welcome-page';
import { communityOn } from '@/lib/community/flags';
import { pageMetadata } from '@/lib/community/seo/meta';
import { SITE_ID } from '@/lib/site/registry';

import type { Metadata } from 'next';

// /community/welcome: onboarding (S13 to S16), once per person. noindex, nofollow. A 404 with NET_COMMUNITY off.
export function generateMetadata(): Metadata {
  return communityOn() ? pageMetadata({ title: 'Join the community', path: '/community/welcome', type: 'welcome' }) : {};
}

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }): Promise<React.ReactElement> {
  if (!communityOn() || (SITE_ID !== 'anime' && SITE_ID !== 'hub')) notFound();
  return WelcomePage({ site: SITE_ID, searchParams: await searchParams });
}
