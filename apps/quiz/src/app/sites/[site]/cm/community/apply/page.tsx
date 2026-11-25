// Run O1 twin (rule 18) of apps/quiz/src/app/(site)/community/apply/page.tsx, lane D safety pages: ONE file for the anime and the hub builds, at the root of app/sites/[site] (not in the (anime) or (hub) group: one path cannot have two files, like /terms and /credits). Same shared component as kpop; the page only gates on communityOn() and sets its metadata.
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
