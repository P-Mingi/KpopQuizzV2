// CHANTIER-1 lot T2: the test of the page register (page-registry.ts). It fails when a page.tsx is in no entry, when a page
// that can be indexed exports no metadata, sets no canonical or is in no sitemap producer (unless KNOWN_GAPS names it), and
// when a field of the register no longer matches the code.
//
// How a field is proven. Two ways only:
//   executed  the real function is imported and called: listRobots, landingIndexable, isGatedVersePath, verseHidden,
//             robotsFor, indexingOpenFor, rewritesFor (resolved with Next's own matcher), the headers and rewrites of
//             next.config.ts, the lists the sitemaps read (SITEMAP_LISTS), REGISTRY, isGroupModeId, isKnownRouteFor (the
//             route map of each site, with NET_CARDS on), GAME_SEO, privacyUrl, the lists an unread link walks (LINK_LISTS).
//   read      the source is parsed with the TypeScript parser (page-source.ts) and the syntax tree is walked. A comment,
//             a string or a function nobody calls is never a fact. No regular expression runs over a source file: where
//             one is used, it reads the text of one syntax node (a condition on the site) or an address.
//
// What it does not prove (the same limits as the header of page-registry.ts):
//   - nothing is built and no page is requested: this is what the source says, not what a crawler receives;
//   - hub and anime: "yes" is what the page asks for. NET_INDEXING closes both sites and is read here as a switch only;
//   - a sitemap row under a condition counts as listed;
//   - an inbound link is a written `href` in a file a page of the site can load. That it is rendered is not proven.
//     A link under a condition counts, a condition inside a path function too;
//   - an "unread-link" is an href the reader cannot compute: the test proves it is written and that the list it walks
//     holds the address, not that the href gives that address;
//   - a "left-out" page: the test reads the comment that states the decision and nothing more;
//   - a row taken out of a sitemap after it is written is not seen, except by isListNoindex in app/sitemap.ts;
//   - a robots <meta> printed by a component of another file than the page and its layouts is not seen;
//   - `type` and `when` are words for a person: the test does not check them;
//   - a flag that closes a whole page with a not-found is not followed;
//   - in the metadata a value passed through a function parameter is not followed, and in a robots value only `index`
//     and `follow` are read: for both the reader says "unknown" and the test fails.
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { modifyRouteRegex } from 'next/dist/lib/redirect-status';
import { getPathMatch } from 'next/dist/shared/lib/router/utils/path-match';
import { prepareDestination } from 'next/dist/shared/lib/router/utils/prepare-destination';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { isGroupModeId } from '@/lib/blind-test-modes';
import { builtGames, localePath } from '@/lib/dle/games';
import { GAME_SEO, dleSitemapRows } from '@/lib/dle/seo';
import { LANDING_PATH, indexableLandingLangs, landingIndexable } from '@/lib/growth/bt-landing';
import { v12GrowthPaths } from '@/lib/growth/sitemap-v12';
import { GENERAL_THEMES } from '@/lib/hubs/general-themes';
import { cardsSitemapRows } from '@/lib/kpopcards/seo';
import { whichCharacterPath } from '@/lib/personality/series';
import { WMA_GROUPS } from '@/lib/personality/wma-groups';
import { privacyUrl } from '@/lib/site/hub/network-page';
import { INDEXING_OPEN, indexingOpenFor, robotsFor } from '@/lib/site/indexing';
import { REGISTRY } from '@/lib/site/registry';
import { afterFilesFor, fallbackFor, rewritesFor } from '@/lib/site/routing';
import { isGatedVersePath, verseHidden } from '@/lib/verse/visibility';

import { isListNoindex, listRobots } from './list-noindex';
import { KNOWN_GAPS, NO_BY, PAGES, PAGE_TREES, PAGE_TYPES, SITEMAP_DECISIONS, SITES, UNREAD_LINKS } from './page-registry';
import { firstExit, judgePage, layoutRobots, readPageSources } from './page-source';

import type { PageEntry, Site, UnreadLink } from './page-registry';
import type { Decider, PageVerdict } from './page-source';

// Measured: about 5 s for the whole file on a warm cache. On a cold cache with the machine at load 25 the reviewer measured
// 84 s for the file and 54 s for its slowest test. The limit below is for one test.
vi.setConfig({ testTimeout: 240_000 });

const SRC = fileURLToPath(new URL('../..', import.meta.url));
const src = readPageSources(SRC);

// ---------------------------------------------------------------------------------------------------------------------
// The tree on disk.

function filesNamed(name: string): string[] {
  const out: string[] = [];
  const walk = (dir: string): void => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.isDirectory()) walk(join(dir, e.name));
      else if (e.name === name) out.push(relative(SRC, join(dir, e.name)));
    }
  };
  walk(join(SRC, 'app'));
  return out.sort();
}
const PAGE_FILES = filesNamed('page.tsx');
const LAYOUT_FILES = new Set(filesNamed('layout.tsx'));

/** The sites that serve a page file, from its folder. */
function sitesOf(file: string): readonly Site[] {
  if (file.startsWith('app/sites/[site]/(anime)/')) return ['anime'];
  if (file.startsWith('app/sites/[site]/(hub)/')) return ['hub'];
  if (file.startsWith('app/sites/[site]/')) return ['hub', 'anime'];
  return ['kpop'];
}

/** The route of a page file on its site: the folders, without the groups and without the sites/[site] prefix. */
function routeOf(file: string): string {
  const segs = file.split('/').slice(1, -1).filter((s) => !(s.startsWith('(') && s.endsWith(')')));
  const own = segs[0] === 'sites' && segs[1] === '[site]' ? segs.slice(2) : segs;
  return `/${own.join('/')}`;
}

/** The layout files above a page, nearest first. */
function layoutsAbove(file: string): string[] {
  const out: string[] = [];
  const parts = file.split('/').slice(0, -1);
  for (let n = parts.length; n >= 1; n -= 1) {
    const layout = `${parts.slice(0, n).join('/')}/layout.tsx`;
    if (LAYOUT_FILES.has(layout)) out.push(layout);
  }
  return out;
}

const DYNAMIC = /\[\[?(?:\.\.\.)?[^\]]+\]\]?/g;
/** An address with its changing parts written `{}`. */
const pattern = (url: string): string => url.replace(DYNAMIC, '{}');
/** A matcher for a `{}` pattern: each `{}` is one path segment. */
function matcher(pat: string): RegExp {
  const body = pat.split('{}').map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[^/]+');
  return new RegExp(`^${body}$`);
}
/** A concrete address for a route: a dynamic part becomes `sample`. */
function sample(url: string): string {
  const out = url.replace(/\/\[\[\.\.\.[^\]]+\]\]/g, '').replace(/\[\.\.\.[^\]]+\]/g, 'sample/more').replace(/\[[^\]]+\]/g, 'sample');
  return out === '' ? '/' : out;
}

const full = (e: Pick<PageEntry, 'file'>): string => `app/${e.file}`;
const name = (e: Pick<PageEntry, 'file' | 'site'>): string => `${e.site} ${e.file}`;
const entryOf = (file: string, site: Site): PageEntry | undefined => PAGES.find((e) => full(e) === file && e.site === site);
const treeOf = (file: string): (typeof PAGE_TREES)[number] | undefined =>
  PAGE_TREES.find((t) => file.startsWith(`app/${t.dir}/`) && !t.except.includes(file.slice('app/'.length)));
const treePages = (t: (typeof PAGE_TREES)[number]): string[] => PAGE_FILES.filter((f) => treeOf(f) === t);

// ---------------------------------------------------------------------------------------------------------------------
// The executed rules.

interface Rule { readonly source: string; readonly destination: string }

/** Where one rule sends a path, with Next's own matcher, or null. */
function through(rule: Rule, pathname: string): { pathname: string; query: Record<string, unknown> } | null {
  const match = getPathMatch(rule.source, { strict: true, removeUnnamedParams: true, regexModifier: (re: string) => modifyRouteRegex(re) });
  const params = match(pathname);
  if (!params) return null;
  const { parsedDestination } = prepareDestination({ appendParamsToQuery: true, destination: rule.destination, params, query: {} });
  return { pathname: parsedDestination.pathname ?? pathname, query: parsedDestination.query as Record<string, unknown> };
}

/** The path the beforeFiles rules of a site leave: every rule in order, once, each one on what the previous left (as lib/site/routing.test.ts). */
function resolve(site: Site, pathname: string): string {
  let current = pathname;
  for (const r of rewritesFor(site)) {
    // A rule with a `has` condition asks for a query: a plain address has none, the rule does not apply.
    if (r.has) continue;
    current = through(r, current)?.pathname ?? current;
  }
  return current;
}

interface NextConfigLike {
  headers?: () => Promise<{ source: string; headers: { key: string; value: string }[] }[]>;
  rewrites?: () => Promise<Rule[] | { beforeFiles?: Rule[]; afterFiles?: Rule[]; fallback?: Rule[] }>;
}
let kpopConfigOnce: Promise<{ headers: { source: string; headers: { key: string; value: string }[] }[]; afterFiles: Rule[] }> | null = null;
/** The headers and the afterFiles rewrites of the kpop build of next.config.ts, with the two UX flags on (as production). */
function kpopConfig(): NonNullable<typeof kpopConfigOnce> {
  kpopConfigOnce ??= (async () => {
    vi.resetModules();
    for (const [k, v] of [['NEXT_PUBLIC_SITE_ID', ''], ['SITE_ID', ''], ['NEXT_PUBLIC_UX_V1', '1'], ['NEXT_PUBLIC_UX_V12', '1'], ['PRIVATE_LAUNCH', ''], ['PRIVATE_LAUNCH_ALLOW', ''], ['PRIVATE_LAUNCH_KEY', '']] as const) vi.stubEnv(k, v);
    const config = (await import('../../../next.config')).default as NextConfigLike;
    const headers = (await config.headers?.()) ?? [];
    const rewrites = (await config.rewrites?.()) ?? [];
    vi.unstubAllEnvs();
    return { headers, afterFiles: Array.isArray(rewrites) ? rewrites : rewrites.afterFiles ?? [] };
  })();
  return kpopConfigOnce;
}
afterEach(() => { vi.unstubAllEnvs(); });

// ---------------------------------------------------------------------------------------------------------------------
// The verdict of the reader on each entry.

const LANDING_LANGS = Object.keys(LANDING_PATH) as (keyof typeof LANDING_PATH)[];

/** The functions that decide a robots value and that this test executes, for the address of one page. */
function decidersFor(url: string): Readonly<Record<string, Decider>> {
  return {
    // listRobots(path): the argument must be the address of the page (a literal, or a template the address matches).
    listRobots: (call) => {
      const arg = call.values[0];
      return typeof arg === 'string' && matcher(arg).test(url) ? !('robots' in listRobots(url)) : null;
    },
    // landingIndexable(lang): the language is the one whose landing address is this page (LANDING_PATH).
    landingIndexable: () => {
      const lang = LANDING_LANGS.find((l) => LANDING_PATH[l] === url);
      return lang ? landingIndexable(lang) : null;
    },
  };
}

const verdicts = new Map<string, PageVerdict>();
function verdictOf(file: string, site: Site, url: string = routeOf(file)): PageVerdict {
  const key = `${site} ${file} ${url}`;
  let v = verdicts.get(key);
  if (!v) {
    v = judgePage(src, file, site, layoutsAbove(file), decidersFor(url));
    verdicts.set(key, v);
  }
  return v;
}
const verdictOfEntry = (e: PageEntry): PageVerdict => verdictOf(full(e), e.site, e.urls[0] ?? routeOf(full(e)));

/** The entries whose page renders something: not a redirect, not a not-found, not a file no address reaches. */
const renders = (e: PageEntry): boolean => !(e.index === 'no' && ['redirect', 'not-found', 'feature-off', 'unreachable-mode'].includes(e.by));

// ---------------------------------------------------------------------------------------------------------------------
// The sitemaps.

const KPOP_ORIGIN = REGISTRY.kpop.url;
const HUB_BRANCH = "site.id === 'hub'";

interface Producer { readonly rows: ReadonlySet<string>; readonly identifiers: ReadonlySet<string> }
const producers = new Map<Site, Producer>();
/** The rows a sitemap producer writes itself, as addresses of the site (`{}` for a changing part), and the names it uses. */
function producer(site: Site): Producer {
  let p = producers.get(site);
  if (!p) {
    if (site === 'kpop') {
      const facts = src.sitemapRows('app/sitemap.ts', 'default', 'url');
      const rows = facts.values.flatMap((v) => (v === KPOP_ORIGIN ? ['/'] : v.startsWith(`${KPOP_ORIGIN}/`) ? [v.slice(KPOP_ORIGIN.length)] : []));
      p = { rows: new Set(rows), identifiers: facts.identifiers };
    } else {
      const facts = src.sitemapRows('lib/site/root-files.ts', 'sitemapEntriesFor', 'path', { cond: HUB_BRANCH, take: site === 'hub' ? 'then' : 'rest' });
      p = { rows: new Set(facts.values), identifiers: facts.identifiers };
    }
    producers.set(site, p);
  }
  return p;
}

/** The lists a producer reads from another module. `names` must be used inside the producer; `paths` is the real list, executed. */
const SITEMAP_LISTS: Readonly<Record<Site, Readonly<Record<string, { readonly names: readonly string[]; readonly paths: () => readonly string[] }>>>> = {
  kpop: {
    landings: { names: ['indexableLandingLangs', 'LANDING_PATH'], paths: () => indexableLandingLangs().map((l) => LANDING_PATH[l]) },
    growth: { names: ['v12GrowthPaths'], paths: () => v12GrowthPaths(WMA_GROUPS) },
    themes: { names: ['GENERAL_THEMES'], paths: () => GENERAL_THEMES.map((t) => `/${t.slug}`) },
  },
  hub: {
    dle: { names: ['dleSitemapRows'], paths: () => dleSitemapRows(true, null, undefined, true).map((r) => r.path) },
    cards: { names: ['cardsSitemapRows'], paths: () => cardsSitemapRows(true, true).map((r) => r.path) },
  },
  anime: {
    which: { names: ['whichCharacterPath'], paths: () => [whichCharacterPath('sample')] },
  },
};

/** How the sitemap of the site lists one address: 'rows', the key of a list, or null. */
function listedUrl(site: Site, url: string): string | null {
  const p = producer(site);
  const fixed = !url.includes('[');
  // kpop: the producer drops the rows isListNoindex() names (the filter must still be there).
  if (site === 'kpop' && fixed && p.identifiers.has('isListNoindex') && isListNoindex(url)) return null;
  if (fixed ? p.rows.has(url) : pattern(url) !== '/{}' && p.rows.has(pattern(url))) return 'rows';
  for (const [key, list] of Object.entries(SITEMAP_LISTS[site])) {
    if (!list.names.every((n) => p.identifiers.has(n))) continue;
    const paths = list.paths();
    if (fixed ? paths.includes(url) : paths.some((x) => matcher(pattern(url)).test(x))) return key;
  }
  return null;
}

/** The entries whose address a rule of the site sends to this file, when the file's own address is closed (a share view). */
function shareSources(e: PageEntry): PageEntry[] | null {
  if (e.site === 'kpop') return null;
  const base = `/sites/${e.site}`;
  const route = routeOf(full(e));
  if (resolve(e.site, sample(route)) !== `${base}/gone`) return null;
  const rules = rewritesFor(e.site).filter((r) => matcher(pattern(`${base}${route}`)).test(r.destination.replace(/:[a-z]+/gi, 'sample')));
  const sources = rules.map((r) => PAGES.find((o) => o.site === e.site && o !== e && o.urls.includes(r.source.slice(base.length))));
  return rules.length > 0 && sources.every((s) => s !== undefined) ? (sources as PageEntry[]) : null;
}

/** How the sitemap lists an entry: every address of the entry the same way, else null. */
function listedAs(e: PageEntry): string | null {
  const share = shareSources(e);
  if (share) return share.every((s) => listedAs(s) !== null) ? 'share-view' : null;
  const each = e.urls.map((u) => listedUrl(e.site, u));
  const first = each[0] ?? null;
  return each.every((x) => x === first) ? first : null;
}

/** The functions that build a canonical and that the test executes, by the source text of the canonical. */
const CANONICAL_BUILDERS: Readonly<Record<string, () => string>> = { 'privacyUrl()': () => privacyUrl() };

/** Why a page the producer does not list is rightly out of the sitemap of its site, or null. */
function outOfSitemap(e: PageEntry): 'canonical-elsewhere' | 'left-out' | null {
  // Every canonical of the page is built by a function executed here. The address it gives is not on this site, and it
  // is the address of a page of another site that the register says can be indexed.
  const own = REGISTRY[e.site].url;
  const texts = src.metadataOutcomes(full(e)).flatMap((o) => (o.canonical.is === 'set' ? [o.canonical.text] : []));
  const elsewhere = (text: string): boolean => {
    const url = CANONICAL_BUILDERS[text]?.();
    if (url === undefined || url === own || url.startsWith(`${own}/`)) return false;
    return PAGES.some((p) => p.site !== e.site && p.index !== 'no' && p.urls.some((u) => `${REGISTRY[p.site].url}${u}` === url));
  };
  if (texts.length > 0 && texts.every(elsewhere)) return 'canonical-elsewhere';
  // A decision written in the producer: the comment is still there.
  const decision = SITEMAP_DECISIONS.find((d) => d.file === e.file && d.site === e.site);
  if (decision && src.comments(decision.where).some((c) => c.includes(decision.words))) return 'left-out';
  return null;
}
/** What `sitemap` must say: how the producer lists the page, else why it is rightly out, else null (a gap). */
const sitemapOf = (e: PageEntry): string | null => listedAs(e) ?? outOfSitemap(e);

// ---------------------------------------------------------------------------------------------------------------------
// The inbound links.

/** The folders of one site only: a file under the folders of another site is not walked. */
const OWN_FOLDERS: Readonly<Record<Site, readonly string[]>> = {
  kpop: ['app/(site)/', 'app/embed/'],
  hub: ['app/sites/[site]/(hub)/', 'app/sites/[site]/home-hub.tsx', 'components/hub/', 'lib/site/hub/'],
  anime: ['app/sites/[site]/(anime)/', 'app/sites/[site]/home-anime.tsx'],
};
const foreign = (file: string, site: Site): boolean => SITES.some((s) => s !== site && OWN_FOLDERS[s].some((p) => file.startsWith(p)));

const reachable = new Map<Site, readonly string[]>();
/** The files a rendering page of the site (or a layout above one) can load, by its imports. */
function reach(site: Site): readonly string[] {
  let hit = reachable.get(site);
  if (!hit) {
    const seen = new Set<string>();
    const todo = PAGES.filter((e) => e.site === site && renders(e)).flatMap((e) => [full(e), ...layoutsAbove(full(e))]);
    for (let f = todo.pop(); f !== undefined; f = todo.pop()) {
      if (seen.has(f) || foreign(f, site)) continue;
      seen.add(f);
      todo.push(...src.importsOf(f));
    }
    hit = [...seen].sort();
    reachable.set(site, hit);
  }
  return hit;
}

const hrefCache = new Map<string, ReadonlySet<string>>();
function hrefsOf(file: string): ReadonlySet<string> {
  let h = hrefCache.get(file);
  if (!h) {
    h = new Set(src.hrefs(file));
    hrefCache.set(file, h);
  }
  return h;
}
/** True when the file writes a link to one of the addresses of the entry, and it is not the page itself. */
const linksTo = (file: string, e: PageEntry): boolean => file !== full(e) && e.urls.some((u) => hrefsOf(file).has(pattern(u)));
/** The files of the site that write a link to the entry. */
const linkSources = (e: PageEntry): string[] => reach(e.site).filter((f) => linksTo(f, e));

/** The lists an unread link walks. `names` must be written in the link file; `paths` is the real list, executed. */
const LINK_LISTS: Readonly<Record<UnreadLink['list'], { readonly names: readonly string[]; readonly paths: () => readonly string[] }>> = {
  themes: { names: ['GENERAL_THEMES'], paths: () => GENERAL_THEMES.map((t) => `/${t.slug}`) },
  'dle-games': { names: ['localePath'], paths: () => builtGames().flatMap((g) => (['en', 'fr'] as const).map((l) => localePath(g.path, l))) },
};

/** What is wrong with the UNREAD_LINKS line of an entry whose inbound is 'unread-link'. */
function unreadProblems(e: PageEntry): string[] {
  const lines = UNREAD_LINKS.filter((u) => u.file === e.file && u.site === e.site);
  const u = lines[0];
  if (!u || lines.length !== 1) return [`${name(e)}: ${lines.length} lines in UNREAD_LINKS, one is expected`];
  const out: string[] = [];
  const sources = linkSources(e);
  if (sources.length > 0) out.push(`${name(e)}: the reader now computes a link in ${sources[0]}: name it in inbound and remove the line from UNREAD_LINKS`);
  if (u.link === full(e)) out.push(`${name(e)}: the link is in the page itself`);
  if (!reach(e.site).includes(u.link)) out.push(`${name(e)}: no page of ${e.site} loads ${u.link}`);
  if (!src.hrefExpressions(u.link).some((x) => x.text === u.href)) out.push(`${name(e)}: ${u.link} writes no href ${u.href}`);
  const list = LINK_LISTS[u.list];
  const missing = list.names.filter((n) => !src.identifiers(u.link).has(n));
  if (missing.length > 0) out.push(`${name(e)}: ${u.link} does not name ${missing.join(', ')}, which the list ${u.list} is read with`);
  const paths = list.paths();
  for (const url of e.urls) if (!paths.includes(url)) out.push(`${name(e)}: the list ${u.list} does not hold ${url}`);
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// The empty answers of a metadata.

/**
 * An empty answer the test proves cannot be reached, by the file and the condition it is written under. A proof returns
 * what is wrong for one entry: nothing means proven.
 */
const EMPTY_PROOFS: Readonly<Record<string, (e: PageEntry) => string[]>> = {
  // gameMetadata(game, ...) of lib/dle/page-meta.ts: `const seo = GAME_SEO[game]; if (!seo) return {};`.
  // It cannot be reached when the game the page passes is a key of GAME_SEO (executed).
  'lib/dle/page-meta.ts !seo': (e) => {
    const file = full(e);
    const out: string[] = [];
    const known = (id: string): boolean => Boolean((GAME_SEO as Readonly<Record<string, unknown>>)[id]);
    if (src.initializerText('lib/dle/page-meta.ts', 'seo', 'gameMetadata') !== 'GAME_SEO[game]') out.push('gameMetadata no longer reads seo from GAME_SEO[game]');
    const calls = src.callArguments(file, 'gameMetadata');
    if (calls.length === 0) out.push('the page does not call gameMetadata itself');
    for (const args of calls) {
      const first = args[0] ?? '';
      const literal = /^'([^']*)'$/.exec(first)?.[1];
      if (literal !== undefined) {
        if (!known(literal)) out.push(`GAME_SEO has no '${literal}'`);
        continue;
      }
      // The share view: the game comes from parse(), which keeps a built game of DLE_GAMES and nothing else.
      const viaParse = first === 'v.game'
        && src.initializerText(file, 'v', 'generateMetadata') === 'parse(await params)'
        && src.initializerText(file, 'g', 'parse') === 'DLE_GAMES.find((x) => x.id === p.game && x.built)'
        && src.returnTexts(file, 'parse').includes('{ game: g.id, locale: p.locale, r: p.r }');
      if (!viaParse) {
        out.push(`the game passed is ${first}: not a literal id, and not the built game parse() keeps`);
        continue;
      }
      if (builtGames().length === 0) out.push('no built game');
      for (const g of builtGames()) if (!known(g.id)) out.push(`GAME_SEO has no '${g.id}', a built game`);
    }
    return out;
  },
};
const proofOf = (x: { readonly file: string; readonly guard: string }): ((e: PageEntry) => string[]) | undefined => EMPTY_PROOFS[`${x.file} ${x.guard}`];
/** The empty answers of an entry that nothing proves out of reach, as file:line. */
const emptyGaps = (e: PageEntry): string[] => verdictOfEntry(e).empties.filter((x) => { const proof = proofOf(x); return !proof || proof(e).length > 0; }).map((x) => x.at);

// =====================================================================================================================

describe('the reader (page-source.ts) on small sources', () => {
  const page = (meta: string, body = 'return null;'): string => `${meta}\nexport default function Page() { ${body} }\n`;
  const PLAIN = "export const metadata = { title: 'x', alternates: { canonical: '/p' } };";
  const judge = (files: Record<string, string>, site: Site = 'kpop', layouts: string[] = []): PageVerdict =>
    judgePage(readPageSources('/nowhere', new Map(Object.entries(files))), 'app/p/page.tsx', site, layouts, {});

  it('a noindex in a comment or in a string is not a noindex', () => {
    for (const text of [
      `// robots: { index: false }\n${PLAIN}`,
      `${PLAIN} // robots: { index: false }`,
      `/* robots: { index: false } */\n${PLAIN}`,
      "export const metadata = { title: 'robots: { index: false }', alternates: { canonical: '/p' } };",
    ]) {
      expect(judge({ 'app/p/page.tsx': page(text) }), text).toMatchObject({ index: 'yes', by: 'open', problems: [] });
    }
  });

  it('a noindex in a function nobody calls does not close the page, and the page cannot be called "yes" either', () => {
    const v = judge({ 'app/p/page.tsx': page(`function unused() { return { robots: { index: false } }; }\n${PLAIN}`) });
    expect(v.index).toBe('unknown');
    expect(v.problems.join(' ')).toContain('an index: false is written in app/p/page.tsx');
  });

  it('a literal noindex and robotsFor(false) close the page', () => {
    expect(judge({ 'app/p/page.tsx': page("export const metadata = { title: 'x', robots: { index: false, follow: true } };") })).toMatchObject({ index: 'no', by: 'metadata' });
    expect(judge({ 'app/p/page.tsx': page("export const metadata = { title: 'x', robots: robotsFor(false) };") })).toMatchObject({ index: 'no', by: 'metadata' });
  });

  it('a noindex under a condition is "conditional" and names the condition', () => {
    const tern = "export async function generateMetadata() { const thin = await f(); return { alternates: { canonical: '/p' }, robots: thin ? { index: false } : undefined }; }";
    const spread = "export async function generateMetadata() { const thin = await f(); return { alternates: { canonical: '/p' }, ...(thin ? { robots: { index: false } } : {}) }; }";
    const twoReturns = "export async function generateMetadata() { const a = await f(); if (a) return { robots: { index: false } }; return { alternates: { canonical: '/p' } }; }";
    expect(judge({ 'app/p/page.tsx': page(tern) })).toMatchObject({ index: 'conditional', on: ['thin'] });
    expect(judge({ 'app/p/page.tsx': page(spread) })).toMatchObject({ index: 'conditional', on: ['thin'] });
    expect(judge({ 'app/p/page.tsx': page(twoReturns) })).toMatchObject({ index: 'conditional', on: ['a'] });
  });

  it('a canonical is the alternates.canonical property, in the page or in the helper it really calls', () => {
    const helper = "export function meta(path: string) { return { title: 'x', alternates: { canonical: path } }; }";
    expect(judge({ 'app/p/page.tsx': page(PLAIN) }).canonical).toEqual(['app/p/page.tsx']);
    expect(judge({ 'app/p/page.tsx': page("export const metadata = { title: 'the canonical page' };") })).toMatchObject({ canonical: [], noCanonical: ['app/p/page.tsx:1'] });
    expect(judge({ 'app/p/page.tsx': page("import { meta } from '@/lib/h';\nexport const metadata = meta('/p');"), 'lib/h.ts': helper }).canonical).toEqual(['lib/h.ts']);
    // The same helper imported by a relative path is the same file.
    expect(judge({ 'app/p/page.tsx': page("import { meta } from '../../lib/h';\nexport const metadata = meta('/p');"), 'lib/h.ts': helper }).canonical).toEqual(['lib/h.ts']);
    // Imported and not called: the helper's canonical is not the page's.
    expect(judge({ 'app/p/page.tsx': page("import { meta } from '@/lib/h';\nexport const metadata = { title: 'x' };"), 'lib/h.ts': helper }).canonical).toEqual([]);
    // The helper loses its canonical and keeps the word in a string.
    expect(judge({ 'app/p/page.tsx': page("import { meta } from '@/lib/h';\nexport const metadata = meta('/p');"), 'lib/h.ts': "export function meta(path: string) { return { title: 'canonical ' + path }; }" }).canonical).toEqual([]);
  });

  it('an empty metadata is accepted only on a path the page closes with a not-found', () => {
    const meta = "export async function generateMetadata() { const a = await f(); if (!a) return {}; return { alternates: { canonical: '/p' } }; }";
    expect(judge({ 'app/p/page.tsx': page(meta) }).emptyMetadata).toEqual(['app/p/page.tsx:1']);
    expect(judge({ 'app/p/page.tsx': page(meta, 'if (!a) notFound(); return null;') }).emptyMetadata).toEqual([]);
  });

  it('a redirect or a not-found closes the page only when every request meets it', () => {
    expect(judge({ 'app/p/page.tsx': page('', "redirect('/x');") })).toMatchObject({ index: 'no', by: 'redirect' });
    expect(judge({ 'app/p/page.tsx': page('', "const x = 1; permanentRedirect('/x' + x);") })).toMatchObject({ index: 'no', by: 'redirect' });
    expect(judge({ 'app/p/page.tsx': page('', 'notFound();') })).toMatchObject({ index: 'no', by: 'not-found' });
    expect(judge({ 'app/p/page.tsx': page(PLAIN, "if (a) redirect('/x'); return null;") })).toMatchObject({ index: 'yes', by: 'open' });
    expect(judge({ 'app/p/page.tsx': page(PLAIN, "// redirect('/x');\nreturn null;") })).toMatchObject({ index: 'yes', by: 'open' });
  });

  it('a page without metadata is "unknown", unless a layout above says noindex', () => {
    const layout = 'export const metadata = { robots: { index: false, follow: false } };';
    expect(judge({ 'app/p/page.tsx': page('') }).index).toBe('unknown');
    expect(judge({ 'app/p/page.tsx': page(''), 'app/p/layout.tsx': layout }, 'kpop', ['app/p/layout.tsx'])).toMatchObject({ index: 'no', by: 'layout' });
    // The page sets no robots of its own: the layout decides.
    expect(judge({ 'app/p/page.tsx': page(PLAIN), 'app/p/layout.tsx': layout }, 'kpop', ['app/p/layout.tsx'])).toMatchObject({ index: 'no', by: 'layout' });
  });

  it('a noindex robots <meta> printed under a condition makes the page "conditional"', () => {
    const layout = 'export default function L({ children }) { return cat ? children : <><meta name="robots" content="noindex, follow" />{children}</>; }';
    expect(judge({ 'app/p/page.tsx': page(PLAIN), 'app/p/layout.tsx': layout }, 'kpop', ['app/p/layout.tsx'])).toMatchObject({ index: 'conditional', on: ['!cat'] });
  });

  it('a shared page is judged for one site: the branch of the other site is left out', () => {
    const meta = "export async function generateMetadata() { if (SITE_ID === 'hub') return { robots: robotsFor(false) }; return { alternates: { canonical: '/p' } }; }";
    expect(judge({ 'app/p/page.tsx': page(meta) }, 'hub')).toMatchObject({ index: 'no', by: 'metadata' });
    expect(judge({ 'app/p/page.tsx': page(meta) }, 'anime')).toMatchObject({ index: 'yes', by: 'open' });
    const exits = readPageSources('/nowhere', new Map([['app/p/page.tsx', page('', "if (SITE_ID !== 'hub') notFound(); return null;")]])).exits('app/p/page.tsx');
    expect([firstExit(exits, 'hub'), firstExit(exits, 'anime')]).toEqual([null, 'not-found']);
  });

  it('the body of a nested function is not the body of the function read', () => {
    // The helper returns one thing: the return of the arrow inside it is not an answer of the helper.
    const helper = 'export function r() { const pick = () => { return { index: false }; }; void pick; return { index: true, follow: true }; }';
    expect(judge({ 'app/p/page.tsx': page("import { r } from '@/lib/h';\nexport const metadata = { title: 'x', alternates: { canonical: '/p' }, robots: r() };"), 'lib/h.ts': helper })).toMatchObject({ index: 'yes', by: 'open' });
    const callback = "export function generateMetadata() { const rows = list.map((x) => { return { robots: robotsFor(false) }; }); void rows; return { alternates: { canonical: '/p' } }; }";
    expect(judge({ 'app/p/page.tsx': page(callback) })).toMatchObject({ index: 'yes', by: 'open', on: [] });
  });

  it('a layout that sets no robots does not stop the search: the next layout above decides', () => {
    const files = { 'app/p/page.tsx': page(PLAIN), 'app/p/layout.tsx': "export const metadata = { title: 'section' };", 'app/layout.tsx': 'export const metadata = { robots: { index: false, follow: false } };' };
    expect(judge(files, 'kpop', ['app/p/layout.tsx', 'app/layout.tsx'])).toMatchObject({ index: 'no', by: 'layout' });
    expect(layoutRobots(readPageSources('/nowhere', new Map(Object.entries(files))), ['app/p/layout.tsx', 'app/layout.tsx'], {})).toEqual({ state: 'N', layout: 'app/layout.tsx' });
  });

  it('a canonical on one side of a condition only is not a canonical', () => {
    const v = judge({ 'app/p/page.tsx': page("export const metadata = { title: 'x', alternates: wide ? { canonical: '/p' } : {} };") });
    expect(v).toMatchObject({ index: 'yes', canonical: [], noCanonical: ['app/p/page.tsx:1'] });
  });

  it('one answer without a canonical is reported, even when another answer has one', () => {
    const v = judge({ 'app/p/page.tsx': page("export function generateMetadata() { if (a) return { title: 'x' }; return { alternates: { canonical: '/p' } }; }") });
    expect(v).toMatchObject({ index: 'yes', canonical: ['app/p/page.tsx'], noCanonical: ['app/p/page.tsx:1'] });
  });

  it('robots set twice in one object: the last one wins when it is the own property, else the page is "unknown"', () => {
    const last = "export const metadata = { alternates: { canonical: '/p' }, ...listRobots('/p'), robots: { index: false, follow: true } };";
    expect(judge({ 'app/p/page.tsx': page(last) })).toMatchObject({ index: 'no', by: 'metadata' });
    const spreadLast = "export const metadata = { alternates: { canonical: '/p' }, robots: { index: false, follow: true }, ...listRobots('/p') };";
    const v = judge({ 'app/p/page.tsx': page(spreadLast) });
    expect(v.index).toBe('unknown');
    expect(v.problems.join(' ')).toContain('robots set twice in one object');
  });

  it('a return inside a loop or a switch is an answer, under a condition named after the statement', () => {
    const loop = "export function generateMetadata() { for (const x of xs) { if (x) return { robots: robotsFor(false) }; } return { alternates: { canonical: '/p' } }; }";
    const pick = "export function generateMetadata() { switch (kind) { case 'a': return { robots: robotsFor(false) }; default: break; } return { alternates: { canonical: '/p' } }; }";
    expect(judge({ 'app/p/page.tsx': page(loop) })).toMatchObject({ index: 'conditional', on: ['inside ForOfStatement'] });
    expect(judge({ 'app/p/page.tsx': page(pick) })).toMatchObject({ index: 'conditional', on: ['inside SwitchStatement'] });
  });

  it('a robots object with a key other than index and follow is not judged: googleBot can close the page for one crawler', () => {
    const v = judge({ 'app/p/page.tsx': page("export const metadata = { title: 'x', alternates: { canonical: '/p' }, robots: { googleBot: 'noindex' } };") });
    expect(v.index).toBe('unknown');
    expect(v.problems.join(' ')).toContain('googleBot');
    // A key that closes nothing is read through.
    expect(judge({ 'app/p/page.tsx': page("export const metadata = { title: 'x', alternates: { canonical: '/p' }, robots: { index: true, follow: true, 'max-image-preview': 'large' } };") })).toMatchObject({ index: 'yes', by: 'open' });
  });

  it('an href is computed: a constant, a property of a constant object, a path function. A list item or a lookup is not', () => {
    const paths = [
      "const KC = '/cards';",
      'export const kc = { help: `${KC}/help`, card: (n: string): string => `${KC}/c/${n}` } as const;',
      "export const DAILY = '/daily';",
      "export let MOVING = '/moving';",
      "export function which(site: string, slug: string): string { return site === 'kpop' ? `/which-${slug}-member` : `/which-${slug}-character`; }",
      "export function loc(path: string, locale: string): string { if (locale === 'en') return path; return path === '/' ? '/fr' : `/fr${path}`; }",
      'export const withBase = (path: string): string => (BASE ? `${BASE}${path}` : path);',
    ].join('\n');
    const component = [
      "import { DAILY, MOVING, kc, loc, which, withBase } from '@/lib/paths';",
      'export function C({ g, locale, items }) {',
      '  return (',
      '    <>',
      '      <a href={kc.help}>a</a><a href={kc.card(g.num)}>b</a><a href={DAILY}>c</a><a href={MOVING}>d</a>',
      '      <a href={which(SITE_ID, g.slug)}>e</a>',
      '      <a href={withBase(loc(DAILY, locale))}>f</a>',
      '      {items.map((t) => <a key={t.slug} href={`/${t.slug}`}>g</a>)}',
      '      <a href={g.href}>h</a>',
      '    </>',
      '  );',
      '}',
      "export const NAV = [{ href: kc.help }, { href: loc('/', 'fr') }];",
    ].join('\n');
    const s = readPageSources('/nowhere', new Map([['lib/paths.ts', paths], ['c.tsx', component]]));
    // which(): the site is not known, both answers are kept. loc(DAILY, locale): the locale is not known, the path is.
    // loc('/', 'fr'): both are known, one answer. MOVING is a `let`, g.href is data, t.slug is an item of a list: nothing.
    expect(s.hrefs('c.tsx').sort()).toEqual(['/cards/c/{}', '/cards/help', '/daily', '/fr', '/fr/daily', '/which-{}-character', '/which-{}-member', '/{}', '{}/daily', '{}/fr/daily']);
    expect(s.hrefExpressions('c.tsx')).toContainEqual({ text: '`/${t.slug}`', line: 8 });
    expect(s.hrefExpressions('c.tsx')).toContainEqual({ text: 'withBase(loc(DAILY, locale))', line: 7 });
    expect([s.identifiers('c.tsx').has('loc'), s.identifiers('c.tsx').has('nothing')]).toEqual([true, false]);
  });

  it('a comment is read as a comment: a string that looks like one is not', () => {
    const text = "// kept: the profiles are left out\nconst a = 1;\nconst s = '// not a comment';\n/* a block */\nexport const b = `// nor this ${a}${s}`;\n";
    expect(readPageSources('/nowhere', new Map([['a.ts', text]])).comments('a.ts')).toEqual(['// kept: the profiles are left out', '/* a block */']);
  });

  it('sitemap rows and links are read from the syntax tree: a comment is not a row, a renamed constant still resolves', () => {
    const sitemap = [
      "const BASE = 'https://x.org';",
      "const HIDDEN = new Set(['/zz']);",
      'export default async function sitemap() {',
      '  const push = (path: string) => out.push({ url: `${BASE}${path}` });',
      '  const rows = [{ url: BASE }, { url: `${BASE}/about` }, { url: `${BASE}/q/${q.slug}` }];',
      '  // { url: `${BASE}/press` },',
      "  push('/verse');",
      '  return rows;',
      '}',
    ].join('\n');
    const links = "export const L = [{ href: '/about' }];\nexport function C() { return <a href={`/q/${q.slug}`}>x</a>; } // href=\"/press\"\n";
    const s = readPageSources('/nowhere', new Map([['app/sitemap.ts', sitemap], ['c.tsx', links]]));
    expect([...s.sitemapRows('app/sitemap.ts', 'default', 'url').values].sort()).toEqual(['https://x.org', 'https://x.org/about', 'https://x.org/q/{}', 'https://x.org/verse', 'https://x.org{}']);
    expect(s.hrefs('c.tsx').sort()).toEqual(['/about', '/q/{}']);
  });
});

describe('page register: every page.tsx is covered', () => {
  it('each page file has one entry for each site that serves it, or is under a tree', () => {
    const problems: string[] = [];
    for (const file of PAGE_FILES) {
      if (treeOf(file)) continue;
      for (const site of sitesOf(file)) if (!entryOf(file, site)) problems.push(`${site} ${file}: no entry in PAGES and no tree covers it`);
    }
    expect(problems).toEqual([]);
  });

  it('each entry names a file that exists, for a site that serves it, once', () => {
    const problems: string[] = [];
    const seen = new Set<string>();
    for (const e of PAGES) {
      if (!PAGE_FILES.includes(full(e))) problems.push(`${name(e)}: the file does not exist`);
      else if (!sitesOf(full(e)).includes(e.site)) problems.push(`${name(e)}: this site does not serve the file`);
      if (treeOf(full(e))) problems.push(`${name(e)}: the file is under a tree and has an entry too`);
      if (seen.has(name(e))) problems.push(`${name(e)}: two entries`);
      seen.add(name(e));
      if (!PAGE_TYPES.includes(e.type)) problems.push(`${name(e)}: unknown type ${e.type}`);
      if (e.index === 'no' && !NO_BY.includes(e.by)) problems.push(`${name(e)}: unknown reason ${e.by}`);
      if (e.urls.length === 0) problems.push(`${name(e)}: no address`);
    }
    for (const t of PAGE_TREES) {
      if (treePages(t).length === 0) problems.push(`tree ${t.dir}: no page under it`);
      for (const x of t.except) if (!entryOf(`app/${x}`, t.site)) problems.push(`tree ${t.dir}: the exception ${x} has no entry`);
    }
    expect(problems).toEqual([]);
  });

  it('each address of an entry reaches its file: it is the route, has the shape of the route, or a rule of the site sends it there (executed)', async () => {
    const { afterFiles } = await kpopConfig();
    const growth = v12GrowthPaths(WMA_GROUPS);
    const problems: string[] = [];
    for (const e of PAGES) {
      const route = routeOf(full(e));
      const shape = matcher(pattern(route));
      for (const url of e.urls) {
        if (url === route || (pattern(route) !== route && shape.test(sample(url)))) continue;
        if (e.site !== 'kpop') {
          const landed = resolve(e.site, sample(url));
          if (landed.startsWith(`/sites/${e.site}`) && shape.test(landed.slice(`/sites/${e.site}`.length) || '/')) continue;
          problems.push(`${name(e)}: ${url} lands on ${landed}, not on ${route}`);
          continue;
        }
        // kpop pretty addresses: a real address of the growth list, sent by an afterFiles rule of next.config.ts.
        const real = growth.find((p) => matcher(pattern(url)).test(p));
        const landed = real ? afterFiles.map((r) => through(r, real)).find((x) => x !== null) : undefined;
        if (!real || !landed || !shape.test(landed.pathname)) problems.push(`${name(e)}: ${url} is not sent to ${route} by a rule of next.config.ts`);
      }
    }
    expect(problems).toEqual([]);
  });

  it('each address of a page that is not "no" is a route its site knows (isKnownRouteFor, executed with NET_CARDS on)', async () => {
    // The route map of the hub holds the cards pages only with NET_CARDS on (hubRouteAllow reads it when the module loads).
    vi.stubEnv('NET_CARDS', '1');
    // Korean course (test change required by it, an addition): its page is known only with its switch on, read when the module loads.
    vi.stubEnv('NEXT_PUBLIC_KOREAN_COURSE', '1');
    vi.resetModules();
    const { isKnownRouteFor } = await import('@/lib/site/routing');
    const flags = { v1: true, v12: true };
    expect(isKnownRouteFor('hub', '/kpopcards', flags), 'the cards flag is on').toBe(true);
    expect(isKnownRouteFor('hub', '/zz-not-a-route', flags)).toBe(false);
    const problems: string[] = [];
    for (const e of PAGES) {
      if (e.index === 'no') continue;
      // A share view is the opposite: its own address is closed, and shareSources proves which address reaches it.
      if (e.sitemap === 'share-view' && e.inbound === 'share-view') {
        if (!shareSources(e)) problems.push(`${name(e)}: declared a share view, and no rule of the site sends the address of another entry to it`);
        continue;
      }
      for (const url of e.urls) if (!isKnownRouteFor(e.site, sample(url), flags)) problems.push(`${name(e)}: ${sample(url)} is not a route ${e.site} knows: the site answers not found`);
    }
    expect(problems).toEqual([]);
  });
});

describe('page register: indexable or not, and why', () => {
  /** The entries with a proof of their own (below): the reader alone cannot say "no" for them. */
  const OWN_PROOF = ['feature-off', 'unreachable-mode', 'no-pretty-rule'];

  it('the reader can judge every page: no metadata it cannot read', () => {
    const problems = PAGES.flatMap((e) => verdictOfEntry(e).problems.map((p) => `${name(e)}: ${p}`));
    expect(problems).toEqual([]);
  });

  it('index, by and on are what the source and the executed deciders say', () => {
    const problems: string[] = [];
    for (const e of PAGES) {
      if (e.index === 'no' && OWN_PROOF.includes(e.by)) continue;
      const v = verdictOfEntry(e);
      const declared = e.index === 'conditional' ? `conditional on ${JSON.stringify(e.on)}` : `${e.index} by ${e.by}`;
      const found = v.index === 'conditional' ? `conditional on ${JSON.stringify(v.on)}` : `${v.index} by ${v.by}`;
      if (declared !== found) problems.push(`${name(e)}: the register says ${declared}, the code says ${found}${v.problems.length ? ` (${v.problems.join('; ')})` : ''}`);
      if (e.index === 'conditional' && e.when.trim() === '') problems.push(`${name(e)}: "when" is empty`);
    }
    expect(problems).toEqual([]);
  });

  it('a page that can be indexed exports its metadata', () => {
    const problems = PAGES.filter((e) => e.index !== 'no' && !src.exportsMetadata(full(e))).map((e) => `${name(e)}: no metadata export`);
    expect(problems).toEqual([]);
  });

  it('a landing page passes its own language to the function that decides', () => {
    const problems: string[] = [];
    for (const e of PAGES) {
      if (!(e.index !== 'conditional' && e.by === 'landingIndexable')) continue;
      const lang = LANDING_LANGS.find((l) => LANDING_PATH[l] === e.urls[0]);
      const calls = src.callArguments(full(e), 'landingMetadata');
      if (!lang || calls.length === 0 || !calls.every((a) => a.length === 1 && a[0] === `'${lang}'`)) problems.push(`${name(e)}: landingMetadata is not called with the language of ${e.urls[0]} only`);
    }
    expect(PAGES.filter((e) => e.index !== 'conditional' && e.by === 'landingIndexable')).toHaveLength(LANDING_LANGS.length);
    expect(problems).toEqual([]);
  });

  it('feature-off: the page answers not found while the feature is off, the feature is off, and the address is closed', () => {
    const entries = PAGES.filter((e) => e.index === 'no' && e.by === 'feature-off');
    expect(entries.map(name)).toEqual(['anime sites/[site]/(anime)/blindtest/page.tsx']);
    for (const e of entries) {
      const steps = src.exits(full(e)).steps;
      const firstReturn = steps.findIndex((s) => s.kind === 'returns');
      const gate = steps.findIndex((s) => s.kind === 'if' && !s.hasElse && s.cond === '!SITE.features.blindTest' && s.then.length === 1 && s.then[0]?.kind === 'exit' && s.then[0].call === 'notFound');
      expect(gate, `${name(e)}: no "if (!SITE.features.blindTest) notFound()" in the default export`).toBeGreaterThanOrEqual(0);
      expect(gate, `${name(e)}: the page can render before the gate`).toBeLessThan(firstReturn === -1 ? steps.length : firstReturn);
      expect(REGISTRY[e.site].features.blindTest, `${name(e)}: the feature is on`).toBe(false);
      expect(resolve(e.site, '/blindtest'), `${name(e)}: /blindtest is not sent to the 404 of the site`).toBe(`/sites/${e.site}/gone`);
    }
  });

  it('unreachable-mode: the only rule that reaches the file gives an id the page answers not found for', () => {
    const entries = PAGES.filter((e) => e.index === 'no' && e.by === 'unreachable-mode');
    expect(entries.map(name)).toEqual(['anime sites/[site]/(anime)/blindtest/[mode]/page.tsx']);
    for (const e of entries) {
      const file = full(e);
      const base = `/sites/${e.site}`;
      // Executed: the public addresses of the folder go to the 404, and one rule only writes into it, with a series- id.
      expect([resolve(e.site, '/blindtest/sample'), resolve(e.site, '/blindtest/group-sample')], name(e)).toEqual([`${base}/gone`, `${base}/gone`]);
      expect(rewritesFor(e.site).map((r) => r.destination).filter((d) => d.startsWith(`${base}/blindtest/`)), name(e)).toEqual([`${base}/blindtest/series-:series`]);
      expect(resolve(e.site, '/sample-openings-quiz'), name(e)).toBe(`${base}/blindtest/series-sample`);
      expect(isGroupModeId('series-sample'), name(e)).toBe(false);
      // Read: an id that is not a group id goes to modeOf, which answers undefined outside kpop, and the page then answers not found.
      expect(src.initializerText(file, 'modeOf'), name(e)).toBe("(id: string): BlindTestMode | undefined => (O1_SITE_ID === 'kpop' ? getModeById(id) : undefined)");
      const branch = src.ifStatements(file).filter((i) => i.cond === 'isGroupModeId(modeId)' && i.elseCalls.includes('modeOf'));
      expect(branch.length, `${name(e)}: no "if (isGroupModeId(modeId)) ... else modeOf(...)"`).toBeGreaterThan(0);
      const steps = src.exits(file).steps;
      const closed = steps.findIndex((s) => s.kind === 'if' && !s.hasElse && s.cond === '!mode' && s.then[0]?.kind === 'exit' && s.then[0].call === 'notFound');
      const firstReturn = steps.findIndex((s) => s.kind === 'returns');
      expect(closed, `${name(e)}: no "if (!mode) notFound()" in the default export`).toBeGreaterThanOrEqual(0);
      expect(closed, `${name(e)}: the page can render before "if (!mode) notFound()"`).toBeLessThan(firstReturn === -1 ? steps.length : firstReturn);
    }
  });

  it('no-pretty-rule: index only with ?via=pretty, and no rule of the site adds it', () => {
    const entries = PAGES.filter((e) => e.index === 'no' && e.by === 'no-pretty-rule');
    expect(entries.map(name)).toEqual(['anime sites/[site]/(anime)/name-all/[group]/page.tsx']);
    for (const e of entries) {
      // Read: the only thing that can open the page is the constant `pretty`, and `pretty` is the query of the address.
      expect(verdictOfEntry(e), name(e)).toMatchObject({ index: 'conditional', on: ['pretty'], problems: [] });
      expect(src.initializerText(full(e), 'pretty', 'generateMetadata'), name(e)).toBe("query.via === 'pretty'");
      // Executed: no rewrite of the site writes that query.
      const destinations = [...rewritesFor(e.site), ...afterFilesFor(e.site), ...fallbackFor(e.site)].map((r) => r.destination);
      expect(destinations.length, name(e)).toBeGreaterThan(0);
      expect(destinations.filter((d) => d.includes('via=')), name(e)).toEqual([]);
    }
  });
});

describe('page register: canonical and schema', () => {
  it('the canonical is written where the register says', () => {
    const problems: string[] = [];
    for (const e of PAGES) {
      if (e.index === 'no') continue;
      const found = verdictOfEntry(e).canonical.map((c) => (c === full(e) ? 'page' : c));
      if (JSON.stringify(found) !== JSON.stringify(e.canonical)) problems.push(`${name(e)}: the register says ${JSON.stringify(e.canonical)}, the code says ${JSON.stringify(found)}`);
    }
    expect(problems).toEqual([]);
  });

  it('the schema types written in the page file are the ones the register lists', () => {
    const problems: string[] = [];
    for (const e of PAGES) {
      if (e.index === 'no') continue;
      const found = src.jsonLdTypes(full(e));
      if (JSON.stringify(found) !== JSON.stringify(e.schema)) problems.push(`${name(e)}: the register says ${JSON.stringify(e.schema)}, the file says ${JSON.stringify(found)}`);
    }
    expect(problems).toEqual([]);
  });
});

describe('page register: sitemap producer and inbound link', () => {
  it('the producers are read: each one writes rows', () => {
    expect(producer('kpop').rows.size).toBeGreaterThan(30);
    expect(producer('hub').rows.has('/')).toBe(true);
    expect(producer('anime').rows.has('/')).toBe(true);
    // The lists are real and not empty.
    for (const site of SITES) for (const [key, list] of Object.entries(SITEMAP_LISTS[site])) expect(list.paths().length, `${site} ${key}`).toBeGreaterThan(0);
  });

  it('the sitemap of the site lists the page the way the register says', () => {
    const problems: string[] = [];
    for (const e of PAGES) {
      if (e.index === 'no') continue;
      const found = sitemapOf(e);
      if (found !== e.sitemap) problems.push(`${name(e)}: the register says ${e.sitemap}, the producer says ${found} for ${e.urls.join(', ')}`);
      if (listedAs(e) !== null && outOfSitemap(e) === 'canonical-elsewhere') problems.push(`${name(e)}: listed by the sitemap of ${e.site}, and its canonical is an address of another site`);
    }
    for (const d of SITEMAP_DECISIONS) {
      if (!PAGES.some((e) => e.file === d.file && e.site === d.site && e.index !== 'no' && e.sitemap === 'left-out')) problems.push(`SITEMAP_DECISIONS: ${d.site} ${d.file} is not an entry declared left-out`);
    }
    expect(problems).toEqual([]);
  });

  it('the inbound file writes a link to the page and a page of the same site can load it', () => {
    const problems: string[] = [];
    for (const e of PAGES) {
      if (e.index === 'no') continue;
      if (e.inbound === 'share-view') {
        // The links go to the address of the other entries: each of them has its own line here.
        if (!shareSources(e)) problems.push(`${name(e)}: not a share view: no rule of the site sends the address of another entry to this file`);
      } else if (e.inbound === 'unread-link') {
        problems.push(...unreadProblems(e));
      } else if (e.inbound === null) {
        const sources = linkSources(e);
        if (sources.length > 0) problems.push(`${name(e)}: the register says no link, ${sources[0]} writes one to ${e.urls.join(', ')}`);
      } else if (!reach(e.site).includes(e.inbound)) {
        problems.push(`${name(e)}: no page of ${e.site} loads ${e.inbound}`);
      } else if (!linksTo(e.inbound, e)) {
        problems.push(`${name(e)}: ${e.inbound} writes no link to ${e.urls.join(', ')}`);
      }
    }
    for (const u of UNREAD_LINKS) {
      if (!PAGES.some((e) => e.file === u.file && e.site === u.site && e.index !== 'no' && e.inbound === 'unread-link')) problems.push(`UNREAD_LINKS: ${u.site} ${u.file} is not an entry whose inbound is unread-link`);
    }
    expect(problems).toEqual([]);
  });

  it('the lists an unread link walks are real and not empty', () => {
    for (const [key, list] of Object.entries(LINK_LISTS)) expect(list.paths().length, key).toBeGreaterThan(0);
    expect(LINK_LISTS.themes.paths()).toContain(`/${GENERAL_THEMES[0]?.slug}`);
    expect(LINK_LISTS['dle-games'].paths()).toEqual(expect.arrayContaining(['/kpopdle', '/fr/kpopdle']));
  });
});

describe('page register: the known gaps, by name', () => {
  it('the gaps computed from the code are exactly the lines of KNOWN_GAPS', () => {
    const found = new Set<string>();
    for (const e of PAGES) {
      const v = verdictOfEntry(e);
      if (emptyGaps(e).length > 0) found.add(`empty-metadata ${name(e)}`);
      if (e.index === 'no') {
        if (renders(e) && listedAs(e) !== null) found.add(`listed-noindex ${name(e)}`);
        continue;
      }
      if (sitemapOf(e) === null) found.add(`sitemap ${name(e)}`);
      // No link the reader computes, no share view, and no line of UNREAD_LINKS (the inbound test holds each line).
      if (e.inbound !== 'share-view' && e.inbound !== 'unread-link' && linkSources(e).length === 0) found.add(`inbound ${name(e)}`);
      if (v.noCanonical.length > 0) found.add(`canonical ${name(e)}`);
    }
    const known = new Set(KNOWN_GAPS);
    expect({
      'closed: remove the line from KNOWN_GAPS': KNOWN_GAPS.filter((g) => !found.has(g)),
      'new: fix the page, do not add a line without the owner': [...found].filter((g) => !known.has(g)).sort(),
    }).toEqual({ 'closed: remove the line from KNOWN_GAPS': [], 'new: fix the page, do not add a line without the owner': [] });
    expect(KNOWN_GAPS, 'KNOWN_GAPS is sorted and has no double').toEqual([...known].sort());
  });

  it('an empty answer of gameMetadata cannot be reached: each page passes a game GAME_SEO knows (executed)', () => {
    const users = PAGES.filter((e) => verdictOfEntry(e).empties.some((x) => proofOf(x) !== undefined));
    expect(users.length, 'pages whose metadata goes through gameMetadata').toBeGreaterThan(0);
    const problems = users.flatMap((e) => verdictOfEntry(e).empties.flatMap((x) => (proofOf(x)?.(e) ?? []).map((p) => `${name(e)}: ${x.at} ${p}`)));
    expect(problems).toEqual([]);
  });
});

describe('page register: the admin tree', () => {
  const tree = PAGE_TREES.find((t) => t.proof === 'admin');
  const pages = tree ? treePages(tree) : [];

  it('next.config.ts sends X-Robots-Tag noindex on the address of every admin page (executed)', async () => {
    const { headers } = await kpopConfig();
    expect(pages.length).toBeGreaterThan(0);
    const problems: string[] = [];
    for (const file of pages) {
      const path = sample(routeOf(file));
      const sent = headers.filter((h) => through({ source: h.source, destination: '/' }, path) !== null).flatMap((h) => h.headers);
      if (!sent.some((h) => h.key.toLowerCase() === 'x-robots-tag' && h.value.includes('noindex'))) problems.push(`${file}: no X-Robots-Tag noindex header for ${path}`);
    }
    expect(problems).toEqual([]);
  });

  it('the admin layout says noindex and no admin page says otherwise (read)', () => {
    const problems = pages.filter((f) => verdictOf(f, 'kpop').index !== 'no').map((f) => `${f}: the reader does not call it "no" (${verdictOf(f, 'kpop').index})`);
    expect(problems).toEqual([]);
    expect(layoutRobots(src, ['app/(site)/admin/layout.tsx'], {})).toEqual({ state: 'N', layout: 'app/(site)/admin/layout.tsx' });
    expect(tree?.openIfPublic).toBe(0);
  });
});

describe('page register: the one admin panel of the hub (AD-1)', () => {
  const tree = PAGE_TREES.find((t) => t.proof === 'metadata' && t.site === 'hub');
  const pages = tree ? treePages(tree) : [];

  it('every page of the folder is noindex, from its metadata or its layout (read)', () => {
    expect(pages.length).toBeGreaterThan(0);
    expect(pages.filter((f) => verdictOf(f, 'hub').index !== 'no')).toEqual([]);
  });
});

describe('page register: the admin tree of the anime site', () => {
  const tree = PAGE_TREES.find((t) => t.proof === 'metadata');
  const pages = tree ? treePages(tree) : [];

  it('every page of the folder says noindex in its own metadata (read)', () => {
    expect(tree?.site).toBe('anime');
    expect(pages.length).toBeGreaterThan(0);
    const problems = pages.filter((f) => { const v = verdictOf(f, 'anime'); return v.index !== 'no' || v.by !== 'metadata'; }).map((f) => `${f}: not closed by its own metadata`);
    expect(problems).toEqual([]);
    expect(tree?.openIfPublic).toBe(0);
  });
});

describe('page register: the Verse tree', () => {
  const tree = PAGE_TREES.find((t) => t.proof === 'verse-gate');
  const pages = tree ? treePages(tree) : [];

  it('every page of the tree is behind the gate: isGatedVersePath on its route, verseHidden() in the default environment (executed)', () => {
    vi.stubEnv('VERSE_PUBLIC', '');
    expect(pages.length).toBeGreaterThan(0);
    const hidden = verseHidden();
    const problems = pages.filter((f) => !(hidden && isGatedVersePath(sample(routeOf(f))))).map((f) => `${f}: ${sample(routeOf(f))} is not gated (hidden: ${hidden}); a page the gate lets through needs an entry of its own`);
    expect(problems).toEqual([]);
  });

  it('the exceptions are the addresses the gate lets through, and each has an entry', () => {
    for (const x of tree?.except ?? []) {
      expect(isGatedVersePath(routeOf(`app/${x}`)), x).toBe(false);
      expect(entryOf(`app/${x}`, 'kpop'), x).toBeDefined();
    }
  });

  it('the middleware redirects a visitor without a session on a gated address (read)', () => {
    const gates = src.ifStatements('middleware.ts').filter((i) => i.condCalls.includes('verseHidden') && i.condCalls.includes('isGatedVersePath') && i.condCalls.includes('hasAuthCookie'));
    const problem = gates.length === 1 && gates[0]?.thenReturns && gates[0].thenCalls.includes('NextResponse.redirect')
      ? []
      : [`middleware.ts has no "if (verseHidden() && isGatedVersePath(...) && !hasAuthCookie(...)) return NextResponse.redirect(...)": the ${pages.length} pages under app/(site)/verse are open, first ${pages[0]}`];
    expect(problem).toEqual([]);
  });

  it('the switch: VERSE_PUBLIC=true opens the gate, and the register says how many pages would then be indexable', () => {
    vi.stubEnv('VERSE_PUBLIC', 'true');
    expect(verseHidden()).toBe(false);
    vi.stubEnv('VERSE_PUBLIC', '');
    expect(verseHidden()).toBe(true);
    const open = pages.filter((f) => verdictOf(f, 'kpop').index !== 'no');
    expect(open.length, `pages of the tree with no noindex of their own: ${open.join(', ')}`).toBe(tree?.openIfPublic);
  });
});

describe('page register: the network switch', () => {
  it('robotsFor(false) is noindex, robotsFor(true) follows NET_INDEXING, and the sites/[site] layout asks for robotsFor(true)', () => {
    expect(robotsFor(false)).toMatchObject({ index: false });
    expect(robotsFor(true)).toMatchObject({ index: INDEXING_OPEN });
    expect([indexingOpenFor('kpop', undefined), indexingOpenFor('hub', undefined), indexingOpenFor('anime', undefined)]).toEqual([true, false, false]);
    expect([indexingOpenFor('hub', '1'), indexingOpenFor('anime', '1')]).toEqual([true, true]);
    const robots = src.metadataOutcomes('app/sites/[site]/layout.tsx', new Set(['robotsFor'])).map((o) => (o.robots.is === 'call' ? `${o.robots.fn}(${o.robots.args.join(', ')})` : o.robots.is));
    expect(robots).toEqual(['robotsFor(true)']);
  });
});

describe('page register: the community trees', () => {
  const trees = PAGE_TREES.filter((t) => t.proof === 'community-gate');
  const pairs = trees.flatMap((t) => treePages(t).flatMap((f) => sitesOf(f).map((site) => ({ tree: t, file: f, site }))));
  /** The internal path of a community page on its site: the folder no public URL names. */
  const internal = (file: string, site: Site): string => (site === 'kpop' ? sample(routeOf(file)) : `/sites/${site}${sample(routeOf(file))}`);
  /** Every rewrite of next.config.ts for one site build, with NET_COMMUNITY set to `community` (executed). */
  async function rewritesOf(site: Site, community: string): Promise<Rule[]> {
    vi.resetModules();
    for (const [k, v] of [['NEXT_PUBLIC_SITE_ID', site], ['SITE_ID', site], ['NEXT_PUBLIC_UX_V1', '1'], ['NEXT_PUBLIC_UX_V12', '1'], ['PRIVATE_LAUNCH', ''], ['PRIVATE_LAUNCH_ALLOW', ''], ['PRIVATE_LAUNCH_KEY', ''], ['NET_COMMUNITY', community]] as const) vi.stubEnv(k, v);
    const config = (await import('../../../next.config')).default as NextConfigLike;
    const r = (await config.rewrites?.()) ?? [];
    vi.unstubAllEnvs();
    vi.resetModules();
    return Array.isArray(r) ? r : [...(r.beforeFiles ?? []), ...(r.afterFiles ?? []), ...(r.fallback ?? [])];
  }
  /** The public address of the page: /community/** (on hub and anime as the catch-all of rewritesFor leaves it). */
  const publicOf = (file: string, site: Site): string => internal(file, site).replace(site === 'kpop' ? '/cm-k/community' : `/sites/${site}/cm/community`, site === 'kpop' ? '/community' : `/sites/${site}/community`);
  /** The rule that sends the public address to the page, if one does; with `anyFolder`, also any rule whose destination names a community folder. */
  const reaching = (rules: readonly Rule[], file: string, site: Site, anyFolder = false): Rule | undefined =>
    rules.find((r) => (anyFolder && /\/cm-k\/|\/cm\/community/.test(r.destination)) || through(r, publicOf(file, site))?.pathname === internal(file, site));

  it('the two folders hold the community pages of the three sites', () => {
    expect(trees.map((t) => t.dir)).toEqual(['cm-k', 'sites/[site]/cm']);
    expect(new Set(pairs.map((p) => p.site))).toEqual(new Set(['kpop', 'hub', 'anime']));
    expect(pairs.every((p) => routeOf(p.file).startsWith(p.site === 'kpop' ? '/cm-k/community' : '/cm/community'))).toBe(true);
  });

  it('NET_COMMUNITY off: no rewrite of any site build reaches a community page (executed); on: one rule reaches each, so the check sees the real rule', async () => {
    const problems: string[] = [];
    for (const site of ['kpop', 'hub', 'anime'] as const) {
      const off = await rewritesOf(site, '');
      const on = await rewritesOf(site, '1');
      for (const p of pairs.filter((x) => x.site === site)) {
        const open = reaching(off, p.file, site, true);
        if (open) problems.push(`${site} ${p.file}: with NET_COMMUNITY off, ${open.source} is rewritten to ${open.destination}`);
        if (!reaching(on, p.file, site)) problems.push(`${site} ${p.file}: with NET_COMMUNITY on, no rule reaches ${internal(p.file, site)} (the check does not see the community rule)`);
      }
    }
    expect(problems).toEqual([]);
  });

  it('the middleware runs on the internal paths and sends a direct request to them to the 404 (read)', () => {
    const mw = readFileSync(join(SRC, 'middleware.ts'), 'utf8');
    const literal = /matcher:\s*\[\s*'((?:[^'\\]|\\.)*)'/.exec(mw)?.[1];
    expect(literal).toBeDefined();
    const runs = new RegExp(`^${(literal ?? '').replace(/\\\\/g, '\\')}$`);
    expect(pairs.filter((p) => !runs.test(internal(p.file, p.site).replace(/^\/sites\/[a-z]+/, ''))).map((p) => p.file)).toEqual([]);
    const gate = src.ifStatements('middleware.ts').filter((i) => i.cond.includes("pathname.startsWith('/cm-k/')") && i.cond.includes("pathname.startsWith('/cm/')"));
    expect(gate.length).toBe(1);
    expect(gate[0]?.thenReturns && gate[0].thenCalls.includes('NextResponse.rewrite')).toBe(true);
    expect(src.ifStatements('middleware.ts').indexOf(gate[0]!)).toBeLessThan(src.ifStatements('middleware.ts').findIndex((i) => i.cond.includes("step === 'not-found'")));
  });

  it('the switch: openIfPublic is the number of (page, site) pairs the reader does not call "no" from their own metadata', () => {
    for (const t of trees) {
      const open = pairs.filter((p) => p.tree === t && verdictOf(p.file, p.site).index !== 'no');
      expect(open.length, `${t.dir}: pairs not closed by their own metadata: ${open.map((p) => `${p.site} ${p.file}`).join(', ')}`).toBe(t.openIfPublic);
    }
  });
});
