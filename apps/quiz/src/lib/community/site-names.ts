// The names of the three sites for copy that lists them ("kpopquiz.org, OtakuQuiz or bunnyverse.org"), taken from the registry so no site
// name is typed in code (check-site-scope). Lane D (CMD).

import { siteConfig } from '@/lib/site/registry';

export const KPOP_DOMAIN: string = siteConfig('kpop').domain;
export const HUB_DOMAIN: string = siteConfig('hub').domain;
export const ANIME_NAME: string = siteConfig('anime').brand.name;

/** How copy names one site: the domain for kpopquiz.org and the hub, the brand for OtakuQuiz (its domain is a path of the hub). */
export function siteLabel(site: 'kpop' | 'anime' | 'hub'): string {
  return site === 'anime' ? ANIME_NAME : siteConfig(site).domain;
}
