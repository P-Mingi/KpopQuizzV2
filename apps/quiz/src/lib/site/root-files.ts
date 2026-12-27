// Run O1, lane O1: /robots.txt and /sitemap.xml of anime and hub (routes.md, "Per-site root files"). Both are served by the
// route handlers of app/sites/[site]/ through the rewrite of rule 3, so app/robots.ts and app/sitemap.ts stay the kpop files.
// The pure parts (text of a robots file, XML of a sitemap) and the list of a site's URLs live here so they can be tested
// without a server. Every URL is on the registry origin of the site (never another site's, never a hardcoded host).

import { communitySitemapEntries } from '@/lib/community/seo/sitemap';
import { builtGames, DAILY_PATH } from '@/lib/dle/games';
import { readDay, readPool, settleDleRead } from '@/lib/dle/read';
import { dleGameAnswers, dleSitemapRows } from '@/lib/dle/seo';
import { cardsSitemapRows } from '@/lib/kpopcards/seo';
import { hubBurrowOpen, hubGameOpen } from '@/lib/passerelles/open';
import { HUB_ABOUT_PATH, HUB_ABOUT_UPDATED } from '@/lib/site/hub/about';
import { fetchAllRows } from '@/lib/db/fetch-all';
import { createPublicReadClient } from '@/lib/supabase/server';
import { belowQuizFloor, floorQuestionCount, QUIZ_MIN_QUESTIONS } from '@/lib/seo/quiz-floor';
import { CUT_SERIES_HUBS, keptHub, keptTrivia } from '@/lib/anime/release/pages';
import { getPendingQuizzes, releasedOnly } from '@/lib/anime/release/state';
import { loadSeriesDirectory } from '@/lib/anime/directory';
import { guideFor } from '@/lib/anime/guides';
import { GUIDES_PUBLISHED_DATE } from '@/lib/anime/guides/published';
import { SERIES_TRIVIA_MIN, uniqueFacts } from '@/lib/anime/series-model';
import { whichCharacterPath } from '@/lib/personality/series';
import { listSeriesSets } from '@/lib/personality/sets';

import { cardsOn } from '@/lib/cards/ui-flag';
import { FOUNDER } from '@/lib/seo/org';

import { basePathOf, joinSiteUrl, zoneChildrenOf } from './base-path';
import { indexingOpenFor, parseLaunchDate } from './indexing';
import { REGISTRY } from './registry';
import { forSite } from './scope';

import type { MetadataRoute } from 'next';

import type { SeriesDb } from '@/lib/anime/series';
import type { DleGameId } from '@/lib/dle/games';
import type { SiteConfig } from './types';

/** One URL of a sitemap: a site-relative path and, when known, the date its content was created. */
export interface SitemapEntry {
  readonly path: string;
  readonly lastModified?: Date | undefined;
  readonly changeFrequency?: 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly' | undefined;
  readonly priority?: number | undefined;
}

const QUIZZES_LIMIT = 10000;

function lines(label: string, value: string | readonly string[] | undefined): string[] {
  if (value === undefined) return [];
  return (typeof value === 'string' ? [value] : value).map((v) => `${label}: ${v}`);
}

/** A robots file as text, in the order and spelling Next writes app/robots.ts: one block per rule, then the sitemap lines. */
export function robotsText(robots: MetadataRoute.Robots): string {
  const rules = Array.isArray(robots.rules) ? robots.rules : [robots.rules];
  const blocks = rules.map((r) => [
    ...lines('User-Agent', r.userAgent ?? '*'),
    ...lines('Allow', r.allow),
    ...lines('Disallow', r.disallow),
    ...(r.crawlDelay !== undefined ? [`Crawl-delay: ${r.crawlDelay}`] : []),
  ].join('\n'));
  const tail = lines('Sitemap', robots.sitemap);
  return `${[...blocks, ...(tail.length ? [tail.join('\n')] : [])].join('\n\n')}\n`;
}

function xmlEscape(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

/**
 * A sitemap as XML: every `<loc>` is `origin` + the entry's path. `origin` is the site url: for a site in a sub-folder
 * (https://bunnyverse.org/anime) its home is the url itself, with no trailing slash (lib/site/base-path.ts joinSiteUrl).
 */
export function sitemapXml(origin: string, entries: readonly SitemapEntry[]): string {
  const urls = entries.map((e) => [
    '<url>',
    `<loc>${xmlEscape(joinSiteUrl(origin, e.path))}</loc>`,
    ...(e.lastModified ? [`<lastmod>${e.lastModified.toISOString()}</lastmod>`] : []),
    ...(e.changeFrequency ? [`<changefreq>${e.changeFrequency}</changefreq>`] : []),
    ...(e.priority !== undefined ? [`<priority>${e.priority}</priority>`] : []),
    '</url>',
  ].join(''));
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

// ---------------------------------------------------------------------------------------------------------------------------
// Bunnyverse (owner, 2026-10-28; docs/launch/o1/ARCHITECTURE-BUNNYVERSE.md): one domain, sub-folders. The site at the root of the
// domain (the hub) answers the one robots.txt and the one sitemap index of the domain for the sites in its sub-folders; a site in a
// sub-folder answers neither robots.txt (404) nor anything at the root, and keeps its own sitemap at <base>/sitemap.xml.

/** The urlset of the hub's own pages once /sitemap.xml is the index of the domain. */
export const HUB_PAGES_SITEMAP = '/sitemap-hub.xml';

function list(value: string | string[] | undefined): string[] {
  return value === undefined ? [] : typeof value === 'string' ? [value] : value;
}

/**
 * The robots of the domain: the root site's rules, each followed by the same rules of every site in a sub-folder with its base
 * path in front (`Disallow: /anime/api/`, `Allow: /anime/api/og/`), so one file speaks for the whole domain. '/' is not repeated
 * (it already allows the whole domain). The sub-folder sites build their rules with the same app/robots.ts, so the rule of a user
 * agent is the same list there.
 */
export function zoneRobots(robots: MetadataRoute.Robots, children: readonly SiteConfig[]): MetadataRoute.Robots {
  if (children.length === 0) return robots;
  const under = (value: string | string[] | undefined): string[] =>
    children.flatMap((c) => list(value).filter((p) => p !== '/').map((p) => `${basePathOf(c.url)}${p}`));
  const rules = Array.isArray(robots.rules) ? robots.rules : [robots.rules];
  return {
    ...robots,
    rules: rules.map((r) => {
      const allow = [...list(r.allow), ...under(r.allow)];
      const disallow = [...list(r.disallow), ...under(r.disallow)];
      return {
        ...r,
        userAgent: r.userAgent ?? '*',
        ...(allow.length ? { allow } : {}),
        ...(disallow.length ? { disallow } : {}),
      };
    }),
  };
}

/** One child of a sitemap index: its absolute URL and, when known, the newest date of a page inside it (A3-07). */
export interface SitemapIndexRow {
  readonly loc: string;
  readonly lastmod?: Date | undefined;
}

/** A sitemap index as XML: one `<sitemap><loc>` per absolute URL (a string, or a row with its `lastmod`), in the order given. */
export function sitemapIndexXml(locs: readonly (string | SitemapIndexRow)[]): string {
  const items = locs.map((l) => {
    const row: SitemapIndexRow = typeof l === 'string' ? { loc: l } : l;
    return `<sitemap><loc>${xmlEscape(row.loc)}</loc>${row.lastmod ? `<lastmod>${row.lastmod.toISOString()}</lastmod>` : ''}</sitemap>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${items.join('\n')}\n</sitemapindex>\n`;
}

/** The newest `lastModified` of a list of entries, or undefined when none carries one (A3-07: the lastmod of an index child is the newest date inside it). */
export function newestLastModified(entries: readonly SitemapEntry[]): Date | undefined {
  let newest: Date | undefined;
  for (const e of entries) if (e.lastModified && (!newest || e.lastModified > newest)) newest = e.lastModified;
  return newest;
}

/**
 * The sites in the sub-folders of a domain that its sitemap index and its llms.txt list: only those open to search engines. A build
 * cannot read the NET_INDEXING of another Vercel project, so the hub decides with its own flag (`raw`, the NET_INDEXING of the hub
 * build): the hub and /anime open together at launch (K10). While it is off, the index lists the hub's own pages only and llms.txt
 * names no site in a sub-folder.
 */
export function openZoneChildren(children: readonly SiteConfig[], raw: string | undefined = process.env.NET_INDEXING): SiteConfig[] {
  return children.filter((c) => indexingOpenFor(c.id, raw));
}

/** The sitemaps the index of `site`'s domain lists: its own pages, then the sitemap of each open site in a sub-folder. */
export function zoneSitemaps(site: SiteConfig, children: readonly SiteConfig[], raw: string | undefined = process.env.NET_INDEXING): string[] {
  return [joinSiteUrl(site.url, HUB_PAGES_SITEMAP), ...openZoneChildren(children, raw).map((c) => `${c.url}/sitemap.xml`)];
}

/**
 * A3-07: the same children as zoneSitemaps, each with the newest lastmod of the pages inside it (what a crawler needs to skip an unchanged child). The date is read from
 * the child's own entries, so it is the date of a real page; a child whose read fails (or has no dated page) is listed without a lastmod, never dropped: the index stays up.
 */
export async function zoneSitemapRows(
  site: SiteConfig, children: readonly SiteConfig[], raw: string | undefined = process.env.NET_INDEXING, db: SeriesDb = createPublicReadClient(),
): Promise<SitemapIndexRow[]> {
  const owners: SiteConfig[] = [site, ...openZoneChildren(children, raw)];
  const locs = zoneSitemaps(site, children, raw);
  return Promise.all(locs.map(async (loc, i) => {
    const owner = owners[i];
    try {
      const lastmod = owner ? newestLastModified(await sitemapEntriesFor(owner, db)) : undefined;
      return lastmod ? { loc, lastmod } : { loc };
    } catch (err) {
      console.error('[sitemap] index lastmod read failed:', (err as Error)?.message ?? err);
      return { loc };
    }
  }));
}

/**
 * Daily games step 4 (rule 9.6, the sitemap lists only indexable URLs): the built games whose page says index today, i.e. the ones that answer dle_day, and the date of the day. A game that is off
 * (dle_unavailable), under its minimum pool, is left out, like its page says noindex (lib/dle/page-meta.ts). A read that FAILS is not a game that is off: the error reaches the caller (a 500 the crawler retries), so one failed read never drops a game from the sitemap.
 */
async function liveDleGames(db: SeriesDb): Promise<{ readonly ids: readonly DleGameId[]; readonly date: string | null }> {
  const days = await Promise.all(builtGames().map(async (g) => {
    const [day, pool] = await Promise.all([readDay(db, g.id).catch(settleDleRead), readPool(db, g.id).catch(settleDleRead)]);
    return { id: g.id, day, pool };
  }));
  const answering = days.filter((d) => dleGameAnswers(d.day, d.pool));
  return { ids: answering.map((d) => d.id), date: answering[0]?.day?.date ?? null };
}

/**
 * The URLs a non-kpop site lists, in the order a crawler should meet them.
 *   hub:   its home, and its /privacy, /legal, /terms, /contact, /dmca and /about once the network is open (NET_INDEXING); while it is closed /privacy is a noindex draft and stays out.
 *          (/legal is indexable only once its [BRACKETED] facts are filled: lib/site/hub/legal.ts fails an open build that still prints one.)
 *   anime: its home, /series, every series hub that has at least `seo.minPublishedForIndexableHub` published quizzes
 *          (below it the hub page is noindex, so it stays out), the Which character are you page of every series that has a quiz
 *          (six active profiles, lane PERS), then every published quiz of the site, newest first.
 * A read that fails is not swallowed into a half list: the error reaches the caller, which answers 500 and lets the
 * crawler retry (a sitemap without its quizzes would read as "the site lost them").
 */
export async function sitemapEntriesFor(site: SiteConfig, db: SeriesDb = createPublicReadClient()): Promise<SitemapEntry[]> {
  if (site.id === 'hub') {
    // /privacy is the network policy. While the network is closed it is a noindex draft (app/sites/[site]/privacy/page.tsx), and a
    // noindex URL stays out of the sitemap; once NET_INDEXING opens the site it is indexable, dated NET_LAUNCH_DATE, and listed.
    const homeRow: SitemapEntry = { path: '/', changeFrequency: 'weekly', priority: 1 };
    if (!indexingOpenFor(site.id)) return [homeRow];
    const launch = parseLaunchDate(process.env.NET_LAUNCH_DATE);
    // Daily games step 4: the pages of the Terrier, only with the flag on (lib/dle/seo.ts): the read of the day is not even made with it off.
    const live = site.features.dailyGuess ? await liveDleGames(db) : null;
    // SEO-2 A3-07: the home shows the daily games of the day, so it changes with them: its lastmod is the date of the games (the same date as their own rows), none when no game answers.
    const home: SitemapEntry = live?.date ? { ...homeRow, lastModified: new Date(`${live.date}T00:05:00Z`) } : homeRow;
    const dle = live ? dleSitemapRows(true, live.date, undefined, undefined, live.ids) : [];
    // COMMUNITY-1: /community/rules (hub copy) and the featured posts (nothing unless NET_COMMUNITY_INDEXING is on; CM-1b REG2).
    const community = await communitySitemapEntries('hub');
    return [
      home,
      ...dle,
      ...cardsSitemapRows(),
      ...community,
      { path: '/privacy', ...(launch ? { lastModified: new Date(`${launch}T00:00:00Z`) } : {}), changeFrequency: 'yearly', priority: 0.3 },
      { path: '/legal', ...(launch ? { lastModified: new Date(`${launch}T00:00:00Z`) } : {}), changeFrequency: 'yearly', priority: 0.3 },
      // Launch polish (owner, 2026-11-20): the terms, the contact page and the DMCA page, indexable like /legal (components/hub/legal).
      { path: '/terms', ...(launch ? { lastModified: new Date(`${launch}T00:00:00Z`) } : {}), changeFrequency: 'yearly', priority: 0.3 },
      { path: '/contact', ...(launch ? { lastModified: new Date(`${launch}T00:00:00Z`) } : {}), changeFrequency: 'yearly', priority: 0.3 },
      { path: '/dmca', ...(launch ? { lastModified: new Date(`${launch}T00:00:00Z`) } : {}), changeFrequency: 'yearly', priority: 0.3 },
      { path: HUB_ABOUT_PATH, lastModified: new Date(`${HUB_ABOUT_UPDATED}T00:00:00Z`), changeFrequency: 'yearly', priority: 0.5 },
    ];
  }
  if (site.id !== 'anime') throw new Error('sitemapEntriesFor: kpop has app/sitemap.ts');
  const [series, sets, facts, quizzes] = await Promise.all([
    loadSeriesDirectory(db),
    listSeriesSets(db),
    // SEO-2 A7-13: the stored, sourced facts of every series (what /{series}-trivia is built from, lib/anime/series.ts), with their real edit date.
    fetchAllRows<{ group_id: number | null; fact: string; updated_at: string | null }>(
      () => forSite(db.from('trivia').select('group_id, fact, updated_at'), site.id)
        .eq('entity_kind', 'series').eq('status', 'published')
        .order('id', { ascending: true }),
    ),
    // SEO-2 R1-G7: the questions too, so the floor below reads the count the page reads (the length of the questions), not the question_count column.
    fetchAllRows<{ slug: string; created_at: string; questions?: unknown; question_count: number | null; group_id?: number | null }>(
      () => forSite(db.from('quizzes').select('slug, created_at, questions, question_count, group_id'), site.id)
        .eq('status', 'published')
        .order('created_at', { ascending: false })
        .order('slug', { ascending: true }),
    ),
  ]);
  // SEO-2 A3-06: a series hub changes when one of its quizzes is added, so its lastmod is the newest created_at of its published quizzes (created_at, never updated_at:
  // record_play bumps that on every play, owner decision of 2026-10-13); the home and /series list every series, so theirs is the newest created_at of all of them.
  // The Which character pages have no true date and stay without one.
  // ADSENSE-2: pending Team quizzes are noindex, so none is listed or dates a page (lib/anime/release/state.ts).
  const pending = await getPendingQuizzes(site.id);
  const newestOf = new Map<number, Date>();
  let newestAll: Date | undefined;
  const released = releasedOnly(pending, quizzes);
  for (const q of released) {
    const at = new Date(q.created_at);
    if (Number.isNaN(at.getTime())) continue;
    if (!newestAll || at > newestAll) newestAll = at;
    if (q.group_id != null && (!newestOf.get(q.group_id) || at > newestOf.get(q.group_id)!)) newestOf.set(q.group_id, at);
  }
  const hubs = series
    .filter((row) => (CUT_SERIES_HUBS && pending.ids.size > 0 ? keptHub(row.group.slug, row.quizzes) : row.published >= site.seo.minPublishedForIndexableHub))
    .map((row): SitemapEntry => {
      // Lot C: a hub with a written guide also changed the day its guide went live.
      const guided = guideFor(row.group.slug) ? GUIDES_PUBLISHED_DATE : undefined;
      const at = [newestOf.get(row.group.id), guided ? new Date(`${guided}T00:00:00Z`) : undefined]
        .reduce<Date | undefined>((a, b) => (b && (!a || b > a) ? b : a), undefined);
      return { path: `/${row.group.slug}-quiz`, ...(at ? { lastModified: at } : {}), changeFrequency: 'weekly', priority: 0.8 };
    });
  const characterQuizzes = sets.map((slug): SitemapEntry => ({ path: whichCharacterPath(slug), changeFrequency: 'monthly', priority: 0.6 }));
  // SEO-2 R1-G7: the same count as the page's noindex (the length of its questions; the column only without them): a quiz edited past the floor is listed, one
  // edited under it leaves, with its page. An unknown count is not thin.
  const plays = released.filter((q) => !belowQuizFloor(floorQuestionCount(q.questions, q.question_count) ?? QUIZ_MIN_QUESTIONS))
    .slice(0, QUIZZES_LIMIT).map((q): SitemapEntry => ({
    path: `/q/${q.slug}`, lastModified: new Date(q.created_at), changeFrequency: 'monthly', priority: 0.6,
  }));
  // SEO-2 A7-13 (rule 9.6, the sitemap lists what is indexable): the /{series}-trivia pages that clear the floor of the page itself (SERIES_TRIVIA_MIN unique facts: below it
  // the page is a 404), dated by their newest fact; /trivia, the list of those pages, only when there is one; /about, /faq and /editorial-policy, indexable with a self canonical, no date of their own.
  // OtakuQuiz has no blind test (owner, 2026-10-26): none is listed.
  const factsOf = new Map<number, { fact: string; updated_at: string | null }[]>();
  for (const f of facts) if (f.group_id !== null) factsOf.set(f.group_id, [...(factsOf.get(f.group_id) ?? []), { fact: f.fact, updated_at: f.updated_at }]);
  const trivia = series.flatMap((row): SitemapEntry[] => {
    const rows = factsOf.get(row.group.id) ?? [];
    const unique = uniqueFacts(rows.map((r) => ({ fact: r.fact, category: 'fun' as const, source: '', source_url: null })));
    if (unique.length < SERIES_TRIVIA_MIN || !keptTrivia(row.group.slug)) return [];
    const dates = rows.flatMap((r) => (r.updated_at ? [r.updated_at] : [])).sort();
    const newest = dates[dates.length - 1];
    return [{ path: `/${row.group.slug}-trivia`, ...(newest ? { lastModified: new Date(newest) } : {}), changeFrequency: 'monthly', priority: 0.6 }];
  });
  const statics: SitemapEntry[] = [
    ...(trivia.length > 0 ? [{ path: '/trivia', changeFrequency: 'weekly', priority: 0.6 } satisfies SitemapEntry] : []),
    { path: '/about', changeFrequency: 'yearly', priority: 0.4 },
    { path: '/faq', changeFrequency: 'monthly', priority: 0.4 },
    { path: '/editorial-policy', changeFrequency: 'monthly', priority: 0.4 },
  ];
  const home: SitemapEntry[] = [
    { path: '/', ...(newestAll ? { lastModified: newestAll } : {}), changeFrequency: 'daily', priority: 1 },
    { path: '/series', ...(newestAll ? { lastModified: newestAll } : {}), changeFrequency: 'weekly', priority: 0.8 },
  ];
  // COMMUNITY-1: featured, eligible community posts of this site (nothing unless NET_COMMUNITY_INDEXING is on).
  const community = await communitySitemapEntries(site.id);
  return [...home, ...hubs, ...trivia, ...characterQuizzes, ...statics, ...plays, ...community];
}

/**
 * /llms.txt of anime and hub (routes.md, "Per-site root files"): fixed facts and real routes only, no count (a hardcoded one
 * would rot, a live one is not worth a read for a file nothing is proven to consume), the site's own name and host (the anime file never
 * names kpopquiz.org; the hub file names it once as the sister site). kpop keeps app/llms.txt/route.ts.
 */
export function llmsText(
  site: SiteConfig,
  children: readonly SiteConfig[] = zoneChildrenOf(site),
  raw: string | undefined = process.env.NET_INDEXING,
  cards: boolean = cardsOn(),
  credits: boolean = false,
): string {
  const { name } = site.brand;
  const title = site.seo.llmsTxt.title;
  // Bunnyverse (lane 1): a site in a sub-folder is named by its full address (bunnyverse.org/anime, the url without its scheme: the
  // idea of siteAddress in lib/site/brand.ts) and its paths carry the sub-folder, since the file is read at <base>/llms.txt.
  const address = site.url.replace(/^https?:\/\//, '');
  const b = basePathOf(site.url);
  if (site.id === 'hub') {
    // SEO-LAUNCH-1 lane A: fixed facts and real routes, no typed number. The games come from the code (builtGames), the sites in its
    // sub-folders (/anime) once open (openZoneChildren), KpopCards only with NET_CARDS (its pages are a 404 without it).
    // Review fix 19: a sentence about a game, KpopCards or /credits is written only when that page answers (the hub's dailyGuess switch and route map, NET_CARDS, a credits page that lists something).
    const built = builtGames().filter((g) => hubGameOpen(g.id, site.features));
    const burrow = built.length > 0 && hubBurrowOpen(site.features);
    const kpopdle = built.find((g) => g.brand === 'Kpopdle');
    const otakudle = built.find((g) => g.brand === 'Otakudle' && !g.series);
    const seriesGames = built.filter((g) => g.series !== undefined);
    const kpopquiz = REGISTRY.kpop.url;
    // SEO-2 G2 (A5 section 7.2): absolute markdown links (an assistant that reads the file alone can follow them), the names written the way the owner writes them, the founder named as /about names him
    // (FOUNDER, never typed). Every line keeps its own condition: a sentence about a game, KpopCards, a credits page or a site in a sub-folder is written only when that page answers.
    const at = (path: string): string => `${site.url}${path}`;
    const link = (label: string, path: string): string => `[${label}](${at(path)})`;
    const daily = burrow ? `- ${link('Daily games', DAILY_PATH)}: the daily games of the day, in one place\n` : '';
    const games = [
      kpopdle ? `- ${link(`Kpopdle by ${name}`, kpopdle.path)}: the daily K-pop idol game. Guess the idol of the day from clues that compare each guess with the idol. Unlimited guesses, a new idol at midnight UTC, the same for everyone\n` : '',
      otakudle ? `- ${link(`Otakudle by ${name}`, otakudle.path)}: the daily anime character game, in two steps (the anime, then the character), spoiler-free\n` : '',
      ...seriesGames.map((g) => `- ${link(`Otakudle ${g.series?.name ?? ''}`, g.path)}: Otakudle by ${name} for ${g.series?.name ?? ''} only, one character of the series a day\n`),
    ].join('');
    const cardsLines = cards
      ? `- ${link('KpopCards', '/kpopcards')}: a free K-pop photocard game with free packs on a timer, no money and no market
- ${link('KpopCards drop rates', '/kpopcards/odds')}: the published drop rates of every pack
- ${link('KpopCards help', '/kpopcards/help')}: how packs, shards and crafting work
`
      : '';
    const zones = openZoneChildren(children, raw).map((c) => `- ${link(c.brand.name, basePathOf(c.url))}: ${c.brand.name} at ${c.url.replace(/^https?:\/\//, '')}, the anime quiz site of the network (its own llms.txt: ${c.url}/llms.txt)\n`).join('');
    // The names: only the games that are on. Other games online use the name Kpopdle, so the file says which one is ours.
    const names = [
      kpopdle || otakudle
        ? `- Our games are written ${[kpopdle ? `"Kpopdle by ${name}"` : '', otakudle ? `"Otakudle by ${name}"` : ''].filter(Boolean).join(' and ')}.${kpopdle ? ` Other games online also use the name Kpopdle; this file covers only ours, at ${at(kpopdle.path)}.` : ''}\n`
        : '',
      // A5 7.2 second line: with its zone open, the anime site is named the way the zone bullet names it.
      ...openZoneChildren(children, raw).map((c) => `- The anime quiz site is ${c.brand.name}, at ${c.url}.\n`),
    ].join('');
    const offers = [burrow ? 'daily guessing games' : '', cards ? 'a free photocard game' : '', 'anime quizzes'].filter(Boolean);
    const here = [burrow ? 'The daily games' : '', cards ? 'KpopCards' : ''].filter(Boolean);
    const credit = credits ? `- ${link('Credits', '/credits')}: the licensed photos of the games, with their authors and licences\n` : '';
    return `# ${title}

> ${name} is a K-pop and anime fan site${offers.length ? `: ${offers.length > 1 ? `${offers.slice(0, -1).join(', ')} and ${offers[offers.length - 1]}` : offers[0]}` : ''}. It is run by ${FOUNDER.name}, the founder of kpopquiz.org, its sister site.

## What this site is
${name} is an independent fan project. It is not affiliated with the artists, their agencies or the studios of the series it features.
${here.length ? `${here.join(' and ')} ${here.length > 1 || here[0] === 'The daily games' ? 'live' : 'lives'} here. ` : ''}The K-pop quizzes live on the sister site ${kpopquiz.replace(/^https?:\/\//, '')}, run by the same founder.
One ${name} account is shared by these sites; each keeps its own scores and community.
${names ? `\n## Names\n${names}` : ''}
## Games and sites
${daily}${games}${cardsLines}${zones}- [kpopquiz.org](${kpopquiz}): the K-pop quiz site, sister site of ${name}

## About and policies
- ${link(`About ${name}`, HUB_ABOUT_PATH)}: who runs the site and how the games are made
${credit}- ${link('Privacy', '/privacy')}: what one account shares between the sites
- ${link('Terms', '/terms')}, ${link('Legal notice', '/legal')}, ${link('Contact', '/contact')}, ${link('DMCA', '/dmca')}: terms, legal notice, contact and takedown requests
${kpopdle ? '- Kpopdle clues come from Wikidata, MusicBrainz and official sites\n' : ''}
## What we do not publish
We do not publish simulated scores, invented play counts, or fabricated opponents.
`;
  }
  // SEO-2 G8 and A5 section 7.3: the summary names the site and its host; Otakudle by Bunnyverse, the daily anime game of the network, is a best entry point when its page answers on the hub; the
  // /community line is gone until the feed holds threads (live on 2026-11-27 it said "No posts yet": an assistant that followed it learned nothing).
  const otakudleHere = builtGames().find((g) => g.brand === 'Otakudle' && !g.series);
  const hubGame = otakudleHere && hubGameOpen(otakudleHere.id) ? `- ${REGISTRY.hub.url}${otakudleHere.path}: Otakudle by ${REGISTRY.hub.brand.name}, the daily anime character game of the network\n` : '';
  return `# ${title}

> ${name} is a free anime quiz site on ${new URL(site.url).host}, with quizzes written by the OtakuQuiz Team and players, and a spoiler shield. Every statistic on the site comes from database queries on real plays, never simulated.

## What this site is
${address} is an independent anime quiz site. Visitors play quizzes about anime series, with a spoiler shield that keeps
questions beyond the episode or chapter a visitor has reached out of sight. The OtakuQuiz Team and players write the quizzes, and each
one shows its author. Team accounts are labelled OtakuQuiz Team. Reported quizzes are reviewed by the team.

## Best entry points
- ${b}/quizzes: every published quiz, filterable by series and type
- ${b}/series: every series with quizzes, A to Z
- ${b}/{series}-quiz: a series hub with its quizzes, e.g. ${b}/attack-on-titan-quiz
- ${b}/trivia: sourced trivia and fun facts by series
${hubGame}
## What we do not publish
We do not publish simulated scores, invented play counts, or fabricated opponents. Numbers on this site come from database queries.
`;
}
