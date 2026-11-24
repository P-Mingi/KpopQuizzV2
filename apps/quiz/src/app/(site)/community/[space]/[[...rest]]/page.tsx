import { notFound, permanentRedirect } from 'next/navigation';

import { PostGone, SpacePage, spaceMetadata } from '@/components/community/cm/pages/space-page';
import { communityOn } from '@/lib/community/flags';
import { resolveLegacy } from '@/lib/community/server/legacy';
import { isLegacyKind, isReservedSlug } from '@/lib/community/slugs';

import LegacyPostPage, { generateMetadata as legacyMetadata } from './legacy-post';

import type { Metadata } from 'next';

// /community/{space}/**  (plan 3.2: today's [kind]/[id] became [space]/[[...rest]], Next forbids two dynamic names at one level).
//   thread, blog  : the imported post (permanent redirect), "gone" when its row was removed, today's page when it was never imported
//   debate, challenge : today's legacy page, untouched
//   anything else : a space (NET_COMMUNITY on), else a 404 exactly like today (the middleware never knew those paths)
export const revalidate = 30;

interface P { space: string; rest?: string[] }
type Props = { params: Promise<P>; searchParams: Promise<Record<string, string | string[] | undefined>> };

const SITE = 'kpop' as const;

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { space, rest = [] } = await params;
  if (isLegacyKind(space)) return legacyMetadata({ params: Promise.resolve({ kind: space, id: rest[0] ?? '' }) });
  if (!communityOn() || isReservedSlug(space)) return {};
  return spaceMetadata({ site: SITE, slug: space, rest, searchParams: await searchParams });
}

export default async function CommunitySpaceRoute({ params, searchParams }: Props): Promise<React.ReactElement> {
  const { space, rest = [] } = await params;
  if (isLegacyKind(space)) {
    if (rest.length !== 1) notFound();
    if (communityOn() && (space === 'thread' || space === 'blog')) {
      const r = await resolveLegacy(SITE, space, rest[0]!);
      if (r.kind === 'redirect') permanentRedirect(r.to);
      if (r.kind === 'gone') return <PostGone slug={r.spaceSlug} name={r.spaceName} />;
    }
    return LegacyPostPage({ params: Promise.resolve({ kind: space, id: rest[0]! }) });
  }
  if (!communityOn() || isReservedSlug(space)) notFound();
  return SpacePage({ site: SITE, slug: space, rest, searchParams: await searchParams });
}
