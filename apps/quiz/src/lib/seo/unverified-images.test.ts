// SEO-2A point 1 (audit A7: A7-04, A7-10, A7-18; owner rule "no idol photo without a verified licence", rulebook 0, 6.5 and 6.6): the proof that
// no public page or share image of kpopquiz.org shows an unverified image.
//  1. groupPhotoUrl never answers a file of public/idols, for any slug of the generations file, the hub order, the related groups, the credits
//     and the tree fixtures: a credited Commons photo of Supabase Storage, or null. The 33 bundled files stay on disk for the owner's review.
//  2. The kpop share cards (/api/og/{slug}, /api/og/group/{slug}) select no cover, logo or counter column, call no fetch, and draw no picture:
//     no img node, no url() background, no address of the rows' pictures. Their text is the page's (the shown title, the published count).
//  3. The hub, the quiz page and the cards render no /idols/ path for an uncredited group (the hero, the member tiles of a roster that still
//     holds /idols/ paths, the related cards, the "Fans also play" avatars), and every JSON-LD image value is our own file or a credited one.
//  4. KpopCards (CARDS-AMEND-1 point 2, the KDH rule) reads neither public/idols nor the group photo module.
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

const flags = globalThis as { __v12?: boolean };
const state = vi.hoisted(() => ({ hubFails: false, hub: [] as unknown[] }));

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

vi.mock('@/lib/db/queries/quizzes', () => ({ getQuizzesByGroup: async () => QUIZZES }));
vi.mock('@/lib/db/queries/related-quizzes', () => ({ getRelatedQuizzes: async () => [] }));
vi.mock('@/lib/db/queries/trivia', () => ({ hasTriviaPage: async () => true, TRIVIA_MIN_FACTS: 9 }));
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
// 1. groupPhotoUrl: a credited Commons photo or nothing
// ------------------------------------------------------------------

describe('A7-04: groupPhotoUrl gives a credited Commons photo or null, never a file of public/idols', () => {
  afterEach(() => { vi.unstubAllEnvs(); });

  it('for every slug of the generations file, the hub order, the related groups, the credits and the fixtures', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', STORAGE);
    const { groupPhotoUrl } = await import('@/lib/ux-v1/a0/group-photos');
    const { GROUP_PHOTO_CREDITS } = await import('@/lib/ux-v1/a0/group-photo-credits');
    const { groupPhotoOf } = await import('@/lib/site/hub/home-photo');
    const { quizGroupPhoto } = await import('@/lib/quiz/quiz-picture');
    const slugs = await allGroupSlugs();
    expect(slugs.length).toBeGreaterThan(90);
    for (const slug of slugs) {
      const url = groupPhotoUrl(slug);
      for (const other of [groupPhotoOf('kpop', slug), quizGroupPhoto('kpop', slug)]) expect(other, slug).toBe(url);
      if (url === null) {
        expect(GROUP_PHOTO_CREDITS[slug], slug).toBeUndefined();
        continue;
      }
      expect(url, slug).toBe(`${STORAGE}/storage/v1/object/public/images/group-photos/${slug}.jpg`);
      const credit = GROUP_PHOTO_CREDITS[slug];
      expect(credit?.page, slug).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      expect(credit?.license, slug).toMatch(/^CC BY(-SA)? \d\.\d$/);
      expect(credit?.author.trim().length, slug).toBeGreaterThan(0);
    }
  });

  it('without the Storage address no group has a photo, and no slug ever gets a local path', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
    const { groupPhotoUrl } = await import('@/lib/ux-v1/a0/group-photos');
    for (const slug of await allGroupSlugs()) expect(groupPhotoUrl(slug), slug).toBeNull();
  });

  it('the 33 bundled group files stay on disk for the owner, and none of them is served', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', STORAGE);
    const { UNRECORDED_GROUP_PHOTO_FILES, groupPhotoUrl } = await import('@/lib/ux-v1/a0/group-photos');
    const { isUnrecordedPhoto } = await import('@/lib/ux-v1/a0/unrecorded-photos');
    const entries = Object.entries(UNRECORDED_GROUP_PHOTO_FILES);
    expect(entries).toHaveLength(33);
    for (const [slug, file] of entries) {
      expect(existsSync(join(PUBLIC, 'idols', file)), file).toBe(true);
      expect(isUnrecordedPhoto(`/idols/${encodeURIComponent(file)}`), file).toBe(true);
      expect(groupPhotoUrl(slug), slug).toBeNull();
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

describe('A7-04: the hub, the quiz page and the cards render no /idols/ path for an uncredited group', () => {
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

  it.each([false, true])('the hub /bts-quiz (v12 %s): no /idols/ path, the hero is typographic, the roster draws monograms', async (v12) => {
    flags.__v12 = v12;
    const { GroupHubV11 } = await import('@/components/group/ux-v1/hub');
    const tree = await flightTree(await GroupHubV11({ group: GROUP }), { client: refs });
    const text = dump(tree);
    expect(text).not.toContain('/idols/');
    expect(text).not.toContain('idols%2F');
    expect(text).not.toContain('proj.supabase.co');
    expect(text).toContain('p3-hero is-solo');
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
    expect(text).not.toContain('/idols/');
    expect(text).toContain('p3-member-face is-ini');
  });

  it('the quiz page /q/{slug}: no /idols/ path in the cover, the photocard or the related cards', async () => {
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
    expect(text).not.toContain('/idols/');
    expect(text).not.toContain('proj.supabase.co');
    for (const url of ldImages(ldBlocks(tree))) expect(await ownOrCredited(url), url).toBe(true);
  });

  it('the quiz card, the member tiles and the group avatar of each of the 33 groups: no /idols/ path in the markup', async () => {
    const { UxQuizCard } = await import('@/components/ux-v1/quiz-card');
    const { MemberTiles } = await import('@/components/group/ux-v1/member-tiles');
    const { GroupAvatar } = await import('@/components/group/ux-v1/group-avatar');
    const { UNRECORDED_GROUP_PHOTO_FILES, groupPhotoUrl } = await import('@/lib/ux-v1/a0/group-photos');
    for (const [slug, file] of Object.entries(UNRECORDED_GROUP_PHOTO_FILES)) {
      const html = renderToStaticMarkup(h('div', null,
        h(UxQuizCard, { quiz: quizRow(1, { group_slug: slug, group_name: slug }) }),
        h(MemberTiles, { label: `${slug} members`, groupName: slug, tiles: [{ name: 'Mingi', photoUrl: `/idols/${encodeURIComponent(file)}` }, { name: 'Yunho', photoUrl: `/idols/${file}` }] }),
        h(GroupAvatar, { name: slug, photo: groupPhotoUrl(slug), size: 40 }),
      ));
      expect(html, slug).not.toMatch(/idols(?:\/|%2F)/i);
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
