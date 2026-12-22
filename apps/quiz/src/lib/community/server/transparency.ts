// The public reads of the safety pages (lane D, U1): the monthly transparency rows of /community/rules (plan 9.8), the space rules block of
// the same page and the spaces an applicant can pick on /community/apply. Server only. Service-role reads of public columns, behind ports
// that tests replace; every read fails soft: an unreadable table is "no data" (the page then shows the plan's sentence), never an error page.

import { monthOf, transparencyOf } from '../transparency';
import { labelOfSpace } from '../space-name';

import type { SiteTransparency, StatsDayRow } from '../transparency';
import type { SiteId } from '../types';

export interface PublicSpaceRow { slug: string; name: string; fandom_name?: string | null; kind: 'fandom' | 'lounge'; status: 'planned' | 'open' | 'resting' | 'closed'; rules_extra: string[] }

export type StatsReader = (site: SiteId, fromDay: string, toDay: string) => Promise<StatsDayRow[]>;
export type SpacesReader = (site: SiteId) => Promise<PublicSpaceRow[]>;

let statsReader: StatsReader | null = null;
let spacesReader: SpacesReader | null = null;

/** Tests replace the reader of `cm_stats_daily`; `null` puts the default back. */
export function useTransparencyReader(fn: StatsReader | null): void {
  statsReader = fn;
}
/** Tests replace the reader of `cm_spaces`; `null` puts the default back. */
export function useSpacesReader(fn: SpacesReader | null): void {
  spacesReader = fn;
}

const SIX_MONTHS_DAYS = 200;

async function defaultStats(site: SiteId, fromDay: string, toDay: string): Promise<StatsDayRow[]> {
  const { createServiceRoleClient } = await import('@/lib/supabase/server');
  const db = createServiceRoleClient();
  const { data, error } = await db
    .from('cm_stats_daily')
    .select('site_id, space_id, day, messages, posts, comments, actions, median_review_s')
    .eq('site_id', site)
    .is('space_id', null)
    .gte('day', fromDay)
    .lt('day', toDay)
    .order('day', { ascending: true })
    .limit(1000);
  if (error || !data) return [];
  return data as unknown as StatsDayRow[];
}

async function defaultSpaces(site: SiteId): Promise<PublicSpaceRow[]> {
  const { createServiceRoleClient } = await import('@/lib/supabase/server');
  const db = createServiceRoleClient();
  const { data, error } = await db.from('cm_spaces').select('slug, name, fandom_name, kind, status, rules_extra').eq('site_id', site).neq('status', 'closed').order('kind', { ascending: false }).order('name', { ascending: true }).limit(500);
  if (error || !data) return [];
  return data as unknown as PublicSpaceRow[];
}

const dayOf = (d: Date): string => d.toISOString().slice(0, 10);

/** The transparency blocks of the three sites for `now`: the last complete month of each (the months before it too), or none. */
export async function loadTransparency(now: Date = new Date(), sites: readonly SiteId[] = ['kpop', 'anime', 'hub']): Promise<SiteTransparency[]> {
  const read = statsReader ?? defaultStats;
  const from = dayOf(new Date(now.getTime() - SIX_MONTHS_DAYS * 86_400_000));
  // The current month is never complete: ask for the days before it only.
  const to = `${monthOf(now)}-01`;
  const rows: StatsDayRow[] = [];
  await Promise.all(
    sites.map(async (s) => {
      try {
        rows.push(...(await read(s, from, to)));
      } catch {
        // A site that cannot be read shows "Numbers appear after the first full month."
      }
    }),
  );
  return transparencyOf(rows, now, sites);
}

/** "STAY space", "K-pop Lounge": the label of a space in a sentence. */
export const spaceLabelOf = (s: Pick<PublicSpaceRow, 'name' | 'kind' | 'fandom_name'>): string => labelOfSpace(s);

/** The space rules of the live spaces of a site (S1 to S3, approved by the owner), for the rules page. */
export async function loadSpaceRules(site: SiteId): Promise<Array<{ label: string; rules: Array<{ code: string; text: string }> }>> {
  try {
    const rows = await (spacesReader ?? defaultSpaces)(site);
    return rows
      .filter((r) => r.status !== 'closed' && Array.isArray(r.rules_extra) && r.rules_extra.length > 0)
      .map((r) => ({ label: spaceLabelOf(r), rules: r.rules_extra.slice(0, 3).map((text, i) => ({ code: `S${i + 1}`, text })) }));
  } catch {
    return [];
  }
}

/** The spaces an applicant can pick (not closed), for /community/apply. */
export async function loadApplySpaces(site: SiteId): Promise<Array<{ target: string; label: string }>> {
  try {
    const rows = await (spacesReader ?? defaultSpaces)(site);
    return rows.filter((r) => r.status !== 'closed').map((r) => ({ target: r.slug, label: spaceLabelOf(r) }));
  } catch {
    return [];
  }
}

/** "Who moderates" (U1): the active staff of a site, from the public read `cm_public_staff` (never probation, never away). Fails soft to none. */
export async function loadPublicStaff(site: SiteId): Promise<Array<{ handle: string; flair: string; where: string }>> {
  try {
    const { cmAnon } = await import('./rpc');
    return (await cmAnon().call('cm_public_staff', { p_site: site })).staff;
  } catch {
    return [];
  }
}
