// Run O1 contract: the route map and the rewrite design (docs/o1/contracts/routes.md).
// The rewrites are resolved with Next's own matcher (getPathMatch, modifyRouteRegex and
// prepareDestination, the calls of next/dist/server/lib/router-utils), so what passes here
// is what `next start` does with the same list.

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { modifyRouteRegex } from 'next/dist/lib/redirect-status';
import { getPathMatch } from 'next/dist/shared/lib/router/utils/path-match';
import { prepareDestination } from 'next/dist/shared/lib/router/utils/prepare-destination';
import { describe, expect, it } from 'vitest';

import { KNOWN_ROUTES, UX_V1_ROUTES, UX_V12_ROUTES, isKnownRouteWith } from '@/lib/route-allowlist';

import { REGISTRY, hubRouteAllow } from './registry';
import {
  HUB_LEGAL_SAMPLES, HUB_ONLY_FILES, INDEXNOW_KEY_FILE_RE, KPOP_DATA_SAMPLES, KPOP_ONLY_SAMPLES, PER_SITE_BRAND_FILES, PER_SITE_ROOT_FILES, KPOP_ONLY_DOTTED_ROUTES,
  SESSION_PATTERNS, TWIN_SAMPLES, afterFilesFor, brandPath, compileRoutePattern, fallbackFor, indexNowKeyFile, internalPath,
  isKnownRouteFor, isServedSite, isSessionPathFor, isSitesPath, keyFileBlocksFor, middlewareStep, redirectsFor, rewritesFor,
  siteStaticParams,
} from './routing';
import { SITE_IDS } from './types';

import type { SiteRewrite } from './routing';
import type { SiteId } from './types';

const APP_DIR = fileURLToPath(new URL('../../app', import.meta.url));
const PUBLIC_DIR = fileURLToPath(new URL('../../../public', import.meta.url));
const MIDDLEWARE_FILE = fileURLToPath(new URL('../../middleware.ts', import.meta.url));
const FLAG_SETS = [
  { v1: false, v12: false }, { v1: true, v12: false }, { v1: false, v12: true }, { v1: true, v12: true },
] as const;

/** Every route of the repo, as check-route-allowlist.mts computes it (dynamic segment = 'sample'). */
function repoRoutes(): string[] {
  const out = new Set<string>();
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      if (entry === 'page.tsx' || entry === 'route.ts' || entry === 'route.tsx') {
        const segs = relative(APP_DIR, dir).split('/').filter(Boolean)
          .filter((s) => !(s.startsWith('(') && s.endsWith(')')))
          .map((s) => (s.startsWith('[') ? 'sample' : s));
        out.add('/' + segs.join('/'));
      } else if (statSync(full).isDirectory()) {
        walk(full);
      }
    }
  };
  walk(APP_DIR);
  return [...out].sort();
}

/**
 * The path a list of beforeFiles rewrites leaves, resolved the way Next resolves them
 * (next/dist/server/lib/router-utils/resolve-routes.js): every rule in order, once, each one
 * seeing the path the previous ones left, no filesystem check in between (before_files_rewrite
 * routes carry no `check`). null when no rule matched.
 */
function resolve(rewrites: readonly SiteRewrite[], pathname: string): string | null {
  let current = pathname;
  let rewritten = false;
  for (const r of rewrites) {
    const match = getPathMatch(r.source, {
      strict: true,
      removeUnnamedParams: true,
      regexModifier: (re: string) => modifyRouteRegex(re),
    });
    const params = match(current);
    if (params) {
      const { parsedDestination } = prepareDestination({
        appendParamsToQuery: true, destination: r.destination, params, query: {},
      });
      current = parsedDestination.pathname ?? current;
      rewritten = true;
    }
  }
  return rewritten ? current : null;
}

describe('kpop: today\'s answers, nothing added', () => {
  const samples = [
    ...repoRoutes(), ...KNOWN_ROUTES, ...UX_V12_ROUTES, ...KPOP_ONLY_SAMPLES, ...KPOP_DATA_SAMPLES, ...TWIN_SAMPLES,
    '/bts-quiz', '/twice-trivia', '/which-bts-member-are-you', '/bts-name-all-members',
    '/sites/anime', '/sites/kpop', '/unknown-page', '/q', '/create-preview', '/blind-test/x',
  ];

  it('isKnownRouteFor(kpop) equals isKnownRouteWith for every route of the repo and every flag set', () => {
    expect(samples.length).toBeGreaterThan(150);
    for (const flags of FLAG_SETS) {
      for (const p of samples) {
        expect(isKnownRouteFor('kpop', p, flags), `${p} ${JSON.stringify(flags)}`).toBe(isKnownRouteWith(p, flags));
      }
    }
  });

  it('the kpop build adds no rewrite, keeps its redirects and runs today\'s middleware but on /sites', () => {
    expect(rewritesFor('kpop')).toEqual([]);
    expect(afterFilesFor('kpop')).toEqual([]);
    expect(fallbackFor('kpop')).toEqual([]);
    expect(redirectsFor('kpop')).toBeNull();
    const outside = samples.filter((p) => !isSitesPath(p));
    expect(outside.length).toBeGreaterThan(150);
    for (const p of outside) expect(middlewareStep('kpop', p), p).toBe('kpop');
    for (const p of ['/sitesx', '/site', '/sites-quiz', '/q/sites']) expect(middlewareStep('kpop', p), p).toBe('kpop');
  });

  it('kpop /sites paths get today\'s allowlist answer, the build guard\'s /sites/ entry aside', () => {
    // On o1/integration a /sites path is unknown to isKnownRoute unless a suffix rule knows it, so
    // the kpop branch rewrites a page path to NOT_FOUND_REWRITE and lets a file path go on. The
    // spike's '/sites/' entry of KNOWN_ROUTES (for the build guard) would let them past that
    // answer: the not-found step keeps it.
    const refused = ['/sites', '/sites/', '/sites/anime', '/sites/kpop', '/sites/hub', '/sites/anime/x/y',
      '/sites/anime/robots.txt', '/sites/x.php', '/sites/which-bts-member-are-you', '/sites/me', '/sites/q/x'];
    for (const p of refused) {
      expect(isSitesPath(p), p).toBe(true);
      expect(middlewareStep('kpop', p), p).toBe('not-found');
    }
    for (const p of ['/sites/anime/bts-quiz', '/sites/twice-trivia', '/sites/a/b/c-quiz']) {
      expect(middlewareStep('kpop', p), p).toBe('kpop');
    }
    // The unlisted first segment and /sites itself are read by no entry but the guard's one.
    for (const r of [...KNOWN_ROUTES, ...UX_V1_ROUTES]) {
      if (r === '/sites/') continue;
      for (const seg of ['/sites', '/o1-unlisted']) {
        expect(r.startsWith(seg) || (seg.startsWith(r) && r.length > 1), `${r} reads ${seg}`).toBe(false);
      }
    }
    // Where the allowlist has no /sites/ entry (o1/F0, o1/integration), the step is exactly its answer.
    if (!(KNOWN_ROUTES as readonly string[]).includes('/sites/')) {
      for (const flags of FLAG_SETS) {
        for (const p of [...refused, '/sites/anime/bts-quiz', '/sites/twice-trivia', ...samples.filter(isSitesPath)]) {
          expect(middlewareStep('kpop', p) === 'not-found', `${p} ${JSON.stringify(flags)}`).toBe(!isKnownRouteWith(p, flags));
        }
      }
    }
  });

  it('no /sites page is generated or served on kpop', () => {
    expect(siteStaticParams('kpop')).toEqual([]);
    for (const s of SITE_IDS) expect(isServedSite(s, 'kpop')).toBe(false);
  });
});

describe('anime and hub rewrites (Next matcher)', () => {
  const cases: [SiteId, string, string | null][] = [
    ['anime', '/', '/sites/anime'],
    ['anime', '/series', '/sites/anime/series'],
    ['anime', '/one-piece-quiz', '/sites/anime/one-piece-quiz'],
    ['anime', '/bts-quiz', '/sites/anime/bts-quiz'],
    ['anime', '/death-note-trivia', '/sites/anime/death-note-trivia'],
    ['anime', '/one-piece-openings-quiz', '/sites/anime/blindtest/series-one-piece'],
    // The blind test is no public route of OtakuQuiz: the internal file of the openings quiz is never reachable by its own path.
    ['anime', '/blindtest', '/sites/anime/gone'],
    ['anime', '/blindtest/series-one-piece', '/sites/anime/gone'],
    ['anime', '/blindtest/group-bts', '/sites/anime/gone'],
    ['anime', '/blindtest/ranked', '/sites/anime/gone'],
    ['anime', '/blindtest/a/b', '/sites/anime/gone'],
    ['anime', '/blindtests', '/sites/anime/blindtests'],
    ['anime', '/which-spy-x-family-character-are-you', '/sites/anime/which-character/spy-x-family'],
    ['anime', '/q/who-is-l', '/sites/anime/q/who-is-l'],
    ['anime', '/name-all/one-piece/straw-hats', '/sites/anime/name-all/one-piece/straw-hats'],
    ['anime', '/guess-the-kpop-idol', '/sites/anime/guess-the-kpop-idol'],
    ['anime', '/verse', '/sites/anime/verse'],
    ['anime', '/verse/bts/studio', '/sites/anime/verse/bts/studio'],
    ['anime', '/sites/anime', '/sites/anime/sites/anime'],
    ['anime', '/sites', '/sites/anime/sites'],
    ['anime', '/sites/anime/one-piece-openings-quiz', '/sites/anime/sites/anime/one-piece-openings-quiz'],
    ['anime', '/sites/anime/robots.txt', '/sites/anime/sites/anime/robots.txt'],
    ['anime', '/sites/hub/logo.png', '/sites/anime/sites/hub/logo.png'],
    ['anime', '/robots.txt', '/sites/anime/robots.txt'],
    ['anime', '/sitemap.xml', '/sites/anime/sitemap.xml'],
    ['anime', '/llms.txt', '/sites/anime/llms.txt'],
    ['anime', '/apiary', '/sites/anime/apiary'],
    ['anime', '/authors', '/sites/anime/authors'],
    ['anime', '/api/n/me', null],
    ['anime', '/api', null],
    ['anime', '/auth/confirm', null],
    ['anime', '/auth/passport/out', null],
    ['anime', '/_next/static/chunks/main.js', null],
    ['anime', '/_next/image', null],
    ['anime', '/_vercel/insights/script.js', null],
    ['anime', '/__nextjs_original-stack-frame', null],
    ['anime', '/favicon.ico', '/brand/anime/favicon.ico'],
    ['anime', '/og-default.png', '/brand/anime/og-default.png'],
    ['anime', '/apple-touch-icon.png', '/brand/anime/apple-touch-icon.png'],
    ['anime', '/site.webmanifest', '/brand/anime/site.webmanifest'],
    ['anime', '/brand/anime/favicon.ico', null],
    ['anime', '/fonts/Pretendard-Regular-latin.woff2', null],
    // Each site answers its own IndexNow key file and no other: the other keys go to the site's own 404.
    ['anime', '/760f9a9459d4db0bd8a08f13a0f1ec6e.txt', null],
    ['anime', '/4b2f9a7ce8d1465fb0a3e6c95d47128a.txt', '/sites/anime/4b2f9a7ce8d1465fb0a3e6c95d47128a.txt'],
    ['anime', '/339dab142e51883ae3a2c7e4737254e4.txt', '/sites/anime/339dab142e51883ae3a2c7e4737254e4.txt'],
    ['anime', '/x.png', null],
    ['anime', '/q/x.png', null],
    ['hub', '/', '/sites/hub'],
    ['hub', '/passport', '/sites/hub/passport'],
    ['hub', '/q/anything', '/sites/hub/q/anything'],
    ['hub', '/one-piece-openings-quiz', '/sites/hub/one-piece-openings-quiz'],
    ['hub', '/sites/hub', '/sites/hub/sites/hub'],
    ['hub', '/robots.txt', '/sites/hub/robots.txt'],
    ['hub', '/api/passport/redeem', null],
    ['hub', '/auth/start', null],
    ['hub', '/favicon.ico', '/brand/hub/favicon.ico'],
    ['hub', '/site.webmanifest', '/brand/hub/site.webmanifest'],
    ['hub', '/339dab142e51883ae3a2c7e4737254e4.txt', null],
    ['hub', '/4b2f9a7ce8d1465fb0a3e6c95d47128a.txt', '/sites/hub/4b2f9a7ce8d1465fb0a3e6c95d47128a.txt'],
    ['hub', '/760f9a9459d4db0bd8a08f13a0f1ec6e.txt', '/sites/hub/760f9a9459d4db0bd8a08f13a0f1ec6e.txt'],
  ];

  it.each(cases)('%s %s', (site, path, want) => {
    expect(resolve(rewritesFor(site), path)).toBe(want);
  });

  it('every rewrite source is accepted by Next and every destination is the site\'s own', () => {
    for (const site of ['anime', 'hub'] as const) {
      for (const r of [...rewritesFor(site), ...afterFilesFor(site), ...fallbackFor(site)]) {
        expect(() => getPathMatch(r.source, { strict: true })).not.toThrow();
        expect(r.destination.startsWith(`/sites/${site}`) || r.destination.startsWith(`/brand/${site}/`), r.destination).toBe(true);
      }
      // Only the catch-all and the home rule read a public path; the root-file and brand rules
      // read a dotted path the catch-all skips; the pretty rules read the prefixed path.
      for (const r of rewritesFor(site).slice(2)) {
        expect(PER_SITE_ROOT_FILES.includes(r.source) || PER_SITE_BRAND_FILES.includes(r.source) || (site === 'hub' && HUB_ONLY_FILES.some((h) => h.source === r.source)) || INDEXNOW_KEY_FILE_RE.test(r.source) || r.source.startsWith(`/sites/${site}/`), r.source).toBe(true);
      }
      for (const f of PER_SITE_BRAND_FILES) {
        expect(rewritesFor(site).filter((r) => r.source === f), f).toEqual([{ source: f, destination: brandPath(site, f) }]);
      }
    }
  });

  it('non-kpop builds drop every kpop redirect; the hub has only the KpopCards host alias (integrator 2026-11-13)', () => {
    expect(redirectsFor('anime')).toEqual([]);
    // was [] before KpopCards: every hub redirect now applies only to the host kpopcards.bunnyverse.org, nothing else changes
    const hub = redirectsFor('hub')!;
    expect(hub.length).toBe(4);
    for (const r of hub) {
      expect(r.has).toEqual([{ type: 'host', value: 'kpopcards.bunnyverse.org' }]);
      expect(r.permanent).toBe(true);
      expect(r.destination.startsWith('https://bunnyverse.org/kpopcards')).toBe(true);
    }
    expect(hub.map((r) => r.source)).toEqual(['/kpopcards/:path*', '/kpopcards', '/', '/:path*']);
  });

  it('internalPath', () => {
    expect(internalPath('anime', '/')).toBe('/sites/anime');
    expect(internalPath('hub', '/privacy')).toBe('/sites/hub/privacy');
  });
});

/**
 * Where a request of an anime or hub build ends, in Next's order (resolve-routes.js of next
 * 16.2.1): the beforeFiles rules, the exact filesystem match (`files`: public files and static
 * handlers), the afterFiles rules, the dynamic routes (`dynamic`, and every /sites/<site> path:
 * the site's pages and [...rest]), then the fallback rules.
 */
function answer(site: SiteId, pathname: string, files: ReadonlySet<string>, dynamic: (p: string) => boolean): string {
  const p1 = resolve(rewritesFor(site), pathname) ?? pathname;
  if (files.has(p1)) return `file ${p1}`;
  const p2 = resolve(afterFilesFor(site), p1);
  if (p2) return `site ${p2}`;
  if (p1.startsWith(`/sites/${site}`)) return `site ${p1}`;
  if (dynamic(p1)) return `route ${p1}`;
  const p3 = resolve(fallbackFor(site), p1);
  return p3 ? `site ${p3}` : `none ${p1}`;
}

describe('after the filesystem: no unmatched path reaches a kpop page (Next matcher)', () => {
  const files = new Set(['/fonts/x.woff2', '/brand/anime/favicon.svg', '/760f9a9459d4db0bd8a08f13a0f1ec6e.txt', '/4b2f9a7ce8d1465fb0a3e6c95d47128a.txt', '/auth/confirm']);
  // The dynamic routes a path could meet once no rule took it: the shared API and auth handlers,
  // and the kpop pages the afterFiles rule must keep out of reach ((site)/[slug], (site)/q/[slug]).
  // Framework paths (/_next, /_vercel, the dev overlay) are served before any page route.
  const dynamic = (p: string): boolean => !p.startsWith('/_') && (
    /^\/api\/(?:og|quiz|game|fancard)\/[^/]+$/.test(p) || /^\/api\/n\/me$/.test(p) || /^\/[^/]+$/.test(p) || /^\/q\/[^/]+$/.test(p));
  const cases: [SiteId, string, string][] = [
    ['anime', '/', 'site /sites/anime'],
    ['anime', '/q/who-is-l', 'site /sites/anime/q/who-is-l'],
    ['anime', '/robots.txt', 'site /sites/anime/robots.txt'],
    ['anime', '/x.png', 'site /sites/anime/x.png'],
    ['anime', '/wp-login.php', 'site /sites/anime/wp-login.php'],
    ['anime', '/q/x.png', 'site /sites/anime/q/x.png'],
    ['anime', '/u/a.b', 'site /sites/anime/u/a.b'],
    ['anime', '/api', 'site /sites/anime/api'],
    ['anime', '/auth', 'site /sites/anime/auth'],
    ['anime', '/favicon.ico', 'site /sites/anime/brand/anime/favicon.ico'],
    ['anime', '/apple-touch-icon.png', 'site /sites/anime/brand/anime/apple-touch-icon.png'],
    ['anime', '/favicon.svg', 'file /brand/anime/favicon.svg'],
    ['anime', '/fonts/x.woff2', 'file /fonts/x.woff2'],
    ['anime', '/760f9a9459d4db0bd8a08f13a0f1ec6e.txt', 'file /760f9a9459d4db0bd8a08f13a0f1ec6e.txt'],
    ['anime', '/4b2f9a7ce8d1465fb0a3e6c95d47128a.txt', 'site /sites/anime/4b2f9a7ce8d1465fb0a3e6c95d47128a.txt'],
    ['anime', '/auth/confirm', 'file /auth/confirm'],
    ['anime', '/api/n/me', 'route /api/n/me'],
    ['anime', '/api/og/one-piece-quiz', 'route /api/og/one-piece-quiz'],
    ['anime', '/api/does-not-exist', 'site /sites/anime/api/does-not-exist'],
    ['anime', '/auth/nope', 'site /sites/anime/auth/nope'],
    ['anime', '/sites/anime/x.png', 'site /sites/anime/sites/anime/x.png'],
    ['anime', '/_next/static/chunks/x.js', 'none /_next/static/chunks/x.js'],
    ['anime', '/_vercel/insights/script.js', 'none /_vercel/insights/script.js'],
    ['anime', '/__nextjs_original-stack-frame', 'none /__nextjs_original-stack-frame'],
    ['hub', '/favicon.ico', 'site /sites/hub/brand/hub/favicon.ico'],
    ['hub', '/x.png', 'site /sites/hub/x.png'],
    ['hub', '/admin', 'site /sites/hub/admin'],
    ['hub', '/api/does-not-exist', 'site /sites/hub/api/does-not-exist'],
  ];

  it.each(cases)('%s %s', (site, path, want) => {
    expect(answer(site, path, files, dynamic)).toBe(want);
  });

  it('no static route of the repo has a dotted path that Next\'s filesystem check would serve on anime or hub', () => {
    // The filesystem check runs before afterFiles: a dotted kpop route (a feed.xml, an icon) would
    // answer on anime and hub. Today the only one is kpop's /llms.txt, which rule 3 rewrites first.
    const dotted = repoRoutes().filter((r) => /\.[A-Za-z0-9]{1,12}$/.test(r));
    for (const r of dotted) {
      expect(PER_SITE_ROOT_FILES.includes(r) || KPOP_ONLY_DOTTED_ROUTES.includes(r) || r.startsWith('/sites/') || r.startsWith('/api/') || r.startsWith('/auth/'), r).toBe(true);
    }
  });

  it('a kpop-only dotted route (fusion A5) answers 404 off the kpop build, from its own handler', async () => {
    for (const r of KPOP_ONLY_DOTTED_ROUTES) {
      expect(repoRoutes(), r).toContain(r);
      const file = readFileSync(join(APP_DIR, '(site)', r, 'route.ts'), 'utf8');
      expect(file, r).toMatch(/if \(SITE_ID !== 'kpop'\) return new Response\(null, \{ status: 404 \}\);/);
    }
  });

  it('the afterFiles and fallback rules are the site\'s only, and kpop has none', () => {
    for (const site of ['anime', 'hub'] as const) {
      expect(afterFilesFor(site)).toHaveLength(1);
      expect(fallbackFor(site)).toHaveLength(1);
    }
  });
});

describe('the route map of anime and hub', () => {
  const flags = { v1: true, v12: true };

  it('kpop-only pages are not routes of anime or hub', () => {
    for (const site of ['anime', 'hub'] as const) {
      for (const p of KPOP_ONLY_SAMPLES) {
        expect(isKnownRouteFor(site, p, flags), `${site} ${p}`).toBe(false);
      }
    }
  });

  it('CR-001: the twins of the browse, help and board pages are anime routes and never hub routes', () => {
    for (const p of TWIN_SAMPLES) {
      expect(isKnownRouteFor('anime', p, flags), `anime ${p}`).toBe(true);
      expect(isKnownRouteFor('hub', p, flags), `hub ${p}`).toBe(false);
      expect(isKnownRouteWith(p, flags), `kpop ${p}`).toBe(true);
    }
    expect(KPOP_ONLY_SAMPLES.some((p) => TWIN_SAMPLES.includes(p))).toBe(false);
  });

  it('kpop data routes are anime route shapes (data 404) and unknown on the hub', () => {
    for (const p of KPOP_DATA_SAMPLES) {
      expect(isKnownRouteFor('anime', p, flags), p).toBe(true);
      expect(isKnownRouteFor('hub', p, flags), p).toBe(false);
    }
  });

  it('anime routes of BACKLOG 5.1 are known', () => {
    for (const p of [
      '/', '/series', '/one-piece-quiz', '/anime-mix-quiz', '/death-note-trivia', '/q/who-is-l',
      '/which-naruto-character-are-you', '/naruto-openings-quiz',
      '/name-all/naruto/akatsuki', '/daily', '/opening-of-the-day', '/create', '/me', '/profile', '/u/mina_92',
      '/settings', '/settings/profile', '/login', '/onboarding', '/notifications', '/search',
      '/community', '/community/threads/1', '/about', '/editorial-policy', '/privacy', '/terms',
      '/contact', '/admin', '/admin/review', '/auth/confirm', '/auth/arrive', '/api/n/me',
      '/robots.txt', '/sitemap.xml', '/llms.txt',
    ]) {
      expect(isKnownRouteFor('anime', p, flags), p).toBe(true);
    }
  });

  it('OtakuQuiz has no blind test (owner, 2026-10-26): no /blindtest route, the openings quiz and the Opening of the day stay', () => {
    for (const p of ['/blindtest', '/blindtest/series-naruto', '/blindtest/group-bts', '/blindtest/ranked', '/blindtest/leaderboard', '/blindtest/classic']) {
      expect(isKnownRouteFor('anime', p, flags), p).toBe(false);
    }
    for (const p of ['/naruto-openings-quiz', '/opening-of-the-day']) expect(isKnownRouteFor('anime', p, flags), p).toBe(true);
    expect(isKnownRouteWith('/blindtest/ranked', flags)).toBe(true);
  });

  it('launch polish: /terms, /contact and /dmca are routes of kpop, anime and hub, and pass the hub middleware', () => {
    for (const p of HUB_LEGAL_SAMPLES) {
      expect(isKnownRouteFor('hub', p, flags), `hub ${p}`).toBe(true);
      expect(isKnownRouteFor('anime', p, flags), `anime ${p}`).toBe(true);
      expect(isKnownRouteWith(p, flags), `kpop ${p}`).toBe(true);
      expect(middlewareStep('hub', p), `hub step ${p}`).toBe('pass');
      expect(REGISTRY.hub.routes.allow, p).toContain(p);
      expect(TWIN_SAMPLES, p).not.toContain(p);
    }
  });

  it('hub routes of BACKLOG 5.1 are known, quiz routes are not', () => {
    // /daily is the Burrow of the daily games on the hub since launch day (2026-11-07, RUNBOOK K8c), not a daily quiz: known with the hub's dailyGuess on.
    for (const p of ['/', '/privacy', '/passport', '/u/mina_92', '/settings', '/settings/worlds', '/login', '/directory', '/auth/arrive', '/api/passport/redeem', '/daily']) {
      expect(isKnownRouteFor('hub', p, flags), p).toBe(true);
    }
    for (const p of ['/q/anything', '/series', '/one-piece-quiz', '/blindtest', '/create', '/me', '/profile', '/search']) {
      expect(isKnownRouteFor('hub', p, flags), p).toBe(false);
    }
  });

  it('every pattern of the registry compiles, and the pattern syntax is strict', () => {
    for (const site of ['anime', 'hub'] as const) {
      const allow = REGISTRY[site].routes.allow;
      expect(Array.isArray(allow)).toBe(true);
      if (Array.isArray(allow)) for (const p of allow) expect(() => compileRoutePattern(p)).not.toThrow();
    }
    expect(compileRoutePattern('/{series}-quiz').test('/one-piece-quiz')).toBe(true);
    expect(compileRoutePattern('/{series}-quiz').test('/a/b-quiz')).toBe(false);
    expect(compileRoutePattern('/admin/**').test('/admin')).toBe(true);
    expect(compileRoutePattern('/admin/**').test('/admin/review/1')).toBe(true);
    expect(compileRoutePattern('/admin/**').test('/administrator')).toBe(false);
    expect(compileRoutePattern('/').test('/')).toBe(true);
    expect(() => compileRoutePattern('admin')).toThrow();
    expect(() => compileRoutePattern('/a/**/b')).toThrow();
  });

  it('per-site root files are the four files the rewrites serve (/ads.txt joined for the AdSense verification of the hub: a 404 on every other site)', () => {
    expect(PER_SITE_ROOT_FILES).toEqual(['/robots.txt', '/sitemap.xml', '/llms.txt', '/ads.txt']);
  });

  it('the brand files are every root file of public/ but the IndexNow key files, which are one per site', () => {
    const root = readdirSync(PUBLIC_DIR).filter((f) => statSync(join(PUBLIC_DIR, f)).isFile()).map((f) => `/${f}`);
    const keys = root.filter((f) => INDEXNOW_KEY_FILE_RE.test(f));
    // The three key files, one per site, each holding its site's key and nothing else.
    expect([...keys].sort()).toEqual(SITE_IDS.map((id) => `/${REGISTRY[id].seo.indexNowKey}.txt`).sort());
    for (const id of SITE_IDS) {
      const file = indexNowKeyFile(id)!;
      expect(readFileSync(join(PUBLIC_DIR, file), 'utf8').trim(), file).toBe(REGISTRY[id].seo.indexNowKey);
    }
    expect([...PER_SITE_BRAND_FILES].sort()).toEqual(root.filter((f) => !keys.includes(f)).sort());
    expect(new Set(PER_SITE_BRAND_FILES).size).toBe(PER_SITE_BRAND_FILES.length);
    for (const f of PER_SITE_BRAND_FILES) expect(PER_SITE_ROOT_FILES.includes(f), f).toBe(false);
  });

  it('the registry brand paths of anime and hub are brand files of their own folder', () => {
    for (const site of ['anime', 'hub'] as const) {
      const b = REGISTRY[site].brand;
      for (const path of [b.logo, b.favicon, b.ogTemplate, REGISTRY[site].seo.organization.logo]) {
        expect(path.startsWith(`/brand/${site}/`), path).toBe(true);
        expect(PER_SITE_BRAND_FILES.includes(path.slice(`/brand/${site}`.length)), path).toBe(true);
      }
    }
  });
});

describe('IndexNow key files: each site answers only its own (lane L1)', () => {
  const NEXT_CONFIG = fileURLToPath(new URL('../../../next.config.ts', import.meta.url));
  const REQUEST_L1 = fileURLToPath(new URL('../../../../../docs/o1/requests/L1.md', import.meta.url));
  const allKeyFiles = SITE_IDS.map((id) => indexNowKeyFile(id)!);

  /**
   * Where a request for a root key file ends on `build`, in Next's order: the beforeFiles rewrites, then the exact
   * filesystem match (all three key files sit in public/). anime and hub: rewritesFor. kpop: only the patch of
   * docs/o1/requests/L1.md, keyFileBlocksFor('kpop') as beforeFiles in next.config.ts.
   */
  function keyAnswer(build: SiteId, path: string): string {
    const before = build === 'kpop' ? keyFileBlocksFor('kpop') : rewritesFor(build);
    const p1 = resolve(before, path) ?? path;
    if (new Set(allKeyFiles).has(p1)) return `file ${p1}`;
    return `site ${p1}`;
  }

  it('the three keys are distinct 32 hex characters and the files are named after them', () => {
    const keys = SITE_IDS.map((id) => REGISTRY[id].seo.indexNowKey);
    expect(new Set(keys).size).toBe(3);
    for (const k of keys) expect(k, String(k)).toMatch(/^[0-9a-f]{32}$/);
    expect(REGISTRY.kpop.seo.indexNowKey).toBe('4b2f9a7ce8d1465fb0a3e6c95d47128a');
    expect(REGISTRY.anime.seo.indexNowKey).toBe('760f9a9459d4db0bd8a08f13a0f1ec6e');
    expect(REGISTRY.hub.seo.indexNowKey).toBe('339dab142e51883ae3a2c7e4737254e4');
  });

  it.each(SITE_IDS.flatMap((build) => SITE_IDS.map((owner) => [build, owner] as const)))('%s build, key file of %s', (build, owner) => {
    const file = indexNowKeyFile(owner)!;
    if (build === owner) expect(keyAnswer(build, file)).toBe(`file ${file}`);
    else expect(keyAnswer(build, file)).toBe(`site /sites/${build}${file}`);
  });

  it('a build rewrites exactly the two key files that are not its own, to a path under its own /sites folder', () => {
    for (const build of SITE_IDS) {
      const blocks = keyFileBlocksFor(build);
      expect(blocks.map((b) => b.source).sort()).toEqual(allKeyFiles.filter((f) => f !== indexNowKeyFile(build)).sort());
      for (const b of blocks) expect(b.destination).toBe(`/sites/${build}${b.source}`);
      for (const b of blocks) expect(() => getPathMatch(b.source, { strict: true })).not.toThrow();
    }
    // anime and hub carry them in rewritesFor; kpop's rewritesFor stays empty (the patch adds them in next.config.ts).
    for (const build of ['anime', 'hub'] as const) {
      for (const b of keyFileBlocksFor(build)) expect(rewritesFor(build)).toContainEqual(b);
    }
    expect(rewritesFor('kpop')).toEqual([]);
  });

  it('the destination is a 404 on every build: the kpop guard refuses /sites, the others reach [...rest]', () => {
    expect(isServedSite('kpop', 'kpop')).toBe(false);
    expect(readFileSync(join(APP_DIR, 'sites/[site]/[...rest]/page.tsx'), 'utf8')).toContain('notFound()');
    const layout = readFileSync(join(APP_DIR, 'sites/[site]/layout.tsx'), 'utf8');
    expect(layout).toContain('isServedSite');
    expect(layout).toContain('notFound()');
  });

  it('kpop blocks the two foreign keys by next.config.ts (patch in docs/o1/requests/L1.md until ORCH applies it)', () => {
    const wired = readFileSync(NEXT_CONFIG, 'utf8').includes("keyFileBlocksFor('kpop')");
    const requested = existsSync(REQUEST_L1) && readFileSync(REQUEST_L1, 'utf8').includes("keyFileBlocksFor('kpop')");
    expect(wired || requested, 'neither next.config.ts nor docs/o1/requests/L1.md has the kpop patch').toBe(true);
  });
});

describe('brand files of anime and hub (lane L1, owner decision D-099)', () => {
  // The kpopquiz brand files serve the new sites for now; the root files that are K-pop art, not brand, stay without a copy
  // (the site's 404, never kpop's bytes). The share image and the manifest are the site's own.
  const KPOP_ART = ['/verse-favicon.svg', '/blindtest-header.jpg', '/rabbit-source.webp'];
  // logo-primary.svg is the wordmark of the site (owner, 2026-10-28: the rabbit and Bunnyverse, the rabbit and OtakuQuiz), not kpop's.
  const OWN = ['/og-default.png', '/site.webmanifest', '/logo-primary.svg'];
  const folder = (site: SiteId): string => join(PUBLIC_DIR, 'brand', site);

  it.each(['anime', 'hub'] as const)('%s: every brand file of the root of public/ has a file in public/brand/%s, so none answers a 404', (site) => {
    for (const f of PER_SITE_BRAND_FILES) {
      if (KPOP_ART.includes(f)) expect(() => statSync(join(folder(site), f)), `${site} ${f} must not exist`).toThrow();
      else expect(statSync(join(folder(site), f)).isFile(), `${site} ${f}`).toBe(true);
    }
  });

  // D-133 (owner, 2026-11-27): D-099 no longer applies to the icons and logos of public/brand/hub (the pink rabbit; hub-icons.test.ts holds them to more).
  it('anime: the icons, logos and favicons are kpopquiz\'s bytes, the share image and manifest are not', () => {
    const site = 'anime';
    for (const f of PER_SITE_BRAND_FILES.filter((x) => !KPOP_ART.includes(x) && !OWN.includes(x))) {
      expect(readFileSync(join(folder(site), f)).equals(readFileSync(join(PUBLIC_DIR, f))), `${site} ${f}`).toBe(true);
    }
    expect(readFileSync(join(folder(site), 'og-default.png')).equals(readFileSync(join(PUBLIC_DIR, 'og-default.png')))).toBe(false);
  });

  it('hub: the share image is not kpopquiz\'s (its icons and logos are held by hub-icons.test.ts, D-133)', () => {
    expect(readFileSync(join(folder('hub'), 'og-default.png')).equals(readFileSync(join(PUBLIC_DIR, 'og-default.png')))).toBe(false);
  });

  it.each(['anime', 'hub'] as const)('%s: og-default.png is 1200 by 630 and the manifest names the site and points at existing icons', (site) => {
    const png = readFileSync(join(folder(site), 'og-default.png'));
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
    const manifest = JSON.parse(readFileSync(join(folder(site), 'site.webmanifest'), 'utf8')) as { name: string; short_name: string; description: string; icons: { src: string }[]; start_url: string; scope?: string };
    expect(manifest.name).toBe(REGISTRY[site].brand.name);
    expect(manifest.short_name).toBe(REGISTRY[site].brand.shortName);
    expect(JSON.stringify(manifest)).not.toMatch(/kpop|k-pop/i);
    // Bunnyverse (owner, 2026-10-28): OtakuQuiz lives at bunnyverse.org/anime, so its installed app starts there, stays there,
    // and its icons are the files the anime build answers under /anime (the brand rewrite of rule 3b); the hub keeps the root.
    const base = site === 'anime' ? '/anime' : '';
    expect(manifest.start_url).toBe(base || '/');
    expect(manifest.scope).toBe(base || undefined);
    for (const icon of manifest.icons) {
      expect(icon.src.startsWith(`${base}/`), icon.src).toBe(true);
      const file = icon.src.slice(base.length);
      // lot 4 (the installable hub): the hub's own app icons (public/brand/hub/pwa-*.png) are not root brand files
      const own = site === 'hub' && /^\/brand\/hub\/pwa-[a-z0-9-]+\.png$/.test(icon.src);
      expect(PER_SITE_BRAND_FILES.includes(file) || own, icon.src).toBe(true);
      expect(statSync(own ? join(PUBLIC_DIR, icon.src) : join(folder(site), file)).isFile(), icon.src).toBe(true);
    }
  });

  it.each(['anime', 'hub'] as const)('%s: logo-primary.svg is the wordmark of the site: the kpop rabbit as is, then the name', (site) => {
    const svg = readFileSync(join(folder(site), 'logo-primary.svg'), 'utf8');
    const rabbit = readFileSync(join(PUBLIC_DIR, 'mascot', 'mascot-default.png')).toString('base64');
    expect(svg).toContain(`<title>${REGISTRY[site].brand.name}</title>`);
    expect(svg).toContain(`aria-label="${REGISTRY[site].brand.name}"`);
    expect(svg).toContain(`href="data:image/png;base64,${rabbit}"`);
    expect(svg.replace(rabbit, '')).not.toMatch(/kpop|k-pop|quizz|[\u2013\u2014]/i);
    expect(svg).not.toEqual(readFileSync(join(PUBLIC_DIR, 'logo-primary.svg'), 'utf8'));
  });

  it('the share image of the new sites is generated by e2e/o1/L1/brand-og.mjs, which has the site name and not kpop', () => {
    const script = readFileSync(fileURLToPath(new URL('../../../e2e/o1/L1/brand-og.mjs', import.meta.url)), 'utf8');
    expect(script).toContain("head: 'otaku', tail: 'quiz'");
    expect(script).toContain("head: 'bunny', tail: 'verse'");
    const words = script.slice(script.indexOf('const SITES = {'), script.indexOf('function font('));
    expect(words).not.toMatch(/kpop|k-pop/i);
  });
});

describe('middleware step and the sites/[site] guard', () => {
  const UNKNOWN_ON_BOTH = ['/verse', '/verse/x/studio', '/blind-test/x', '/create-preview', '/unknown', '/q/x',
    '/loginx', '/login/x', '/settingsx', '/adminx'];

  it('the anime build passes every public path to the rewrites and refreshes the session on its protected ones', () => {
    for (const p of ['/', ...UNKNOWN_ON_BOTH, '/sites/anime', '/page-not-found']) expect(middlewareStep('anime', p), `anime ${p}`).toBe('pass');
    for (const p of ['/login', '/settings', '/settings/profile', '/onboarding', '/onboarding/x', '/admin', '/admin/review']) {
      expect(middlewareStep('anime', p), `anime ${p}`).toBe('session');
    }
  });

  it('the hub: its routes pass, its protected ones refresh the session, and every other path is the one answer of an unknown URL (CR-016)', () => {
    for (const p of ['/', '/privacy', '/legal', '/passport', '/u/mina_92', '/directory', '/credits', '/robots.txt', '/sitemap.xml', '/llms.txt', '/api/x', '/auth/confirm']) {
      expect(middlewareStep('hub', p), `hub ${p}`).toBe('pass');
    }
    for (const p of ['/login', '/settings', '/settings/profile']) expect(middlewareStep('hub', p), `hub ${p}`).toBe('session');
    for (const p of UNKNOWN_ON_BOTH) expect(middlewareStep('hub', p), `hub ${p}`).toBe('not-found');
    // R F0 r1 M1: the hub has no /onboarding and no /admin, so they are its 404s, never a 307 to /login. CR-016: and never a 404 of their own.
    for (const p of ['/onboarding', '/onboarding/x', '/admin', '/admin/network', '/admin/review', '/admin/k7q2m/code', '/admin/k7q2m/setup']) {
      expect(middlewareStep('hub', p), `hub ${p}`).toBe('not-found');
    }
    // The rewrite's own target and the /sites paths it goes through pass, or the middleware would rewrite them again and answer a 500.
    for (const p of ['/page-not-found', '/sites/hub/page-not-found', '/sites/anime']) expect(middlewareStep('hub', p), `hub ${p}`).toBe('pass');
  });

  describe('CR-016 takes page paths only: everything else on the hub keeps the step it had before', () => {
    const filesUnder = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? filesUnder(join(dir, e.name)) : [join(dir, e.name)]));

    it('every file of public/, at any depth', () => {
      const files = filesUnder(PUBLIC_DIR).map((f) => f.slice(PUBLIC_DIR.replace(/\/$/, '').length));
      expect(files).toContain('/site.webmanifest');
      const tops = readdirSync(PUBLIC_DIR, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
      expect(tops.length).toBeGreaterThan(0);
      for (const top of tops) expect(files.some((f) => f.startsWith(`/${top}/`)), top).toBe(true);
      for (const f of files) expect(middlewareStep('hub', f), `hub ${f}`).toBe('pass');
    });

    it('every route handler of the hub tree, and the root ones it shares', () => {
      const root = join(APP_DIR, 'sites/[site]');
      const handlers = filesUnder(root).filter((f) => /\/route\.tsx?$/.test(f) && !f.includes('/(anime)/')).map((f) => f.slice(root.length).replace(/\/route\.tsx?$/, ''));
      expect(handlers.sort()).toEqual(['/ads.txt', '/llms.txt', '/robots.txt', '/sitemap-hub.xml', '/sitemap.xml']);
      const api = filesUnder(join(APP_DIR, 'api')).filter((f) => /\/route\.tsx?$/.test(f)).map((f) => f.slice(APP_DIR.length).replace(/\/route\.tsx?$/, ''));
      expect(api.length).toBeGreaterThan(0);
      for (const p of [...handlers, ...api, '/auth/callback', '/auth/confirm']) expect(middlewareStep('hub', p), `hub ${p}`).toBe('pass');
    });

    it('the metadata routes of Next, at the root and hashed, and any file name', () => {
      for (const p of ['/opengraph-image', '/twitter-image', '/icon', '/icon1', '/apple-icon', '/manifest', '/opengraph-image-1a2b3c',
        '/manifest.webmanifest', '/manifest.json', '/icon.png', '/apple-icon.png', '/opengraph-image.png', '/twitter-image.jpg', '/sitemap-hub.xml', '/x/y.woff2', '/nimda.php']) {
        expect(middlewareStep('hub', p), `hub ${p}`).toBe('pass');
      }
    });

    it('the .well-known paths, the Microfrontends ones first', () => {
      for (const p of ['/.well-known/vercel/microfrontends/routing', '/.well-known/vercel/microfrontends/client-config', '/.well-known/vercel/flags',
        '/.well-known/vercel-toolbar', '/.well-known/vercel-auth-redirect', '/.well-known/security.txt', '/.well-known/x']) {
        expect(middlewareStep('hub', p), `hub ${p}`).toBe('pass');
      }
    });

    it('the zone of the child and the framework\'s own paths', () => {
      for (const p of ['/anime', '/anime/', '/anime/q/x', '/anime/admin', '/anime/_next/static/x.js', '/vc-ap-abc/_next/x', '/_next/x', '/_vercel/x', '/__nextjs_font/x']) {
        expect(middlewareStep('hub', p), `hub ${p}`).toBe('pass');
      }
    });

    it('none of these exceptions opens a page path of the admin, or a look-alike', () => {
      for (const p of ['/admin', '/admin/icon', '/admin/manifest', '/admin/opengraph-image', '/admin/.well-known/x', '/admin/anime', '/animex', '/iconx', '/manifestx', '/x/icon']) {
        expect(middlewareStep('hub', p), `hub ${p}`).toBe('not-found');
      }
    });
  });

  it('every page file the hub serves is a route of its map, so CR-016 never turns one into a 404', () => {
    const root = join(dirname(MIDDLEWARE_FILE), 'app/sites/[site]');
    const pages: string[] = [];
    const walk = (dir: string): void => {
      for (const name of readdirSync(dir, { withFileTypes: true })) {
        if (name.isDirectory()) {
          // AD-1: (hub)/door-panel is the internal tree of the one admin, reached through the secret door of the hub middleware only, never by
          // its public path (the next test holds that /door-panel and /admin stay unknown URLs). Skipped here and nowhere else.
          const doorOnly = dir === join(root, '(hub)') && name.name === 'door-panel';
          if (name.name !== '(anime)' && name.name !== '[...rest]' && !doorOnly) walk(join(dir, name.name));
        } else if (name.name === 'page.tsx') {
          pages.push(dir.slice(root.length).split('/').filter((s) => !/^\(.*\)$/.test(s)).map((s) => s.replace(/^\[(.*)\]$/, 'x$1')).join('/') || '/');
        }
      }
    };
    walk(root);
    expect(pages.length).toBeGreaterThanOrEqual(9);
    // The daily games (CR-013) are the only pages closed by a flag. While dailyGuess is off they answer as any unknown URL; on, each public address is in the map.
    // /burrow and /dle-share are internal folders, reached through the rewrites only. Since launch day (2026-11-07, RUNBOOK K8c) the hub's flag is on.
    const closed = new Set([
      '/burrow', '/dle-share/xlocale/xgame/xr', '/kpopdle', '/otakudle', '/otakudle/one-piece', '/otakudle/dragon-ball',
      '/fr/daily', '/fr/kpopdle', '/fr/otakudle', '/fr/otakudle/one-piece', '/fr/otakudle/dragon-ball', '/fr/credits',
    ]);
    for (const p of closed) expect(pages, `closed page ${p}`).toContain(p);
    expect(REGISTRY.hub.features.dailyGuess).toBe(true);
    const internal = new Set(['/burrow', '/dle-share/xlocale/xgame/xr']);
    for (const p of closed) {
      if (internal.has(p)) expect(middlewareStep('hub', p), `hub ${p}`).toBe('not-found');
      else expect(middlewareStep('hub', p), `hub ${p}`).not.toBe('not-found');
    }
    expect(hubRouteAllow({ dailyGuess: true })).toEqual(expect.arrayContaining([
      '/daily', '/kpopdle', '/otakudle', '/otakudle/one-piece', '/otakudle/dragon-ball',
      '/fr/daily', '/fr/kpopdle', '/fr/otakudle', '/fr/otakudle/one-piece', '/fr/otakudle/dragon-ball', '/fr/credits',
    ]));
    // Bunnyverse Cards (lane U) is the second family closed by a flag: NET_CARDS off, its pages answer as any unknown URL; on, each public address is in the map.
    // KpopCards lives under /kpopcards; the old /cards tree is one catch-all page that redirects (308) to it (lib/cards/kc-paths.ts).
    const cards = new Set([
      '/kpopcards', '/kpopcards/open/xtheme', '/kpopcards/collection', '/kpopcards/collection/xgroup', '/kpopcards/c/xnum', '/kpopcards/idol/xname',
      '/kpopcards/missions', '/kpopcards/ranking', '/kpopcards/u/xnickname', '/kpopcards/odds', '/kpopcards/help', '/kpopcards/credits', '/kpopcards/report', '/cards/x[...rest]',
      // CARDS-UPGRADE-1: the invite landing and the wishlist page, closed with the family while NET_CARDS is off
      '/kpopcards/add/xcode', '/kpopcards/wishlist',
    ]);
    for (const p of cards) {
      expect(pages, `cards page ${p}`).toContain(p);
      expect(middlewareStep('hub', p.replace('xtheme', 'all').replace('xgroup', 'twice').replace('xnum', 'BV1-0001').replace('xname', 'jennie').replace('xnickname', 'mingi').replace('xcode', 'ABCD2345').replace('x[...rest]', 'binder')), `hub ${p} with NET_CARDS off`).toBe('not-found');
    }
    expect(hubRouteAllow({ dailyGuess: true }, false)).not.toContain('/kpopcards');
    expect(hubRouteAllow({ dailyGuess: true }, true)).toEqual(expect.arrayContaining(['/kpopcards', '/kpopcards/collection/{group}', '/kpopcards/c/{num}', '/kpopcards/help', '/kpopcards/report', '/kpopcards/add/{code}', '/kpopcards/wishlist', '/cards', '/cards/**']));
    for (const p of pages.filter((q) => !closed.has(q) && !cards.has(q))) expect(middlewareStep('hub', p), `hub ${p}`).not.toBe('not-found');
  });

  it('AD-1: the internal tree of the one admin is no public route of the hub', () => {
    for (const p of ['/admin', '/admin/code', '/admin/setup', '/admin/journal', '/admin/recherche', '/admin/joueurs', '/admin/x',
      '/door-panel', '/door-panel/code', '/door-panel/setup', '/door-panel/journal', '/door-panel/recherche', '/door-panel/x']) {
      expect(middlewareStep('hub', p), `hub ${p}`).toBe('not-found');
    }
    expect(REGISTRY.hub.routes.allow).not.toContain('/admin/**');
    expect(REGISTRY.hub.routes.allow).not.toContain('/door-panel');
    expect(REGISTRY.hub.routes.allow).not.toContain('/door-panel/**');
  });

  it('a session path is a protected path of today\'s middleware and a route of the site', () => {
    // SESSION_PATTERNS is middleware.ts's needsAuth() without the Verse studio: /login itself and
    // every PROTECTED_PATH_PREFIXES entry with what is below it.
    const src = readFileSync(MIDDLEWARE_FILE, 'utf8');
    const listed = /const PROTECTED_PATH_PREFIXES = \[([^\]]*)\]/.exec(src)?.[1] ?? '';
    const prefixes = [...listed.matchAll(/'([^']+)'/g)].map((m) => m[1]);
    expect(prefixes.length).toBeGreaterThan(0);
    expect(src).toContain("if (pathname === '/login') return true;");
    expect([...SESSION_PATTERNS].sort()).toEqual(['/login', ...prefixes.map((p) => `${p}/**`)].sort());
    const flags = { v1: true, v12: true };
    for (const site of ['anime', 'hub'] as const) {
      for (const p of ['/login', '/onboarding', '/onboarding/x', '/settings', '/settings/x', '/admin', '/admin/x', '/me', '/u/x']) {
        expect(isSessionPathFor(site, p), `${site} ${p}`).toBe(
          SESSION_PATTERNS.some((pat) => compileRoutePattern(pat).test(p)) && isKnownRouteFor(site, p, flags),
        );
      }
    }
    expect(isSessionPathFor('kpop', '/login')).toBe(false);
  });

  it('only the build\'s own site is generated and served', () => {
    expect(siteStaticParams('anime')).toEqual([{ site: 'anime' }]);
    expect(siteStaticParams('hub')).toEqual([{ site: 'hub' }]);
    expect(isServedSite('anime', 'anime')).toBe(true);
    expect(isServedSite('hub', 'anime')).toBe(false);
    expect(isServedSite('kpop', 'anime')).toBe(false);
    expect(isServedSite('anime', 'hub')).toBe(false);
  });
});
