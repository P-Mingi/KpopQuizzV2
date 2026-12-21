// CHANTIER-1 lot T4: the nightly gate of bunnyverse.org and of OtakuQuiz (bunnyverse.org/anime). The kpopquiz.org gates
// (check:indexability, check:orphans, check:prod-seo) read one site only; nothing read the two others at night
// (docs/chantier/SEO_TECH_AUDIT.md 7.2, 10.1, 4.4). This file holds the rules, with no I/O, so they are tested without a
// network; scripts/net-seo-gates.mts fetches the pages and prints the verdict. The HTML is read with the helpers of the
// kpopquiz.org production crawl (prod-crawl.ts): one reading of a robots meta, a canonical or a link for the three sites.
//
// What is graded, for every page a sitemap of the network lists:
//   status       the page answers 200 (a redirect or an error in a sitemap is a finding);
//   noindex      neither a robots meta nor the X-Robots-Tag header says noindex (a sitemap lists indexable pages only);
//   robots       robots.txt does not close the page to every crawler;
//   canonical    it has exactly one canonical, and that canonical is the page itself;
//   title        it has a <title>, and no other listed page has the same one;
//   description  it has a meta description, and no other listed page has the same one;
//   orphan       at least one OTHER listed page links to it with an <a href> (the link a crawler follows);
//   floor        each sitemap lists at least its floor of pages: a site closed to indexing lists its home alone
//                (lib/site/root-files.ts), which is how a lost NET_INDEXING shows at night.
// A finding listed in scripts/net-seo-gates-baseline.json, with its reason, does not fail the run; one that is not does.
// A baseline entry that is no longer found is printed, so it gets removed. Entries are only ever removed, or added with
// the owner's agreement. Three kinds can never be listed (NEVER_BASELINED): a sitemap under its floor, a noindex and a
// page closed by robots.txt on a listed page are the incident this gate exists to report, so they are fixed, not accepted.
//
// What this gate does not see: a page no sitemap lists, the text and the JSON-LD of a page, and whether Google indexed it.

import { attr, decodeEntities, duplicates, extractMetaDescription, extractMetaRobots, extractTitle, internalLinks, isDisallowed, isNoindex, sameUrl } from './prod-crawl';

export const FINDING_KINDS = ['status', 'noindex', 'robots', 'canonical', 'title', 'description', 'orphan', 'floor'] as const;
export type FindingKind = (typeof FINDING_KINDS)[number];
/** The kinds that need every listed page to have been read: a sample cannot tell a duplicate or an orphan. */
export const WHOLE_SET_KINDS: readonly FindingKind[] = ['title', 'description', 'orphan'];
/** The kinds the baseline may never list: accepted once, they would hide a site closed to indexing for good. */
export const NEVER_BASELINED: readonly FindingKind[] = ['floor', 'noindex', 'robots'];
export interface Finding { readonly kind: FindingKind; readonly url: string; readonly detail: string }

/** A request worth asking once more: no answer, a rate limit, or a server error (as the kpopquiz.org crawl does). */
export const shouldRetry = (status: number): boolean => status === 0 || status === 429 || status >= 500;
/** How long to wait before that second try: the Retry-After header in seconds, 30 s at most, 5 s when there is none. */
export const retryWaitMs = (retryAfter: string | null): number => Math.min(30, Number(retryAfter) > 0 ? Number(retryAfter) : 5) * 1000;

/** One fetched page: its address as the sitemap wrote it, and what the server answered. */
export interface FetchedPage {
  readonly url: string;
  readonly status: number;
  readonly html: string;
  /** The X-Robots-Tag response header, when there is one. */
  readonly xRobots: string | null;
}

/** The floor of each sitemap, by its path on the network's origin: half of what it listed on 2026-12-20 (20 and 426). */
export const SITEMAP_FLOORS: Readonly<Record<string, number>> = { '/sitemap-hub.xml': 10, '/anime/sitemap.xml': 213 };

/** One spelling per address: no fragment, no query, no final slash. */
export function normalize(url: string): string {
  try {
    const u = new URL(url);
    return `${u.origin}${u.pathname.replace(/\/+$/, '')}`;
  } catch {
    return url;
  }
}

/** The canonical addresses the page declares (a page should declare exactly one). Comments and scripts are not the page. */
export function canonicalsOf(html: string): string[] {
  const page = html.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<script\b[\s\S]*?<\/script>/gi, ' ');
  return [...page.matchAll(/<link\b[^>]*>/gi)].filter((m) => (attr(m[0], 'rel') ?? '').toLowerCase() === 'canonical').map((m) => decodeEntities(attr(m[0], 'href') ?? ''));
}

/** The findings of one page on its own. A page that did not answer 200 is graded on that alone. */
export function gradePage(p: FetchedPage, disallows: readonly string[] = []): Finding[] {
  if (p.status !== 200) return [{ kind: 'status', url: p.url, detail: p.status === 0 ? 'no answer' : `HTTP ${p.status}` }];
  const out: Finding[] = [];
  if (isNoindex(extractMetaRobots(p.html), p.xRobots ?? '')) out.push({ kind: 'noindex', url: p.url, detail: 'noindex on a page the sitemap lists' });
  let path = '';
  try { path = new URL(p.url).pathname; } catch { /* an address that is not one is graded below, on its canonical */ }
  if (path !== '' && isDisallowed(path, disallows)) out.push({ kind: 'robots', url: p.url, detail: 'robots.txt closes a page the sitemap lists' });
  const canonicals = canonicalsOf(p.html);
  if (canonicals.length === 0 || canonicals[0] === '') out.push({ kind: 'canonical', url: p.url, detail: 'no canonical' });
  else if (canonicals.length > 1) out.push({ kind: 'canonical', url: p.url, detail: `${canonicals.length} canonicals` });
  else if (!sameUrl(canonicals[0]!, p.url)) out.push({ kind: 'canonical', url: p.url, detail: `the canonical is another address: ${canonicals[0]}` });
  if (extractTitle(p.html) === '') out.push({ kind: 'title', url: p.url, detail: 'no title' });
  if (extractMetaDescription(p.html) === '') out.push({ kind: 'description', url: p.url, detail: 'no meta description' });
  return out;
}

/** The listed pages that share their <title> or their meta description with another listed page (pages that answered 200 only). */
export function duplicateFindings(pages: readonly FetchedPage[]): Finding[] {
  const ok = pages.filter((p) => p.status === 200);
  const out: Finding[] = [];
  for (const [kind, read] of [['title', extractTitle], ['description', extractMetaDescription]] as const) {
    for (const [, urls] of duplicates(new Map(ok.map((p) => [p.url, read(p.html)])))) {
      for (const url of urls) out.push({ kind, url, detail: `same ${kind} as ${urls.length - 1} other page(s), first: ${urls.find((u) => u !== url)}` });
    }
  }
  return out;
}

/** The listed pages that no OTHER listed page links to. Only pages that answered 200 can give a link or be called orphans. */
export function orphansOf(pages: readonly FetchedPage[]): Finding[] {
  const listed = new Set(pages.map((p) => normalize(p.url)));
  const linked = new Set<string>();
  for (const p of pages) {
    if (p.status !== 200) continue;
    let origin: string;
    try { origin = new URL(p.url).origin; } catch { continue; }
    const here = normalize(p.url);
    for (const to of internalLinks(p.html, origin)) {
      const n = normalize(to);
      if (n !== here && listed.has(n)) linked.add(n);
    }
  }
  return pages.filter((p) => p.status === 200 && !linked.has(normalize(p.url)))
    .map((p) => ({ kind: 'orphan' as const, url: p.url, detail: 'no other page of the sitemaps links to it' }));
}

/** A sitemap that lists fewer pages than its floor, one with no floor (a new sitemap must be given one), or a floor with no sitemap. */
export function floorFindings(children: readonly { readonly path: string; readonly locs: number }[], floors: Readonly<Record<string, number>> = SITEMAP_FLOORS): Finding[] {
  const out: Finding[] = [];
  for (const c of children) {
    const floor = floors[c.path];
    if (floor === undefined) out.push({ kind: 'floor', url: c.path, detail: 'a sitemap with no floor in SITEMAP_FLOORS' });
    else if (c.locs < floor) out.push({ kind: 'floor', url: c.path, detail: `${c.locs} pages, floor ${floor}` });
  }
  for (const path of Object.keys(floors)) if (!children.some((c) => c.path === path)) out.push({ kind: 'floor', url: path, detail: 'not listed by the sitemap index' });
  return out;
}

export type Baseline = Readonly<Partial<Record<FindingKind, Readonly<Record<string, string>>>>>;

/** What is wrong with a baseline file: an unknown kind, or an entry with no written reason. Empty when it is sound. */
export function baselineErrors(raw: unknown): string[] {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return ['the baseline is not an object'];
  const out: string[] = [];
  for (const [kind, entries] of Object.entries(raw)) {
    if (!(FINDING_KINDS as readonly string[]).includes(kind)) { out.push(`unknown kind "${kind}"`); continue; }
    if (typeof entries !== 'object' || entries === null || Array.isArray(entries)) { out.push(`"${kind}" is not an object of address: reason`); continue; }
    if ((NEVER_BASELINED as readonly string[]).includes(kind) && Object.keys(entries).length > 0) { out.push(`"${kind}" can never be listed: it is fixed, not accepted`); continue; }
    for (const [url, reason] of Object.entries(entries)) if (typeof reason !== 'string' || reason.trim().length < 12) out.push(`${kind} ${url}: no written reason`);
  }
  return out;
}

export interface Verdict {
  /** Findings the baseline does not list: they fail the run. */
  readonly fresh: readonly Finding[];
  /** Findings the baseline lists, with its reason. */
  readonly known: readonly (Finding & { readonly reason: string })[];
  /** Baseline entries that were not found: to remove from the file. */
  readonly fixed: readonly { readonly kind: FindingKind; readonly url: string }[];
  /** Baseline entries this run could not judge (a sampled run: a kind it does not judge, or a page it did not read). */
  readonly unchecked: readonly { readonly kind: FindingKind; readonly url: string }[];
}

/**
 * Sorts the findings against the baseline. `judged` names the kinds this run could judge and `read` the addresses it read
 * (absent: all of them): a sampled run calls no duplicate or orphan fixed, nor an entry of a page it did not read.
 */
export function verdictOf(findings: readonly Finding[], baseline: Baseline, judged: readonly FindingKind[] = FINDING_KINDS, read?: ReadonlySet<string>): Verdict {
  const fresh: Finding[] = [];
  const known: (Finding & { reason: string })[] = [];
  for (const f of findings) {
    const reason = baseline[f.kind]?.[f.url];
    if (typeof reason === 'string') known.push({ ...f, reason });
    else fresh.push(f);
  }
  const found = new Set(findings.map((f) => `${f.kind} ${f.url}`));
  const fixed: { kind: FindingKind; url: string }[] = [];
  const unchecked: { kind: FindingKind; url: string }[] = [];
  for (const kind of FINDING_KINDS) {
    for (const url of Object.keys(baseline[kind] ?? {})) {
      if (found.has(`${kind} ${url}`)) continue;
      if (judged.includes(kind) && (!read || read.has(url))) fixed.push({ kind, url });
      else unchecked.push({ kind, url });
    }
  }
  return { fresh, known, fixed, unchecked };
}
