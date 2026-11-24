// Run O1 twin (rule 18) of apps/quiz/src/app/(site)/community/[space]/[[...rest]]/page.tsx, rows 23b, H-16: the same dispatcher on OtakuQuiz and on the hub.
import { notFound, permanentRedirect } from 'next/navigation';

import { PostGone, SpacePage, spaceMetadata } from '@/components/community/cm/pages/space-page';
import { communityOn } from '@/lib/community/flags';
import { resolveLegacy } from '@/lib/community/server/legacy';
import { isLegacyKind, isReservedSlug } from '@/lib/community/slugs';
import { SITE_ID } from '@/lib/site/registry';

import LegacyPostPage, { generateMetadata as legacyMetadata } from './legacy-post';

import type { Metadata } from 'next';

// One file for both builds. OtakuQuiz: thread and blog redirect to the imported post (or answer "gone"), debate and challenge render today's page,
// anything else is a space. Hub: only the Bunnyverse Lounge lives here (`/community/lounge/**`), every other path is a 404. NET_COMMUNITY off: today's
// legacy pages on anime, a 404 everywhere else.
export const revalidate = 30;

interface P { space: string; rest?: string[] }
type Props = { params: Promise<P>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { space, rest = [] } = await params;
  if (SITE_ID === 'hub') {
    if (!communityOn() || space !== 'lounge') notFound();
    return spaceMetadata({ site: 'hub', slug: 'lounge', rest, searchParams: await searchParams });
  }
  if (isLegacyKind(space)) return legacyMetadata({ params: Promise.resolve({ kind: space, id: rest[0] ?? '' }) });
  if (!communityOn() || isReservedSlug(space)) return {};
  return spaceMetadata({ site: 'anime', slug: space, rest, searchParams: await searchParams });
}

export default async function CommunitySpaceRoute({ params, searchParams }: Props): Promise<React.ReactElement> {
  const { space, rest = [] } = await params;
  if (SITE_ID === 'hub') {
    if (!communityOn() || space !== 'lounge') notFound();
    return SpacePage({ site: 'hub', slug: 'lounge', rest, searchParams: await searchParams });
  }
  if (SITE_ID !== 'anime') notFound();
  if (isLegacyKind(space)) {
    if (rest.length !== 1) notFound();
    if (communityOn() && (space === 'thread' || space === 'blog')) {
      const r = await resolveLegacy('anime', space, rest[0]!);
      if (r.kind === 'redirect') permanentRedirect(r.to);
      if (r.kind === 'gone') return <PostGone slug={r.spaceSlug} name={r.spaceName} />;
    }
    return LegacyPostPage({ params: Promise.resolve({ kind: space, id: rest[0]! }) });
  }
  if (!communityOn() || isReservedSlug(space)) notFound();
  return SpacePage({ site: 'anime', slug: space, rest, searchParams: await searchParams });
}
