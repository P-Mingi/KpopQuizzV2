// G8 (V12): server reads of the creators board (/creators). PUBLIC, cookie-free
// reads (the anon client), cached, so the page stays static/ISR. Reads only.
//
// The counts are computed here from the real `plays` rows with the rules of
// ./board.ts (unique player per quiz per day, own plays out, published quizzes
// only). COUTS-1: a day that is over is counted once and kept (./ledger.ts); each
// hour only the plays of the day in progress are read. Only counts are cached, never
// the rows. A failed read THROWS, so a blip is never stored: the board of one of the
// last hours is served, else the page shows "could not load", never an empty board.

import { fetchAllRows } from '@/lib/db/fetch-all';
import { keptFrom, peekKept } from '@/lib/db/kept';
import { getTeamIds } from '@/lib/editorial/accounts';
import { createPublicReadClient } from '@/lib/supabase/server';
import { avatarOf, quizzesLabel, realFandomName } from '@/lib/ux-v1/p9/format';

import { RISING_CARDS, monthStart, quizCounts, rankCreators, risingByFandom } from './board';
import { countDays, readPeriods } from './ledger';
import { forSite } from '@/lib/site/scope';

import type { AvatarView } from '@/lib/ux-v1/p9/format';
import type { QuizRow, Ranked } from './board';

/** Rows shown on each board (podium 3 + rows), like the v11 leaderboard boards. */
export const CREATORS_ROWS = 10;

interface Aggregate {
  since: string;
  month: Ranked[];
  all: Ranked[];
  /** Published quizzes per creator id. */
  quizzes: Record<string, number>;
  rising: Array<{ groupId: number; creatorId: string; plays: number; title: string; slug: string }>;
}

async function readAggregate(teamKey: string, now: Date): Promise<Aggregate> {
  const db = createPublicReadClient();
  const [quizRows, banned] = await Promise.all([
    fetchAllRows<QuizRow>(() => forSite(db.from('quizzes').select('id, creator_id, group_id, title, slug, created_at')).eq('status', 'published').order('id', { ascending: true })),
    fetchAllRows<{ id: string }>(() => db.from('profiles').select('id').not('banned_at', 'is', null).order('id', { ascending: true })),
  ]);
  if (quizRows.length === 0) throw new Error('creators: empty quizzes read');
  const quizzes = new Map(quizRows.map((q) => [q.id, q]));
  const team = new Set(teamKey.split(',').filter(Boolean));
  const excluded = new Set<string>([...team, ...banned.map((b) => b.id)]);
  const since = monthStart(now);
  // Editorial accounts are left out as creators AND as players (V12 F5b).
  const periods = await readPeriods(quizzes, teamKey, now.getTime());
  const firstDay = since.slice(0, 10);
  const all = countDays(periods.map((p) => p.period), quizzes, excluded);
  const month = countDays(periods.filter((p) => p.day !== null && p.day >= firstDay).map((p) => p.period), quizzes, excluded);
  const counts = quizCounts(quizRows);
  return {
    since,
    month: rankCreators(month.byCreator),
    all: rankCreators(all.byCreator),
    quizzes: Object.fromEntries(counts),
    rising: risingByFandom(quizRows, month.byQuiz, since, excluded)
      .slice(0, RISING_CARDS)
      .map((r) => {
        const q = quizzes.get(r.quizId)!;
        return { groupId: r.groupId, creatorId: r.creatorId, plays: r.plays, title: q.title, slug: q.slug };
      }),
  };
}

// One aggregate per UTC hour (the hour is in the key, so the first render of a new month never serves last month's board). When the
// database does not answer, the aggregate of one of the last hours of the same month is served.
const HOUR_MS = 3_600_000;
const FALLBACK_HOURS = 6;
const KEEP = { revalidate: 86_400, tags: ['creators'] };
const aggregateKey = (teamKey: string, hourMs: number): string[] => ['creators:aggregate:v3', teamKey, new Date(hourMs).toISOString()];

async function loadAggregate(teamKey: string, now: Date): Promise<Aggregate> {
  const hourMs = Math.floor(now.getTime() / HOUR_MS) * HOUR_MS;
  try {
    return await keptFrom(aggregateKey(teamKey, hourMs), () => readAggregate(teamKey, now), KEEP);
  } catch (err) {
    console.error('[creators] aggregate not read:', (err as Error)?.message ?? err);
    for (let h = 1; h <= FALLBACK_HOURS; h += 1) {
      const older = await peekKept<Aggregate>(aggregateKey(teamKey, hourMs - h * HOUR_MS), KEEP);
      if (older && older.since === monthStart(now)) return older;
    }
    throw err;
  }
}

// Renders and calls of the same instance that arrive together share one read.
let inFlight: { key: string; promise: Promise<Aggregate> } | null = null;

async function getAggregate(): Promise<Aggregate> {
  const teamKey = [...(await getTeamIds())].sort().join(',');
  if (inFlight?.key === teamKey) return inFlight.promise;
  const promise = loadAggregate(teamKey, new Date()).finally(() => { if (inFlight?.promise === promise) inFlight = null; });
  inFlight = { key: teamKey, promise };
  return promise;
}

export interface CreatorCard {
  rank: number;
  username: string;
  href: string;
  avatar: AvatarView;
  accent: string | null;
  font: string | null;
  bias: string | null;
  plays: number;
  /** "3 quizzes · STAY" */
  sub: string;
}

export interface RisingCard {
  /** The fandom ("EYEKON"), or the group when the fandom has no name. */
  fandom: string;
  username: string;
  href: string;
  quizTitle: string;
  quizHref: string;
  plays: number;
}

export interface CreatorsPageData {
  /** "October 2026" (UTC month of the board). */
  monthLabel: string;
  month: CreatorCard[];
  all: CreatorCard[];
  rising: RisingCard[];
}

interface ProfileRow {
  id: string;
  username: string | null;
  avatar_url: string | null;
  avatar_kind: string | null;
  avatar_ref: string | null;
  ult_groups: string[] | null;
  name_accent: string | null;
  name_font: string | null;
  bias: string | null;
}

interface GroupRow { id: number; slug: string; name: string; fandom_name: string | null }

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function monthLabelOf(sinceIso: string): string {
  const d = new Date(sinceIso);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

async function readPage(): Promise<CreatorsPageData> {
  const agg = await getAggregate();
  const top = (list: Ranked[]): Ranked[] => list.slice(0, CREATORS_ROWS);
  const ids = [...new Set([...top(agg.month), ...top(agg.all)].map((r) => r.id).concat(agg.rising.map((r) => r.creatorId)))];
  const db = createPublicReadClient();
  const [profs, groups] = await Promise.all([
    ids.length
      ? db.from('profiles').select('id, username, avatar_url, avatar_kind, avatar_ref, ult_groups, name_accent, name_font, bias').in('id', ids)
      : Promise.resolve({ data: [] as ProfileRow[], error: null }),
    forSite(db.from('groups').select('id, slug, name, fandom_name')),
  ]);
  if (profs.error) throw new Error(`creators profiles: ${profs.error.message}`);
  if (groups.error) throw new Error(`creators groups: ${groups.error.message}`);
  const byId = new Map(((profs.data ?? []) as ProfileRow[]).map((p) => [p.id, p]));
  const groupRows = (groups.data ?? []) as GroupRow[];
  const bySlug = new Map(groupRows.map((g) => [g.slug, g]));
  const byGroupId = new Map(groupRows.map((g) => [g.id, g]));

  const card = (r: Ranked): CreatorCard | null => {
    const p = byId.get(r.id);
    if (!p?.username) return null;
    const main = Array.isArray(p.ult_groups) && typeof p.ult_groups[0] === 'string' ? bySlug.get(p.ult_groups[0]) : undefined;
    const fandom = main ? realFandomName(main.fandom_name) : null;
    return {
      rank: r.rank,
      username: p.username,
      href: `/u/${encodeURIComponent(p.username)}`,
      avatar: avatarOf(p),
      accent: p.name_accent,
      font: p.name_font,
      bias: p.bias,
      plays: r.plays,
      sub: [quizzesLabel(agg.quizzes[r.id] ?? 0), fandom].filter(Boolean).join(' · '),
    };
  };
  const cards = (list: Ranked[]): CreatorCard[] => top(list).map(card).filter((c): c is CreatorCard => c !== null);

  return {
    monthLabel: monthLabelOf(agg.since),
    month: cards(agg.month),
    all: cards(agg.all),
    rising: agg.rising
      .map((r): RisingCard | null => {
        const p = byId.get(r.creatorId);
        const g = byGroupId.get(r.groupId);
        if (!p?.username || !g) return null;
        return {
          fandom: realFandomName(g.fandom_name) ?? g.name,
          username: p.username,
          href: `/u/${encodeURIComponent(p.username)}`,
          quizTitle: r.title,
          quizHref: `/q/${r.slug}`,
          plays: r.plays,
        };
      })
      .filter((c): c is RisingCard => c !== null),
  };
}

/** The whole page. Not wrapped in a cache of its own (unstable_cache entries cannot
 *  nest): the heavy part is the cached aggregate, the rest is two small reads per
 *  ISR render of /creators (revalidate 300). */
export async function getCreatorsPage(): Promise<CreatorsPageData> {
  return readPage();
}

export interface CreatorStanding {
  quizzes: number;
  month: { rank: number | null; plays: number };
  all: { rank: number | null; plays: number };
}

/** One creator's own place on both boards, from the same aggregate as the page
 *  (so the pinned row can never disagree with the board). */
export async function getCreatorStanding(userId: string): Promise<CreatorStanding> {
  const agg = await getAggregate();
  const find = (list: Ranked[]): { rank: number | null; plays: number } => {
    const r = list.find((x) => x.id === userId);
    return r ? { rank: r.rank, plays: r.plays } : { rank: null, plays: 0 };
  };
  return { quizzes: agg.quizzes[userId] ?? 0, month: find(agg.month), all: find(agg.all) };
}
