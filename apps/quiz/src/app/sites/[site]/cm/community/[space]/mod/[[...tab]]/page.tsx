// Run O1 twin (rule 18) of apps/quiz/src/app/(site)/community/[space]/mod/[[...tab]]/page.tsx, rows 23f, H-20: the same page on OtakuQuiz and on the hub.
import { notFound } from 'next/navigation';

import { ModPage } from '@/components/community/cm/pages/mod-page';
import { communityOn } from '@/lib/community/flags';
import { SITE_ID } from '@/lib/site/registry';

import type { Metadata } from 'next';

// One file for both builds (the hub has only /community/lounge/mod). Staff only, 404 for everyone else, noindex, nofollow.
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Moderation', robots: { index: false, follow: false } };

export default async function Page({ params }: { params: Promise<{ space: string; tab?: string[] }> }): Promise<React.ReactElement> {
  const { space, tab = [] } = await params;
  if (!communityOn() || (SITE_ID === 'hub' && space !== 'lounge') || (SITE_ID !== 'hub' && SITE_ID !== 'anime')) notFound();
  return ModPage({ site: SITE_ID, slug: space, tab });
}
