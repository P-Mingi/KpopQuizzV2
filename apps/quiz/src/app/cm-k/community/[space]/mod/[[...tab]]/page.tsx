import { notFound } from 'next/navigation';

import { ModPage } from '@/components/community/cm/pages/mod-page';
import { communityOn } from '@/lib/community/flags';

import type { Metadata } from 'next';

// /community/{space}/mod/{tab}: staff only (404 for everyone else), noindex, nofollow. Lane D's ModSpace, mounted by lane C.
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Moderation', robots: { index: false, follow: false } };

export default async function Page({ params }: { params: Promise<{ space: string; tab?: string[] }> }): Promise<React.ReactElement> {
  if (!communityOn()) notFound();
  const { space, tab = [] } = await params;
  return ModPage({ site: 'kpop', slug: space, tab });
}
