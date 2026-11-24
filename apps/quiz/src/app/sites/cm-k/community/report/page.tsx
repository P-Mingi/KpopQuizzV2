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
