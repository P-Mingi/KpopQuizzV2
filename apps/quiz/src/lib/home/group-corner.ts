// UX-2 D (kpopquiz.org): the data of "Your {Group} corner" on the home, read by GET /api/home/group-corner?slug= (ISR 1 h) once a fan has a remembered group.
// Nothing here is new data: the group row, the quiz count (published), the hub's top quiz (same order as the hub: popular, hubTopSlug), the blind test songs and the
// hub's "ways to play" (lib/ux-v1/p3/growth.ts). The pure part (buildCorner) decides what is shown, the reads are the caller's, so it is testable without a database.
import { levelOf } from '@/components/ux-v1/quiz-card';
import { getGroupBlindtestInfo } from '@/lib/db/queries/group-hub';
import { getGroupBySlug } from '@/lib/db/queries/groups';
import { getQuizzesByGroup } from '@/lib/db/queries/quizzes';
import { isConfiguredImageHost } from '@/lib/image-hosts';
import { WMA_QUESTION_COUNT } from '@/lib/personality/parse';
import { hubTopSlug } from '@/lib/quiz/mini-quiz';
import { avgScorePct } from '@/lib/quiz/scoring';
import { groupPhotoUrl } from '@/lib/ux-v1/a0/group-photos';
import { QUIZ_TYPE_LABEL } from '@/lib/ux-v1/a0/icons';
import { recordedPhotoOrNull } from '@/lib/ux-v1/a0/unrecorded-photos';
import { comma, groupInitials } from '@/lib/ux-v1/p1/format';
import { FANS_PICKED_ID, waysToPlay } from '@/lib/ux-v1/p3/growth';
import { getHubGrowth } from '@/lib/ux-v1/p3/growth-data';
import { isCategoryGroup } from '@/lib/ux-v1/p3/model';

import type { QuizCardData } from '@/lib/db/types';
import type { WaysInput, WayTile } from '@/lib/ux-v1/p3/growth';

/** Under this many published quizzes the group has no corner (the home stays in its first-visit state). */
export const CORNER_MIN_QUIZZES = 3;
/** The top quiz card needs this many plays, else only the tiles show (spec 4.4 D). */
export const CORNER_BEST_MIN_PLAYS = 50;
/** The top quiz card prints its average from this many completed runs (the home rule of lib/ux-v1/p1/format.ts). */
export const CORNER_AVG_MIN_RUNS = 3;

export interface CornerTile { key: WayTile['key']; href: string; title: string; sub: string }
export interface CornerBest { href: string; title: string; cover: string | null; type: string; level: string; plays: number; playsLabel: string; avgPct: number | null }
export interface GroupCornerData {
  slug: string;
  name: string;
  fandom: string | null;
  initials: string;
  photo: string | null;
  quizzes: number;
  songs: number;
  hub: string;
  best: CornerBest | null;
  tiles: CornerTile[];
}

export interface CornerInput {
  group: { slug: string; name: string; fandom: string | null; quizzes: number };
  songs: number;
  top: QuizCardData | null;
  ways: WaysInput;
}

/** The compact play count of the card: 5.2k, 12k, 350 (one decimal under 10k, as the home cards print it). */
export function playsShort(n: number): string {
  if (n >= 10_000) return `${Math.round(n / 1000)}k`;
  if (n >= 1000) return `${(Math.round(n / 100) / 10).toString()}k`;
  return String(n);
}

function tileSub(t: WayTile, i: WaysInput): string {
  switch (t.key) {
    case 'quizzes': return comma(i.quizzes);
    case 'blindtest': return `${comma(i.songs)} ${i.songs === 1 ? 'song' : 'songs'}`;
    case 'name-all': return i.nameAll ? `${comma(i.nameAll.members)} members` : 'Members';
    case 'which-member': return `${WMA_QUESTION_COUNT} questions`;
    case 'this-or-that': return i.thisOrThat?.votes != null ? `${comma(i.thisOrThat.votes)} votes` : 'Pick one';
    case 'live': return 'Big screen';
  }
}

/** The corner, or null: under CORNER_MIN_QUIZZES published quizzes there is none. A format the group does not have is absent from the tiles, and under two tiles there is no tiles row. */
export function buildCorner(i: CornerInput, hubPath: string): GroupCornerData | null {
  if (i.group.quizzes < CORNER_MIN_QUIZZES) return null;
  const top = i.top && i.top.play_count >= CORNER_BEST_MIN_PLAYS ? i.top : null;
  const own = top ? recordedPhotoOrNull(top.cover_image_url) : null;
  const photo = groupPhotoUrl(i.group.slug);
  const best: CornerBest | null = top ? {
    href: `/q/${top.slug}`,
    title: top.title,
    cover: (own && isConfiguredImageHost(own) ? own : null) ?? photo,
    type: QUIZ_TYPE_LABEL[top.quiz_type] ?? 'Classic',
    level: levelOf(top.difficulty).label,
    plays: top.play_count,
    playsLabel: `${playsShort(top.play_count)} plays`,
    // The one average rule of the site (lib/quiz/scoring.ts, as the hub cards): a guess-from-clues quiz gives up to 3 points a question. Under 3 runs, none.
    avgPct: (top.total_completions ?? 0) >= CORNER_AVG_MIN_RUNS ? avgScorePct(top) : null,
  } : null;
  const tiles = waysToPlay(i.ways).map((t): CornerTile => ({
    key: t.key,
    title: t.title,
    sub: tileSub(t, i.ways),
    href: t.key === 'quizzes' ? hubPath : t.href === `#${FANS_PICKED_ID}` ? `${hubPath}#${FANS_PICKED_ID}` : t.href.startsWith('#') ? `${hubPath}${t.href}` : t.href,
  }));
  return {
    slug: i.group.slug, name: i.group.name, fandom: i.group.fandom, initials: groupInitials(i.group.name), photo,
    quizzes: i.group.quizzes, songs: i.songs, hub: hubPath, best, tiles,
  };
}

const SLUG = /^[a-z0-9][a-z0-9-]{0,80}$/;

/** The reads. null: unknown or hidden group, a category, fewer than CORNER_MIN_QUIZZES quizzes, or a failed group read (the home then stays in state 1). */
export async function getGroupCorner(slug: string): Promise<GroupCornerData | null> {
  if (!SLUG.test(slug) || isCategoryGroup(slug)) return null;
  const g = await getGroupBySlug(slug).catch(() => null);
  if (!g) return null;
  const published = g.quiz_count ?? 0;
  if (published < CORNER_MIN_QUIZZES) return null;
  const [pop, bt] = await Promise.all([
    getQuizzesByGroup(g.id, 'popular', 0, 10).catch(() => [] as QuizCardData[]),
    getGroupBlindtestInfo(g.id).catch(() => ({ qualifies: false, songs: 0 })),
  ]);
  const songs = bt.qualifies ? bt.songs : 0;
  const topSlug = hubTopSlug(pop);
  const top = pop.find((q) => q.slug === topSlug) ?? pop[0] ?? null;
  const growth = await getHubGrowth({ id: g.id, slug: g.slug, name: g.name }, published, songs).catch(() => null);
  const ways: WaysInput = growth?.ways ?? { slug: g.slug, name: g.name, quizzes: published, songs, nameAll: null, whichMember: null, thisOrThat: null, live: false };
  return buildCorner({ group: { slug: g.slug, name: g.name, fandom: g.fandom_name || null, quizzes: published }, songs, top, ways }, `/${g.slug}-quiz`);
}
