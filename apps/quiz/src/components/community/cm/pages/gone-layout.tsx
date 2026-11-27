// COMMUNITY-1, lane C (CMC). The segment layout of /community/{space}/**: it hands the space label to the not-found page of a removed post (S09 state 5:
// "Nothing else from STAY space was touched.", "Back to STAY space"). A not-found file gets no params, a layout does. Only a post address reads the space.

import { communityOn } from '@/lib/community/flags';
import { readSpace } from '@/lib/community/server/reads';
import { spaceLabel } from '@/lib/community/space-label';
import { isLegacyKind } from '@/lib/community/slugs';

import { GoneProvider } from './post-gone';

import type { SiteId } from '@/lib/site/types';

export async function GoneLayout({ site, slug, rest, children }: { site: SiteId; slug: string; rest: readonly string[] | undefined; children: React.ReactNode }): Promise<React.ReactElement> {
  let label: string | null = null;
  if (communityOn() && rest?.[0] === 'p' && !isLegacyKind(slug)) {
    const found = await readSpace(site, slug);
    if (found) label = spaceLabel(found.space);
  }
  return <GoneProvider label={label}>{children}</GoneProvider>;
}
