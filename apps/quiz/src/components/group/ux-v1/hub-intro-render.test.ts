// SEO-2B, A4-04, A6-06, A1-08 and A4-05: the opening paragraph and the dated event line of a kpopquiz.org group hub, as the page renders them. The hub is walked
// like the Flight serializer writes it (the method of hub-jsonld.test.ts, whose fixture this file copies with no curated seo_intro): the lead is
// the sourced sentence of lib/seo/hub-intro.ts with its two sources linked, the CollectionPage description is the same text, the event line
// shows with its sources until the show day and is gone the day after, and a curated seo_intro still wins.
import { fileURLToPath } from 'node:url';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { clientRefsOf, flightTree } from '@/lib/o1-flight-tree';
import { buildHubIntro } from '@/lib/seo/hub-intro';

import type { FlightValue } from '@/lib/o1-flight-tree';
import type { Group } from '@/lib/db/types';

const SRC = fileURLToPath(new URL('../../..', import.meta.url));
const hubRead = vi.hoisted(() => ({ fails: false, extra: [] as Record<string, unknown>[], wma: [] as string[] }));
const flags = globalThis as { __v12?: boolean };

const group = (over: Partial<Group>): Group => ({
  id: 7, name: 'ILLIT', slug: 'illit', fandom_name: 'GLLIT', display_color: '#7c3aed', text_color: '#ffffff', logo_url: null,
  quiz_count: 99, // the denormalised counter, deliberately WRONG: the page must never print it
  total_plays: 100, seo_intro: null, is_custom: false, needs_review: false, created_by_user: false, created_at: '2025-03-05T10:00:00Z', generation: null, ...over,
});

const row = (i: number): Record<string, unknown> => ({
  slug: `illit-quiz-number-${i}`, title: ['ILLIT members quiz', 'Guess the ILLIT song', 'ILLIT debut era quiz'][i - 1]!, quiz_type: 'multiple_choice', difficulty: ['easy', 'medium', 'hard'][i - 1]!, play_count: 100 - i, like_count: 1,
  total_score_sum: 100, total_completions: 10, question_count: 10, created_at: `2026-10-0${i}T12:00:00Z`,
});
const HUB_QUIZZES = [1, 2, 3].map(row);
const CARDS = HUB_QUIZZES.map((q, i) => ({
  id: `q-${i}`, title: q.title, slug: q.slug, quiz_type: 'multiple_choice', difficulty: 'easy', language: 'en', play_count: 10, total_score_sum: 1, total_completions: 1, like_count: 0,
  created_at: q.created_at, group_name: 'ILLIT', group_slug: 'illit', display_color: '#7c3aed', text_color: '#fff', logo_url: null, fandom_name: 'GLLIT',
  creator_username: 'fan', creator_avatar_url: null, creator_avatar_bg: '#222', creator_avatar_text: '#fff', creator_xp: 1, question_count: 10, cover_image_url: null,
}));

vi.mock('@/lib/db/queries/quizzes', () => ({ getQuizzesByGroup: async () => CARDS }));
vi.mock('@/lib/db/queries/related-quizzes', () => ({ getRelatedQuizzes: async () => [] }));
vi.mock('@/lib/db/queries/trivia', () => ({ hasTriviaPage: async () => false, TRIVIA_MIN_FACTS: 9 }));
vi.mock('@/lib/db/queries/group-hub', () => ({
  getGroupNameAllGame: async () => ({ slug: 'illit-name-all', members: [{ name: 'Yunah', photoUrl: null }], count: 5 }),
  getGroupBlindtestInfo: async () => ({ qualifies: false, songs: 0 }),
  getGroupWarRank: async () => null,
  getGroupActiveComeback: async () => null,
  getGroupMvPulse: async () => null,
  getGroupFanKnowledge: async () => ({ masteredCount: 0, avgAccuracy: null, trackedPlays: 0, topFans: [] }),
}));
vi.mock('@/lib/db/queries/group-freshness', async (orig) => ({ ...(await orig<object>()), getGroupContentDate: async () => '2026-10-01T00:00:00Z' }));
vi.mock('@/lib/ux-v1/p3/data', () => ({
  getHubQuizzes: async () => { if (hubRead.fails) throw new Error('read failed'); return [...HUB_QUIZZES, ...hubRead.extra]; },
  getGroupsIndex: async () => [],
  getPlayableSongs: async () => ({}),
  getGroupCommentsWithTeam: async () => [],
}));
vi.mock('@/lib/ux-v1/p3/growth-data', () => ({ getHubGrowth: async () => null }));
// The groups whose Which member page is served (only read for the SEVENTEEN opening, check S2B-G6).
vi.mock('@/lib/personality/data', async (orig) => ({ ...(await orig<object>()), getWmaGroupSlugs: async () => hubRead.wma }));
// failClosed() shortens the page revalidate through unstable_cache, which needs the Next runtime; the test keeps its read-failure path and nothing else.
vi.mock('@/lib/ux-v1/p3/reads', async (orig) => ({ ...(await orig<object>()), failClosed: async () => {} }));
vi.mock('@/lib/ux-v12', () => ({ isUxV12: () => false }));

let refs: Map<unknown, string>;
// The first import of hub.tsx is slow; it is paid here (the hook budget), not inside the first test.
beforeAll(async () => {
  await import('@/components/group/ux-v1/hub');
  const found = await clientRefsOf(['components/group/ux-v1/hub.tsx'].map((f) => `${SRC}${f}`));
  expect(found.unloaded).toEqual([]);
  refs = found.refs;
}, 60_000);

async function render(g: Group): Promise<FlightValue> {
  flags.__v12 = false;
  const { GroupHubV11 } = await import('@/components/group/ux-v1/hub');
  return flightTree(await GroupHubV11({ group: g }), { client: refs });
}

/** Every ld+json script of a Flight tree, parsed. */
function ldBlocks(tree: FlightValue): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  const walk = (v: FlightValue): void => {
    if (Array.isArray(v)) {
      if (v[0] === '$' && v[1] === 'script' && typeof v[3] === 'object' && v[3] !== null && !Array.isArray(v[3]) && v[3].type === 'application/ld+json') {
        out.push(JSON.parse(((v[3].dangerouslySetInnerHTML as { __html: string }).__html)) as Record<string, unknown>);
        return;
      }
      for (const x of v) walk(x);
    } else if (v && typeof v === 'object') for (const x of Object.values(v)) walk(x);
  };
  walk(tree);
  return out;
}

/** Every element [tag, props] of the tree whose className holds `cls`. */
function elements(tree: FlightValue, cls: string): Array<Record<string, FlightValue>> {
  const out: Array<Record<string, FlightValue>> = [];
  const walk = (v: FlightValue): void => {
    if (Array.isArray(v)) {
      if (v[0] === '$' && typeof v[3] === 'object' && v[3] !== null && !Array.isArray(v[3]) && typeof v[3].className === 'string' && v[3].className.split(' ').includes(cls)) out.push(v[3] as Record<string, FlightValue>);
      for (const x of v) walk(x);
    } else if (v && typeof v === 'object') for (const x of Object.values(v)) walk(x);
  };
  walk(tree);
  return out;
}

/** The links (href and text) inside an element's props. */
function links(props: FlightValue): Array<{ href: string; text: string }> {
  const out: Array<{ href: string; text: string }> = [];
  const walk = (v: FlightValue): void => {
    if (Array.isArray(v)) {
      // A plain <a> is ['$', 'a', key, props]; a client Link is ['$L', 'Link', props].
      const props = v[0] === '$' && v[1] === 'a' ? v[3] : v[0] === '$L' && v[1] === 'Link' ? v[2] : null;
      if (props && typeof props === 'object' && !Array.isArray(props)) out.push({ href: String(props.href), text: String(props.children) });
      for (const x of v) walk(x);
    } else if (v && typeof v === 'object') for (const x of Object.values(v)) walk(x);
  };
  walk(props);
  return out;
}

const strings = (v: FlightValue): string => {
  const s: string[] = [];
  const walk = (x: FlightValue): void => {
    if (typeof x === 'string') s.push(x);
    else if (Array.isArray(x)) for (const y of x) walk(y);
    else if (x && typeof x === 'object') for (const y of Object.values(x)) walk(y);
  };
  walk(v);
  return s.join('');
};

afterEach(() => { vi.useRealTimers(); });

describe('the opening paragraph of a hub with no curated seo_intro (A4-04)', () => {
  it('is the sourced ILLIT paragraph, its sources linked after it, and the CollectionPage description is the same text', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2027-02-01T12:00:00Z'));
    const tree = await render(group({}));
    const want = buildHubIntro({ slug: 'illit', name: 'ILLIT', quizzes: HUB_QUIZZES.map((q) => ({ title: String(q.title), difficulty: String(q.difficulty) })), blindtest: false, sourcedTrivia: false })!;
    expect(want.text.startsWith('ILLIT is a Belift Lab girl group')).toBe(true);
    const [lead] = elements(tree, 'p3-lead');
    expect(strings(lead!.children!).startsWith(want.text)).toBe(true);
    expect(links(lead!.children!)).toEqual([
      { href: 'https://en.wikipedia.org/wiki/Illit', text: 'Wikipedia' },
      { href: `https://www.wikidata.org/wiki/${want.sources[1]!.url.split('/').pop()}`, text: 'Wikidata' },
    ]);
    const page = ldBlocks(tree).find((b) => b['@type'] === 'CollectionPage') as { description: string };
    expect(page.description).toBe(want.text);
    expect(JSON.stringify(tree)).not.toMatch(/impossible deep cuts|plays and counting/);
  });

  it('BABYMONSTER: the rendered lead states no debut date and types no member count (check S2B-G1), its two sources linked', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2027-02-01T12:00:00Z'));
    const tree = await render(group({ id: 8, name: 'BABYMONSTER', slug: 'babymonster', fandom_name: 'MONSTIEZ' }));
    const [lead] = elements(tree, 'p3-lead');
    const text = strings(lead!.children!);
    expect(text.startsWith('BABYMONSTER is a girl group formed by YG Entertainment, and its full lineup released the EP Babymons7er on April 1, 2024.')).toBe(true);
    expect(text).not.toMatch(/debut/i);
    expect(text).not.toMatch(/\bseven\b|\b\d+[- ]members?\b/i);
    expect(links(lead!.children!).map((l) => l.text)).toEqual(['Wikipedia', 'Wikidata']);
  });

  it('SEVENTEEN: the lead ends on its A4 draft\'s Which member closer, linked, only when that page is served (check S2B-G6)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2027-02-01T12:00:00Z'));
    const seventeen = group({ id: 9, name: 'SEVENTEEN', slug: 'seventeen', fandom_name: 'CARAT' });
    hubRead.wma = ['seventeen'];
    try {
      const tree = await render(seventeen);
      const [lead] = elements(tree, 'p3-lead');
      expect(links(lead!.children!)[0]).toEqual({ href: '/which-seventeen-member-are-you', text: 'which SEVENTEEN member you are' });
      const page = ldBlocks(tree).find((b) => b['@type'] === 'CollectionPage') as { description: string };
      expect(page.description.endsWith('Not sure where to start? Find out which SEVENTEEN member you are.')).toBe(true);
      expect(page.description).toContain('The SEVENTEEN quizzes here are for fans and cover the members, songs and eras, from easy to hard.');
    } finally {
      hubRead.wma = [];
    }
    const without = await render(seventeen);
    const [lead] = elements(without, 'p3-lead');
    expect(links(lead!.children!).map((l) => l.text)).toEqual(['Wikipedia', 'Wikidata']);
    expect(strings(lead!.children!)).toContain('Not sure where to start? Open the most played SEVENTEEN quiz.');
  });

  it('a curated seo_intro still wins, with no source line', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2027-02-01T12:00:00Z'));
    const tree = await render(group({ seo_intro: 'Test your ILLIT knowledge.' }));
    const [lead] = elements(tree, 'p3-lead');
    expect(strings(lead!.children!)).toBe('Test your ILLIT knowledge.');
    expect(elements(tree, 'p3-src')).toHaveLength(0);
  });
});

describe('the dated event line of the About section (A6-06)', () => {
  it('shows the Kohaku line with its sources before the show, and nothing the day after', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-03T12:00:00Z'));
    const before = await render(group({}));
    const [line] = elements(before, 'p3-event');
    expect(strings(line!.children!)).toContain('ILLIT is in the lineup of the 77th NHK Kohaku Uta Gassen on December 31, 2026, its third Kohaku in a row.');
    expect(links(line!.children!).map((l) => l.text)).toEqual(['Sports Kyunghyang', 'Wikipedia', 'NHK']);
    vi.setSystemTime(new Date('2027-01-01T00:30:00Z'));
    expect(elements(await render(group({})), 'p3-event')).toHaveLength(0);
  });
});

describe('the songs and albums section (A1-08, A4-05)', () => {
  // Check S2B-ADV-02: the hub section owns the "{group} discography quiz" cluster (TARGETS.md, #songs), so no /q/ link takes the cluster words
  // (rulebook 15): each quiz is linked by its own card title, and the sentence names an album quiz only when one names its albums.
  it('lists the song and album quizzes after the quiz list, each by its own title, the album quiz first in the sentence', async () => {
    hubRead.extra = [
      { ...row(1), slug: 'illit-albums-quiz', title: 'ILLIT albums and EPs', total_completions: 4, play_count: 9 },
      { ...row(2), slug: 'illit-song-test', title: 'ILLIT song test', total_completions: 30, play_count: 40 },
    ];
    try {
      const tree = await render(group({}));
      const [sec] = elements(tree, 'p3-songs');
      expect(sec).toBeDefined();
      expect(sec!.id).toBe('songs');
      const text = strings(sec!.children!);
      expect(text).toContain('ILLIT songs and albums quizzes');
      expect(text).toContain('3 ILLIT quizzes are about songs, albums and music videos. For the discography, start with ');
      const hrefs = links(sec!.children!);
      // The sentence links the quiz that names the albums, even when another song quiz is played more, by that quiz's own title.
      expect(hrefs[0]).toEqual({ href: '/q/illit-albums-quiz', text: 'ILLIT albums and EPs' });
      expect(hrefs.slice(1).map((l) => l.href)).toEqual(['/q/illit-song-test', '/q/illit-quiz-number-2', '/q/illit-albums-quiz']);
      expect(hrefs.some((l) => /discography quiz|^ILLIT quiz$/i.test(l.text))).toBe(false);
    } finally {
      hubRead.extra = [];
    }
  });

  it('without an album or discography quiz, the sentence links none and the list keeps the card titles', async () => {
    hubRead.extra = [{ ...row(2), slug: 'illit-song-test', title: 'ILLIT song test', total_completions: 30, play_count: 40 }];
    try {
      const tree = await render(group({}));
      const [sec] = elements(tree, 'p3-songs');
      const text = strings(sec!.children!);
      expect(text).toContain('2 ILLIT quizzes are about songs, albums and music videos, most played first.');
      expect(text).not.toMatch(/discography/);
      expect(links(sec!.children!).map((l) => l.href)).toEqual(['/q/illit-song-test', '/q/illit-quiz-number-2']);
    } finally {
      hubRead.extra = [];
    }
  });

  it('prints its count through atLeast, as every head does (check S2B-ADV-12, rulebook 4.2)', async () => {
    // 120 song quizzes plus the fixture's "Guess the ILLIT song": 121, shown "120+", never the exact number.
    hubRead.extra = Array.from({ length: 120 }, (_, i) => ({ ...row(2), slug: `illit-song-quiz-${i}`, title: `ILLIT song quiz ${i}` }));
    try {
      const tree = await render(group({}));
      const [sec] = elements(tree, 'p3-songs');
      const text = strings(sec!.children!);
      expect(text).toContain('120+ ILLIT quizzes are about songs, albums and music videos');
      expect(text).not.toContain('121');
    } finally {
      hubRead.extra = [];
    }
  });

  it('a hub with fewer than two song or album quizzes has no section', async () => {
    expect(elements(await render(group({})), 'p3-songs')).toHaveLength(0);
  });
});

describe('the debut year of the hub (check S2B-ADV-01, audit A4-06)', () => {
  it('Stray Kids, stored inception 2017 against a 2018 debut: no "Debut" in the facts strip, no debut in About, no debut question in the FAQ or the FAQPage', async () => {
    const skz = group({ id: 10, name: 'Stray Kids', slug: 'stray-kids', fandom_name: 'STAY', ...({ inception_date: '2017-03-25' } as Partial<Group>) });
    const tree = await render(skz);
    const [strip] = elements(tree, 'p3-facts');
    expect(strip ? strings(strip.children!) : '').not.toMatch(/Debut/);
    const all = JSON.stringify(tree);
    expect(all).not.toMatch(/debuted in 2017|When did Stray Kids debut/);
    const faq = ldBlocks(tree).find((b) => b['@type'] === 'FAQPage') as { mainEntity?: Array<{ name: string }> } | undefined;
    expect((faq?.mainEntity ?? []).map((q) => q.name)).not.toContain('When did Stray Kids debut?');
    // ILLIT, whose two sources agree on 2024, keeps its year in the strip.
    const illit = await render(group({ ...({ inception_date: '2024-03-25' } as Partial<Group>) }));
    const [illitStrip] = elements(illit, 'p3-facts');
    expect(strings(illitStrip!.children!)).toMatch(/Debut.{0,40}2024/);
  });
});
