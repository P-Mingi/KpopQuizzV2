import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { withMicrofrontends } from '@vercel/microfrontends/next/config';

import type { NextConfig } from 'next';

import { INDEXING_OPEN } from './src/lib/site/indexing';
import { basePathOf } from './src/lib/site/base-path';
import { SITE, SITE_ID, flagOn } from './src/lib/site/registry';
import { afterFilesFor, fallbackFor, keyFileBlocksFor, kpopIconRewrites, redirectsFor, rewritesFor } from './src/lib/site/routing';
import { MFE_APPLICATIONS, cronPathsOf, cronProxyRewrites, deploymentHostNoindexHeaders } from './src/lib/site/zones';
import { buildUxStylesheet, uxStylesheetVersion } from './src/lib/ux-v1/a0/stylesheet';
import { quizGoneRewrites, quizMergeRedirects } from './src/lib/seo/quiz-redirects';
import { privateLaunchHeaders, privateLaunchRewrites, readPrivateLaunch } from './src/lib/private-launch/config';
import { staticGenLoad } from './src/lib/site/static-gen-load';
import { koreanCourseFrom, voiceBlocksFor, voiceHeaders } from './src/lib/learn/korean/gate';

// V12 (NEXT_PUBLIC_UX_V12, default off, and only together with NEXT_PUBLIC_UX_V1: the
// rule of lib/ux-v12.ts, inlined because this file is read before the app).
const on = (v: string | undefined): boolean => v === '1' || v === 'true';
const UX_V12_ON = on(process.env.NEXT_PUBLIC_UX_V1) && on(process.env.NEXT_PUBLIC_UX_V12);

// The Korean course (lib/learn/korean/gate.ts): off, anime or hub, its sound files answer 404.
const VOICE_BLOCKS = voiceBlocksFor(SITE_ID, koreanCourseFrom(process.env.NEXT_PUBLIC_KOREAN_COURSE, on(process.env.NEXT_PUBLIC_UX_V1), SITE_ID));

// The flag-on stylesheet's ?v= (app/layout.tsx): a hash of the very bytes
// /api/ux-v1/a0/styles serves for this build's flags, so its immutable address changes
// whenever the CSS does, deployed from git or from the command line alike.
const UX_CSS_VERSION = uxStylesheetVersion(buildUxStylesheet({ v12: UX_V12_ON }));

// Mission U part B: the Deezer logo is shown only once its file is in the repo
// (public/brand/deezer-logo.svg, added after the owner's OK). Until then the attribution is
// text only and no page requests the file: no 404. Read at build time, from apps/quiz.
const DEEZER_LOGO = existsSync(join(process.cwd(), 'public', 'brand', 'deezer-logo.svg')) ? '1' : '';

// V12 G5: the groups that have a profile set in personality_profiles (read 2026-10-02).
// "Which member are you" is relaunched for these only, and only with the flag on.
const WMA_GROUPS = [
  'aespa', 'ateez', 'blackpink', 'bts', 'enhypen', 'g-i-dle', 'itzy', 'ive',
  'le-sserafim', 'newjeans', 'nmixx', 'seventeen', 'stray-kids', 'twice', 'txt',
];
const WMA = WMA_GROUPS.join('|');

// The headers of the framing policy every page but /embed gets (W4, headers() below) and the noindex of every answer of an anime
// or hub build while it is closed (NET_INDEXING). Functions, so each rule holds its own objects; zoneConfig gives the home of a
// build the same ones.
const frameSelfHeaders = (): { key: string; value: string }[] => [
  { key: 'Content-Security-Policy', value: "frame-ancestors 'self'" },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  // SEO-2 T-10: hygiene headers on every page but /embed (none is a ranking signal).
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
];
// The sources whose answers must never send a referrer (contract apis.md 1.1 rule 2): the sign-in pages, the passport routes and the session read.
const noReferrerRules = (): { source: string; headers: { key: string; value: string }[] }[] =>
  ['/auth/:path*', '/api/passport/:path*', '/api/n/me'].map((source) => ({ source, headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }] }));
const closedHeaders = (): { key: string; value: string }[] => [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }];
// ADMIN-1 (owner, 2026-10-30): every admin page (the two MFA pages included, they live under /admin) and every /api/admin
// answer, a 404 included, is never indexed and never stored (lib/admin/guard.ts ADMIN_RESPONSE_HEADERS, same values).
const adminHeaders = (): { key: string; value: string }[] => [
  { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
  { key: 'Cache-Control', value: 'no-store' },
];

// Private launch (owner, 2026-11-06; src/lib/private-launch/config.ts, docs/launch/o1/PRIVATE-LAUNCH.md): on the hub and anime builds only,
// PRIVATE_LAUNCH on sends every page to the Coming soon page unless the browser holds the cookie of an allowed account. Off (0, false,
// off, no; unset too, except on a production build on Vercel, where unset counts as on) and on the kpop build it adds nothing: the lists
// below are empty and the config is today's. A gate that is on but misconfigured fails closed (everyone gets Coming soon) and says so in
// the build log.
const PRIVATE_LAUNCH = readPrivateLaunch(SITE_ID, process.env);
if (PRIVATE_LAUNCH.on) {
  console.warn(`[private-launch] ${SITE_ID}: the gate is on${PRIVATE_LAUNCH.expected === null ? ', CLOSED FOR EVERYONE' : ''}.`);
  if (PRIVATE_LAUNCH.problem) console.warn(`[private-launch] ${SITE_ID}: ${PRIVATE_LAUNCH.problem}.`);
}

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,
  transpilePackages: ['@kpopquiz/shared'],
  // Build load on the 1 GB database (owner yes 26/12): static generation capped at 4 pages at once, KPQ_STATIC_GEN=default rolls back.
  experimental: { ...staticGenLoad(process.env.KPQ_STATIC_GEN) },
  // V12 (G1 request R7, issue C3-002): the blindtest tracking switch is always inlined, as ''
  // when it is unset, so the legacy blindtest pages drop the tracking import() at build
  // and load no tracking chunk while tracking is off.
  // Run O1: a non-kpop build inlines its resolved site id, so a build set with the server alias
  // SITE_ID alone gives client code the same answer (contract flags-env.md).
  env: {
    NEXT_PUBLIC_BT_TRACKING: process.env.NEXT_PUBLIC_BT_TRACKING ?? '', UX_CSS_VERSION,
    // The Korean course, always inlined like the line above: unset, every import() of a course piece is dropped at build.
    NEXT_PUBLIC_KOREAN_COURSE: process.env.NEXT_PUBLIC_KOREAN_COURSE ?? '', NEXT_PUBLIC_DEEZER_LOGO: DEEZER_LOGO,
    ...(SITE_ID === 'kpop' ? {} : { NEXT_PUBLIC_SITE_ID: SITE_ID }),
  },
  async redirects() {
    // Run O1 (contract routes.md): anime and hub builds drop every kpop redirect.
    const siteRedirects = redirectsFor(SITE_ID);
    if (siteRedirects) return [...siteRedirects];
    const groupSlugs = [
      'bts', 'blackpink', 'stray-kids', 'seventeen', 'twice', 'aespa',
      'newjeans', 'exo', 'g-i-dle', 'ive', 'enhypen', 'ateez', 'itzy',
      'red-velvet', 'le-sserafim', 'txt', 'shinee', 'got7', 'mamamoo',
      'nct', 'general-kpop',
    ];
    // SEO Fix 4: EVERY /group/{slug} permanently (308) redirects to the real
    // 200 hub /{slug}-quiz. Wildcard so it covers all current AND future groups
    // (no hardcoded list to fall out of sync). Runs at the edge before routing,
    // so the legacy src/app/group/[slug] route is no longer needed/reachable.
    const groupRedirect = {
      source: '/group/:slug',
      destination: '/:slug-quiz',
      permanent: true,
    };
    // Legacy "how-well-do-you-know-{group}" URLs -> the same hub.
    const howWellRedirects = groupSlugs.map((slug) => ({
      source: `/how-well-do-you-know-${slug}`,
      destination: `/${slug}-quiz`,
      permanent: true,
    }));
    // Nav unification (B3): Ranks / Hall of Fame -> Leaderboard
    const leaderboardRedirects = [
      { source: '/ranks', destination: '/leaderboard', permanent: true },
      { source: '/hall-of-fame', destination: '/leaderboard', permanent: true },
    ];
    // SEO (fandom-name -> real group hub). "coer" / "coers" is the CORTIS fandom
    // name, NOT a separate group: the quiz /q/are-you-a-real-coer belongs to the
    // Cortis group and the real hub is /cortis-quiz (the #1 hub). /coer-quiz was
    // 404-ing while "coer quiz" intent ranks (pos 4.81). Consolidate the fandom
    // slug onto the real hub. No COER group exists, so no DB row is needed - this
    // is the pure-code path for the "COER hub" item.
    const fandomRedirects = [
      { source: '/coer-quiz', destination: '/cortis-quiz', permanent: true },
    ];
    // REFONTE P1 - the killed features. SEO (owner, 2026-10-15): a 301 only to the exact
    // page that replaces a URL, else 410. Nothing replaces /games, /pt/games, /rankings,
    // /tier-list, /battle, /battle-preview or the /personality index, so none of them is
    // redirected here any more (they all went to /quizzes or a group hub, many URLs to one
    // generic page): the middleware answers them 410, and /games/name-all/<group> and
    // /battle?quiz=<slug> 301 to their exact successor (lib/seo/legacy-urls.ts).
    const refonteRedirects = [
      // Personality ("which member are you"). The pretty /which-* URLs and the
      // /personality/[group] routes carry group intent -> the group hub.
      { source: '/personality/:group', destination: '/:group-quiz', permanent: true },
      { source: '/personality/:group/r/:member', destination: '/:group-quiz', permanent: true },
      // V12 G5: with the flag on, the relaunched groups are left out of this redirect
      // (the rewrite below serves them); every other group keeps its 301 to the hub.
      {
        source: UX_V12_ON ? `/which-:group((?!(?:${WMA})-member-are-you)[^/]+?)-member-are-you` : '/which-:group-member-are-you',
        destination: '/:group-quiz',
        permanent: true,
      },
      { source: '/which-:group-member-are-you/r/:member', destination: '/:group-quiz', permanent: true },
    ];
    // O1 audit 03 P1-9: merged quizzes 301 to the quiz that is kept (lib/seo/quiz-redirects.ts; empty until the owner approves a merge).
    return [groupRedirect, ...howWellRedirects, ...leaderboardRedirects, ...fandomRedirects, ...refonteRedirects, ...quizMergeRedirects()];
  },
  // V12 pretty URLs (requests run/requests/G6.md R1 and run/requests/G5.md R1). Only
  // with both flags on at build; with a flag off there is no rewrite: the Name them all
  // URLs 301 to / in the middleware and the Which member URLs keep their REFONTE 301.
  // A direct hit on /personality/<group> keeps its REFONTE 301 above.
  async rewrites() {
    // COMMUNITY-1 (plan 11.11, lane CMC, asked by ORCH): the community pages live in folders no URL reaches (kpop app/cm-k/community, anime and hub
    // app/sites/[site]/cm/community). Only with NET_COMMUNITY on does /community/** go there; off, no rule exists and every community URL is today's, byte for byte.
    // The internal paths are no route of any map: a direct request to /cm-k/..., /cm/... or /sites/<site>/cm/... answers the unknown-URL 404 of the build (middleware.ts:
    // its explicit /cm-k/ and /cm/ check before middlewareStep; a direct /sites/... path is a 404 on every build, see the /sites/ entry of lib/route-allowlist.ts).
    const communityRewrites = !flagOn(process.env.NET_COMMUNITY) ? [] : [
      // kpop: no catch-all, the public path is rewritten directly. anime and hub: beforeFiles rules run in sequence, so this one comes AFTER the catch-all of rewritesFor and
      // matches the path it left (/sites/<site>/community/**, never a direct /sites/<site>/sites/...).
      SITE_ID === 'kpop'
        ? { source: '/community/:path*', destination: '/cm-k/community/:path*' }
        : { source: `/sites/${SITE_ID}/community/:path*`, destination: `/sites/${SITE_ID}/cm/community/:path*` },
    ];
    // Run O1 (contract routes.md): an anime or hub build sends every public path to its pages
    // under app/sites/<site>/ before the filesystem is read, and what no public file or handler
    // serves to the same pages after it, so no kpop page can answer.
    if (SITE_ID !== 'kpop') {
      // The private launch rules come last: they match the paths the site's own rules leave (empty with the gate off).
      return {
        beforeFiles: [...rewritesFor(SITE_ID), ...VOICE_BLOCKS, ...communityRewrites, ...privateLaunchRewrites(SITE_ID, PRIVATE_LAUNCH)],
        afterFiles: [...afterFilesFor(SITE_ID)],
        fallback: [...fallbackFor(SITE_ID)],
      };
    }
    // Run O1 (lane L1): kpopquiz.org answers its own IndexNow key file only; the other two key files of public/ are its 404.
    // The V12 pretty URLs below stay afterFiles rules, as the plain array they were.
    const indexNowBlocks = [...keyFileBlocksFor('kpop')];
    const v12Rewrites = !UX_V12_ON ? [] : [
      {
        source: '/:group(bts|blackpink|stray-kids|twice|aespa|newjeans|seventeen|exo|g-i-dle|ive|le-sserafim|red-velvet|ateez|enhypen|txt|itzy|shinee|illit|cortis|katseye|babymonster|hearts2hearts)-name-all-members',
        destination: '/name-all/:group?via=pretty',
      },
      { source: `/which-:group(${WMA})-member-are-you`, destination: '/personality/:group' },
    ];
    // Its icons are its own (public/brand/kpop/), at the same addresses; the root files stay the bytes anime and hub copy.
    // O1 audit 03 P2-4: a quiz removed with no successor answers 410 (lib/seo/quiz-redirects.ts; empty until the owner lists one).
    return { beforeFiles: [...communityRewrites, ...indexNowBlocks, ...kpopIconRewrites(), ...quizGoneRewrites(), ...VOICE_BLOCKS], afterFiles: v12Rewrites };
  },
  images: {
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200],
    imageSizes: [32, 48, 64, 96, 128, 220],
    minimumCacheTTL: 31536000,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.supabase.co',
        pathname: '/storage/v1/object/public/**',
      },
      {
        protocol: 'https',
        hostname: 'i.pinimg.com',
      },
      {
        // Cover Art Archive covers by MBID (see src/lib/image-hosts.ts for the
        // gate rationale; keep the two lists in sync).
        protocol: 'https',
        hostname: 'coverartarchive.org',
      },
      {
        // Deezer public image CDN (see src/lib/image-hosts.ts).
        protocol: 'https',
        hostname: 'cdn-images.dzcdn.net',
      },
      {
        protocol: 'https',
        hostname: 'lh3.googleusercontent.com',
      },
      {
        // Group logos stored on Google Drive (drive.google.com/thumbnail?id=...).
        // Drive sometimes 302s to lh3.googleusercontent.com, which is listed above.
        protocol: 'https',
        hostname: 'drive.google.com',
      },
      {
        protocol: 'https',
        hostname: 'cdn.discordapp.com',
      },
      {
        protocol: 'https',
        hostname: 'i.ytimg.com',
      },
    ],
  },

  // W4 - framing policy, set deliberately because the site had NO anti-clickjacking
  // header at all before this.
  //
  //   /embed/*      frameable by anyone. That is the product: partners put the widget
  //                 on their own pages. The page reads no cookies and exposes no user
  //                 data, so framing it is safe.
  //   everything    frame-ancestors 'self' + X-Frame-Options SAMEORIGIN. The rest of
  //   else          the site is now explicitly NOT frameable by third parties, which
  //                 it previously was by omission.
  //
  // Order matters: the more specific /embed rule is listed first.
  async headers() {
    return [
      // Run O1, lane C3: an anime or hub build is closed to search engines until NET_INDEXING=1 (lib/site/indexing.ts):
      // every answer but robots.txt and sitemap.xml says noindex, nofollow. The kpop build never gets this entry.
      ...(INDEXING_OPEN ? [] : [{
        source: '/((?!robots\\.txt|sitemap\\.xml).*)',
        headers: closedHeaders(),
      }]),
      {
        source: '/embed/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: 'frame-ancestors *' },
        ],
      },
      // The course's sound files are never indexed, switch on or off (anime and hub answer 404 for them).
      ...(SITE_ID === 'kpop' ? voiceHeaders() : []),
      { source: '/admin', headers: adminHeaders() },
      { source: '/admin/:path*', headers: adminHeaders() },
      { source: '/api/admin/:path*', headers: adminHeaders() },
      {
        // Everything EXCEPT /embed. Next applies every matching rule, so a plain
        // '/:path*' here also matched /embed and the restrictive value won: the
        // widget was unframeable, which is the one thing it must not be. The
        // negative lookahead keeps the two policies from overlapping at all.
        source: '/((?!embed/).*)',
        headers: frameSelfHeaders(),
      },
      // SEO-2 T-10: the passport, sign-in and session answers keep Referrer-Policy: no-referrer (docs/o1/contracts/apis.md 1.1 rule 2); their routes set it
      // themselves, and these rules come after the one above so that a later matching rule wins whatever order the platform applies them in.
      ...noReferrerRules(),
      // COMMUNITY-1 (plan 17.10, lane CMC, committed by ORCH): the community pages keep the frame policy and forbid any video from another origin
      // (GIFs are loaded through our own /api/community/gifs/m/ route, never from a provider). Listed after the general rule so these values win
      // for their paths. On the anime build the base path is added by Next ('/anime/community'). No img-src change, nothing added for any GIF host.
      // Only with NET_COMMUNITY on: off, the legacy /community pages and every header list are today's, value for value (zones.test.ts).
      ...(flagOn(process.env.NET_COMMUNITY) ? [
        { source: '/community', headers: [{ key: 'Content-Security-Policy', value: "frame-ancestors 'self'; media-src 'self'" }] },
        { source: '/community/:path*', headers: [{ key: 'Content-Security-Policy', value: "frame-ancestors 'self'; media-src 'self'" }] },
        // The media proxy answers a still or a loop, never a document: nothing may load or run from it.
        { source: '/api/community/gifs/m/:path*', headers: [{ key: 'Content-Security-Policy', value: "default-src 'none'; sandbox" }] },
      ] : []),
    ];
  },
};

// Bunnyverse (owner, 2026-10-28; docs/launch/o1/ARCHITECTURE-BUNNYVERSE.md): bunnyverse.org is the hub, bunnyverse.org/anime is
// OtakuQuiz, one domain served by a Vercel Microfrontends group (default application `fandomverse`, child `otakuquiz`,
// apps/quiz/microfrontends.json). The kpop build is in no group and exports the object above, untouched. The hub and the anime
// builds add, on top of it:
//   - basePath: the path of the site's registry url ('/anime' for https://bunnyverse.org/anime, nothing for the hub). Next then
//     serves every page, handler, public file and /_next asset of the build under it; its rewrites, headers and middleware
//     matcher are prefixed with it;
//   - X-Robots-Tag noindex on the *.vercel.app hosts of a production build, and on every host of a preview or development build
//     (lib/site/zones.ts deploymentHostNoindexHeaders); never on bunnyverse.org or another domain of a production build;
//   - a header rule for the home of the build ('/', which Next turns into the base path), with the headers of every other page;
//   - on a build with a base path, the cron paths of the shared vercel.json proxied to the site's own URL (zones.ts);
//   - withMicrofrontends: it checks microfrontends.json at build time and wires the local proxy. The anime build skips its asset
//     prefix and its asset rewrites: the base path already gives every asset of the build a path that Vercel routes to it, and
//     the package does not support a basePath with its own prefix (docs, quickstart).
const ZONE_BASE_PATH = SITE_ID === 'kpop' ? '' : basePathOf(SITE.url);

// The cron paths of vercel.json (apps/quiz, the Root Directory of the three projects), read by the hub and anime builds only
// (zoneConfig). A file that cannot be read or is not valid fails the build with its name (cronPathsOf), never a build without
// its cron proxies. The kpop build never calls this.
function cronPaths(): string[] {
  const file = join(process.cwd(), 'vercel.json');
  let text: string;
  try {
    text = readFileSync(file, 'utf8');
  } catch (err) {
    throw new Error(`Cannot read ${file} (${(err as Error).message}). The ${SITE_ID} build proxies the crons of vercel.json: build from apps/quiz.`);
  }
  return cronPathsOf(text, file);
}

function zoneConfig(base: NextConfig): NextConfig {
  const baseHeaders = base.headers!;
  const baseRewrites = base.rewrites!;
  const crons = cronProxyRewrites(SITE, cronPaths());
  return {
    ...base,
    ...(ZONE_BASE_PATH ? { basePath: ZONE_BASE_PATH } : {}),
    async headers() {
      const deploymentHosts = deploymentHostNoindexHeaders(process.env.VERCEL_ENV)
        .map((r) => ({ source: r.source, ...(r.has ? { has: [...r.has] } : {}), headers: [...r.headers] }));
      // The home of the build. Next prefixes each header source with the base path: '/((?!embed/).*)' becomes
      // '/anime/((?!embed/).*)', which needs a slash after /anime, so the home (/anime, the URL Next serves) matched neither the
      // framing rule nor the closed rule. A source '/' becomes the base path itself ('/anime'; '/' on the hub, where both rules
      // already match it and this one repeats the same values). zones.test.ts compares the home with the other pages through
      // Next's own route processing.
      const home = { source: '/', headers: [...(INDEXING_OPEN ? [] : closedHeaders()), ...frameSelfHeaders()] };
      // Private launch: noindex, nofollow on every answer to a browser without the cookie (empty with the gate off).
      // SEO-2 A3-09: the five French pages of bunnyverse.org (/fr/daily, /fr/kpopdle, /fr/otakudle and its two series) serve HTML with lang="en"
      // (the root layout is shared and static), so the response says French too. The hub build only: the anime build is under /anime, the kpop build
      // never reaches this function.
      const french = SITE_ID === 'hub' ? [{ source: '/fr/:path*', headers: [{ key: 'Content-Language', value: 'fr' }] }] : [];
      return [...deploymentHosts, ...await baseHeaders(), home, ...french, ...privateLaunchHeaders(SITE_ID, PRIVATE_LAUNCH)];
    },
    async rewrites() {
      const r = await baseRewrites();
      if (Array.isArray(r)) return { beforeFiles: [...crons], afterFiles: r, fallback: [] };
      return { ...r, beforeFiles: [...crons, ...(r.beforeFiles ?? [])] };
    },
  };
}

export default SITE_ID === 'kpop'
  ? nextConfig
  : withMicrofrontends(zoneConfig(nextConfig), {
    appName: MFE_APPLICATIONS[SITE_ID]!,
    ...(ZONE_BASE_PATH ? { skipTransforms: ['assetPrefix', 'rewrites'] as ('assetPrefix' | 'rewrites')[] } : {}),
  });
