// Run O1 twin (rule 18) of app/cm-k/community/challenges/page.tsx: My challenges on OtakuQuiz. The hub has no quizzes, so it answers 404.
import { notFound } from 'next/navigation';

import { MyChallengesPage } from '@/components/community/cm/pages/my-challenges-page';
import { communityOn } from '@/lib/community/flags';
import { pageMetadata } from '@/lib/community/seo/meta';
import { SITE_ID } from '@/lib/site/registry';

import type { Metadata } from 'next';

// /community/challenges: private to the signed-in viewer. noindex, nofollow, self canonical, never in a sitemap. A 404 with NET_COMMUNITY off.
export const dynamic = 'force-dynamic';

export function generateMetadata(): Metadata {
  return communityOn() && SITE_ID === 'anime' ? pageMetadata({ title: 'My challenges', path: '/community/challenges', type: 'mine' }) : {};
}

export default function Page(): Promise<React.ReactElement> {
  if (!communityOn() || SITE_ID !== 'anime') notFound();
  return MyChallengesPage();
}
