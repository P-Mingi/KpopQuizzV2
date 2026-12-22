import { getPathMatch } from 'next/dist/shared/lib/router/utils/path-match';
import { describe, expect, it } from 'vitest';

import nextConfig from '../../../next.config';
import { NAME_ALL_GROUPS, SOURCED_LINEUP_GROUPS, hasStaticNameAllPage } from '@/lib/name-all/spellings';
import { prettyPath } from '@/lib/name-all/round';
import { isKnownRouteWith } from '@/lib/route-allowlist';
import {
  CLICKED_LEGACY_REDIRECTS, LEGACY_GROUP_ALIASES, LEGACY_NAME_ALL_PREFIX, RETIRED_FAMILIES, RETIRED_PAGES, battleQuizSlug, clickedLegacyAnswer, legacyAnswer,
  legacyNameAllAnswer, retiredFeatureAnswer, PORTUGUESE_PAGES, portugueseAnswer,
  BLINDTEST_PATH, LEGACY_BLIND_TEST_HANDLER, LEGACY_BLIND_TEST_PATH, LEGACY_PATH_HEADER, LEGACY_SEARCH_HEADER,
  battleQuizRef, blindTestAnswer,
} from './legacy-urls';

// SEO (owner, 2026-10-14): the retired URLs Bing reported (docs/seo/bing-2026-10-14,
// FailingUrls.csv) get a 301 to their exact successor or a 410, never /quizzes.

const LIVE = true; // the V12 pretty URLs are served (production, flags on)
const BOTH = { v1: true, v12: true };

/** The 16 /games/name-all URLs of Bing's FailingUrls.csv (2026-10-14), with their answer. */
const BING_FAILING: Array<[string, string | 410]> = [
  ['name-all-aespa', '/aespa-name-all-members'],
  ['name-all-gidle', '/g-i-dle-name-all-members'],
  ['name-all-nmixx', 410], // NMIXX has no Name them all page
  ['name-top-10-blackpink-songs', 410],
  ['name-top-10-skz-songs', 410],
  ['name-top-10-bts-songs', 410],
  ['name-top-10-4th-gen-bg-songs', 410],
  ['name-all-4th-gen-gg', 410],
  ['name-all-4th-gen-bg', 410],
  ['name-all-4th-gen-groups', 410],
  ['name-all-3rd-gen-groups', 410],
  ['name-all-2nd-gen-groups', 410],
  ['name-songs-born-pink', 410],
  ['name-songs-the-album-bp', 410],
  ['name-songs-fml', 410],
  ['name-songs-oddinary', 410],
];

/** Every slug the two removed seed scripts created (git 1c46be8 and 526364d^). */
const SEEDED_GROUP_GAMES: Array<[string, string | 410]> = [
  ['name-all-bts', '/bts-name-all-members'],
  ['name-all-blackpink', '/blackpink-name-all-members'],
  ['name-all-twice', '/twice-name-all-members'],
  ['name-all-stray-kids', '/stray-kids-name-all-members'],
  ['name-all-seventeen', '/seventeen-name-all-members'],
  ['name-all-aespa', '/aespa-name-all-members'],
  ['name-all-newjeans', '/newjeans-name-all-members'],
  ['name-all-ive', '/ive-name-all-members'],
  ['name-all-le-sserafim', '/le-sserafim-name-all-members'],
  ['name-all-exo', '/exo-name-all-members'],
  ['name-all-enhypen', '/enhypen-name-all-members'],
  ['name-all-txt', '/txt-name-all-members'],
  ['name-all-ateez', '/ateez-name-all-members'],
  ['name-all-red-velvet', '/red-velvet-name-all-members'],
  ['name-all-itzy', '/itzy-name-all-members'],
  ['name-all-gidle', '/g-i-dle-name-all-members'],
  ['name-all-shinee', '/shinee-name-all-members'],
  // KQ1-02: BABYMONSTER's page depends on the database (KQ-FIX-1-P10.sql), and the middleware never reads it, so this family has no 301 to it:
  // the one URL with clicks goes to the hub (CLICKED_LEGACY_REDIRECTS, owner 2026-11-09, pinned in the "retired URLs with clicks" block below).
  ['name-all-babymonster', 410],
  // No page: NCT has none (owner decision, lib/name-all/spellings.ts), the others never had one.
  ['name-all-nct-127', 410],
  ['name-all-nct-dream', 410],
  ['name-all-nmixx', 410],
  ['name-all-got7', 410],
  ['name-all-mamamoo', 410],
  ['name-all-treasure', 410],
];
const SEEDED_OTHER_GAMES = [
  'name-all-4th-gen-groups', 'name-all-3rd-gen-groups', 'name-all-2nd-gen-groups', 'name-all-4th-gen-gg',
  'name-all-4th-gen-bg', 'name-20-gg-idols', 'name-30-bg-idols', 'name-15-4th-gen-gg-idols',
  'name-15-4th-gen-bg-idols', 'name-songs-mots7', 'name-songs-the-album-bp', 'name-songs-born-pink',
  'name-songs-oddinary', 'name-songs-fml', 'name-songs-my-world-aespa', 'name-songs-ive-ive',
  'name-songs-maxident', 'name-top-10-blackpink-songs', 'name-top-10-bts-songs', 'name-top-5-aespa-songs',
  'name-top-10-skz-songs', 'name-top-10-twice-songs', 'name-top-5-newjeans-songs', 'name-top-10-svt-songs',
  'name-top-10-4th-gen-gg-songs', 'name-top-10-4th-gen-bg-songs',
];

const answer = (slug: string, live = LIVE) => legacyNameAllAnswer(`${LEGACY_NAME_ALL_PREFIX}/${slug}`, live);
const expected = (to: string | 410) => (to === 410 ? { status: 410 } : { status: 301, location: to });

describe('/games/name-all: exact successor or 410', () => {
  it.each(BING_FAILING)('Bing URL %s', (slug, to) => {
    expect(answer(slug)).toEqual(expected(to));
  });

  it.each(SEEDED_GROUP_GAMES)('seeded group game %s', (slug, to) => {
    expect(answer(slug)).toEqual(expected(to));
  });

  it.each(SEEDED_OTHER_GAMES)('generation, song and idol game %s is gone', (slug) => {
    expect(answer(slug)).toEqual({ status: 410 });
  });

  it('every group with a Name them all page is reached from name-all-<group>', () => {
    for (const g of NAME_ALL_GROUPS.filter(hasStaticNameAllPage)) expect(answer(`name-all-${g}`)).toEqual({ status: 301, location: prettyPath(g) });
  });

  // KQ1-02: the five sourced groups have a page only when the database holds their whole line-up, which the middleware cannot know.
  it('a sourced group never gets a 301 to a page that may answer 404: 410, or the hub for the URL with clicks', () => {
    expect([...SOURCED_LINEUP_GROUPS].sort()).toEqual(['babymonster', 'cortis', 'hearts2hearts', 'illit', 'katseye']);
    for (const g of SOURCED_LINEUP_GROUPS) {
      expect(answer(`name-all-${g}`), g).toEqual({ status: 410 });
      expect(legacyNameAllAnswer(`${LEGACY_NAME_ALL_PREFIX}/name-all-${g}`, false), g).toEqual({ status: 410 });
    }
    expect(legacyAnswer(`${LEGACY_NAME_ALL_PREFIX}/name-all-babymonster`, LIVE)).toEqual({ status: 301, location: '/babymonster-quiz' });
    expect(legacyAnswer(`${LEGACY_NAME_ALL_PREFIX}/name-all-illit`, LIVE)).toEqual({ status: 410 });
  });

  it('every alias lands on a real Name them all group, and only through name-all-<alias>', () => {
    for (const [alias, group] of Object.entries(LEGACY_GROUP_ALIASES)) {
      expect(NAME_ALL_GROUPS as readonly string[], alias).toContain(group);
      expect(answer(`name-all-${alias}`)).toEqual({ status: 301, location: prettyPath(group) });
    }
  });

  it('the old hub, unknown slugs and deeper paths are gone, never sent to a generic page', () => {
    expect(legacyNameAllAnswer(LEGACY_NAME_ALL_PREFIX, LIVE)).toEqual({ status: 410 });
    for (const slug of ['', 'bts', 'name-all-', 'name-all-made-up-group', 'name-all-aespa/x', 'name-all-Aespa', 'name-all-bts-members']) {
      expect(answer(slug), slug).toEqual({ status: 410 });
    }
  });

  it('with the V12 flags off the pretty pages do not exist, so every URL is 410', () => {
    for (const [slug] of [...BING_FAILING, ...SEEDED_GROUP_GAMES]) expect(answer(slug, false)).toEqual({ status: 410 });
  });

  it('leaves every other path alone', () => {
    for (const p of ['/', '/games', '/games/sort-it', '/games/name-allx', '/games/name-them-all/name-all-kpop-groups',
      '/name-all/bts', '/bts-name-all-members', '/q/name-all-aespa']) {
      expect(legacyNameAllAnswer(p, LIVE), p).toBeNull();
    }
  });

  it('no chain: every target is a served URL that no redirect touches', async () => {
    const redirects = await nextConfig.redirects!();
    for (const g of NAME_ALL_GROUPS) {
      const to = prettyPath(g);
      expect(isKnownRouteWith(to, BOTH), to).toBe(true);
      expect(legacyNameAllAnswer(to, LIVE), to).toBeNull();
      expect(redirects.some((r) => getPathMatch(r.source)(to) !== false), to).toBe(false);
    }
  });
});

/**
 * Every URL shape the retired features served before REFONTE P1 (526364d^, app/ and
 * app/(site)/), the duel rooms of the older app/battle tree, and the URLs the old
 * next.config redirects and the e2e matrix named. Owner (2026-10-15): nothing replaces
 * them, so each answers 410, never /quizzes, a group hub or the home page.
 */
const RETIRED_URLS = [
  '/games',
  '/games/sort-it', '/games/sort-it/bts-debut-order',
  '/games/match-up', '/games/match-up/bts-members',
  '/games/name-them-all', '/games/name-them-all/name-all-kpop-groups',
  '/games/name-them-all/name-all-3rd-gen-groups', '/games/name-them-all/name-all-4th-gen-groups',
  '/games/this-or-that', '/games/this-or-that/all', '/games/this-or-that/bts-songs',
  '/games/name-allx', '/games/made-up-game',
  '/pt/games', '/pt/games/x',
  '/rankings', '/rankings/bts', '/rankings/bts/best-song', '/rankings/twice/best-member',
  '/tier-list', '/tier-list/new', '/tier-list/create', '/tier-list/share',
  '/tier-list/mine/abc', '/tier-list/subject/bts/visual', '/tier-list/subject/bts',
  '/tier-list/l/some-list', '/tier-list/l/does-not-exist-xyz',
  '/battle', '/battle/abc', '/battle/create', '/battle/join', '/battle/questions', '/battle/questions/new',
  '/battle/r/ABC123', '/battle/r/ABC123/guest',
  '/battle-preview', '/battle-preview/x',
  '/personality',
];

describe('retired features: 410, never a generic page (owner, 2026-10-15)', () => {
  // Owner, 2026-11-09: the retired URLs that still earned clicks (CLICKED_LEGACY_REDIRECTS, below) answer their 301 first; their
  // families stay 410 (retiredFeatureAnswer is unchanged for every URL of the list).
  it.each(RETIRED_URLS)('%s answers 410 (or its clicked 301)', (p) => {
    expect(retiredFeatureAnswer(p)).toEqual({ status: 410 });
    const clicked = CLICKED_LEGACY_REDIRECTS[p];
    const want = clicked ? { status: 301, location: clicked } : { status: 410 };
    expect(legacyAnswer(p, LIVE)).toEqual(want);
    expect(legacyAnswer(p, false)).toEqual(want);
  });

  it('every family root and page is in the list above', () => {
    for (const p of [...RETIRED_FAMILIES, ...RETIRED_PAGES]) expect(RETIRED_URLS, p).toContain(p);
  });

  it('leaves kept pages and look-alike paths alone', () => {
    for (const p of ['/', '/quizzes', '/gamesx', '/games-quiz', '/rankingsx', '/tier-lists',
      '/battlefield', '/battle-previewx', '/battle-quiz', '/personality-quiz', '/personality/bts',
      '/personality/bts/r/jimin', '/which-bts-member-are-you', '/name-all/bts', '/bts-name-all-members',
      '/q/battle', '/blindtest', '/kpop-true-or-false', '/leaderboard']) {
      expect(retiredFeatureAnswer(p), p).toBeNull();
      expect(legacyAnswer(p, LIVE), p).toBeNull();
    }
  });

  // Owner, 2026-10-23: the Portuguese mirror is retired; each former page 301s to the English
  // page it translated (its exact successor), other /pt paths are unknown (404), /pt/games 410.
  it('/pt pages 301 to their English page, nothing else under /pt', () => {
    expect(legacyAnswer('/pt', LIVE)).toEqual({ status: 301, location: '/' });
    expect(legacyAnswer('/pt/', LIVE)).toEqual({ status: 301, location: '/' });
    for (const p of PORTUGUESE_PAGES.filter((x) => x !== '/')) {
      expect(legacyAnswer(`/pt${p}`, LIVE), p).toEqual({ status: 301, location: p });
      expect(portugueseAnswer(`/pt${p}/`), p).toEqual({ status: 301, location: p });
    }
    expect(legacyAnswer('/pt/games', LIVE)).toEqual({ status: 410 });
    for (const p of ['/pt/unknown', '/pt/q/some-quiz', '/pt/bts-quiz', '/ptx', '/portugal']) {
      expect(portugueseAnswer(p), p).toBeNull();
    }
    expect(retiredFeatureAnswer('/pt/quizzes')).toBeNull();
  });

  it('/games/name-all keeps its slug-by-slug answer', () => {
    expect(legacyAnswer('/games/name-all/name-all-aespa', LIVE)).toEqual({ status: 301, location: '/aespa-name-all-members' });
    expect(legacyAnswer('/games/name-all/name-all-aespa', false)).toEqual({ status: 410 });
    expect(legacyAnswer('/games/name-all/name-top-10-bts-songs', LIVE)).toEqual({ status: 410 });
  });

  it('no retired URL is a served route in any flag state, so 410 hides no live page', () => {
    for (const p of RETIRED_URLS.filter((u) => !u.startsWith('/pt/'))) {
      for (const flags of [{ v1: false, v12: false }, { v1: true, v12: false }, BOTH]) {
        expect(isKnownRouteWith(p, flags), `${p} ${JSON.stringify(flags)}`).toBe(false);
      }
    }
  });
});

/** The first next.config redirect that applies, as Next picks it (source, then has/missing on the query). */
async function firstRedirect(pathname: string, query: Record<string, string> = {}) {
  const redirects = await nextConfig.redirects!();
  return redirects.find((r) => {
    if (getPathMatch(r.source)(pathname) === false) return false;
    const queryKey = (c: { type: string; key?: string | undefined }) => c.type === 'query' && c.key !== undefined && c.key in query;
    if (r.has && !r.has.every(queryKey)) return false;
    if (r.missing && r.missing.some(queryKey)) return false;
    return true;
  });
}

describe('next.config hands the legacy URLs to the middleware', () => {
  it('no redirect catches /games/name-all or anything under it', async () => {
    for (const slug of ['', ...BING_FAILING.map(([s]) => s)]) {
      const p = slug ? `${LEGACY_NAME_ALL_PREFIX}/${slug}` : LEGACY_NAME_ALL_PREFIX;
      expect(await firstRedirect(p), p).toBeUndefined();
    }
  });

  it('no redirect catches a URL of the retired features (owner, 2026-10-15)', async () => {
    for (const p of RETIRED_URLS) expect(await firstRedirect(p), p).toBeUndefined();
  });

  it('/battle?quiz= reaches the middleware, and so do a bare /battle and anything under it', async () => {
    expect(await firstRedirect('/battle', { quiz: 'illit-quiz' })).toBeUndefined();
    expect(await firstRedirect('/battle')).toBeUndefined();
    expect(await firstRedirect('/battle/abc')).toBeUndefined();
  });

  it('the per-group personality URLs keep their redirect (not in the 2026-10-15 rule)', async () => {
    expect((await firstRedirect('/personality/bts'))?.destination).toBe('/:group-quiz');
    expect((await firstRedirect('/personality/bts/r/jimin'))?.destination).toBe('/:group-quiz');
  });
});

describe('/battle?quiz=: the slug worth a database read', () => {
  it('takes a live slug as it is', () => {
    for (const s of ['illit-quiz', 'stray-kids-know-each-member', 'can-you-guess-the-ive-song-from-3-clues-', '-nct-find-the-intruder']) {
      expect(battleQuizSlug(s)).toBe(s);
    }
    expect(battleQuizSlug(' illit-quiz ')).toBe('illit-quiz');
  });

  it('refuses what no published slug looks like', () => {
    for (const s of [null, '', '-', '---', '../admin', 'a/b', 'Illit-Quiz', 'illit quiz', 'x'.repeat(121), 'quiz?x=1']) {
      expect(battleQuizSlug(s), String(s)).toBeNull();
    }
  });
});

// Owner, 2026-10-27: Search Console lists /battle?quiz=<a quiz id>. An id is read to its slug.
describe('/battle?quiz=: a quiz id or a quiz slug', () => {
  const ID = '30d97824-ce02-4d3b-8e91-cecfd66c62f5'; // the id Search Console reported

  it('reads a UUID as a quiz id, lowercased and trimmed', () => {
    expect(battleQuizRef(ID)).toEqual({ kind: 'id', value: ID });
    expect(battleQuizRef(` ${ID.toUpperCase()} `)).toEqual({ kind: 'id', value: ID });
  });

  it('reads anything else slug-shaped as a slug, exactly as battleQuizSlug does', () => {
    for (const s of ['illit-quiz', 'bts-quiz', 'itzy-the-crazy-in-love-era', '-nct-find-the-intruder', ID.slice(0, -1), `${ID}-2`]) {
      expect(battleQuizRef(s), s).toEqual({ kind: 'slug', value: battleQuizSlug(s) });
    }
  });

  it('names no quiz for an empty, missing or malformed value (410 without a read)', () => {
    for (const s of [null, '', '  ', '-', '../admin', 'Illit-Quiz', 'quiz?x=1', `{${ID}}`, ID.replace(/-/g, ' ')]) {
      expect(battleQuizRef(s), String(s)).toBeNull();
    }
  });
});

/** A page check that renders exactly `live` and records what it was asked, in order. */
function pages(live: readonly string[], unknown: readonly string[] = []) {
  const asked: string[] = [];
  const renders = async (segment: string): Promise<boolean | null> => {
    asked.push(segment);
    if (unknown.includes(segment)) return null;
    return live.includes(segment);
  };
  return { asked, renders };
}

describe('/blind-test: 301 only to a /blindtest page that renders, else 410 (owner, 2026-10-27)', () => {
  it('the bare path goes to the blindtest hub, without a check', async () => {
    for (const p of [LEGACY_BLIND_TEST_PATH, `${LEGACY_BLIND_TEST_PATH}/`]) {
      const { asked, renders } = pages([]);
      expect(await blindTestAnswer(p, renders), p).toEqual({ status: 301, location: BLINDTEST_PATH });
      expect(asked).toEqual([]);
    }
  });

  it('a mode or group page that renders is its own successor', async () => {
    for (const seg of ['2nd-gen', 'group-rose', 'group-bts', 'kpop-legends', 'leaderboard']) {
      const { asked, renders } = pages([seg]);
      expect(await blindTestAnswer(`/blind-test/${seg}`, renders), seg).toEqual({ status: 301, location: `/blindtest/${seg}` });
      expect(asked).toEqual([seg]);
    }
  });

  it('a group slug written without "group-" goes to the group page when that renders', async () => {
    const { asked, renders } = pages(['group-bts']);
    expect(await blindTestAnswer('/blind-test/bts', renders)).toEqual({ status: 301, location: '/blindtest/group-bts' });
    expect(asked).toEqual(['bts', 'group-bts']);
  });

  it('the path itself wins over the group page when both render', async () => {
    const { asked, renders } = pages(['2nd-gen', 'group-2nd-gen']);
    expect(await blindTestAnswer('/blind-test/2nd-gen', renders)).toEqual({ status: 301, location: '/blindtest/2nd-gen' });
    expect(asked).toEqual(['2nd-gen']);
  });

  it('410 when no page renders, never a 301 onto a 404', async () => {
    const boyz = pages(['group-bts']);
    expect(await blindTestAnswer('/blind-test/group-the-boyz', boyz.renders)).toEqual({ status: 410 });
    expect(boyz.asked).toEqual(['group-the-boyz']); // never group-group-the-boyz
    const none = pages(['group-bts']);
    expect(await blindTestAnswer('/blind-test/nonexistent', none.renders)).toEqual({ status: 410 });
    expect(none.asked).toEqual(['nonexistent', 'group-nonexistent']);
  });

  it('503 when a check cannot tell, never a 410 for a page that may exist', async () => {
    expect(await blindTestAnswer('/blind-test/group-bts', pages([], ['group-bts']).renders)).toEqual({ status: 503 });
    expect(await blindTestAnswer('/blind-test/bts', pages([], ['group-bts']).renders)).toEqual({ status: 503 });
    const first = pages(['group-x'], ['x']);
    expect(await blindTestAnswer('/blind-test/x', first.renders)).toEqual({ status: 503 });
    expect(first.asked).toEqual(['x']);
  });

  it('a segment no page can have, or a deeper path, is 410 without a check', async () => {
    for (const seg of ['BTS', 'Group-BTS', 'bts/x', 'group-bts/play', 'group-', '-bts', 'bts-', 'b%20ts', 'b_ts', 'a//b']) {
      const { asked, renders } = pages(['bts', 'group-bts', 'group-BTS']);
      expect(await blindTestAnswer(`/blind-test/${seg}`, renders), seg).toEqual({ status: 410 });
      expect(asked, seg).toEqual([]);
    }
  });

  it('leaves every other path alone', async () => {
    for (const p of ['/', '/blindtest', '/blindtest/group-bts', '/blind-testx', '/blind-tests/bts', '/blind', '/g/blind-test']) {
      expect(await blindTestAnswer(p, pages(['bts']).renders), p).toBeNull();
    }
  });

  it('no chain: next.config redirects neither a /blind-test URL nor its successors', async () => {
    for (const p of ['/blind-test', '/blind-test/bts', '/blind-test/group-bts', '/blind-test/2nd-gen']) {
      expect(await firstRedirect(p), p).toBeUndefined();
    }
    for (const to of ['/blindtest', '/blindtest/group-bts', '/blindtest/2nd-gen']) {
      expect(await firstRedirect(to), to).toBeUndefined();
      expect(isKnownRouteWith(to, BOTH), to).toBe(true);
    }
  });

  it('the middleware hands /blind-test to the handler, a route the allowlist already knows', async () => {
    const { readFileSync } = await import('node:fs');
    const { fileURLToPath } = await import('node:url');
    const src = readFileSync(fileURLToPath(new URL('../../middleware.ts', import.meta.url)), 'utf8');
    expect(src).toContain(`new URL('${LEGACY_BLIND_TEST_HANDLER}', request.url)`);
    expect(src).toContain(`headers.set('${LEGACY_PATH_HEADER}', pathname)`);
    expect(src).toContain(`headers.set('${LEGACY_SEARCH_HEADER}', request.nextUrl.search)`);
    const handler = fileURLToPath(new URL(`../../app${LEGACY_BLIND_TEST_HANDLER}/route.ts`, import.meta.url));
    expect(readFileSync(handler, 'utf8')).toContain('blindTestAnswer');
    for (const flags of [{ v1: false, v12: false }, BOTH]) expect(isKnownRouteWith(LEGACY_BLIND_TEST_HANDLER, flags)).toBe(true);
  });
});

// Owner, 2026-11-09 (audit 03 triage of Search Console, 90 days): the 14 retired URLs that still earned clicks go 301, one hop, to the
// page that serves them today (the 15th, /q/only-real-monstiez, is a quiz merge: quiz-redirects.ts). The table is frozen here.
describe('retired URLs with clicks: one 301 to the page of today (owner, 2026-11-09)', () => {
  const CLICKED: Array<[string, string]> = [
    ['/games', '/kpop-games'],
    ['/games/this-or-that', '/kpop-games'],
    ['/games/name-them-all/name-all-kpop-groups', '/kpop-games'],
    ['/tier-list', '/kpop-games'],
    ['/games/match-up/song-title-halves', '/guess-the-kpop-song'],
    ['/games/match-up/song-to-group', '/guess-the-kpop-song'],
    ['/games/name-all/name-all-babymonster', '/babymonster-quiz'],
    ['/games/name-all/name-all-nmixx', '/nmixx-quiz'],
    ['/games/name-all/name-top-5-aespa-songs', '/aespa-quiz'],
    ['/games/sort-it/3rd-gen-or-4th-gen', '/articles/kpop-generations-explained'],
    ['/rankings/general/4th-gen-groups', '/articles/kpop-generations-explained'],
    ['/rankings/general/girl-groups', '/groups'],
    ['/tier-list/l/aespa-members', '/aespa-quiz'],
    ['/tier-list/l/bts-members-2', '/bts-quiz'],
  ];

  it('is exactly the approved table', () => {
    expect(Object.entries(CLICKED_LEGACY_REDIRECTS)).toEqual(CLICKED);
  });

  it.each(CLICKED)('%s answers 301 to %s in both flag states, with or without a trailing slash', (from, to) => {
    expect(legacyAnswer(from, LIVE)).toEqual({ status: 301, location: to });
    expect(legacyAnswer(from, false)).toEqual({ status: 301, location: to });
    expect(clickedLegacyAnswer(`${from}/`)).toEqual({ status: 301, location: to });
  });

  it('one hop to a served page: every target is a route, never the home page, answered by no legacy rule and no next.config redirect', async () => {
    const redirects = await nextConfig.redirects!();
    for (const [, to] of CLICKED) {
      expect(to, to).not.toBe('/');
      expect(isKnownRouteWith(to, BOTH), to).toBe(true);
      expect(legacyAnswer(to, LIVE), to).toBeNull();
      expect(redirects.some((r) => getPathMatch(r.source)(to) !== false), to).toBe(false);
    }
  });

  it('their families keep their answers: the other URLs stay 410 (or their own 301)', () => {
    for (const p of ['/games/sort-it', '/games/match-up', '/games/this-or-that/all', '/games/name-them-all', '/tier-list/new',
      '/tier-list/l/some-list', '/rankings', '/rankings/general/boy-groups', '/games/name-all/name-top-10-bts-songs',
      '/games/name-all/name-all-got7']) {
      expect(legacyAnswer(p, LIVE), p).toEqual({ status: 410 });
    }
    expect(legacyAnswer('/games/name-all/name-all-aespa', LIVE)).toEqual({ status: 301, location: '/aespa-name-all-members' });
    for (const p of ['/gamesx', '/games-quiz', '/constructor', '/__proto__', '/toString']) expect(clickedLegacyAnswer(p), p).toBeNull();
  });
});
