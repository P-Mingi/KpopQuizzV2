import { notFound } from 'next/navigation';

import { applyMetadata } from '@/components/community/cm/safety/page-meta';
import { ApplyPageBody } from '@/components/community/cm/safety/pages';
import { communityOn } from '@/lib/community/flags';
import { SITE } from '@/lib/site/registry';

import type { Metadata } from 'next';

// /community/apply (S24): the moderator application. noindex, nofollow. Flag off: a 404.
export function generateMetadata(): Metadata {
  return communityOn() ? applyMetadata(SITE.brand.name) : {};
}

export default async function ApplyPage({ searchParams }: { searchParams: Promise<{ space?: string | string[] }> }): Promise<React.ReactElement> {
  if (!communityOn()) notFound();
  const { space } = await searchParams;
  return ApplyPageBody({ space });
}
