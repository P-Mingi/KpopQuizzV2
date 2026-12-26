import { fetchAllRows } from '@/lib/db/fetch-all';
import { createRankingSource } from '@/lib/duel/server';
import { duelKey, voterHash } from '@/lib/duel/token';

import { songKey } from './dedupe';
import { MIN_CORRECT_RATE, isExcluded } from './exclusions';
import { emptyHeadline, headlineCandidates } from './headline';
import { MIN_QUESTION_VOTES, MIN_SONG_DUELS, computePicks } from './picks';
import { playTotals, rankGroups, rankQuizzes } from './rankings';
import { MIN_LISTENS, computeSpeed } from './speed';

import type { SongRef } from './dedupe';
import type { PulseHeadline } from './headline';
import type { PickQuestion, PulsePick } from './picks';
import type { PulseGroupRank, PulseQuizRank, PulseTotals, RankedPlay } from './rankings';
import type { BtRunRow, PulseSong, SpeedReview } from './speed';
import type { MethodData } from './text';
import type { SupabaseClient } from '@supabase/supabase-js';

// Workstream T0: compute the Monthly K-pop Pulse payload from REAL first-party
// data (the `plays` events table, duel_votes, debates, profiles/quizzes counts)
// over a UTC month window. Thin sections return null and hide. Every number is
// traceable to a query here and dated by the window. No external scraping; the
// context corner is owner-curated pulse_citations.
//
// PU-1 (version 2): the songs named fastest in the blind test, a hard one, the song
// each fandom picks in the duels, the method and the headline candidates. Every new
// field is optional, so a report stored before still renders. kpopquiz.org only:
// quizzes and songs are read with an explicit site_id, never through forSite.

export interface PulseFandom { name: string; slug: string; plays: number; sentence: string }
export interface PulseQuiz { title: string; slug: string; group: string; plays: number }
export interface PulseDuel { prompt: string; winner: string; votes: number; sentence: string }
export interface PulseDebate { prompt: string; date: string; totalVotes: number; splits: { side: string; count: number; pct: number }[] }
export interface PulseCommunity { plays: number; quizzesCreated: number; newFans: number }
export interface PulseCitation { source: string; claim: string; url: string; as_of_date: string }

export interface PulsePayload {
  month: string;         // 'YYYY-MM'
  monthLabel: string;    // 'July 2026'
  windowStart: string;   // ISO
  windowEnd: string;     // ISO (exclusive)
  generatedAt: string;   // ISO
  fandom: PulseFandom | null;
  mostPlayed: PulseQuiz[];
  duel: PulseDuel | null;
  debate: PulseDebate | null;
  community: PulseCommunity;
  recognition: null;     // GATED: hidden until >= 30 recognitions/song exist (see note)
  citations: PulseCitation[];
  version?: 2;
  speed?: PulseSong[];
  hard?: PulseSong | null;
  picks?: PulsePick[];
  method?: MethodData;
  headline?: PulseHeadline;
  review?: SpeedReview & { picksSkipped: boolean };
  /** PU-1 ter, stored for the Fandoms and Quizzes reports and not shown yet. */
  fandoms?: PulseGroupRank[];
  quizzes?: PulseQuizRank[];
  totals?: PulseTotals;
  /** First publication of the month; generatedAt is the last computation that changed something. */
  publishedAt?: string;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DEBATE_MIN_VOTES = 20; // thin-metric gate: hide the debate section below this
// The cross-group catch-all bucket is not a real fandom, so it cannot "win"
// fandom of the month over the misc pile. Mirrors getFandomWarMap (community.ts).
const NON_FANDOM_SLUGS = new Set(['general-kpop']);
const SITE = 'kpop';
const PAGE = 1000;

function monthWindow(month: string): { start: string; end: string; label: string } {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const start = new Date(Date.UTC(y, m - 1, 1)).toISOString();
  const end = new Date(Date.UTC(y, m, 1)).toISOString();
  return { start, end, label: `${MONTHS[m - 1]} ${y}` };
}

interface PlayRow { quiz_id: string; quizzes: { slug: string; title: string; status?: string | null; group_id: number | null; groups: { name: string; slug: string } | null } | null }

/** The quiz plays of a window. Paginated in a fixed order: a month passes the 1000-row cap many times over. */
function readPlays(db: SupabaseClient, start: string, end: string): Promise<PlayRow[]> {
  return fetchAllRows<PlayRow>(() => db
    .from('plays')
    .select('quiz_id, quizzes!inner(slug, title, status, group_id, site_id, groups(name, slug))')
    .eq('quizzes.site_id', SITE)
    .gte('created_at', start)
    .lt('created_at', end)
    .order('created_at')
    .order('id'));
}

/** Every catalogue song of the site, inactive ones included (they were played). */
async function readSongs(db: SupabaseClient): Promise<Map<string, SongRef>> {
  const rows = await fetchAllRows<{ id: string; title: string; artist_name: string; groups: { slug: string } | null }>(() => db
    .from('songs').select('id, title, artist_name, groups(slug)').eq('site_id', SITE).order('id'));
  return new Map(rows.map((r) => [r.id, { id: r.id, title: r.title, artist: r.artist_name, groupSlug: r.groups?.slug ?? null }]));
}

/** The month's blind test runs of real players, read by key (id) so a run is never skipped or read twice. */
async function readRuns(db: SupabaseClient, start: string, end: string): Promise<BtRunRow[]> {
  const out: BtRunRow[] = [];
  let last: string | null = null;
  for (;;) {
    let q = db.from('bt_runs').select('id, created_at, is_test, user_agent_class, songs')
      .gte('created_at', start).lt('created_at', end).eq('is_test', false).neq('user_agent_class', 'bot')
      .order('id').limit(PAGE);
    if (last) q = q.gt('id', last);
    const { data, error } = await q;
    if (error) throw new Error(`bt_runs: ${error.message}`);
    const rows = (data ?? []) as Array<BtRunRow & { id: string }>;
    out.push(...rows);
    if (rows.length < PAGE) return out;
    last = rows[rows.length - 1]!.id;
  }
}

/**
 * The song questions of the duels with their names and vote logs. Team accounts are excluded by voter hash; with no key
 * they cannot be recognised, so no pick is published (null).
 */
async function readPicks(db: SupabaseClient, start: string, end: string, heldIds: ReadonlySet<string>, heldKeys: ReadonlySet<string>): Promise<PulsePick[] | null> {
  const key = duelKey();
  if (!key) return null;
  const source = createRankingSource(db);
  const questions = await source.questions();
  if (questions.length === 0) return [];
  const excludedVoters = new Set((await source.editorialUserIds()).map((id) => voterHash(key, `u:${id}`)));
  const { data: groupRows, error } = await db.from('groups').select('slug, name').in('slug', questions.map((q) => q.groupSlug));
  if (error) throw new Error(`groups: ${error.message}`);
  const groupNames = new Map(((groupRows ?? []) as Array<{ slug: string; name: string }>).map((g) => [g.slug, g.name]));
  const input: PickQuestion[] = [];
  for (const q of questions) {
    const group = groupNames.get(q.groupSlug);
    if (!group) continue;
    const { data, error: namesError } = await db.from('duel_ratings').select('entity_id, entity_name').eq('question_id', q.id).limit(PAGE);
    if (namesError) throw new Error(`duel_ratings: ${namesError.message}`);
    const songs = ((data ?? []) as Array<{ entity_id: string; entity_name: string }>).map((r) => ({ id: r.entity_id, title: r.entity_name }));
    input.push({ groupSlug: q.groupSlug, group, songs, votes: await source.votes(q.id) });
  }
  return computePicks({ questions: input, start: Date.parse(start), end: Date.parse(end), excludedVoters, heldIds, heldKeys });
}

export async function computePulse(db: SupabaseClient, month: string, nowIso: string): Promise<PulsePayload> {
  const { start, end, label } = monthWindow(month);

  // Pull the month's plays with the quiz + group embedded, and aggregate in JS.
  // Paginated: a busy month exceeds the 1000-row PostgREST cap, which would
  // silently truncate the fandom winner + top quizzes (V-REPAIR sweep B).
  const plays = await readPlays(db, start, end);
  // The whole previous month, for the change of rank.
  const [year, monthNumber] = month.split('-').map(Number) as [number, number];
  const previous = monthWindow(new Date(Date.UTC(year, monthNumber - 2, 1)).toISOString().slice(0, 7));
  const previousPlays: RankedPlay[] = await readPlays(db, previous.start, previous.end);

  // 1. Fandom of the month (most-played real fandom; the catch-all bucket cannot win).
  const byGroup = new Map<string, { name: string; slug: string; plays: number }>();
  for (const p of plays) {
    const g = p.quizzes?.groups;
    if (!g || NON_FANDOM_SLUGS.has(g.slug)) continue;
    const cur = byGroup.get(g.slug) ?? { name: g.name, slug: g.slug, plays: 0 };
    cur.plays += 1;
    byGroup.set(g.slug, cur);
  }
  const topGroup = [...byGroup.values()].sort((a, b) => b.plays - a.plays || a.slug.localeCompare(b.slug))[0];
  const fandom: PulseFandom | null = topGroup
    ? { ...topGroup, sentence: `${topGroup.name} was ${label}'s most-played fandom on kpopquiz.org, with ${topGroup.plays.toLocaleString('en-US')} quiz plays.` }
    : null;

  // 2. Most-played quizzes of the month (top 5).
  const byQuiz = new Map<string, PulseQuiz>();
  for (const p of plays) {
    if (!p.quizzes) continue;
    const cur = byQuiz.get(p.quiz_id) ?? { title: p.quizzes.title, slug: p.quizzes.slug, group: p.quizzes.groups?.name ?? 'K-pop', plays: 0 };
    cur.plays += 1;
    byQuiz.set(p.quiz_id, cur);
  }
  const mostPlayed = [...byQuiz.values()].sort((a, b) => b.plays - a.plays || a.slug.localeCompare(b.slug)).slice(0, 5);

  // 3. Duel verdict of the month (top matchup by votes; winner = most-won entity).
  const votes = await fetchAllRows<{ question_id: string; winner_id: string }>(() => db
    .from('duel_votes')
    .select('question_id, winner_id')
    .gte('created_at', start)
    .lt('created_at', end)
    .order('created_at')
    .order('id'));
  const duelByQ = new Map<string, { total: number; wins: Map<string, number> }>();
  for (const v of votes) {
    const q = duelByQ.get(v.question_id) ?? { total: 0, wins: new Map() };
    q.total += 1;
    q.wins.set(v.winner_id, (q.wins.get(v.winner_id) ?? 0) + 1);
    duelByQ.set(v.question_id, q);
  }
  const topDuelEntry = [...duelByQ.entries()].sort((a, b) => b[1].total - a[1].total || a[0].localeCompare(b[0]))[0];
  let duel: PulseDuel | null = null;
  let duelHeld = false;
  if (topDuelEntry) {
    const [qid, agg] = topDuelEntry;
    const topWinnerId = [...agg.wins.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0];
    const [{ data: q }, { data: rating }] = await Promise.all([
      db.from('duel_questions').select('prompt').eq('id', qid).maybeSingle(),
      topWinnerId ? db.from('duel_ratings').select('entity_name').eq('question_id', qid).eq('entity_id', topWinnerId).maybeSingle() : Promise.resolve({ data: null }),
    ]);
    const prompt = (q?.prompt as string) ?? 'Fan matchup';
    const winner = (rating?.entity_name as string) ?? 'the fan pick';
    duelHeld = isExcluded('KATSEYE', winner);
    duel = { prompt, winner, votes: agg.total, sentence: `Fans cast ${agg.total.toLocaleString('en-US')} votes on "${prompt}" in ${label}, and ${winner} came out on top.` };
  }

  // 4. Debate verdict (GATED: hide unless the top debate cleared DEBATE_MIN_VOTES).
  const { data: debates } = await db
    .from('daily_debates')
    .select('date, question_id')
    .gte('date', start.slice(0, 10))
    .lt('date', end.slice(0, 10));
  let debate: PulseDebate | null = null;
  if (debates && debates.length > 0) {
    const dates = (debates as { date: string; question_id: string }[]).map((d) => d.date);
    const { data: dvotes } = await db.from('debate_votes').select('date, side').in('date', dates);
    const byDate = new Map<string, Map<string, number>>();
    for (const v of (dvotes ?? []) as { date: string; side: string }[]) {
      const m = byDate.get(v.date) ?? new Map<string, number>();
      m.set(v.side, (m.get(v.side) ?? 0) + 1);
      byDate.set(v.date, m);
    }
    const ranked = [...byDate.entries()].map(([date, sides]) => ({ date, total: [...sides.values()].reduce((a, b) => a + b, 0), sides })).sort((a, b) => b.total - a.total || a.date.localeCompare(b.date));
    const top = ranked[0];
    if (top && top.total >= DEBATE_MIN_VOTES) {
      const dq = (debates as { date: string; question_id: string }[]).find((d) => d.date === top.date);
      const { data: q } = dq ? await db.from('duel_questions').select('prompt').eq('id', dq.question_id).maybeSingle() : { data: null };
      const splits = [...top.sides.entries()].map(([side, count]) => ({ side, count, pct: Math.round((count / top.total) * 100) })).sort((a, b) => b.count - a.count || a.side.localeCompare(b.side));
      debate = { prompt: (q?.prompt as string) ?? 'Daily debate', date: top.date, totalVotes: top.total, splits };
    }
  }

  // 5. Community growth (honest absolute numbers).
  const [playsCount, quizzesCount, fansCount] = await Promise.all([
    db.from('plays').select('id, quizzes!inner(site_id)', { count: 'exact', head: true }).eq('quizzes.site_id', SITE).gte('created_at', start).lt('created_at', end).then((r) => r.count ?? 0),
    db.from('quizzes').select('id', { count: 'exact', head: true }).eq('site_id', SITE).gte('created_at', start).lt('created_at', end).then((r) => r.count ?? 0),
    db.from('profiles').select('id', { count: 'exact', head: true }).gte('created_at', start).lt('created_at', end).then((r) => r.count ?? 0),
  ]);
  const community: PulseCommunity = { plays: playsCount, quizzesCreated: quizzesCount, newFans: fansCount };

  // 7. Context corner (owner-curated citations; only active ones).
  const { data: citeRows } = await db
    .from('pulse_citations')
    .select('source, claim, url, as_of_date')
    .eq('active', true)
    .order('ord');
  const citations = (citeRows ?? []) as PulseCitation[];

  // PU-1: blind test speed, then the duel picks (which hold out the same songs).
  const [refs, runs] = await Promise.all([readSongs(db), readRuns(db, start, end)]);
  const speed = computeSpeed(runs, refs);
  const heldKeys = new Set([...speed.review.excluded, ...speed.review.lowRate].map((s) => songKey(s.artist, s.title)));
  const picks = await readPicks(db, start, end, speed.heldIds, heldKeys);
  // The older verdict never names an excluded song either.
  if (duel && duelHeld) duel = null;

  return {
    month,
    monthLabel: label,
    windowStart: start,
    windowEnd: end,
    generatedAt: nowIso,
    fandom,
    mostPlayed,
    duel,
    debate,
    community,
    // Kept for the reports stored before version 2; recognition is `speed` now.
    recognition: null,
    citations,
    version: 2,
    speed: speed.songs,
    hard: speed.hard,
    picks: picks ?? [],
    method: { answers: speed.answers, from: speed.from, to: speed.to, minListens: MIN_LISTENS, minVotes: MIN_QUESTION_VOTES, minDuels: MIN_SONG_DUELS, minRate: MIN_CORRECT_RATE, held: speed.review.excluded.length },
    headline: emptyHeadline(headlineCandidates(speed.songs, speed.hard)),
    review: { ...speed.review, picksSkipped: picks === null },
    fandoms: rankGroups(plays, previousPlays),
    quizzes: rankQuizzes(plays),
    totals: playTotals(plays),
    publishedAt: nowIso,
  };
}
