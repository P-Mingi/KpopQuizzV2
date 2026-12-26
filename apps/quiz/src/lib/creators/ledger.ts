// COUTS-1: the plays behind the creators board, counted a day at a time.
//
// The board needs every play ever made, and read them all again each hour: one page of 1,000 rows after the other through a growing
// OFFSET, the heaviest query of the database. But its rule is "once per player per quiz per UTC DAY" (./board.ts), so two days never
// share a counted play and the count of all time is the sum of the counts of the days. A day that is over is counted once and kept;
// what is before the month is one kept total; each hour only the rows of the day in progress are read. countDays() gives the
// same numbers as countPlays() over all the rows (ledger.test.ts compares the two).
//
// Freshness: a new play shows within the hour, as before. A play CHANGED afterwards (a guest who signs in and claims it, an erased account)
// is seen when its period is read again: a day for the current month, a week for the months before.

import { fetchRowsByTime } from '@/lib/db/keyset';
import { inTurn, kept } from '@/lib/db/kept';
import { DAY_MS, closedDays, dayKey, openFrom } from '@/lib/plays/days';
import { createPublicReadClient } from '@/lib/supabase/server';

import { playerKey, utcDay } from './board';

import type { Counted, PlayRow, QuizRow } from './board';

/**
 * One quiz over one period: its counted plays (once per player per day, team accounts out). `own` lists the counts of the signed-in
 * players of a quiz whose creator was not known at the read (not published then): the creator's own plays are taken out at the sum.
 */
export interface PeriodCount { n: number; own?: Record<string, number> }
export type Period = Record<string, PeriodCount>;

type Creators = ReadonlyMap<string, Pick<QuizRow, 'creator_id'>>;

export function countPeriod(rows: readonly PlayRow[], quizzes: Creators, team: ReadonlySet<string>): Period {
  const seen = new Set<string>();
  const out: Period = {};
  for (const p of rows) {
    if (p.player_id && team.has(p.player_id)) continue;
    const quiz = quizzes.get(p.quiz_id);
    if (quiz && p.player_id && p.player_id === quiz.creator_id) continue;
    const key = `${p.quiz_id}|${playerKey(p)}|${utcDay(p.created_at)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const c = (out[p.quiz_id] ??= { n: 0 });
    c.n += 1;
    if (!quiz && p.player_id) {
      const own = (c.own ??= {});
      own[p.player_id] = (own[p.player_id] ?? 0) + 1;
    }
  }
  return out;
}

/** The sum of periods as countPlays gives it: published quizzes only, excluded creators out. */
export function countDays(periods: readonly Period[], quizzes: ReadonlyMap<string, QuizRow>, excluded: ReadonlySet<string>): Counted {
  const byCreator = new Map<string, number>();
  const byQuiz = new Map<string, number>();
  for (const period of periods) {
    for (const [quizId, c] of Object.entries(period)) {
      const creator = quizzes.get(quizId)?.creator_id;
      if (!creator || excluded.has(creator)) continue;
      const n = c.n - (c.own?.[creator] ?? 0);
      if (n <= 0) continue;
      byCreator.set(creator, (byCreator.get(creator) ?? 0) + n);
      byQuiz.set(quizId, (byQuiz.get(quizId) ?? 0) + n);
    }
  }
  return { byCreator, byQuiz };
}

const readRows = (from: number | undefined, before: number | undefined): Promise<PlayRow[]> => {
  const db = createPublicReadClient();
  const iso = (ms: number | undefined): string | undefined => (ms === undefined ? undefined : new Date(ms).toISOString());
  return fetchRowsByTime<PlayRow>(() => db.from('plays').select('id, quiz_id, player_id, anon_id, created_at'), { from: iso(from), before: iso(before) });
};

export interface PeriodOf { /** First day of the period ("2026-12-05"), or null for everything before the month. */ day: string | null; period: Period }

/** Every play, as periods: before the month, each closed day of the month, the day in progress (two around midnight). */
export async function readPeriods(quizzes: Creators, teamKey: string, nowMs: number = Date.now()): Promise<PeriodOf[]> {
  const team = new Set(teamKey.split(',').filter(Boolean));
  const open = openFrom(nowMs);
  const d = new Date(open);
  const month = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
  const days = closedDays(month, nowMs);
  const read = async (from: number | undefined, before: number | undefined): Promise<Period> => countPeriod(await readRows(from, before), quizzes, team);
  const before = await kept(['creators:before-month:v1', dayKey(month), teamKey], () => read(undefined, month), { revalidate: 7 * 86_400, tags: ['creators'] });
  const [closed, live] = await Promise.all([
    inTurn(days, 4, (day) => kept(['creators:day:v1', dayKey(day), teamKey], () => read(day, day + DAY_MS), { revalidate: 86_400, tags: ['creators'] })),
    readRows(open, undefined),
  ]);
  const liveDays = [...new Set(live.map((p) => utcDay(p.created_at)))];
  return [
    { day: null, period: before },
    ...days.map((day, i) => ({ day: dayKey(day), period: closed[i]! })),
    ...liveDays.map((day) => ({ day, period: countPeriod(live.filter((p) => utcDay(p.created_at) === day), quizzes, team) })),
  ];
}
