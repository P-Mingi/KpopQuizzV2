// COMMUNITY-1, lane C (CMC). Where a community URL lives (plan 3.1): kpop spaces on kpopquiz.org, anime spaces under
// bunnyverse.org/anime, the Bunnyverse Lounge on bunnyverse.org. A link to another site is an absolute URL (a passport jump
// for kpop, no jump for anime from the hub: same origin); a link on the same site is a path.

import { REGISTRY } from '@/lib/site/registry';
import { siteUrl } from '@/lib/auth/site-base';

import type { NetOriginEnv } from '@/lib/site/registry';
import type { SiteId } from '@/lib/site/types';

/** A path of `to`, seen from the build `from`: the path itself on the same site, else the absolute URL. */
export function crossHref(from: SiteId, to: SiteId, path: string, env: NetOriginEnv = process.env as NetOriginEnv): string {
  return from === to ? path : siteUrl(to, env, path);
}

/** `/community/{slug}` of a space (the Lounge of every site is `/community/lounge`). */
export const spacePath = (slug: string): string => `/community/${slug}`;

export const SITE_LABEL: Readonly<Record<SiteId, { name: string; on: string }>> = {
  kpop: { name: REGISTRY.kpop.brand.name, on: `on ${REGISTRY.kpop.domain}` },
  anime: { name: REGISTRY.anime.brand.name, on: `on ${REGISTRY.anime.brand.name}` },
  hub: { name: REGISTRY.hub.brand.name, on: `on ${REGISTRY.hub.domain}` },
};
