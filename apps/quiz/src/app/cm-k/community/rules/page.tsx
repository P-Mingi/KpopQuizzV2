import { notFound } from 'next/navigation';

import { rulesMetadata } from '@/components/community/cm/safety/page-meta';
import { RulesPageBody } from '@/components/community/cm/safety/pages';
import { communityOn } from '@/lib/community/flags';
import { SITE } from '@/lib/site/registry';

import type { Metadata } from 'next';

// /community/rules (S38): the 10 rules, the space rules and the monthly transparency block. Indexable trust page. Flag off: a 404.
// Static segment: it wins over lane C's app/(site)/community/[space]/[[...rest]]. Data (daily stats) is read at most once an hour.
export const revalidate = 3600;

export function generateMetadata(): Metadata {
  return communityOn() ? rulesMetadata(SITE.brand.name) : {};
}

export default async function RulesPage(): Promise<React.ReactElement> {
  if (!communityOn()) notFound();
  return RulesPageBody();
}
