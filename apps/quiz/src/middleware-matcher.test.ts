import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { describe, it, expect } from 'vitest';

import { isKnownRoute, isKnownRouteWith, UX_V12_ROUTES } from '@/lib/route-allowlist';

// The middleware matcher (src/middleware.ts) gates which requests INVOKE the
// middleware function. Next requires it to be an inline literal, so this test
// re-declares the exact same pattern, asserts it is byte-identical to what ships
// (drift guard), then proves the path matrix: known cached page prefixes are
// EXCLUDED (middleware skipped, no invocation), while verse/auth/redirect paths
// and genuinely unknown paths still MATCH (middleware runs, behaviour kept).
//
// REFONTE P1: the games, tier-list, rankings, battle and personality prefixes were
// removed from BOTH this matcher exclusion and the allowlist. Requests to them now
// MATCH the matcher (middleware runs and 301s them via the unknown-route rule, or
// the next.config redirect that runs before middleware catches them first). `g/`
// stays excluded: /g/[slug] (blind test) is a kept cached page.

const MATCHER =
  '/((?!learn/voice/|api/|_next/static|_next/image|_next/data|favicon.ico|apple-touch-icon.png|sitemap.xml|robots.txt|q/|g/|s/|u/|quiz/|group/|embed/|(?:quizzes|blindtest|leaderboard|trivia|articles|data|groups|trending|new|most-liked|build|search|profile|me|notifications|news|stats|create|guess-the-kpop-idol|kpop-true-or-false|easy-kpop-quizzes|hard-kpop-quizzes|kpop-quiz-2026|terms|privacy|legal|dmca|about|faq|contact|daily)(?:/|$)|[^/]+-(?:quiz|trivia)(?:/|$)|(?!admin/).*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|webmanifest|woff2)$|$).*)';

// Next compiles the matcher string into a regex that tests the pathname.
const re = new RegExp('^' + MATCHER + '$');
const runsMiddleware = (path: string): boolean => re.test(path);

describe('middleware matcher (drift guard)', () => {
  it('ships the same exclusion signature in middleware.ts', () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const src = readFileSync(join(here, 'middleware.ts'), 'utf8');
    // Distinctive, backslash-free slices of the pattern (avoids source-vs-runtime
    // escaping noise). If the exclude list is edited without updating this test's
    // MATCHER, one of these drifts and the matrix below stops proving the shipped
    // behaviour.
    expect(src).toContain('q/|g/|s/|u/|quiz/|group/|embed/|(?:quizzes|blindtest|leaderboard|trivia');
    expect(src).toContain('|create|guess-the-kpop-idol|kpop-true-or-false');
    expect(src).toContain('[^/]+-(?:quiz|trivia)(?:/|$)');
    expect(src).toContain('|(?!admin/).*');
    // The killed prefixes must NOT reappear as matcher exclusions.
    expect(src).not.toContain('|games|');
    expect(src).not.toContain('tier-list|');
    expect(src).not.toContain('|rankings|');
    expect(src).not.toContain('|battle|');
    expect(src).not.toContain('|personality|');
  });
});

describe('middleware matcher: excluded (skipped) cached page prefixes', () => {
  const skip = [
    '/', // home
    '/learn/voice/s-c0ac.mp3', // the course's sound files: the middleware never runs for them
    '/q/seventeen-true-or-false',
    '/quizzes', '/quizzes/popular-today',
    '/blindtest', '/blindtest/group-bts',
    '/leaderboard',
    '/trivia',
    '/bts-quiz', '/le-sserafim-quiz', '/twice-trivia', // generated group pages
    '/g/abc123', '/s/xyz', '/u/someone', '/quiz/123/edit', '/group/bts', '/embed/q/slug',
    '/create',
    '/faq', '/about', '/terms', '/privacy', '/legal', '/dmca', '/contact', '/search',
    '/articles/knowledge-report', '/data/pulse', '/me', '/notifications', '/profile',
    '/daily', '/new', '/trending', '/most-liked', '/build/slug', '/news', '/stats', '/groups',
    '/guess-the-kpop-idol', '/kpop-true-or-false', '/easy-kpop-quizzes', '/hard-kpop-quizzes', '/kpop-quiz-2026',
  ];
  for (const p of skip) {
    it(`skips ${p}`, () => expect(runsMiddleware(p)).toBe(false));
  }
});

describe('middleware matcher: a file extension under /admin/ is no way around the lock (ADMIN-1)', () => {
  for (const p of ['/admin/songs/x.png', '/admin/x.txt', '/admin/a.b/c.ico', '/admin/k7q2m/code.svg']) {
    it(`runs ${p}`, () => expect(runsMiddleware(p)).toBe(true));
  }
  for (const p of ['/og-default.png', '/brand/kpop/logo.svg', '/x/admin/y.png', '/administrator/x.png', '/admin.png']) {
    it(`still skips ${p}`, () => expect(runsMiddleware(p)).toBe(false));
  }
});

describe('middleware matcher: still runs where runtime logic is needed', () => {
  const run = [
    // verse gate
    '/verse', '/verse/bts', '/verse/bts/studio',
    // protected auth
    '/login', '/onboarding', '/onboarding/step', '/settings', '/settings/profile', '/admin', '/admin/reports',
    // retired legacy 301s handled in middleware
    '/blind-test', '/blind-test/sample', '/create-preview', '/create-preview/x',
    // REFONTE P1 killed routes: no longer excluded, so they MATCH and reach either
    // the next.config redirect (first) or the unknown-route 301 in middleware.
    '/games', '/games/sort-it', '/games/this-or-that/all', '/games/name-all/bts',
    '/tier-list', '/tier-list/new', '/tier-list/subject/bts/visual', '/tier-list/l/some-list',
    '/rankings', '/rankings/bts/best-song', '/battle', '/battle-preview',
    '/personality/bts', '/personality/bts/r/jimin',
    '/which-bts-member-are-you', '/which-le-sserafim-member-are-you/r/chaewon',
    // unknown paths -> 301 to home
    '/q', '/g', '/zzz-unknown', '/random/deep/path', '/totally-made-up',
    // other runtime-kept
    '/banned', '/auth/callback',
  ];
  for (const p of run) {
    it(`runs ${p}`, () => expect(runsMiddleware(p)).toBe(true));
  }
});

describe('middleware matcher subset property: every skipped page is a known route', () => {
  // The invariant (PR #24 discipline): the matcher only skips middleware for paths
  // the allowlist already knows. A path excluded here but UNKNOWN to isKnownRoute
  // would never get the unknown-route 301 - it would 404 instead. REFONTE P1 kept
  // this true by removing the killed prefixes from BOTH lists together.
  const skippedPages = [
    '/', '/q/x', '/quizzes', '/blindtest', '/leaderboard', '/trivia', '/g/abc',
    '/bts-quiz', '/twice-trivia', '/create', '/search', '/me', '/notifications',
    '/profile', '/daily', '/new', '/trending', '/most-liked', '/news', '/stats',
    '/groups', '/data/pulse', '/articles/x', '/build/slug',
  ];
  for (const p of skippedPages) {
    it(`${p} is excluded AND known`, () => {
      expect(runsMiddleware(p)).toBe(false);
      expect(isKnownRoute(p)).toBe(true);
    });
  }
});

describe('middleware matcher subset property: killed routes are neither excluded nor known', () => {
  // The mirror of the invariant: the removed features run middleware (not excluded)
  // and are NOT known routes, so the unknown-route 301 fires for anything the
  // next.config redirects miss. /tier-list/l/ is the one exception kept known (its
  // resolver route lives there); it is listed in the `run` matrix above.
  const killed = ['/games', '/tier-list', '/tier-list/new', '/rankings', '/battle', '/personality/bts'];
  for (const p of killed) {
    it(`${p} runs middleware and is not a known route`, () => {
      expect(runsMiddleware(p)).toBe(true);
      expect(isKnownRoute(p)).toBe(false);
    });
  }
});

describe('middleware matcher: assets and api never run', () => {
  for (const p of ['/api/auth/me', '/_next/static/chunk.js', '/favicon.ico', '/sitemap.xml', '/robots.txt', '/logo.png', '/x.svg', '/site.webmanifest', '/fonts/Inter-latin.woff2']) {
    it(`skips ${p}`, () => expect(runsMiddleware(p)).toBe(false));
  }
});

describe('V12 routes: known only with both flags on', () => {
  const OFF = { v1: false, v12: false };
  const V11 = { v1: true, v12: false };
  const V12_ALONE = { v1: false, v12: true };
  const BOTH = { v1: true, v12: true };
  const V12_PATHS = [
    '/live', '/live/ABC123', '/join', '/join/ABC123', '/creators', '/guess-the-kpop-song',
    '/fr/blind-test-kpop', '/es/adivina-la-cancion-kpop', '/id/tebak-lagu-kpop',
    '/personality/stray-kids', '/name-all/stray-kids',
    '/stray-kids-name-all-members', '/which-stray-kids-member-are-you',
  ];

  it('every v12 path is unknown unless both flags are on', () => {
    for (const p of V12_PATHS) {
      expect(isKnownRouteWith(p, OFF), p).toBe(false);
      expect(isKnownRouteWith(p, V11), p).toBe(false);
      expect(isKnownRouteWith(p, V12_ALONE), p).toBe(false);
      expect(isKnownRouteWith(p, BOTH), p).toBe(true);
    }
  });

  it('the suffix rules need a group and a single segment', () => {
    for (const p of ['/-name-all-members', '/which--member-are-you', '/which-member-are-you',
      '/x/stray-kids-name-all-members', '/which-stray-kids-member-are-you/r/felix', '/stray-kids-name-all']) {
      expect(isKnownRouteWith(p, BOTH), p).toBe(false);
    }
  });

  it('the v11 flag-only routes still open with NEXT_PUBLIC_UX_V1 alone', () => {
    for (const p of ['/community', '/ux-v1/kit']) {
      expect(isKnownRouteWith(p, OFF), p).toBe(false);
      expect(isKnownRouteWith(p, V11), p).toBe(true);
      expect(isKnownRouteWith(p, BOTH), p).toBe(true);
    }
  });

  it('existing routes do not depend on the flags', () => {
    for (const p of ['/', '/bts-quiz', '/twice-trivia', '/blindtest', '/blindtest/kpop-hits-2025',
      '/quizzes', '/kpop-demon-hunters-quiz']) {
      for (const f of [OFF, V11, BOTH]) expect(isKnownRouteWith(p, f), p).toBe(true);
    }
    // The Portuguese mirror was retired on 2026-10-23 (owner): /pt pages are no longer routes
    // (the middleware 301s each former page to its English page before this check).
    for (const p of ['/games', '/fr', '/idols', '/frances', '/pt', '/pt/blindtest', '/pt/quizzes']) {
      for (const f of [OFF, V11, BOTH]) expect(isKnownRouteWith(p, f), p).toBe(false);
    }
  });

  it('no v12 prefix shadows an existing known route', () => {
    for (const r of UX_V12_ROUTES) expect(isKnownRouteWith(r, OFF), r).toBe(false);
  });

  it('isKnownRoute follows the build flags', () => {
    const v1 = process.env.NEXT_PUBLIC_UX_V1 === '1' || process.env.NEXT_PUBLIC_UX_V1 === 'true';
    const v12 = v1 && (process.env.NEXT_PUBLIC_UX_V12 === '1' || process.env.NEXT_PUBLIC_UX_V12 === 'true');
    for (const p of [...V12_PATHS, '/community', '/bts-quiz']) {
      expect(isKnownRoute(p), p).toBe(isKnownRouteWith(p, { v1, v12 }));
    }
  });
});

describe('SOCIAL-1 S1d: a .xml feed runs the middleware and comes out as itself (kq-seo-lead)', () => {
  it('runs /feeds/pinterest/bts-quiz.xml, a known route that is no file of public/', () => {
    expect(runsMiddleware('/feeds/pinterest/bts-quiz.xml')).toBe(true);
    expect(isKnownRoute('/feeds/pinterest/bts-quiz.xml')).toBe(true);
  });
});
