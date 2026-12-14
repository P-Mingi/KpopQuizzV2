// Run O1 twin (rule 18) of apps/quiz/src/app/(site)/community/notices/[id]/page.tsx, lane D safety pages: ONE file for the anime and the hub builds, at the root of app/sites/[site] (not in the (anime) or (hub) group: one path cannot have two files, like /terms and /credits). Same shared component as kpop; the page only gates on communityOn() and sets its metadata.
import { notFound } from 'next/navigation';

import { noticeMetadata } from '@/components/community/cm/safety/page-meta';
import { NoticePageBody } from '@/components/community/cm/safety/pages';
import { communityOn } from '@/lib/community/flags';
import { SITE } from '@/lib/site/registry';

import type { Metadata } from 'next';

// /community/notices/[id] (S21): the statement of reasons of one decision and the appeal, for its fan only. noindex, nofollow.
export function generateMetadata(): Metadata {
  return communityOn() ? noticeMetadata(SITE.brand.name) : {};
}

export default async function NoticeRoute({ params }: { params: Promise<{ id: string }> }): Promise<React.ReactElement> {
  if (!communityOn()) notFound();
  const { id } = await params;
  const n = /^[1-9][0-9]{0,15}$/.test(id) ? Number(id) : 0;
  if (!Number.isSafeInteger(n) || n < 1) notFound();
  return NoticePageBody({ id: n });
}
