// AD-1: the site of the panel is a choice of the interface, checked here against the site list. It is never read from the host.
import { SITE_IDS } from '@/lib/site/types';

import type { SiteId } from '@/lib/site/types';

/** The sites the panel can filter on (the hub holds no quiz and no statistic of its own). */
export const PANEL_SITES: readonly SiteId[] = SITE_IDS.filter((s) => s !== 'hub');

export const SITE_LABELS: Readonly<Record<SiteId, string>> = { kpop: 'KpopQuiz', anime: 'OtakuQuiz', hub: 'Bunnyverse' };

/** The first value of a query parameter. */
export function first(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

/** `?site=` when it names a site of the panel, else null (all sites). Anything else is ignored. */
export function parseSite(v: string | string[] | undefined): SiteId | null {
  const s = first(v);
  return PANEL_SITES.find((id) => id === s) ?? null;
}
