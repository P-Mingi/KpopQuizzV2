// Run O1 twin (rule 18) of apps/quiz/src/app/(site)/community/report/page.tsx, lane D safety pages: ONE file for the anime and the hub builds, at the root of app/sites/[site] (not in the (anime) or (hub) group: one path cannot have two files, like /terms and /credits). Same shared component as kpop; the page only gates on communityOn() and sets its metadata.
import { notFound } from 'next/navigation';

import { reportMetadata } from '@/components/community/cm/safety/page-meta';
import { ReportPageBody } from '@/components/community/cm/safety/pages';
import { communityOn } from '@/lib/community/flags';
import { SITE } from '@/lib/site/registry';

import type { Metadata } from 'next';

// /community/report (S37): the public notice form, no sign-in. noindex, follow. Flag off: a 404.
export function generateMetadata(): Metadata {
  return communityOn() ? reportMetadata(SITE.brand.name) : {};
}

export default async function ReportPage({ searchParams }: { searchParams: Promise<{ url?: string | string[] }> }): Promise<React.ReactElement> {
  if (!communityOn()) notFound();
  const { url } = await searchParams;
  return ReportPageBody({ url });
}
