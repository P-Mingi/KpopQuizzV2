// SEO-2A point 1 (audit A7: A7-04, A7-10, A7-18; owner rule "no idol photo without a verified licence", rulebook 0, 6.5 and 6.6): the proof that
// which pictures the public pages and the share images of kpopquiz.org may show.
// PHOTOS-BACK (owner, 2026-12-12: "The pictures of kpopquiz.org disappeared, fix it now"): the owner's request reverses two points for display,
// and the assertions below change with it: the 33 group files of public/idols are drawn again (removed on 2026-11-28 and deleted on
// 2026-12-07), and so is the General K-pop cover (retired on 2026-12-07). Everything else keeps its proof: share cards with no picture, JSON-LD
// with our own or credited images only, member portraits never drawn, KpopCards apart, /credits complete.
//  1. groupPhotoUrl, for any slug of the generations file, the hub order, the related groups, the credits and the tree fixtures: a credited
//     Commons photo of Supabase Storage, else one of the 33 listed files, else null. The folder holds those 33 files and nothing else, and
//     every sink still reads a database row naming one of its paths as no picture.
//  2. The kpop share cards (/api/og/{slug}, /api/og/group/{slug}) select no cover, logo or counter column, call no fetch, and draw no picture:
//     no img node, no url() background, no address of the rows' pictures. Their text is the page's (the shown title, the published count).
//  3. The hub, the quiz page and the cards draw no /idols/ path but the 33 listed group files (the member tiles of a roster that still holds
//     /idols/ paths draw monograms), and every JSON-LD image value is our own file or a credited one.
//  4. KpopCards (CARDS-AMEND-1 point 2, the KDH rule) reads neither public/idols nor the group photo module.
//  5. The checker's gaps (P1-G1 to P1-G4 and the smaller ones): the New quizzes rows, the share sheet of the quiz page, the group tile of
//     every page (the trivia pages, /trivia, the embed player), /news, the Verse share card, the real quiz page (its Quiz JSON-LD, its cover
//     alt equal to og:image:alt), a cover that names a file of public/idols (the data layer and the sinks), and /credits, which credits the
//     Commons group photos the site serves.
//  6. R1-G6: the General K-pop fallback cover is named by one module and read by the card, the quiz page and Surprise me only.
// Fixtures use invented handles and mingi only.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { clientRefsOf, flightTree } from '@/lib/o1-flight-tree';
import { treeFind, treeText } from '@/lib/og/big-mark';

import type { FlightValue } from '@/lib/o1-flight-tree';
import type { Group, QuizCardData, QuizWithGroup } from '@/lib/db/types';

vi.setConfig({ testTimeout: 60_000 });

const SRC = fileURLToPath(new URL('../..', import.meta.url));
const PUBLIC = join(SRC, '..', 'public');
const STORAGE = 'https://sb.example.supabase.co';
// A configured image host (*.supabase.co): a route that read it would prefetch it, so the checks below fail if a fix is reverted.
const UNVERIFIED = 'https://proj.supabase.co/storage/v1/object/public/quiz-images/creator-upload.webp';
// A group logo on a configured host (groups.logo_url): no page or card may draw it (rulebook 6.6).
const LOGO = 'https://proj.supabase.co/storage/v1/object/public/group-logos/bts-logo.png';

const flags = globalThis as { __v12?: boolean };
const state = vi.hoisted(() => ({ hubFails: false, hub: [] as unknown[], page: null as unknown, eligible: [] as unknown[], groups: [] as unknown[] }));

// ------------------------------------------------------------------
// Fixtures: BTS (no credited photo), a roster whose photos are still files of public/idols, related groups with and without credits
// ------------------------------------------------------------------

const GROUP: Group = {
  id: 3, name: 'BTS', slug: 'bts', fandom_name: 'ARMY', display_color: '#7c3aed', text_color: '#ffffff',
  logo_url: UNVERIFIED, quiz_count: 99, total_plays: 48210, seo_intro: 'Test your BTS knowledge with fan-made quizzes.',
  is_custom: false, needs_review: false, created_by_user: false, created_at: '2024-03-05T10:00:00Z', generation: '3rd Gen',
};

const ROSTER = [
  { name: 'RM', photoUrl: '/idols/RM%20BTS.jpg' },
  { name: 'Jin', photoUrl: '/idols/Jin BTS.jpg' },
  { name: 'Jungkook', photoUrl: 'https://kpopquiz.org/idols/Jungkook%20BTS.jpg' },
  { name: 'V', photoUrl: null },
];

function quizRow(i: number, over: Partial<QuizCardData> = {}): QuizCardData {
  return {
    id: `q-${i}`, title: `BTS quiz number ${i}`, slug: `bts-quiz-number-${i}`, quiz_type: 'multiple_choice', difficulty: 'easy', language: 'en',
    play_count: 1200 - i * 150, total_score_sum: 640, total_completions: 90, like_count: 3, created_at: `2026-0${(i % 9) + 1}-1${i}T12:00:00Z`,
    group_name: 'BTS', group_slug: 'bts', display_color: '#7c3aed', text_color: '#ffffff', logo_url: UNVERIFIED, fandom_name: 'ARMY',
    creator_username: `mingi${i}`, creator_avatar_url: null, creator_avatar_bg: '#222222', creator_avatar_text: '#ffffff', creator_xp: 400,
    question_count: 10, cover_image_url: null, ...over,
  };
}
const QUIZZES = [1, 2, 3].map((i) => quizRow(i));
const HUB_QUIZZES = QUIZZES.map((q) => ({
  slug: q.slug, title: q.title, quiz_type: q.quiz_type, difficulty: q.difficulty, play_count: q.play_count, like_count: q.like_count,
  total_score_sum: q.total_score_sum, total_completions: q.total_completions, question_count: q.question_count, created_at: q.created_at,
}));
state.hub = HUB_QUIZZES;

vi.mock('@/lib/db/queries/quizzes', () => ({
  getQuizzesByGroup: async () => QUIZZES,
  getQuizBySlug: async (slug: string) => ((state.page as { slug?: string } | null)?.slug === slug ? state.page : null),
  getBrowseQuizzes: async () => [],
  getQuizCardsBySlugs: async () => [],
}));
vi.mock('@/lib/db/queries/related-quizzes', () => ({ getRelatedQuizzes: async () => [] }));
vi.mock('@/lib/db/queries/trivia', () => ({ hasTriviaPage: async () => true, TRIVIA_MIN_FACTS: 9, getTriviaEligibleGroups: async () => state.eligible }));
vi.mock('@/lib/db/queries/groups', async (orig) => ({ ...(await orig<object>()), getAllGroups: async () => state.groups }));
// The reads of the real quiz page /q/{slug} (section 5): stand-ins, no network.
vi.mock('@/lib/ux-v1', () => ({ UX_V1: true }));
vi.mock('@/lib/db/queries/plays', () => ({ getQuizExtraStats: async () => ({ fastestTimeSeconds: null, perfectScoreCount: 0, passingPlays: 0, totalPlaysWithScore: 0 }) }));
vi.mock('@/lib/db/queries/quiz-social', () => ({ getQuizSocialCounts: async () => ({ comments: 0, reactions: 0 }) }));
vi.mock('@/lib/db/queries/quiz-explanations', async (orig) => ({ ...(await orig<object>()), getQuizExplanations: async () => [], getQuizExplainedAt: async () => undefined }));
vi.mock('@/lib/db/queries/quiz-entities', () => ({ getGroupEntities: async () => ({ members: [], songs: [], albums: [] }) }));
vi.mock('@/lib/trivia/facts', () => ({
  getOverriddenFacts: async () => Array.from({ length: 12 }, (_, i) => ({
    fact: `BTS fact number ${i + 1}: something a fan of the group would know.`, category: (['members', 'music', 'history'] as const)[i % 3]!,
    sourceQuizTitle: `BTS quiz number ${(i % 3) + 1}`, sourceQuizSlug: `bts-quiz-number-${(i % 3) + 1}`,
  })),
}));
vi.mock('@/lib/trivia/stored-facts', () => ({ getStoredGroupTrivia: async () => [] }));
vi.mock('@/lib/editorial/accounts', async (orig) => ({ ...(await orig<object>()), getTeamIds: async () => new Set<string>(), isTeamQuizCreator: async () => false }));
vi.mock('@/lib/db/queries/group-hub', () => ({
  getGroupNameAllGame: async () => ({ slug: 'name-all-bts', members: ROSTER, count: ROSTER.length }),
  getGroupBlindtestInfo: async () => ({ qualifies: false, songs: 0 }),
  getGroupWarRank: async () => null,
  getGroupActiveComeback: async () => null,
  getGroupMvPulse: async () => null,
  getGroupFanKnowledge: async () => ({ masteredCount: 0, avgAccuracy: null, trackedPlays: 0, topFans: [] }),
}));
vi.mock('@/lib/db/queries/group-freshness', async (orig) => ({ ...(await orig<object>()), getGroupContentDate: async () => '2026-10-01T00:00:00Z' }));
vi.mock('@/lib/ux-v1/p3/data', async () => {
  // The index rows carry the photo the real read gives them (fetchGroupsIndex: groupPhotoUrl of each slug).
  const { groupPhotoUrl } = await import('@/lib/ux-v1/a0/group-photos');
  return {
    getHubQuizzes: async () => { if (state.hubFails) throw new Error('read failed'); return state.hub; },
    getGroupsIndex: async () => ['seventeen', 'txt', 'enhypen', 'cortis'].map((slug) => ({ slug, name: slug.toUpperCase(), quizzes: 4, plays: 900, photo: groupPhotoUrl(slug) })),
    getPlayableSongs: async () => ({ bts: 21 }),
    getGroupCommentsWithTeam: async () => [],
  };
});
vi.mock('@/lib/ux-v1/p3/growth-data', () => ({
  getHubGrowth: async () => ({ ways: { slug: 'bts', name: 'BTS', quizzes: 3, songs: 0, nameAll: null, whichMember: null, thisOrThat: null, live: false }, recentPlays: 4, btPlays: 0, firstCreator: null, fansPicked: null }),
}));
vi.mock('@/lib/ux-v1/p3/reads', async (orig) => ({ ...(await orig<object>()), failClosed: async () => {} }));
vi.mock('@/lib/ux-v12', () => ({ isUxV12: () => flags.__v12 === true }));
vi.mock('@/lib/ux-v1/p4/queries', () => ({
  relaxedRunsLive: async () => true,
  getP4HallOfFame: async () => [],
  getP4Creator: async () => ({ username: 'mingi1', avatarUrl: null, xp: 400, quizzes: 6, playsReceived: 5400 }),
  getP4GroupQuizCount: async () => 3,
  getP4GroupPlaylist: async () => null,
}));

/** Every string of a value (a Flight tree, an element tree, markup), joined. */
const dump = (v: unknown): string => (typeof v === 'string' ? v : JSON.stringify(v));

/** The files of public/idols named in a text (a path, an encoded path or a next/image address), decoded. */
function idolFilesIn(text: string): string[] {
  return [...text.matchAll(/idols(?:\/|%2F)(.+?\.(?:jpe?g|png|webp))/gi)].map((m) => {
    let f = m[1]!.replace(/&#x27;/g, "'");
    for (let i = 0; i < 3 && f.includes('%'); i++) f = decodeURIComponent(f);
    return f;
  });
}
/** PHOTOS-BACK: of public/idols, a page draws the 33 listed group files only: never a member portrait, never a path a database row names. */
async function expectListedGroupFilesOnly(text: string, where: string): Promise<string[]> {
  const { UNRECORDED_GROUP_PHOTO_FILES } = await import('@/lib/ux-v1/a0/group-photos');
  const listed = new Set(Object.values(UNRECORDED_GROUP_PHOTO_FILES));
  const files = idolFilesIn(text);
  expect((text.match(/idols(?:\/|%2F)/gi) ?? []).length, where).toBe(files.length);
  for (const f of files) expect(listed.has(f), `${where}: ${f}`).toBe(true);
  return files;
}

/** Every slug a page of kpopquiz.org can ask a group photo for, from the repo's own lists. */
async function allGroupSlugs(): Promise<string[]> {
  const gen = JSON.parse(readFileSync(join(SRC, 'lib/generations/group-generations.json'), 'utf8')) as { groups: Record<string, unknown> };
  const { UNRECORDED_GROUP_PHOTO_SLUGS } = await import('@/lib/ux-v1/a0/group-photos');
  const { GROUP_PHOTO_CREDITS } = await import('@/lib/ux-v1/a0/group-photo-credits');
  const { LIVE_HUB_ORDER } = await import('@/lib/ux-v1/p1/hubs');
  const { RELATED_GROUPS } = await import('@/lib/related-groups');
  const related = Object.entries(RELATED_GROUPS).flatMap(([k, v]) => [k, ...v]);
  const fixtures = ['bts', 'seventeen', 'txt', 'enhypen', 'twice', 'illit', 'general-kpop', 'stray-kids', 'cortis', 'mingi-group'];
  return [...new Set([...Object.keys(gen.groups), ...UNRECORDED_GROUP_PHOTO_SLUGS, ...Object.keys(GROUP_PHOTO_CREDITS), ...LIVE_HUB_ORDER, ...related, ...fixtures])];
}

// ------------------------------------------------------------------
// 1. groupPhotoUrl: a credited Commons photo first, else one of the 33 group files the owner put back (PHOTOS-BACK), else nothing
// ------------------------------------------------------------------
// PHOTOS-BACK (owner, 2026-12-12: "The pictures of kpopquiz.org disappeared, fix it now"): the site draws the 33 group files again. What stays
// pinned here: the list is closed (33 files, no other path of public/idols is ever drawn), a credited photo always wins, the structured data
// and the share images still name credited or own pictures only, and the member portraits stay monograms.

describe('A7-04 and PHOTOS-BACK: groupPhotoUrl gives a credited Commons photo, else one of the 33 listed group files, else null', () => {
  afterEach(() => { vi.unstubAllEnvs(); });

  it('for every slug of the generations file, the hub order, the related groups, the credits and the fixtures', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', STORAGE);
    const { UNRECORDED_GROUP_PHOTO_FILES, creditedGroupPhotoUrl, groupPhotoUrl } = await import('@/lib/ux-v1/a0/group-photos');
    const { GROUP_PHOTO_CREDITS } = await import('@/lib/ux-v1/a0/group-photo-credits');
    const { groupPhotoOf } = await import('@/lib/site/hub/home-photo');
    const { quizGroupPhoto } = await import('@/lib/quiz/quiz-picture');
    const slugs = await allGroupSlugs();
    expect(slugs.length).toBeGreaterThan(90);
    for (const slug of slugs) {
      const url = groupPhotoUrl(slug);
      for (const other of [groupPhotoOf('kpop', slug), quizGroupPhoto('kpop', slug)]) expect(other, slug).toBe(url);
      const credited = creditedGroupPhotoUrl(slug);
      if (credited === null) {
        expect(GROUP_PHOTO_CREDITS[slug], slug).toBeUndefined();
        const file = Object.hasOwn(UNRECORDED_GROUP_PHOTO_FILES, slug) ? UNRECORDED_GROUP_PHOTO_FILES[slug] : undefined;
        expect(url, slug).toBe(file === undefined ? null : `/idols/${encodeURIComponent(file)}`);
        continue;
      }
      expect(url, slug).toBe(credited);
      expect(url, slug).toBe(`${STORAGE}/storage/v1/object/public/images/group-photos/${slug}.jpg`);
      const credit = GROUP_PHOTO_CREDITS[slug];
      expect(credit?.page, slug).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      expect(credit?.license, slug).toMatch(/^CC BY(-SA)? \d\.\d$/);
      expect(credit?.author.trim().length, slug).toBeGreaterThan(0);
    }
  });

  it('without the Storage address no group has a credited photo, and only the 33 listed groups get a local path', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
    const { UNRECORDED_GROUP_PHOTO_FILES, creditedGroupPhotoUrl, groupPhotoUrl } = await import('@/lib/ux-v1/a0/group-photos');
    for (const slug of await allGroupSlugs()) {
      expect(creditedGroupPhotoUrl(slug), slug).toBeNull();
      if (!Object.hasOwn(UNRECORDED_GROUP_PHOTO_FILES, slug)) expect(groupPhotoUrl(slug), slug).toBeNull();
    }
    for (const slug of ['constructor', '__proto__', 'toString', '', null, undefined]) expect(groupPhotoUrl(slug), String(slug)).toBeNull();
  });

  // Owner, 2026-12-07 (SEO-2A answers point 3, option A) deleted apps/quiz/public/idols; PHOTOS-BACK (owner, 2026-12-12) brings back its 33
  // group files and nothing else. A database row that names a path of the folder is still read as no picture.
  it('public/idols holds the 33 group files and no member portrait, and a row that names one of its paths is still no picture', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', STORAGE);
    const { UNRECORDED_GROUP_PHOTO_FILES, groupPhotoUrl } = await import('@/lib/ux-v1/a0/group-photos');
    const { isUnrecordedPhoto } = await import('@/lib/ux-v1/a0/unrecorded-photos');
    const entries = Object.entries(UNRECORDED_GROUP_PHOTO_FILES);
    expect(entries).toHaveLength(33);
    expect(readdirSync(join(PUBLIC, 'idols')).filter((f) => !f.startsWith('.')).sort()).toEqual(entries.map(([, file]) => file).sort());
    for (const [slug, file] of entries) {
      expect(isUnrecordedPhoto(`/idols/${encodeURIComponent(file)}`), file).toBe(true);
      expect(groupPhotoUrl(slug), slug).toBe(`/idols/${encodeURIComponent(file)}`);
    }
  });

  it('isUnrecordedPhoto knows every spelling of a public/idols path, and nothing else', async () => {
    const { isUnrecordedPhoto, recordedPhotoOrNull } = await import('@/lib/ux-v1/a0/unrecorded-photos');
    for (const p of ['/idols/BTS.jpg', '/idols/Stray%20Kids.jpg', '/idols/Jin BTS.jpg', '/anime/idols/BTS.jpg', 'https://kpopquiz.org/idols/RM%20BTS.jpg', '/%69dols/BTS.jpg', '/IDOLS/x.jpg']) {
      expect(isUnrecordedPhoto(p), p).toBe(true);
      expect(recordedPhotoOrNull(p), p).toBeNull();
    }
    for (const p of [`${STORAGE}/storage/v1/object/public/images/group-photos/cortis.jpg`, 'https://upload.wikimedia.org/wikipedia/commons/a/ab/x.jpg', '/covers/x.jpg', '/brand/kpop/logo.png', '/idolsx/a.jpg', '', null, undefined]) {
      expect(isUnrecordedPhoto(p), String(p)).toBe(false);
    }
    expect(recordedPhotoOrNull('/covers/x.jpg')).toBe('/covers/x.jpg');
  });
});

// ------------------------------------------------------------------
// 2. The kpop share cards: no picture, the page's text and numbers
// ------------------------------------------------------------------

type Captured = { element: unknown; options: unknown; status?: number };

describe('A7-10 and A7-18: the kpop share cards draw no picture', () => {
  const selects: string[] = [];
  let fetchSpy: ReturnType<typeof vi.fn>;
  // Every column the real rows could carry, the pictures set to an unverified address and the counters deliberately wrong.
  const rows: Record<string, Record<string, unknown> | null> = {};

  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'kpop');
    vi.stubEnv('SITE_ID', '');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', STORAGE);
    state.hubFails = false;
    state.hub = HUB_QUIZZES;
    selects.length = 0;
    rows.groups = { id: 3, name: 'BTS', slug: 'bts', fandom_name: 'ARMY', display_color: '#7c3aed', text_color: '#ffffff', logo_url: UNVERIFIED, quiz_count: 99, total_plays: 48210 };
    rows.quizzes = {
      title: 'BTS quiz', slug: 'bts-quiz-mingi', quiz_type: 'true_false', difficulty: 'medium', question_count: 77, cover_image_url: UNVERIFIED,
      share_card: { title: UNVERIFIED, hook: 'look', overlay: 'brand', opacity: 10 },
      questions: Array.from({ length: 12 }, (_, i) => ({ question: `Statement ${i + 1}.`, correct: i % 2 === 0 })),
      groups: { name: 'BTS', slug: 'bts', fandom_name: 'ARMY', display_color: '#7c3aed', text_color: '#ffffff', logo_url: UNVERIFIED, quiz_count: 99 },
      profiles: { username: 'mingi' },
    };
    fetchSpy = vi.fn(async () => new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { 'content-type': 'image/webp' } }));
    vi.stubGlobal('fetch', fetchSpy);
    vi.doMock('next/og', () => ({
      ImageResponse: class {
        element: unknown;
        options: unknown;
        constructor(element: unknown, options: unknown) { this.element = element; this.options = options; }
      },
    }));
    vi.doMock('@/lib/supabase/server', () => ({
      createServerClient: async () => ({
        from: (t: string) => {
          const q: Record<string, unknown> = {};
          q.select = (cols: string) => { selects.push(cols); return q; };
          q.eq = (col: string, val: unknown) => { if (col === 'slug' && val === 'no-such-slug') rows[`${t}:missing`] = null; return q; };
          q.single = async () => ({ data: rows[`${t}:missing`] === null ? null : rows[t] ?? null });
          q.maybeSingle = async () => ({ data: rows[t] ?? null, error: null });
          return q;
        },
      }),
    }));
  });
  afterEach(() => {
    delete rows['quizzes:missing'];
    delete rows['groups:missing'];
    vi.doUnmock('next/og');
    vi.doUnmock('@/lib/supabase/server');
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  const pictureFree = (res: Captured): string => {
    expect(res.status === undefined || res.status === 200).toBe(true);
    const tree = res.element;
    expect(treeFind(tree, 'img')).toHaveLength(0);
    expect(dump(tree)).not.toContain('proj.supabase.co');
    expect(dump(tree)).not.toMatch(/url\(/);
    expect(dump(tree)).not.toMatch(/https?:\/\//);
    expect(dump(tree)).not.toContain('/idols/');
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(selects.join(' ')).not.toMatch(/cover_image_url|logo_url|quiz_count|total_plays|share_card/);
    return treeText(tree as never).join(' | ');
  };

  it('GET /api/og/{slug}: the shown title of the page (the qualified title) and its count of questions, no cover, no parameter read', async () => {
    const { GET } = await import('@/app/api/og/[slug]/route');
    const { quizShownTitle } = await import('@/lib/seo/quiz-meta');
    const req = new Request(`https://kpopquiz.org/api/og/bts-quiz-mingi?title=${encodeURIComponent(UNVERIFIED)}&hook=mingi&overlay=brand&s=1&t=2`);
    const text = pictureFree((await GET(req as never, { params: Promise.resolve({ slug: 'bts-quiz-mingi' }) })) as unknown as Captured);
    const q = rows.quizzes as { title: string; slug: string; quiz_type: string; difficulty: string; questions: unknown };
    const shown = quizShownTitle({ title: q.title, groupName: 'BTS', groupSlug: 'bts', fandomName: 'ARMY', quizType: q.quiz_type, difficulty: q.difficulty, questions: q.questions, frozen: false });
    expect(shown).toBe('BTS true or false quiz');
    expect(text).toContain(shown);
    expect(text).toContain('12');
    expect(text).toContain('questions');
    expect(text).not.toContain('77');
    expect(text).not.toContain('mingi');
    expect(text).not.toMatch(/MINGI|LOOK/);
  });

  it('GET /api/og/group/{slug}: the name and colours, the published count of the hub read, never the counters', async () => {
    const { GET } = await import('@/app/api/og/group/[slug]/route');
    const text = pictureFree((await GET({} as never, { params: Promise.resolve({ slug: 'bts' }) })) as unknown as Captured);
    expect(text).toContain('BTS Quiz');
    expect(text).toContain(String(HUB_QUIZZES.length));
    expect(text).toContain('quizzes');
    expect(text).not.toContain('99');
    expect(text).not.toContain('48,210');
    expect(text).not.toContain('48210');
  });

  it('GET /api/og/group/{slug}: a count the hub read cannot give is left out, the card still answers', async () => {
    state.hubFails = true;
    const { GET } = await import('@/app/api/og/group/[slug]/route');
    const text = pictureFree((await GET({} as never, { params: Promise.resolve({ slug: 'bts' }) })) as unknown as Captured);
    expect(text).toContain('BTS Quiz');
    expect(text).not.toMatch(/quizzes|\b99\b/);
  });

  it('an unknown slug answers 404 on both routes', async () => {
    const quiz = await import('@/app/api/og/[slug]/route');
    const group = await import('@/app/api/og/group/[slug]/route');
    const a = (await quiz.GET(new Request('https://kpopquiz.org/api/og/no-such-slug') as never, { params: Promise.resolve({ slug: 'no-such-slug' }) })) as Response;
    const b = (await group.GET({} as never, { params: Promise.resolve({ slug: 'no-such-slug' }) })) as Response;
    expect(a.status).toBe(404);
    expect(b.status).toBe(404);
  });
});

describe('the kpop share cards render with the real next/og: 200, image/png, 1200 x 630', () => {
  function pngSize(bytes: Uint8Array): { width: number; height: number } | null {
    if (bytes.length < 24 || bytes[0] !== 0x89 || String.fromCharCode(...bytes.slice(12, 16)) !== 'IHDR') return null;
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return { width: v.getUint32(16), height: v.getUint32(20) };
  }
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'kpop');
    vi.stubEnv('SITE_ID', '');
    state.hubFails = false;
    vi.doMock('@/lib/supabase/server', () => ({
      createServerClient: async () => ({
        from: (t: string) => {
          const q: Record<string, unknown> = {};
          q.select = () => q;
          q.eq = () => q;
          q.single = async () => ({
            data: t === 'groups'
              ? { id: 3, name: 'BTS', slug: 'bts', display_color: '#7c3aed', text_color: '#ffffff' }
              : { title: 'A very long quiz title that a fan wrote about every era of the group and its albums', slug: 'mingi-long', quiz_type: 'multiple_choice', difficulty: 'hard', questions: [{ question: 'One?' }, { question: 'Two?' }], groups: { name: 'BTS', slug: 'bts', fandom_name: 'ARMY', display_color: '#7c3aed', text_color: '#ffffff' } },
          });
          return q;
        },
      }),
    }));
  });
  afterEach(() => { vi.doUnmock('@/lib/supabase/server'); vi.unstubAllEnvs(); });

  it.each([
    ['quiz', async () => (await import('@/app/api/og/[slug]/route')).GET(new Request('https://kpopquiz.org/api/og/mingi-long') as never, { params: Promise.resolve({ slug: 'mingi-long' }) })],
    ['group', async () => (await import('@/app/api/og/group/[slug]/route')).GET({} as never, { params: Promise.resolve({ slug: 'bts' }) })],
  ])('%s card', async (_id, call) => {
    const res = (await call()) as Response;
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/png');
    expect(pngSize(new Uint8Array(await res.arrayBuffer()))).toEqual({ width: 1200, height: 630 });
  });
});

// ------------------------------------------------------------------
// 3. Pages and cards: no /idols/ path, JSON-LD images our own or credited
// ------------------------------------------------------------------

/** Every ld+json script of a Flight tree, parsed. */
function ldBlocks(tree: FlightValue): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  const walk = (v: FlightValue): void => {
    if (Array.isArray(v)) {
      if (v[0] === '$' && v[1] === 'script' && typeof v[3] === 'object' && v[3] !== null && !Array.isArray(v[3]) && v[3].type === 'application/ld+json') {
        out.push(JSON.parse((v[3].dangerouslySetInnerHTML as { __html: string }).__html) as Record<string, unknown>);
        return;
      }
      for (const x of v) walk(x);
    } else if (v && typeof v === 'object') for (const x of Object.values(v)) walk(x);
  };
  walk(tree);
  return out;
}

const IMAGE_KEYS = new Set(['image', 'logo', 'thumbnailUrl', 'contentUrl', 'primaryImageOfPage', 'photo']);

/** Every value of an image key of a JSON-LD object, at any depth (a string, or the url of an ImageObject). */
function ldImages(v: unknown, out: string[] = []): string[] {
  if (Array.isArray(v)) for (const x of v) ldImages(x, out);
  else if (v && typeof v === 'object') {
    for (const [k, x] of Object.entries(v)) {
      if (IMAGE_KEYS.has(k)) {
        for (const one of Array.isArray(x) ? x : [x]) {
          if (typeof one === 'string') out.push(one);
          else if (one && typeof one === 'object' && typeof (one as { url?: unknown }).url === 'string') out.push((one as { url: string }).url);
        }
      }
      ldImages(x, out);
    }
  }
  return out;
}

/** Our own file (a brand file, the share card routes, the logos) or a credited Commons photo of Storage. */
async function ownOrCredited(url: string): Promise<boolean> {
  const { GROUP_PHOTO_CREDITS } = await import('@/lib/ux-v1/a0/group-photo-credits');
  const credited = /\/storage\/v1\/object\/public\/images\/group-photos\/([a-z0-9-]+)\.jpg$/.exec(url);
  if (credited) return url.startsWith(`${STORAGE}/`) && Boolean(GROUP_PHOTO_CREDITS[credited[1]!]);
  const path = url.replace(/^https:\/\/(?:www\.)?(?:kpopquiz\.org|bunnyverse\.org)/, '');
  if (/^https?:\/\//.test(path)) return false;
  return /^\/(?:logo-\d+\.png|brand\/[a-z]+\/[a-z0-9-]+\.(?:png|svg)|api\/og\/[a-z0-9/-]+|og-default\.png|mascot\/[a-z0-9-]+\.png)$/.test(path);
}

describe('A7-04 and PHOTOS-BACK: the hub, the quiz page and the cards draw the listed group files, never a member portrait, and no JSON-LD names one', () => {
  let refs: Map<unknown, string>;

  beforeAll(async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', STORAGE);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-28T12:00:00Z'));
    await import('@/components/group/ux-v1/hub');
    const found = await clientRefsOf([
      'components/group/ux-v1/hub.tsx', 'components/group/ux-v1/group-avatar.tsx', 'components/quiz/ux-v1/quiz-page.tsx', 'app/(site)/q/[slug]/ux-page.tsx',
    ].map((f) => `${SRC}${f}`));
    expect(found.unloaded).toEqual([]);
    refs = found.refs;
  }, 120_000);
  afterAll(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    flags.__v12 = undefined as unknown as boolean;
  });
  beforeEach(() => { state.hubFails = false; state.hub = HUB_QUIZZES; });

  it.each([false, true])('the hub /bts-quiz (v12 %s): the hero is the group photo, the roster draws monograms, no JSON-LD names the file', async (v12) => {
    flags.__v12 = v12;
    const { GroupHubV11 } = await import('@/components/group/ux-v1/hub');
    const tree = await flightTree(await GroupHubV11({ group: GROUP }), { client: refs });
    const text = dump(tree);
    expect(await expectListedGroupFilesOnly(text, 'hub')).toContain('BTS.jpg');
    expect(text).not.toContain('proj.supabase.co');
    expect(text).not.toContain('p3-hero is-solo');
    expect(dump(ldBlocks(tree))).not.toMatch(/idols(?:\/|%2F)/i);
    expect(text).toContain('p3-member-face is-ini');
    for (const url of ldImages(ldBlocks(tree))) expect(await ownOrCredited(url), url).toBe(true);
  });

  it('a credited group keeps its Commons photo as the hub hero (the control), and its roster files of public/idols still draw monograms', async () => {
    flags.__v12 = false;
    const { GroupHubV11 } = await import('@/components/group/ux-v1/hub');
    const tree = await flightTree(await GroupHubV11({ group: { ...GROUP, id: 9, name: 'CORTIS', slug: 'cortis', fandom_name: '' } }), { client: refs });
    const text = dump(tree);
    expect(text).toContain(`${STORAGE}/storage/v1/object/public/images/group-photos/cortis.jpg`);
    expect(text).not.toContain('p3-hero is-solo');
    expect(await expectListedGroupFilesOnly(text, 'cortis hub')).not.toContain('CORTIS.jpg');
    expect(text).toContain('p3-member-face is-ini');
  });

  it('the quiz page /q/{slug}: the cover, the photocard and the related cards draw the listed group file only, and no JSON-LD names it', async () => {
    flags.__v12 = false;
    const { renderUxQuizPage } = await import('@/app/(site)/q/[slug]/ux-page');
    const quiz = {
      ...quizRow(9), questions: [], settings: { timer: true, timer_seconds: 20, shuffle: false, show_answers: true }, status: 'published',
      is_quiz_of_the_day: false, quiz_of_the_day_date: null, updated_at: '2026-10-01T12:00:00Z', creator_id: 'u-1', group_id: 3,
    } as unknown as QuizWithGroup;
    const tree = await flightTree(await renderUxQuizPage({
      quiz, heading: quiz.title, coverAlt: 'BTS quiz number 9, a BTS fan quiz', questionCount: 10, intro: 'Ten questions about BTS.', introAvg: null, perQuestionScore: true,
      extraStats: { fastestTimeSeconds: null, perfectScoreCount: 0, passingPlays: 0, totalPlaysWithScore: 0 }, passRate: null,
      seoQuestions: [{ question: 'Which member is the oldest?', options: ['Jin', 'Suga', 'RM', 'V'], correct: 0 }],
      related: [2, 3, 4].map((i) => quizRow(i)), triviaAvailable: false, dykFact: null, social: { comments: 0, reactions: 0 }, inThisQuiz: null, creatorNote: null,
      breadcrumbItems: [{ label: 'Home', href: '/' }, { label: 'BTS', href: '/bts-quiz' }, { label: quiz.title }],
      quizJsonLd: { '@context': 'https://schema.org', '@type': 'Quiz', name: quiz.title },
    }), { client: refs });
    const text = dump(tree);
    expect(new Set(await expectListedGroupFilesOnly(text, 'quiz page'))).toEqual(new Set(['BTS.jpg']));
    expect(text).not.toContain('proj.supabase.co');
    expect(dump(ldBlocks(tree))).not.toMatch(/idols(?:\/|%2F)/i);
    for (const url of ldImages(ldBlocks(tree))) expect(await ownOrCredited(url), url).toBe(true);
  });

  it('each of the 33 groups: the quiz card and the group avatar draw its own file, the member tiles draw no file of public/idols', async () => {
    const { UxQuizCard } = await import('@/components/ux-v1/quiz-card');
    const { MemberTiles } = await import('@/components/group/ux-v1/member-tiles');
    const { GroupAvatar } = await import('@/components/group/ux-v1/group-avatar');
    const { UNRECORDED_GROUP_PHOTO_FILES, groupPhotoUrl } = await import('@/lib/ux-v1/a0/group-photos');
    for (const [slug, file] of Object.entries(UNRECORDED_GROUP_PHOTO_FILES)) {
      const card = renderToStaticMarkup(h(UxQuizCard, { quiz: quizRow(1, { group_slug: slug, group_name: slug }) }));
      const avatar = renderToStaticMarkup(h(GroupAvatar, { name: slug, photo: groupPhotoUrl(slug), size: 40 }));
      for (const html of [card, avatar]) expect(new Set(await expectListedGroupFilesOnly(html, slug)), slug).toEqual(new Set([file]));
      const tiles = renderToStaticMarkup(h(MemberTiles, { label: `${slug} members`, groupName: slug, tiles: [{ name: 'Mingi', photoUrl: `/idols/${encodeURIComponent(file)}` }, { name: 'Yunho', photoUrl: `/idols/${file}` }] }));
      expect(tiles, slug).not.toMatch(/idols(?:\/|%2F)/i);
    }
  });

  it('the site JSON-LD (Organization, WebSite) names our own logo only', async () => {
    const { organizationJsonLd } = await import('@/lib/seo/org');
    const { organizationJsonLdFor, websiteJsonLdFor } = await import('@/lib/site/jsonld');
    const urls = ldImages([organizationJsonLd(), organizationJsonLdFor(), websiteJsonLdFor('K-pop quizzes made by fans')]);
    expect(urls.length).toBeGreaterThan(0);
    for (const url of urls) expect(await ownOrCredited(url), url).toBe(true);
  });
});

// ------------------------------------------------------------------
// R1-G6 and PHOTOS-BACK (owner, 2026-12-12): the General K-pop fallback cover is back on the cards, the quiz page and Surprise me, nowhere else
// ------------------------------------------------------------------

describe('R1-G6 and PHOTOS-BACK: the General K-pop fallback cover (retired by the owner on 2026-12-07, back on 2026-12-12)', () => {
  afterEach(() => { vi.unstubAllEnvs(); });
  // The Storage object of the creator's upload chosen on 2026-11-04, assembled from fragments so this file never names it whole.
  const UPLOAD = ['230d8943', '2746', '4839', 'b04a', '0181541fad1b'].join('-');

  it('only General K-pop has one: the card, the quiz page and Surprise me get it, every other group and the anime site get null', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', STORAGE);
    const cover = await import('@/lib/ux-v1/a0/general-kpop-cover');
    const { quizFallbackCover } = await import('@/lib/quiz/quiz-picture');
    const { toKpopPick } = await import('@/lib/ux-v1/p1/home-surprise');
    // The module names the slug of the category and that one picture, nothing else.
    expect(new Set(Object.values(cover).filter((v) => typeof v === 'string'))).toEqual(new Set([cover.GENERAL_KPOP_GROUP_SLUG, cover.GENERAL_KPOP_FALLBACK_COVER]));
    expect(cover.GENERAL_KPOP_FALLBACK_COVER).toContain(UPLOAD);
    expect(cover.generalKpopFallbackCover(cover.GENERAL_KPOP_GROUP_SLUG)).toBe(cover.GENERAL_KPOP_FALLBACK_COVER);
    expect(quizFallbackCover('kpop', cover.GENERAL_KPOP_GROUP_SLUG)).toBe(cover.GENERAL_KPOP_FALLBACK_COVER);
    expect(quizFallbackCover('anime', cover.GENERAL_KPOP_GROUP_SLUG)).toBeNull();
    for (const slug of [...await allGroupSlugs(), null, undefined, ''].filter((s) => s !== cover.GENERAL_KPOP_GROUP_SLUG)) {
      expect(cover.generalKpopFallbackCover(slug), String(slug)).toBeNull();
      expect(quizFallbackCover('kpop', slug), String(slug)).toBeNull();
      expect(quizFallbackCover('anime', slug), String(slug)).toBeNull();
    }
    const pick = toKpopPick({ id: 'q-g', site: 'kpop', siteName: 'KpopQuiz', tile: 'GE', title: 'A quiz', group: 'General K-pop', groupSlug: cover.GENERAL_KPOP_GROUP_SLUG, href: 'https://kpopquiz.org/q/a-quiz' });
    expect(pick.photo).toBe(cover.GENERAL_KPOP_FALLBACK_COVER);
  });

  it('a General K-pop card with no cover draws it, and never the logo of the category', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', STORAGE);
    const { UxQuizCard } = await import('@/components/ux-v1/quiz-card');
    const html = renderToStaticMarkup(h(UxQuizCard, { quiz: quizRow(1, { group_slug: 'general-kpop', group_name: 'General K-pop', logo_url: null }) }));
    expect(html).toContain(UPLOAD);
    expect(html).not.toContain('ux-qcov-fb');
    expect(html).not.toContain('group-logos');
  });

  it('one source file names the upload (its module): no page, metadata, structured data or share image has it on its own', () => {
    const self = fileURLToPath(import.meta.url);
    const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
      const p = join(dir, f);
      return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx|mts|mjs|js|json|css)$/.test(f) && p !== self ? [p] : [];
    });
    const files = walk(SRC);
    expect(files.length).toBeGreaterThan(1000);
    const named = files.filter((f) => !/\.test\.tsx?$/.test(f) && readFileSync(f, 'utf8').includes(UPLOAD)).map((f) => f.slice(f.indexOf('lib/')));
    expect(named).toEqual(['lib/ux-v1/a0/general-kpop-cover.ts']);
    // Who asks for it: the card, the quiz page's reader and Surprise me. The share images and the structured data do not.
    const readers = files.filter((f) => !/\.test\.tsx?$/.test(f) && /generalKpopFallbackCover|GENERAL_KPOP_FALLBACK_COVER/.test(readFileSync(f, 'utf8'))).map((f) => f.split('/').pop()!).sort();
    expect(readers).toEqual(['general-kpop-cover.ts', 'home-surprise.ts', 'quiz-card.tsx', 'quiz-picture.ts']);
  });
});

// ------------------------------------------------------------------
// 4. KpopCards reads neither public/idols nor the group photo module
// ------------------------------------------------------------------

describe('KpopCards (CARDS-AMEND-1 point 2, the KDH rule): only the cards catalog photos', () => {
  const walk = (dir: string): string[] => (existsSync(dir) ? readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(f) && !/\.test\.tsx?$/.test(f) ? [p] : [];
  }) : []);
  const files = ['lib/cards', 'lib/cards-bridge', 'components/cards', 'components/cards-bridge', 'app/sites/[site]/(hub)/kpopcards'].flatMap((d) => walk(join(SRC, d)));

  it('no source file of the cards names a public/idols path or imports the group photos', () => {
    expect(files.length).toBeGreaterThan(10);
    for (const f of files) {
      const src = readFileSync(f, 'utf8');
      expect(src, f).not.toMatch(/['"`]\/idols\//);
      expect(src, f).not.toMatch(/ux-v1\/a0\/group-photos/);
    }
  });
});

// ------------------------------------------------------------------
// 5. The checker's gaps: every other path a picture could take on kpopquiz.org
// ------------------------------------------------------------------

/** The props of every host element of a Flight tree whose className holds `cls`. */
function byClass(tree: FlightValue, cls: string): Record<string, FlightValue>[] {
  const out: Record<string, FlightValue>[] = [];
  const walk = (v: FlightValue): void => {
    if (Array.isArray(v)) {
      if (v[0] === '$' && typeof v[1] === 'string' && v[3] && typeof v[3] === 'object' && !Array.isArray(v[3])) {
        const p = v[3] as Record<string, FlightValue>;
        if (typeof p.className === 'string' && p.className.split(/\s+/).includes(cls)) out.push(p);
      }
      for (const x of v) walk(x);
    } else if (v && typeof v === 'object') for (const x of Object.values(v)) walk(x);
  };
  walk(tree);
  return out;
}

/** The props of every client element of a Flight tree written with `name` (["$L", name, props]). */
function clientProps(tree: FlightValue, name: string): Record<string, FlightValue>[] {
  const out: Record<string, FlightValue>[] = [];
  const walk = (v: FlightValue): void => {
    if (Array.isArray(v)) {
      if (v[0] === '$L' && v[1] === name && v[2] && typeof v[2] === 'object' && !Array.isArray(v[2])) out.push(v[2] as Record<string, FlightValue>);
      for (const x of v) walk(x);
    } else if (v && typeof v === 'object') for (const x of Object.values(v)) walk(x);
  };
  walk(tree);
  return out;
}

/** Every object of a Flight tree that carries `key`. */
function withKey(tree: FlightValue, key: string): Record<string, FlightValue>[] {
  const out: Record<string, FlightValue>[] = [];
  const walk = (v: FlightValue): void => {
    if (Array.isArray(v)) for (const x of v) walk(x);
    else if (v && typeof v === 'object') {
      if (key in v) out.push(v);
      for (const x of Object.values(v)) walk(x);
    }
  };
  walk(tree);
  return out;
}

describe('P1-G1: the New quizzes rows of the home draw no group logo', () => {
  afterEach(() => { vi.unstubAllEnvs(); });

  it('a quiz of each of the 33 groups, no cover (or a cover that names a file of public/idols) and a logo_url: the group photo, never the logo', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', STORAGE);
    const { NewRows } = await import('@/components/home/ux-v1/quiz-rows');
    const { UNRECORDED_GROUP_PHOTO_FILES } = await import('@/lib/ux-v1/a0/group-photos');
    const now = new Date('2026-11-28T12:00:00Z');
    for (const [slug, file] of Object.entries(UNRECORDED_GROUP_PHOTO_FILES)) {
      const rows = [
        quizRow(1, { group_slug: slug, group_name: slug, logo_url: LOGO, cover_image_url: null }),
        quizRow(2, { group_slug: slug, group_name: slug, logo_url: LOGO, cover_image_url: `/idols/${encodeURIComponent(file)}` }),
      ];
      const html = renderToStaticMarkup(h(NewRows, { quizzes: rows, now }));
      expect(html, slug).not.toContain('bts-logo.png');
      expect(new Set(await expectListedGroupFilesOnly(html, slug)), slug).toEqual(new Set([file]));
      expect(html, slug).not.toContain('data-thumb="icon"');
    }
  });

  it('a credited group keeps its Commons photo (the control), still no logo', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', STORAGE);
    const { NewRows } = await import('@/components/home/ux-v1/quiz-rows');
    const html = renderToStaticMarkup(h(NewRows, { quizzes: [quizRow(1, { group_slug: 'cortis', group_name: 'CORTIS', logo_url: LOGO })], now: new Date('2026-11-28T12:00:00Z') }));
    expect(html).toContain(encodeURIComponent(`${STORAGE}/storage/v1/object/public/images/group-photos/cortis.jpg`));
    expect(html).not.toContain('bts-logo.png');
  });
});

describe('P1-G2: a share image of the quiz page never carries the quiz cover', () => {
  it('quizSharePicture gives nothing on kpopquiz.org, never the cover', async () => {
    const { quizSharePicture } = await import('@/lib/quiz/share-picture');
    expect(quizSharePicture({ groupPhoto: null })).toBeNull();
    // R2-01 (rulebook 6.5, owner rule: CC-licensed with visible credit): the credited Commons photo of CORTIS (CC BY 4.0) is not drawn either, since no story draws its credit.
    expect(quizSharePicture({ groupPhoto: `${STORAGE}/storage/v1/object/public/images/group-photos/cortis.jpg` })).toBeNull();
    // The run object of the page carries the cover in photo (the results photocard): the share picture ignores it.
    const run = { groupPhoto: null, photo: UNVERIFIED } as { groupPhoto: string | null; photo: string };
    expect(quizSharePicture(run)).toBeNull();
  });

  it('R2-01: a story file of kpopquiz.org never embeds a picture without its credit: none of the 59 credited Commons photos reaches a share image', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', STORAGE);
    const { quizSharePicture } = await import('@/lib/quiz/share-picture');
    const { GROUP_PHOTO_CREDITS } = await import('@/lib/ux-v1/a0/group-photo-credits');
    const { groupPhotoUrl } = await import('@/lib/ux-v1/a0/group-photos');
    const slugs = Object.keys(GROUP_PHOTO_CREDITS);
    expect(slugs.length).toBeGreaterThanOrEqual(59);
    for (const slug of slugs) {
      expect(groupPhotoUrl(slug), slug).not.toBeNull();
      expect(quizSharePicture({ groupPhoto: groupPhotoUrl(slug) }), slug).toBeNull();
    }
    // Neither story renderer draws a credit line: the only picture either may draw is the one quizSharePicture gives (none here).
    for (const f of ['components/quiz/ux-v1/story.ts', 'components/ux-v1/story-image.ts']) {
      const src = readFileSync(join(SRC, f), 'utf8');
      expect(src, f).not.toMatch(/fillText\([^)]*(?:Photo:|CC BY)/);
    }
    // The which-member story already shared no picture; it still shares none.
    expect(readFileSync(join(SRC, 'components/personality/quiz.tsx'), 'utf8')).toContain('image: null');
    vi.unstubAllEnvs();
  });

  it('every share of the run (Share this quiz, Challenge a friend, Share your score and its story) reads quizSharePicture, never quiz.photo', () => {
    const src = readFileSync(join(SRC, 'components/quiz/ux-v1/quiz-run.tsx'), 'utf8');
    expect(src).not.toMatch(/image:\s*quiz\.photo/);
    expect(src).not.toMatch(/photo:\s*quiz\.photo\b/);
    expect(src.match(/preview: \{ image: quizSharePicture\(quiz\),/g)).toHaveLength(3);
    expect(src).toContain('const story = { photo: quizSharePicture(quiz),');
  });
});

describe('P1-G3: the group tile draws the initials, never a logo', () => {
  it('GroupLogo: no img, no address, for a logo row and for BLACKPINK (the hand-made wordmark is gone)', async () => {
    const { GroupLogo } = await import('@/components/ui/group-logo');
    for (const name of ['BTS', 'BLACKPINK', 'General K-pop', 'mingi group']) {
      const html = renderToStaticMarkup(h(GroupLogo, { groupName: name, logoUrl: LOGO, displayColor: '#7c3aed', textColor: '#ffffff', size: 56 } as never));
      expect(html, name).not.toMatch(/<img|<svg|bts-logo|https?:/);
      expect(html, name).toMatch(/<span[^>]*>[A-Za-z0-9]{1,4}<\/span>/);
    }
  });
});

describe('P1 pages: the trivia pages, /trivia, the embed, /news and the real quiz page show no logo and no unverified picture', () => {
  let refs: Map<unknown, string>;
  const LOGO_GROUP: Group = { ...GROUP, logo_url: LOGO };

  beforeAll(async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', STORAGE);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-28T12:00:00Z'));
    const found = await clientRefsOf([
      'app/(site)/[slug]/group-trivia-page.tsx', 'app/(site)/[slug]/sourced-trivia-page.tsx', 'app/(site)/trivia/page.tsx', 'app/embed/q/[slug]/page.tsx',
      'app/(site)/news/page.tsx', 'app/(site)/q/[slug]/page.tsx', 'app/(site)/q/[slug]/ux-page.tsx', 'components/quiz/ux-v1/quiz-page.tsx',
    ].map((f) => `${SRC}${f}`));
    refs = found.refs;
  }, 120_000);
  afterAll(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    state.page = null;
  });
  beforeEach(() => { state.hubFails = false; state.hub = HUB_QUIZZES; });

  // groupFile: the page draws the group's photo (PHOTOS-BACK); every other page of this block draws no file of public/idols.
  const noLogo = (tree: FlightValue, where: string, groupFile: string | null = null): string => {
    const text = dump(tree);
    expect(text, where).not.toContain('bts-logo.png');
    expect(new Set(idolFilesIn(text)), where).toEqual(new Set(groupFile === null ? [] : [groupFile]));
    expect((text.match(/idols(?:\/|%2F)/gi) ?? []).length, where).toBe(idolFilesIn(text).length);
    for (const p of clientProps(tree, 'GroupLogo')) expect(Object.keys(p), where).not.toContain('logoUrl');
    return text;
  };

  it('the sourced trivia page /bts-trivia (indexable): the hero tile is the initials, no logo', async () => {
    const { SourcedTriviaPage } = await import('@/app/(site)/[slug]/sourced-trivia-page');
    const { getSourcedTrivia } = await import('@/lib/trivia/sourced/store');
    const file = getSourcedTrivia('bts');
    expect(file).not.toBeNull();
    const tree = await flightTree(await SourcedTriviaPage({ group: LOGO_GROUP, file: file! }), { client: refs });
    noLogo(tree, 'sourced trivia');
    expect(clientProps(tree, 'GroupLogo')).toHaveLength(1);
  });

  it('the fan facts trivia page: no logo, and its quiz count is the published count of the hub read (the share card\'s), never groups.quiz_count', async () => {
    const { GroupTriviaPage } = await import('@/app/(site)/[slug]/group-trivia-page');
    const stats = async (): Promise<string[]> => {
      const tree = await flightTree(await GroupTriviaPage({ group: LOGO_GROUP }), { client: refs });
      noLogo(tree, 'group trivia');
      return byClass(tree, 'trivia-stat').map((p) => dump(p.children));
    };
    const shown = await stats();
    expect(shown.some((s) => s.includes(`"${HUB_QUIZZES.length}"`) && s.includes('"quizzes"'))).toBe(true);
    expect(shown.join(' ')).not.toMatch(/"99"/);
    state.hubFails = true;
    const failed = await stats();
    expect(failed.join(' ')).not.toContain('"quizzes"');
    expect(failed.join(' ')).not.toMatch(/"99"/);
  });

  it('R1-G2: the fan facts trivia page prints one quiz count, the answer block included (the published count, never groups.quiz_count 99)', async () => {
    const { GroupTriviaPage } = await import('@/app/(site)/[slug]/group-trivia-page');
    const page = async (): Promise<{ lead: string; stats: string; all: string }> => {
      const tree = await flightTree(await GroupTriviaPage({ group: LOGO_GROUP }), { client: refs });
      return { lead: byClass(tree, 'af-lead').map((p) => dump(p.children)).join(' '), stats: byClass(tree, 'trivia-stat').map((p) => dump(p.children)).join(' '), all: dump(tree) };
    };
    const ok = await page();
    expect(ok.lead).toContain(`you can play ${HUB_QUIZZES.length} free fan-made BTS quizzes`);
    expect(ok.stats).toContain(`"${HUB_QUIZZES.length}"`);
    // Every "N ... quizzes" sentence of the page says the same N.
    const counts = new Set([...ok.all.matchAll(/(\d+) free fan-made BTS quizz?(?:es)?/g)].map((m) => m[1]));
    expect([...counts]).toEqual([String(HUB_QUIZZES.length)]);
    expect(ok.all).not.toMatch(/\b99\b/);
    // A failed read: no count in the answer block either (no read, no number).
    state.hubFails = true;
    const failed = await page();
    expect(failed.lead).not.toMatch(/free fan-made BTS quiz/);
    expect(failed.all).not.toMatch(/\b99\b/);
  });

  it('/trivia: each group by its initials, no logo', async () => {
    state.eligible = [{ group: LOGO_GROUP, factCount: 12, sourced: true }, { group: { ...LOGO_GROUP, id: 4, name: 'BLACKPINK', slug: 'blackpink' }, factCount: 10, sourced: false }];
    const TriviaHubPage = (await import('@/app/(site)/trivia/page')).default;
    const tree = await flightTree(await TriviaHubPage(), { client: refs });
    noLogo(tree, '/trivia');
    expect(clientProps(tree, 'GroupLogo')).toHaveLength(2);
  });

  it('/embed/q/{slug}: the legacy player gets no logo address', async () => {
    state.page = { ...quizRow(5, { logo_url: LOGO }), questions: [{ question: 'One?', options: ['a', 'b'], correct: 0 }], settings: null, status: 'published', group_id: 3, creator_id: 'u-1' };
    const EmbedQuizPage = (await import('@/app/embed/q/[slug]/page')).default;
    const tree = await flightTree(await EmbedQuizPage({ params: Promise.resolve({ slug: 'bts-quiz-number-5' }), searchParams: Promise.resolve({}) }), { client: refs });
    noLogo(tree, 'embed');
    const player = clientProps(tree, 'QuizPlayer');
    expect(player).toHaveLength(1);
    expect(Object.keys(player[0]!.quiz as Record<string, FlightValue>)).not.toContain('logoUrl');
  });

  it('/news: no picture of the articles, no fetch of the articles, no group logo; the group named in a headline is drawn as its name', async () => {
    state.groups = [{ ...LOGO_GROUP }];
    const item = (n: number, title: string): string => `<item><title>${title}</title><link>https://www.allkpop.com/article/2026/11/mingi-${n}</link>`
      + `<pubDate>Fri, 27 Nov 2026 1${n}:00:00 GMT</pubDate><media:content url="https://www.allkpop.com/upload/2026/11/press-${n}.jpg" medium="image" />`
      + `<description><![CDATA[<img src="https://www.allkpop.com/upload/2026/11/inline-${n}.jpg">]]></description></item>`;
    const calls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (u: unknown) => {
      calls.push(String(u));
      if (/\/feed\/?$/.test(String(u))) return new Response(`<rss><channel>${item(1, 'BTS announce a new album')}${item(2, 'A headline about nobody')}</channel></rss>`, { status: 200 });
      return new Response('<meta property="og:image" content="https://www.allkpop.com/upload/og.jpg">', { status: 200 });
    }));
    const NewsPage = (await import('@/app/(site)/news/page')).default;
    const tree = await flightTree(await NewsPage(), { client: refs });
    const text = noLogo(tree, '/news');
    expect(text).not.toMatch(/upload\/2026|upload\/og/);
    expect(text).not.toContain('["$","img"');
    // The only pictures left are our own mascot (a card whose headline names no group).
    for (const p of clientProps(tree, 'Image')) expect(String(p.src)).toMatch(/^\/mascot\/[a-z0-9-]+\.(?:png|webp|svg)$/);
    expect(calls.every((u) => /\/feed\/?$/.test(u))).toBe(true);
    expect(byClass(tree, 'nw-img-branded-name').map((p) => p.children)).toContain('BTS');
    vi.unstubAllGlobals();
  });

  // A cover that names a file of public/idols never reaches the page: getQuizBySlug reads it as none (the data layer block below proves it on the real read).
  it('/q/{slug}, the real page: the Quiz JSON-LD names no picture, the cover alt is og:image:alt, the group photo once the read gives no cover, the share picture is neither', async () => {
    const page = await import('@/app/(site)/q/[slug]/page');
    const { quizSharePicture } = await import('@/lib/quiz/share-picture');
    const base = {
      ...quizRow(9, { logo_url: LOGO }), questions: [{ question: 'Which member is the oldest?', options: ['Jin', 'Suga', 'RM', 'V'], correct: 0 }, { question: 'Which year did they debut?', options: ['2013', '2015'], correct: 0 }],
      settings: { timer: true, timer_seconds: 20, shuffle: false, show_answers: true }, status: 'published', group_id: 3, creator_id: 'u-1', updated_at: '2026-10-01T12:00:00Z',
    };
    for (const cover of [null, UNVERIFIED]) {
      state.page = { ...base, cover_image_url: cover };
      const params = Promise.resolve({ slug: base.slug });
      const meta = await page.generateMetadata({ params } as never);
      const tree = await flightTree(await page.default({ params } as never), { client: refs });
      noLogo(tree, `quiz page, cover ${cover}`, 'BTS.jpg');
      // The real Quiz object of the page, and every other ld+json block: our own files or credited ones only.
      const blocks = ldBlocks(tree);
      expect(blocks.some((b) => b['@type'] === 'Quiz')).toBe(true);
      expect(dump(blocks)).not.toMatch(/idols(?:\/|%2F)/i);
      for (const url of ldImages(blocks)) expect(await ownOrCredited(url), url).toBe(true);
      // og:image is our share card, and its alt is the cover alt the page draws.
      const og = (meta.openGraph as { images: { url: string; alt: string }[] }).images[0]!;
      expect(await ownOrCredited(`https://kpopquiz.org${og.url}`), og.url).toBe(true);
      expect(og.alt).toMatch(/, a BTS fan quiz$/);
      const covers = clientProps(tree, 'Image').filter((p) => p.className === 'p4-cover-img');
      if (cover === UNVERIFIED) {
        // A creator's cover stays on the page (DMCA process), with the alt of og:image.
        expect(covers.map((p) => p.src)).toEqual([UNVERIFIED]);
        expect(covers[0]!.alt).toBe(og.alt);
      } else {
        // No cover (what getQuizBySlug gives for a file of public/idols): the group photo (PHOTOS-BACK).
        expect(covers.map((p) => p.src)).toEqual(['/idols/BTS.jpg']);
        expect(byClass(tree, 'p4-cover')).toHaveLength(1);
      }
      // The run of the page carries the group photo: no share image of the page carries a picture all the same, whatever the cover.
      const runs = withKey(tree, 'groupPhoto');
      expect(runs.length).toBeGreaterThan(0);
      for (const r of runs) expect(quizSharePicture(r as { groupPhoto: string | null })).toBeNull();
    }
  });
});

describe('P1: the data layer reads a cover that names a file of public/idols as no cover', () => {
  const RAW = {
    id: 'q-77', title: 'BTS picture quiz', slug: 'bts-picture-quiz-mingi', quiz_type: 'image', difficulty: 'easy', language: 'en', play_count: 40,
    total_score_sum: 10, total_completions: 4, like_count: 0, question_count: 4, created_at: '2026-10-01T12:00:00Z', cover_image_url: '/idols/Jin%20BTS.jpg',
    first_question: 'Who is this?', questions: [], status: 'published',
    groups: { name: 'BTS', slug: 'bts', display_color: '#7c3aed', text_color: '#ffffff', fandom_name: 'ARMY', logo_url: null },
    profiles: { username: 'mingi', avatar_url: null, avatar_bg: '#222222', avatar_text: '#ffffff', xp: 10 },
  };
  beforeEach(() => {
    vi.resetModules();
    vi.doMock('next/cache', async (orig) => ({ ...(await orig<object>()), unstable_cache: (fn: unknown) => fn }));
    const chain: Record<string, unknown> = new Proxy({}, {
      get: (_t, k) => {
        if (k === 'single' || k === 'maybeSingle') return async () => ({ data: RAW, error: null });
        if (k === 'then') return (ok: (v: unknown) => unknown) => ok({ data: [RAW], error: null });
        return () => chain;
      },
    });
    vi.doMock('@/lib/supabase/server', () => ({ createPublicReadClient: () => ({ from: () => chain }), createServiceRoleClient: () => ({ from: () => chain }) }));
  });
  afterEach(() => {
    vi.doUnmock('next/cache');
    vi.doUnmock('@/lib/supabase/server');
  });

  it('getQuizBySlug (the page, its embed, its share sheet) and the card reads give null', async () => {
    const q = await vi.importActual<typeof import('@/lib/db/queries/quizzes')>('@/lib/db/queries/quizzes');
    expect((await q.getQuizBySlug(RAW.slug))?.cover_image_url).toBeNull();
    const cards = await q.getQuizCardsByIds([RAW.id]);
    expect(cards).toHaveLength(1);
    expect(cards[0]!.cover_image_url).toBeNull();
  });

  it('the quiz card of every list draws no public/idols cover either (the sink, for a row read elsewhere): the group photo instead', async () => {
    const { UxQuizCard } = await import('@/components/ux-v1/quiz-card');
    const html = renderToStaticMarkup(h(UxQuizCard, { quiz: quizRow(1, { cover_image_url: '/idols/Jin BTS.jpg' }) }));
    expect(new Set(await expectListedGroupFilesOnly(html, 'card'))).toEqual(new Set(['BTS.jpg']));
  });
});

describe('P1: the Verse share card /api/og/verse/{slug} draws no group logo', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'kpop');
    vi.stubEnv('SITE_ID', '');
    vi.doMock('next/og', () => ({ ImageResponse: class { element: unknown; constructor(element: unknown) { this.element = element; } } }));
  });
  afterEach(() => {
    vi.doUnmock('next/og');
    vi.doUnmock('@/lib/supabase/server');
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('selects no logo column, fetches nothing, and its only image is the KpopVerse mark', async () => {
    const selects: string[] = [];
    vi.doMock('@/lib/supabase/server', () => ({
      createServerClient: async () => ({
        from: () => {
          const q: Record<string, unknown> = {};
          q.select = (cols: string) => { selects.push(cols); return q; };
          q.eq = () => q;
          q.single = async () => ({ data: { name: 'BTS', fandom_name: 'ARMY', display_color: '#7c3aed', text_color: '#ffffff', logo_url: LOGO } });
          return q;
        },
      }),
    }));
    const fetchSpy = vi.fn(async () => new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { 'content-type': 'image/png' } }));
    vi.stubGlobal('fetch', fetchSpy);
    const { VERSE_LOGO_DATA_URI } = await import('@/app/api/og/verse/logo-data');
    const { GET } = await import('@/app/api/og/verse/[slug]/route');
    const res = (await GET({} as never, { params: Promise.resolve({ slug: 'bts' }) })) as unknown as { element: unknown };
    const imgs = treeFind(res.element as never, 'img') as unknown as { props: { src?: string } }[];
    expect(imgs.map((i) => i.props.src)).toEqual([VERSE_LOGO_DATA_URI]);
    expect(dump(res.element)).not.toContain('bts-logo.png');
    expect(selects.join(' ')).not.toMatch(/logo_url/);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(treeText(res.element as never).join(' | ')).toContain('BTS');
  });
});

describe('P1 (rulebook 6.5, CR-021): the credited Commons group photos the site serves are credited on /credits', () => {
  afterEach(() => { vi.unstubAllEnvs(); state.groups = []; });

  it('one line per served photo whose group the groups table names: the author, the licence with its exact link, the Commons page', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', STORAGE);
    const { GROUP_PHOTO_CREDITS } = await import('@/lib/ux-v1/a0/group-photo-credits');
    const { groupPhotoCreditPictures, servedGroupPhotoSlugs } = await import('@/lib/credits/group-photo-pictures');
    const slugs = servedGroupPhotoSlugs();
    expect(slugs.length).toBe(Object.keys(GROUP_PHOTO_CREDITS).length);
    const names = new Map(slugs.map((s) => [s, `Name of ${s}`] as const));
    const lines = groupPhotoCreditPictures(names);
    expect(lines).toHaveLength(slugs.length);
    for (const l of lines) {
      const c = GROUP_PHOTO_CREDITS[l.slug]!;
      expect(l).toMatchObject({ kind: 'group', name: `Name of ${l.slug}`, author: c.author, sourceUrl: c.page, licenseUrl: c.licenseUrl, needsCredit: true });
      expect(l.license).toBe(c.license.startsWith('CC BY-SA') ? 'cc_by_sa' : 'cc_by');
    }
    // A group the table does not name is left out; without the Storage address no photo is served and none is listed.
    expect(groupPhotoCreditPictures(new Map())).toEqual([]);
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
    expect(servedGroupPhotoSlugs()).toEqual([]);
  });

  it('the page lists them under Groups, and the footer link answers yes', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', STORAGE);
    vi.doMock('@/lib/photos/public-read', () => ({ getPublicPictures: async () => [] }));
    vi.doMock('@/styles/kpop/credits.css', () => ({}));
    state.groups = [{ ...GROUP, id: 9, name: 'CORTIS', slug: 'cortis' }, { ...GROUP, id: 10, name: 'IVE', slug: 'ive' }];
    const Credits = (await import('@/app/(site)/credits/page')).default;
    const html = renderToStaticMarkup(await Credits());
    const { GROUP_PHOTO_CREDITS } = await import('@/lib/ux-v1/a0/group-photo-credits');
    expect(html).toContain('>Groups</h2>');
    expect(html).toContain('>CORTIS</h3>');
    expect(html).toContain(GROUP_PHOTO_CREDITS.cortis!.page.replace(/&/g, '&amp;'));
    expect(html).toContain(GROUP_PHOTO_CREDITS.cortis!.licenseUrl);
    // IVE has no credited photo: its bundled file is not served, so nothing is credited for it.
    expect(html).not.toContain('>IVE</h3>');
    const { siteHasCredits } = await import('@/lib/credits/site-credits');
    expect(await siteHasCredits('kpop')).toBe(true);
    vi.doUnmock('@/lib/photos/public-read');
    vi.doUnmock('@/styles/kpop/credits.css');
  });
});

describe('A7-04: the players draw no file of public/idols (the four seeded picture quizzes stay playable as text)', () => {
  const settings = { timer: true, timer_seconds: 15, shuffle: false, show_answers: true };
  const run = { title: 'BTS picture quiz', groupName: 'BTS', groupSlug: 'bts', photo: null, groupPhoto: null } as never;

  it('the game of the quiz page: an image question and an intruder question', async () => {
    const { P4Game } = await import('@/components/quiz/ux-v1/game');
    const { runReducer } = await import('@/lib/ux-v1/p4/engine');
    const noop = (): void => {};
    const image = runReducer({ phase: 'intro' }, { type: 'START', quizType: 'image', settings, questions: [{ question: 'Who is this?', image_url: '/idols/Jin%20BTS.jpg', options: ['Jin', 'RM'], correct: 0 }] as never });
    const intruder = runReducer({ phase: 'intro' }, {
      type: 'START', quizType: 'intruder', settings,
      questions: [{ question: 'Who is not in BTS?', options: [{ label: 'Jin', image_url: '/idols/Jin BTS.jpg' }, { label: 'Mingi', image_url: 'https://kpopquiz.org/idols/Mingi.jpg' }], correct: 1 }] as never,
    });
    for (const state of [image, intruder]) {
      const html = renderToStaticMarkup(h(P4Game, { quiz: run, state: state as never, challenge: null, relaxed: true, saving: false, onAnswer: noop, onRevealClue: noop, onNext: noop, onQuit: noop }));
      expect(html).not.toMatch(/idols(?:\/|%2F)/i);
    }
    const html = renderToStaticMarkup(h(P4Game, { quiz: run, state: intruder as never, challenge: null, relaxed: true, saving: false, onAnswer: noop, onRevealClue: noop, onNext: noop, onQuit: noop }));
    expect(html).toContain('Jin');
    expect(html).toContain('Mingi');
  });

  it('the legacy intruder question (the embed player): each tile keeps its label, no picture', async () => {
    const { IntruderQuestionView } = await import('@/components/quiz/intruder-question');
    const html = renderToStaticMarkup(h(IntruderQuestionView, {
      question: { question: 'Who is not in BTS?', options: [{ label: 'Jin', image_url: '/idols/Jin BTS.jpg' }, { label: 'Mingi', image_url: '/idols/Mingi.jpg' }] },
      correctIndex: 1, selectedAnswer: null, isAnswered: false, onAnswer: () => {},
    }));
    expect(html).not.toMatch(/idols(?:\/|%2F)|<img/i);
    expect(html).toContain('Jin');
    expect(html).toContain('Mingi');
  });
});
