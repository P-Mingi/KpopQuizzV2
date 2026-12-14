// O1 audit 03 P1-6 (rulebook 1.3): a group variant of a page type needs 300+ impressions in 90 days (or 30+ Copilot
// citations in a quarter); otherwise it is a section of the group hub, not an indexed URL of its own.
//
// Which groups miss the bar is read from the Search Console Performance export of 2026-11-09 (3 months, scripts/seo-gsc-triage.mts
// --perf-urls): the variant pages under 300 impressions AND with no click in 90 days. The guard of section 3 forbids a noindex
// on a URL with clicks without the owner, so a variant with even one click is NOT listed here: those wait for the owner's answer.
// When the owner answers, the slugs go in below in one reviewed edit, and for each slug:
//   - the page answers noindex,follow (it stays playable, linked from the hub),
//   - the sitemap drops it,
// both read from this one list, so the page and the sitemap cannot disagree (rulebook 9.6).

export type DemandTemplate = 'bt-group' | 'name-all' | 'which-member';

/**
 * Group slugs below the demand bar, per template. The first lists are the owner's of the 2026-11-09 triage. SEO-2 A7-05 (step 1 of the audit of
 * 2026-11-27) adds the 39 variant pages that the export of 2026-11-27 (Pages.csv, 3 months) shows with 0 clicks, which the guard of section 3
 * allows: 36 blind test group pages, 2 Name them all pages (exo, shinee), 1 Which member page (stray-kids).
 * SEO-3 (owner decision A7-05 of 2026-12-09, RELEASE-1 2.1): of the 37 variants with 1 or more clicks and under 300 impressions (step 2 of the
 * audit, docs/o1/reports/SEO2/low-demand-lists.md section 1), the owner keeps 6 indexable (blind test babymonster, nct-wish, newjeans; Name them
 * all twice, ive; Which member ateez) and demotes the 31 others: 18 blind test group pages, 9 Name them all pages, 4 Which member pages.
 * KQ-FIX-1 P10 (2026-12-13): the five new Name them all pages (babymonster, cortis, hearts2hearts, illit, katseye) start here: a new
 * URL has no impression yet, so no demand evidence (rulebook 1.2 and 1.3). They are playable and linked from their hub; the owner
 * moves one out of this list when Search Console or Bing shows the demand.
 */
export const DEMAND_DEMOTED: Readonly<Record<DemandTemplate, readonly string[]>> = {
  'bt-group': [
    '2ne1',
    '2pm',
    'aespa',
    'akmu',
    'apink',
    'artms',
    'astro',
    'ateez',
    'bibi',
    'bigbang',
    'billlie',
    'blackpink',
    'boynextdoor',
    'btob',
    'bts',
    'chungha',
    'cortis',
    'day6',
    'dreamcatcher',
    'enhypen',
    'exo',
    'fifty-fifty',
    'fromis-9',
    'fx',
    'g-i-dle',
    'girls-generation',
    'got7',
    'hearts2hearts',
    'heize',
    'hwasa',
    'hyuna',
    'ikon',
    'illit',
    'itzy',
    'iu',
    'ive',
    'jay-park',
    'jennie',
    'jeon-somi',
    'jimin',
    'jungkook',
    'kara',
    'katseye',
    'kep1er',
    'kickflip',
    'kiss-of-life',
    'le-sserafim',
    'loona',
    'mamamoo',
    'monsta-x',
    'nct-127',
    'nct-dream',
    'nmixx',
    'p1harmony',
    'pentagon',
    'purple-kiss',
    'red-velvet',
    'rescene',
    'riize',
    'rose',
    'seventeen',
    'shinee',
    'sistar',
    'stayc',
    'stray-kids',
    'sunmi',
    't-ara',
    'taeyang',
    'taeyeon',
    'treasure',
    'triples',
    'twice',
    'tws',
    'txt',
    'v-bts',
    'winner',
    'wonder-girls',
    'xikers',
    'zerobaseone',
    'zico',
  ],
  'name-all': [
    'aespa',
    'ateez',
    'babymonster',
    'blackpink',
    'bts',
    'cortis',
    'enhypen',
    'exo',
    'g-i-dle',
    'hearts2hearts',
    'illit',
    'itzy',
    'katseye',
    'le-sserafim',
    'newjeans',
    'red-velvet',
    'seventeen',
    'shinee',
    'stray-kids',
    'txt',
  ],
  'which-member': [
    'blackpink',
    'bts',
    'enhypen',
    'g-i-dle',
    'itzy',
    'ive',
    'le-sserafim',
    'newjeans',
    'nmixx',
    'stray-kids',
    'twice',
  ],
};

export const isDemoted = (template: DemandTemplate, groupSlug: string): boolean => DEMAND_DEMOTED[template].includes(groupSlug);

/** Which template and group a public path belongs to, or null (not a variant page). */
export function variantOfPath(path: string): { template: DemandTemplate; slug: string } | null {
  const bt = /^\/blindtest\/group-([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(path);
  if (bt) return { template: 'bt-group', slug: bt[1]! };
  const na = /^\/([a-z0-9]+(?:-[a-z0-9]+)*)-name-all-members$/.exec(path);
  if (na) return { template: 'name-all', slug: na[1]! };
  const wm = /^\/which-([a-z0-9]+(?:-[a-z0-9]+)*)-member-are-you$/.exec(path);
  if (wm) return { template: 'which-member', slug: wm[1]! };
  return null;
}

/** True when the path is a variant page the owner moved under its hub. */
export function isDemotedPath(path: string): boolean {
  const v = variantOfPath(path);
  return v !== null && isDemoted(v.template, v.slug);
}

/** `robots` for a variant page: noindex,follow when demoted, nothing (today's head) otherwise. */
export function demandRobots(template: DemandTemplate, groupSlug: string): { robots: { index: false; follow: true } } | Record<string, never> {
  return isDemoted(template, groupSlug) ? { robots: { index: false, follow: true } } : {};
}
