// CHANTIER-1 lot T4: the rules of the nightly gate of bunnyverse.org and bunnyverse.org/anime (net-gates.ts), and its wiring.
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { REGISTRY } from '../site/registry';

import { baselineErrors, canonicalsOf, duplicateFindings, FINDING_KINDS, floorFindings, gradePage, NEVER_BASELINED, normalize, orphansOf, retryWaitMs, shouldRetry, SITEMAP_FLOORS, verdictOf, WHOLE_SET_KINDS } from './net-gates';
import { robotsDisallows } from './prod-crawl';
import { CHECK_SITES } from './sitemap-paths';

import type { FetchedPage } from './net-gates';

const O = 'https://bunnyverse.org';
const page = (pathname: string, o: { title?: string; description?: string; canonical?: string | null; robots?: string; links?: string[]; body?: string } = {}): string => `<!DOCTYPE html><html><head>
<title>${o.title ?? `Title of ${pathname}`}</title>
<meta name="description" content="${o.description ?? `Description of ${pathname}`}"/>
${o.robots ? `<meta name="robots" content="${o.robots}"/>` : ''}
${o.canonical === null ? '' : `<link rel="canonical" href="${o.canonical ?? `${O}${pathname}`}"/>`}
</head><body><h1>${pathname}</h1>${(o.links ?? []).map((l) => `<a href="${l}">x</a>`).join('')}${o.body ?? ''}</body></html>`;
const fetched = (pathname: string, o: Parameters<typeof page>[1] & { status?: number; xRobots?: string | null } = {}): FetchedPage =>
  ({ url: `${O}${pathname}`, status: o.status ?? 200, html: o.status && o.status !== 200 ? '' : page(pathname, o), xRobots: o.xRobots ?? null });
const kinds = (p: FetchedPage, disallows: string[] = []): string[] => gradePage(p, disallows).map((f) => f.kind);

describe('one page', () => {
  it('a sound page has no finding', () => {
    expect(gradePage(fetched('/anime/naruto-quiz'))).toEqual([]);
    expect(gradePage(fetched('/anime'))).toEqual([]);
  });
  it.each([301, 308, 404, 410, 500, 0])('status %i is a finding, and the only one', (status) => {
    expect(gradePage(fetched('/anime/q/x', { status }))).toEqual([{ kind: 'status', url: `${O}/anime/q/x`, detail: status === 0 ? 'no answer' : `HTTP ${status}` }]);
  });
  it.each(['noindex', 'noindex, nofollow', 'NOINDEX', 'none', 'index, follow, noindex'])('robots meta "%s" is a noindex', (robots) => {
    expect(kinds(fetched('/anime/a', { robots }))).toEqual(['noindex']);
  });
  it('index, follow is not a noindex; the X-Robots-Tag header is read too', () => {
    expect(kinds(fetched('/anime/a', { robots: 'index, follow' }))).toEqual([]);
    expect(kinds(fetched('/anime/a', { xRobots: 'noindex, nofollow' }))).toEqual(['noindex']);
    expect(kinds(fetched('/anime/a', { xRobots: 'max-snippet:-1' }))).toEqual([]);
  });
  it('a googlebot meta counts as a robots meta', () => {
    const p = fetched('/anime/a');
    expect(gradePage({ ...p, html: p.html.replace('</head>', '<meta name="googlebot" content="noindex"/></head>') }).map((f) => f.kind)).toEqual(['noindex']);
  });
  it('robots.txt closing a listed page is a finding', () => {
    const disallows = robotsDisallows('User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /anime/create\n\nUser-agent: GPTBot\nDisallow: /anime/naruto-quiz\n');
    expect(kinds(fetched('/anime/create', {}), disallows)).toEqual(['robots']);
    expect(kinds(fetched('/anime/naruto-quiz', {}), disallows)).toEqual([]);
  });
  it('no canonical, two canonicals, another address: each is a finding', () => {
    expect(gradePage(fetched('/anime/a', { canonical: null }))).toEqual([{ kind: 'canonical', url: `${O}/anime/a`, detail: 'no canonical' }]);
    const two = fetched('/anime/a');
    expect(gradePage({ ...two, html: two.html.replace('</head>', `<link rel="canonical" href="${O}/anime/b"/></head>`) })).toEqual([{ kind: 'canonical', url: `${O}/anime/a`, detail: '2 canonicals' }]);
    expect(gradePage(fetched('/anime/a', { canonical: `${O}/anime` }))).toEqual([{ kind: 'canonical', url: `${O}/anime/a`, detail: `the canonical is another address: ${O}/anime` }]);
    expect(kinds(fetched('/anime/a', { canonical: 'https://kpopquiz.org/anime/a' }))).toEqual(['canonical']);
    expect(kinds(fetched('/anime/a', { canonical: `${O}/a` }))).toEqual(['canonical']);
  });
  it('a final slash is the same address; a canonical in a comment or a script is not a canonical', () => {
    expect(kinds(fetched('/anime/a', { canonical: `${O}/anime/a/` }))).toEqual([]);
    const none = fetched('/anime/a', { canonical: null });
    const noise = `<!-- <link rel="canonical" href="${O}/anime/zz"/> --><script>var s = '<link rel="canonical" href="${O}/anime/zz"/>'</script>`;
    expect(canonicalsOf(none.html.replace('<title>', `${noise}<title>`))).toEqual([]);
    const one = fetched('/anime/a');
    expect(gradePage({ ...one, html: one.html.replace('<title>', `${noise}<title>`) })).toEqual([]);
    expect(canonicalsOf(one.html)).toEqual([`${O}/anime/a`]);
  });
  it('several findings on one page are all listed', () => {
    expect(kinds(fetched('/anime/a', { robots: 'noindex', canonical: null }))).toEqual(['noindex', 'canonical']);
  });
  it('a page with no title or no meta description is a finding of that kind', () => {
    expect(gradePage(fetched('/anime/a', { title: '' }))).toEqual([{ kind: 'title', url: `${O}/anime/a`, detail: 'no title' }]);
    expect(gradePage(fetched('/anime/a', { title: '  ' }))).toHaveLength(1);
    expect(gradePage(fetched('/anime/a', { description: '' }))).toEqual([{ kind: 'description', url: `${O}/anime/a`, detail: 'no meta description' }]);
    // Two pages with no title are two "no title" findings, not duplicates of each other.
    expect(duplicateFindings([fetched('/anime/a', { title: '' }), fetched('/anime/b', { title: '' })])).toEqual([]);
  });
});

describe('a request that fails once', () => {
  it('no answer, a 429 and a 5xx are asked once more; a 200, a redirect and a 404 are not', () => {
    expect([0, 429, 500, 502, 503, 504].map(shouldRetry)).toEqual([true, true, true, true, true, true]);
    expect([200, 301, 308, 403, 404, 410].map(shouldRetry)).toEqual([false, false, false, false, false, false]);
  });
  it('the wait is the Retry-After header, 30 s at most, 5 s when it says nothing usable', () => {
    expect([null, '', 'soon', '0', '-3', '2', '30', '600'].map(retryWaitMs)).toEqual([5000, 5000, 5000, 5000, 5000, 2000, 30000, 30000]);
  });
});

describe('duplicates', () => {
  it('two listed pages with the same title or the same description are both named', () => {
    const pages = [fetched('/anime/a', { title: 'Same' }), fetched('/anime/b', { title: 'Same' }), fetched('/anime/c', { description: 'D' }), fetched('/anime/d', { description: 'D' }), fetched('/anime/e')];
    expect(duplicateFindings(pages).map((f) => `${f.kind} ${f.url.slice(O.length)}`)).toEqual(['title /anime/a', 'title /anime/b', 'description /anime/c', 'description /anime/d']);
    expect(duplicateFindings(pages)[0]!.detail).toBe(`same title as 1 other page(s), first: ${O}/anime/b`);
  });
  it('entities are decoded before titles are compared, and a page that did not answer 200 is left out', () => {
    expect(duplicateFindings([fetched('/a', { title: 'A &amp; B' }), fetched('/b', { title: 'A & B' })])).toHaveLength(2);
    expect(duplicateFindings([fetched('/a', { title: 'T' }), { ...fetched('/b', { title: 'T' }), status: 404 }])).toEqual([]);
  });
  it('distinct pages have no finding', () => {
    expect(duplicateFindings([fetched('/a'), fetched('/b'), fetched('/c')])).toEqual([]);
  });
});

describe('orphans', () => {
  const urls = (pages: FetchedPage[]): string[] => orphansOf(pages).map((f) => f.url.slice(O.length));
  it('a listed page no other listed page links to is an orphan', () => {
    expect(urls([fetched('/anime', { links: ['/anime/a'] }), fetched('/anime/a', { links: ['/anime'] }), fetched('/anime/b', { links: ['/anime'] })])).toEqual(['/anime/b']);
  });
  it('a link from the page to itself does not count, nor a link from a page that did not answer 200', () => {
    expect(urls([fetched('/anime', { links: ['/anime', '/anime/a'] }), fetched('/anime/a', { links: ['/anime/a'] })])).toEqual(['/anime']);
    expect(urls([fetched('/anime', { links: ['/anime/a'] }), fetched('/anime/a', { links: ['/anime'] }), { ...fetched('/anime/c', { links: ['/anime/d'] }), status: 500 }, fetched('/anime/d', { links: ['/anime'] })])).toEqual(['/anime/d']);
  });
  it('absolute links, a final slash, a query and a fragment reach the page; a link on another host does not', () => {
    const home = (links: string[]): FetchedPage[] => [fetched('/anime', { links }), fetched('/anime/a', { links: ['/anime'] })];
    for (const l of [`${O}/anime/a`, '/anime/a/', '/anime/a?from=home', '/anime/a#top']) expect(urls(home([l])), l).toEqual([]);
    for (const l of ['https://kpopquiz.org/anime/a', 'mailto:a@example.org', '#', '/anime/ab', '/a']) expect(urls(home([l])), l).toEqual(['/anime/a']);
  });
  it('a path written only in script data is not a link (the case of lot T6)', () => {
    expect(urls([fetched('/anime', { body: '<script>self.__next_f.push([1,"{\\"href\\":\\"/anime/a\\"}"])</script>' }), fetched('/anime/a', { links: ['/anime'] })])).toEqual(['/anime/a']);
  });
});

describe('the floor of each sitemap', () => {
  it('the floors are the sitemaps the hub index really lists, on the sites of the registry', () => {
    expect(Object.keys(SITEMAP_FLOORS).sort()).toEqual(['/anime/sitemap.xml', '/sitemap-hub.xml']);
    expect(CHECK_SITES.anime.sitemap).toBe('/anime/sitemap.xml');
    expect(new URL(REGISTRY.hub.url).origin).toBe(CHECK_SITES.hub.origin);
    const rootFiles = readFileSync(path.resolve(__dirname, '../site/root-files.ts'), 'utf8');
    expect(rootFiles).toContain('sitemap-hub.xml');
  });
  it('a site closed to indexing lists its home alone: under the floor', () => {
    expect(floorFindings([{ path: '/sitemap-hub.xml', locs: 1 }, { path: '/anime/sitemap.xml', locs: 426 }])).toEqual([{ kind: 'floor', url: '/sitemap-hub.xml', detail: '1 pages, floor 10' }]);
    expect(floorFindings([{ path: '/sitemap-hub.xml', locs: 20 }, { path: '/anime/sitemap.xml', locs: 1 }]).map((f) => f.url)).toEqual(['/anime/sitemap.xml']);
  });
  it('at the floor is enough; a missing sitemap and an unknown one are findings', () => {
    expect(floorFindings([{ path: '/sitemap-hub.xml', locs: 10 }, { path: '/anime/sitemap.xml', locs: 213 }])).toEqual([]);
    expect(floorFindings([{ path: '/sitemap-hub.xml', locs: 20 }])).toEqual([{ kind: 'floor', url: '/anime/sitemap.xml', detail: 'not listed by the sitemap index' }]);
    expect(floorFindings([{ path: '/sitemap-hub.xml', locs: 20 }, { path: '/anime/sitemap.xml', locs: 426 }, { path: '/games/sitemap.xml', locs: 3 }])).toEqual([{ kind: 'floor', url: '/games/sitemap.xml', detail: 'a sitemap with no floor in SITEMAP_FLOORS' }]);
  });
});

describe('the baseline', () => {
  const f = (kind: (typeof FINDING_KINDS)[number], pathname: string) => ({ kind, url: `${O}${pathname}`, detail: 'd' });
  it('a finding it lists is known, one it does not list is new, an entry not found is fixed', () => {
    const v = verdictOf([f('orphan', '/anime/a'), f('canonical', '/anime/b')], { orphan: { [`${O}/anime/a`]: 'reached by search only, owner 2026-12-20', [`${O}/anime/z`]: 'an older entry of the list' } });
    expect(v.fresh).toEqual([f('canonical', '/anime/b')]);
    expect(v.known.map((k) => `${k.url} ${k.reason}`)).toEqual([`${O}/anime/a reached by search only, owner 2026-12-20`]);
    expect(v.fixed).toEqual([{ kind: 'orphan', url: `${O}/anime/z` }]);
  });
  it('an entry covers its own kind only', () => {
    expect(verdictOf([f('noindex', '/anime/a')], { orphan: { [`${O}/anime/a`]: 'reached by search only, owner' } }).fresh).toHaveLength(1);
  });
  it('a sampled run calls no duplicate and no orphan fixed', () => {
    const base = { orphan: { [`${O}/anime/z`]: 'reached by search only, owner' }, status: { [`${O}/anime/y`]: 'answers 410 on purpose, owner' } };
    const judged = FINDING_KINDS.filter((k) => !WHOLE_SET_KINDS.includes(k));
    expect(verdictOf([], base, judged).fixed).toEqual([{ kind: 'status', url: `${O}/anime/y` }]);
    expect(WHOLE_SET_KINDS).toEqual(['title', 'description', 'orphan']);
  });
  it('a sampled run calls fixed only the entries of the pages it read; the others are not judged', () => {
    const base = { status: { [`${O}/anime/y`]: 'answers 410 on purpose, owner', [`${O}/anime/unread`]: 'answers 410 on purpose, owner' }, orphan: { [`${O}/anime/y`]: 'reached by search only, owner' } };
    const judged = FINDING_KINDS.filter((k) => !WHOLE_SET_KINDS.includes(k));
    const v = verdictOf([], base, judged, new Set([`${O}/anime/y`]));
    expect(v.fixed).toEqual([{ kind: 'status', url: `${O}/anime/y` }]);
    expect(v.unchecked).toEqual([{ kind: 'status', url: `${O}/anime/unread` }, { kind: 'orphan', url: `${O}/anime/y` }]);
    // A whole run judges everything: nothing is left unchecked.
    expect(verdictOf([], base).unchecked).toEqual([]);
    expect(verdictOf([], base).fixed).toHaveLength(3);
  });
  it('a floor, a noindex and a robots finding can never be listed: they are the incident, not a known state', () => {
    expect(NEVER_BASELINED).toEqual(['floor', 'noindex', 'robots']);
    for (const kind of NEVER_BASELINED) {
      expect(baselineErrors({ [kind]: { '/anime/sitemap.xml': 'the owner accepts it for now, 2026-12-20' } })).toEqual([`"${kind}" can never be listed: it is fixed, not accepted`]);
      expect(baselineErrors({ [kind]: {} })).toEqual([]);
    }
  });
  it('a baseline with an unknown kind, or an entry with no written reason, is refused', () => {
    expect(baselineErrors({})).toEqual([]);
    expect(baselineErrors({ orphan: { [`${O}/a`]: 'reached by search only, owner 2026-12-20' } })).toEqual([]);
    expect(baselineErrors({ orphans: {} })).toEqual(['unknown kind "orphans"']);
    expect(baselineErrors({ orphan: { [`${O}/a`]: '' } })).toEqual([`orphan ${O}/a: no written reason`]);
    expect(baselineErrors({ orphan: { [`${O}/a`]: 'ok' } })).toHaveLength(1);
    expect(baselineErrors({ orphan: [`${O}/a`] })).toHaveLength(1);
    expect(baselineErrors([])).toEqual(['the baseline is not an object']);
  });
  it('the committed baseline is sound', () => {
    expect(baselineErrors(JSON.parse(readFileSync(path.resolve(__dirname, '../../../scripts/net-seo-gates-baseline.json'), 'utf8')))).toEqual([]);
  });
  it('normalize gives one spelling per address', () => {
    expect([`${O}/anime/a/`, `${O}/anime/a?x=1`, `${O}/anime/a#h`].map(normalize)).toEqual([`${O}/anime/a`, `${O}/anime/a`, `${O}/anime/a`]);
    expect(normalize(`${O}/`)).toBe(O);
  });
});

describe('the wiring', () => {
  const APP = path.resolve(__dirname, '../../..');
  const script = readFileSync(path.join(APP, 'scripts/net-seo-gates.mts'), 'utf8');
  it('the package script runs the gate file', () => {
    const pkg = JSON.parse(readFileSync(path.join(APP, 'package.json'), 'utf8')) as { scripts: Record<string, string> };
    expect(pkg.scripts['gate:net-seo']).toBe('tsx scripts/net-seo-gates.mts');
  });
  it('the script grades with the rules of this module, exits 1 on a new finding, and never writes to the site', () => {
    for (const fn of ['gradePage', 'duplicateFindings', 'orphansOf', 'floorFindings', 'verdictOf', 'baselineErrors']) expect(script).toContain(`${fn}(`);
    expect(script).toContain('process.exit(1)');
    // The code, its comments left out (the header says in words what the script does not send).
    const code = script.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    expect(code).toContain('fetch(');
    expect(code).not.toMatch(/method\s*:/i);
    expect(code).not.toMatch(/cookie|authorization|SUPABASE|process\.env/i);
  });
  it('the script asks a failed request once more, at the pace of the kpopquiz.org crawl', () => {
    expect(script).toContain('shouldRetry(out.status)');
    expect(script).toContain('retryWaitMs(retryAfter)');
    expect(script).toContain('attempt === 0 &&');
    // A sampled run tells the verdict which pages it read, so an entry of an unread page is never called fixed.
    expect(script).toContain('verdictOf(findings, BASELINE, judged, whole ? undefined : new Set(todo))');
    expect(script).toMatch(/const PAUSE_MS = arg\('pause'\) \? Number\(arg\('pause'\)\) : 750;/);
    expect(readFileSync(path.join(APP, 'scripts/seo-prod-crawl.mts'), 'utf8')).toContain("num('delay-ms', 750)");
  });
  it('the nightly workflow runs it on a schedule and by hand, with no secret', () => {
    const wf = readFileSync(path.resolve(APP, '../../.github/workflows/net-seo-gates.yml'), 'utf8');
    expect(wf).toMatch(/schedule:\s*\n\s*- cron: '\d+ \d+ \* \* \*'/);
    expect(wf).toContain('workflow_dispatch:');
    expect(wf).toContain('pnpm run gate:net-seo');
    expect(wf).not.toContain('secrets.');
    expect(wf).not.toMatch(/^\s*push:/m);
  });
  it('the summary of the Actions page shows an early stop too (robots.txt or the index down)', () => {
    const wf = readFileSync(path.resolve(APP, '../../.github/workflows/net-seo-gates.yml'), 'utf8');
    const from = /sed -n '\/([^/]+)\/,\$p'/.exec(wf)?.[1];
    expect(from).toBeDefined();
    const start = new RegExp(from!);
    // The line an early stop prints, and the first line of a full run.
    expect(script).toContain('net-seo gate FAILED: ');
    expect(start.test('net-seo gate FAILED: https://bunnyverse.org/robots.txt answered 503')).toBe(true);
    expect(start.test('net-seo gate: https://bunnyverse.org/sitemap.xml (Mozilla/5.0, 2 workers, 750 ms pause)')).toBe(true);
  });
});
