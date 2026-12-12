// SEO-2 S2, S4, S5 (A5 sections 6.3 and 6.6): the JSON-LD of a kpopquiz.org group hub says what the page shows. The hub is rendered like the Flight serializer writes it (lib/o1-flight-tree.ts, the way
// components/o1-kpop-tree.test.ts does), its ld+json scripts are parsed and every value is compared with the visible text: the trail of the breadcrumb, the count of quizzes (the facts line, the FAQ
// answer and numberOfItems are one number, the published quizzes the page lists, never the groups.quiz_count counter), and the entity of `about` (the ids come from the fetched files, never typed).
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { groupGeneration } from '@/lib/generations/generations';
import { clientRefsOf, flightTree } from '@/lib/o1-flight-tree';

import type { FlightValue } from '@/lib/o1-flight-tree';
import type { Group } from '@/lib/db/types';

const SRC = fileURLToPath(new URL('../../..', import.meta.url));
const hubRead = vi.hoisted(() => ({ fails: false }));
const flags = globalThis as { __v12?: boolean };

const group = (over: Partial<Group>): Group => ({
  id: 7, name: 'ILLIT', slug: 'illit', fandom_name: 'GLLIT', display_color: '#7c3aed', text_color: '#ffffff', logo_url: null,
  quiz_count: 99, // the denormalised counter, deliberately WRONG: the page must never print it
  total_plays: 100, seo_intro: 'Test your ILLIT knowledge.', is_custom: false, needs_review: false, created_by_user: false, created_at: '2025-03-05T10:00:00Z', generation: null, ...over,
});

const row = (i: number): Record<string, unknown> => ({
  slug: `illit-quiz-number-${i}`, title: `ILLIT quiz number ${i}`, quiz_type: 'multiple_choice', difficulty: 'easy', play_count: 100 - i, like_count: 1,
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
  getHubQuizzes: async () => { if (hubRead.fails) throw new Error('read failed'); return HUB_QUIZZES; },
  getGroupsIndex: async () => [],
  getPlayableSongs: async () => ({}),
  getGroupCommentsWithTeam: async () => [],
}));
vi.mock('@/lib/ux-v1/p3/growth-data', () => ({ getHubGrowth: async () => null }));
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

/** The text of the first element whose className holds `cls`, its strings joined. */
function textOf(tree: FlightValue, cls: string): string {
  let found: FlightValue | null = null;
  const find = (v: FlightValue): void => {
    if (found) return;
    if (Array.isArray(v)) {
      if (v[0] === '$' && typeof v[3] === 'object' && v[3] !== null && !Array.isArray(v[3]) && typeof v[3].className === 'string' && v[3].className.split(' ').includes(cls)) { found = v; return; }
      for (const x of v) find(x);
    } else if (v && typeof v === 'object') for (const x of Object.values(v)) find(x);
  };
  find(tree);
  const strings: string[] = [];
  const collect = (v: FlightValue): void => {
    if (typeof v === 'string') strings.push(v);
    else if (Array.isArray(v)) for (const x of v) collect(x);
    else if (v && typeof v === 'object') for (const x of Object.values(v)) collect(x);
  };
  if (found) collect((found as FlightValue[])[3]!);
  return strings.join('|');
}

describe('a kpopquiz.org group hub (ILLIT: not a strengthened hub)', () => {
  it('S4: the BreadcrumbList is the visible trail (Groups, then the group), with the same labels and addresses', async () => {
    const tree = await render(group({}));
    const crumb = ldBlocks(tree).find((b) => b['@type'] === 'BreadcrumbList') as { itemListElement: { position: number; name: string; item?: string }[] };
    expect(crumb.itemListElement).toEqual([
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://kpopquiz.org/' },
      { '@type': 'ListItem', position: 2, name: 'Groups', item: 'https://kpopquiz.org/groups' },
      { '@type': 'ListItem', position: 3, name: 'ILLIT' },
    ]);
    const visible = textOf(tree, 'p3-crumb');
    expect(visible).toContain('Groups');
    expect(visible).toContain('ILLIT');
    expect(visible).not.toContain('Quizzes');
  });

  it('S5: one number. numberOfItems, the FAQ answer and the FAQPage text are the published quizzes the page lists, not the counter', async () => {
    const tree = await render(group({}));
    const blocks = ldBlocks(tree);
    const page = blocks.find((b) => b['@type'] === 'CollectionPage') as { mainEntity: { numberOfItems: number } };
    expect(page.mainEntity.numberOfItems).toBe(HUB_QUIZZES.length);
    expect(typeof page.mainEntity.numberOfItems).toBe('number');
    const faq = blocks.find((b) => b['@type'] === 'FAQPage') as { mainEntity: { name: string; acceptedAnswer: { text: string } }[] };
    const howMany = faq.mainEntity.find((q) => q.name === 'How many ILLIT quizzes are there?')!;
    expect(howMany.acceptedAnswer.text).toContain(`${HUB_QUIZZES.length} free fan-made`);
    expect(JSON.stringify(blocks)).not.toContain('99');
    expect(textOf(tree, 'group-faq') + JSON.stringify(tree)).not.toContain('99 free fan-made');
  });

  it('S2: `about` is the MusicGroup with the Wikidata and Wikipedia items the generations file holds, an @id and the WebSite it belongs to', async () => {
    const gen = groupGeneration('illit')!;
    const blocks = ldBlocks(await render(group({})));
    const page = blocks.find((b) => b['@type'] === 'CollectionPage') as Record<string, unknown>;
    expect(page.about).toEqual({ '@type': 'MusicGroup', name: 'ILLIT', sameAs: [`https://www.wikidata.org/wiki/${gen.wikidata}`, gen.wikipedia] });
    expect(gen.wikidata).toMatch(/^Q\d+$/);
    expect(page['@id']).toBe('https://kpopquiz.org/illit-quiz#page');
    expect(page.isPartOf).toEqual({ '@id': 'https://kpopquiz.org/#website' });
    expect(page.url).toBe('https://kpopquiz.org/illit-quiz');
  });

  it('S2: a hub with a fetched item of its own (BTS) keeps its official site in sameAs; the General K-pop category names no group', async () => {
    const bts = ldBlocks(await render(group({ id: 3, name: 'BTS', slug: 'bts', fandom_name: 'ARMY' }))).find((b) => b['@type'] === 'CollectionPage') as { about: { sameAs: string[] } };
    expect(bts.about.sameAs.length).toBeGreaterThanOrEqual(3);
    expect(bts.about.sameAs[0]).toMatch(/^https:\/\/www\.wikidata\.org\/wiki\/Q\d+$/);
    const cat = await render(group({ id: 1, name: 'General K-pop', slug: 'general-kpop', fandom_name: 'K-pop fans' }));
    const catBlocks = ldBlocks(cat);
    expect(catBlocks.find((b) => b['@type'] === 'CollectionPage')).not.toHaveProperty('about');
    const crumb = catBlocks.find((b) => b['@type'] === 'BreadcrumbList') as { itemListElement: { name: string; item?: string }[] };
    expect(crumb.itemListElement[1]).toMatchObject({ name: 'Quizzes', item: 'https://kpopquiz.org/quizzes' });
    expect(textOf(cat, 'p3-crumb')).toContain('Quizzes');
  });

  it('S2/S3: a soloist is a Person (the Wikidata item of IU is a human item), never a MusicGroup', async () => {
    const gen = groupGeneration('iu')!;
    expect(gen.unlabelled).toBe('solo');
    const page = ldBlocks(await render(group({ id: 21, name: 'IU', slug: 'iu', fandom_name: 'UAENA' }))).find((b) => b['@type'] === 'CollectionPage') as { about: Record<string, unknown> };
    expect(page.about).toEqual({ '@type': 'Person', name: 'IU', sameAs: [`https://www.wikidata.org/wiki/${gen.wikidata}`, gen.wikipedia] });
  });

  it('S5: no read, no number. A failed quiz read prints no "0 free" lead and no numberOfItems', async () => {
    hubRead.fails = true;
    try {
      const tree = await render(group({}));
      const blocks = ldBlocks(tree);
      const page = blocks.find((b) => b['@type'] === 'CollectionPage') as { mainEntity: Record<string, unknown> };
      expect(page.mainEntity).not.toHaveProperty('numberOfItems');
      expect(JSON.stringify(tree)).not.toContain('0 free fan-made');
      expect(JSON.stringify(blocks)).not.toContain('0 free fan-made');
    } finally {
      hubRead.fails = false;
    }
  });
});
