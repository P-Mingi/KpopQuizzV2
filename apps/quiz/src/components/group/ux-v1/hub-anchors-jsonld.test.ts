// SEO-2 R1-G1 (rulebook 7: JSON-LD values come from the same functions as the visible text; section 15: no markup that does not match the page; A7-02).
// A hub whose fan quizzes have generic creator titles ("Katseye", "KATSEYE quiz 2", "EYEKON quiz") shows each of them under its qualified anchor
// (cardAnchorTitle). The ItemList of its CollectionPage must name the same anchors, never the raw creator title, which repeats the hub's own phrase.
// The hub is rendered like the Flight serializer writes it (lib/o1-flight-tree.ts), as hub-jsonld.test.ts does, and its ld+json is parsed.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { cardAnchorTitle } from '@/lib/seo/card-title';
import { clientRefsOf, flightTree } from '@/lib/o1-flight-tree';

import type { FlightValue } from '@/lib/o1-flight-tree';
import type { Group } from '@/lib/db/types';

const SRC = fileURLToPath(new URL('../../..', import.meta.url));
const flags = globalThis as { __v12?: boolean };

const KATSEYE: Group = {
  id: 11, name: 'KATSEYE', slug: 'katseye', fandom_name: 'EYEKON', display_color: '#111111', text_color: '#ffffff', logo_url: null,
  quiz_count: 4, total_plays: 50, seo_intro: 'Test your KATSEYE knowledge.', is_custom: false, needs_review: false, created_by_user: false,
  created_at: '2025-03-05T10:00:00Z', generation: null,
};

// Three generic creator titles (the bare name, a numbered one, the fandom name with a quiz word) and one specific title (the control).
const TITLES = [
  { slug: 'katseye', title: 'Katseye', quiz_type: 'multiple_choice', difficulty: 'easy' },
  { slug: 'katseye-quiz-2', title: 'KATSEYE quiz 2', quiz_type: 'guess_from_clues', difficulty: 'medium' },
  { slug: 'eyekon-quiz', title: 'EYEKON quiz', quiz_type: 'true_false', difficulty: 'hard' },
  { slug: 'katseye-gnarly-era', title: 'KATSEYE Gnarly era deep cuts', quiz_type: 'multiple_choice', difficulty: 'hard' },
];
const HUB_QUIZZES = TITLES.map((t, i) => ({
  ...t, play_count: 100 - i, like_count: 1, total_score_sum: 100, total_completions: 10, question_count: 10, created_at: `2026-10-0${i + 1}T12:00:00Z`,
}));
const CARDS = TITLES.map((t, i) => ({
  id: `k-${i}`, ...t, language: 'en', play_count: 100 - i, total_score_sum: 1, total_completions: 1, like_count: 0, created_at: `2026-10-0${i + 1}T12:00:00Z`,
  group_name: 'KATSEYE', group_slug: 'katseye', display_color: '#111', text_color: '#fff', logo_url: null, fandom_name: 'EYEKON',
  creator_username: 'mingi', creator_avatar_url: null, creator_avatar_bg: '#222', creator_avatar_text: '#fff', creator_xp: 1, question_count: 10, cover_image_url: null,
}));

vi.mock('@/lib/db/queries/quizzes', () => ({ getQuizzesByGroup: async () => CARDS }));
vi.mock('@/lib/db/queries/related-quizzes', () => ({ getRelatedQuizzes: async () => [] }));
vi.mock('@/lib/db/queries/trivia', () => ({ hasTriviaPage: async () => false, TRIVIA_MIN_FACTS: 9 }));
vi.mock('@/lib/db/queries/group-hub', () => ({
  getGroupNameAllGame: async () => null,
  getGroupBlindtestInfo: async () => ({ qualifies: false, songs: 0 }),
  getGroupWarRank: async () => null,
  getGroupActiveComeback: async () => null,
  getGroupMvPulse: async () => null,
  getGroupFanKnowledge: async () => ({ masteredCount: 0, avgAccuracy: null, trackedPlays: 0, topFans: [] }),
}));
vi.mock('@/lib/db/queries/group-freshness', async (orig) => ({ ...(await orig<object>()), getGroupContentDate: async () => '2026-10-01T00:00:00Z' }));
vi.mock('@/lib/ux-v1/p3/data', () => ({
  getHubQuizzes: async () => HUB_QUIZZES,
  getGroupsIndex: async () => [],
  getPlayableSongs: async () => ({}),
  getGroupCommentsWithTeam: async () => [],
}));
vi.mock('@/lib/ux-v1/p3/growth-data', () => ({ getHubGrowth: async () => null }));
vi.mock('@/lib/ux-v1/p3/reads', async (orig) => ({ ...(await orig<object>()), failClosed: async () => {} }));
vi.mock('@/lib/ux-v12', () => ({ isUxV12: () => false }));

let refs: Map<unknown, string>;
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

/** The props of the first client element named `name` (["$L", name, props]). */
function clientProps(tree: FlightValue, name: string): Record<string, unknown> | null {
  let found: Record<string, unknown> | null = null;
  const walk = (v: FlightValue): void => {
    if (found) return;
    if (Array.isArray(v)) {
      if (v[0] === '$L' && v[1] === name && v[2] && typeof v[2] === 'object' && !Array.isArray(v[2])) { found = v[2] as Record<string, unknown>; return; }
      for (const x of v) walk(x);
    } else if (v && typeof v === 'object') for (const x of Object.values(v)) walk(x);
  };
  walk(tree);
  return found;
}

describe('R1-G1: the ItemList of a hub names the anchors the page shows', () => {
  it('a hub with generic creator titles: each ItemList name is the visible anchor of the quiz list, never the raw creator title', async () => {
    const tree = await render(KATSEYE);
    const page = ldBlocks(tree).find((b) => b['@type'] === 'CollectionPage') as { mainEntity: { itemListElement: { url: string; name: string }[] } };
    const names = new Map(page.mainEntity.itemListElement.map((e) => [e.url.replace('https://kpopquiz.org/q/', ''), e.name]));
    expect([...names.keys()]).toEqual(TITLES.map((t) => t.slug));

    // The visible list is the client island HubQuizzesLoader: its anchor is cardAnchorTitle of the props the server gives it.
    const props = clientProps(tree, 'HubQuizzesLoader') as { groupName: string; groupSlug: string; fandomName: string; quizzes: { slug: string; title: string; quiz_type: string; difficulty: string }[] };
    expect(props).not.toBeNull();
    const shown = new Map(props.quizzes.map((q) => [q.slug, cardAnchorTitle({ title: q.title, groupName: props.groupName, groupSlug: props.groupSlug, fandomName: props.fandomName, quizType: q.quiz_type, difficulty: q.difficulty })]));
    for (const [slug, name] of names) expect(name, slug).toBe(shown.get(slug));

    // The generic titles are qualified (the number kept), the specific one is the creator's own.
    expect(names.get('katseye')).toBe('KATSEYE easy trivia quiz');
    expect(names.get('katseye-quiz-2')).toBe('KATSEYE guess from clues quiz 2');
    expect(names.get('eyekon-quiz')).toBe('KATSEYE true or false quiz');
    expect(names.get('katseye-gnarly-era')).toBe('KATSEYE Gnarly era deep cuts');
    for (const raw of ['Katseye', 'KATSEYE quiz 2', 'EYEKON quiz']) expect([...names.values()]).not.toContain(raw);
  });

  it('the other ItemLists built from the same rows name the same anchor helper (home Trending, /quizzes, theme pages, popular pages)', () => {
    const read = (rel: string): string => readFileSync(`${SRC}${rel}`, 'utf8');
    const lists: Array<[string, string]> = [
      ['app/(site)/page.tsx', 'name: cardAnchorOf(q),'],
      ['app/(site)/quizzes/ux-page.tsx', 'name: cardAnchorOf(q),'],
      ['components/group/ux-v1/hub.tsx', 'name: cardAnchorTitle({ title: q.title, groupName: g.name, groupSlug: g.slug, fandomName: g.fandom_name ?? undefined, quizType: q.quiz_type, difficulty: q.difficulty }),'],
      ['components/quiz/popular-page.tsx', 'name: cardAnchorOf(r.card) }))'],
      ['components/group/ux-v1/theme-page.tsx', "name: cardAnchorTitle({ title: q.title, groupName: GENERAL_NAME, quizType: q.quizType, difficulty: q.difficulty }) }))"],
    ];
    for (const [file, line] of lists) {
      const src = read(file);
      expect(src, file).toContain(line);
      // No ListItem of a quiz is named by its raw title any more.
      expect(src, file).not.toMatch(/url: `\$\{[A-Z_a-z]+\}\/q\/\$\{(?:q|r\.card)\.slug\}`,\s*name: (?:q|r\.card)\.title/);
    }
  });
});
