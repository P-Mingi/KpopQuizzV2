// AD-1: the two automatic tasks of the panel. Each runs inside an existing cron, never fails it, and does nothing while the SQL
// (docs/pending-migrations/admin/AD1-socle.sql) is not applied.
//   refreshDailyStats        called by /api/cron/plays-counter-reconcile (nightly): yesterday and today (UTC) are recomputed, once a day only.
//   liftExpiredSuspensions   called by /api/cron/community-sweep (hourly): a suspension past its end is lifted.
import { logAdminAction } from '@/lib/admin/journal';
import { DAY_MS, dayFloor, openFrom } from '@/lib/plays/days';
import { closedDayCounts } from '@/lib/plays/window-counts';
import { createServiceRoleClient } from '@/lib/supabase/server';

import { liftOne } from './suspensions';

import type { SupabaseClient } from '@supabase/supabase-js';

export type TaskOutcome = 'done' | 'not_applied' | 'failed';

const missing = (code: string | undefined): boolean => code === '42P01' || code === '42883' || code === 'PGRST202' || code === 'PGRST205';

/** Plays of one closed UTC day per site, keyed by site id. Null when the day is not over yet. Throws when a read fails. */
export type ClosedDayPlays = (db: SupabaseClient, dayMs: number, nowMs: number) => Promise<Record<string, number> | null>;

/**
 * COUTS-1: the plays of a closed day, per site, from the count the popular windows keep for that day (lib/plays/window-counts.ts): read
 * once by whichever comes first, never again. Same rows as the SQL count (plays joined to quizzes): a play whose quiz is gone is left out.
 */
export const closedDayPlaysBySite: ClosedDayPlays = async (db, dayMs, nowMs) => {
  if (dayMs + DAY_MS > openFrom(nowMs)) return null;
  const perQuiz = new Map<string, number>();
  for (const [quiz, list] of Object.entries(await closedDayCounts(dayMs))) {
    let n = 0;
    for (let i = 1; i < list.length; i += 2) n += list[i]!;
    if (n > 0) perQuiz.set(quiz, n);
  }
  const ids = [...perQuiz.keys()];
  const bySite: Record<string, number> = {};
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await db.from('quizzes').select('id, site_id').in('id', ids.slice(i, i + 200));
    if (error) throw new Error(error.code ?? 'quizzes_read_failed');
    for (const q of (data ?? []) as { id: string; site_id: string }[]) bySite[q.site_id] = (bySite[q.site_id] ?? 0) + (perQuiz.get(q.id) ?? 0);
  }
  return bySite;
};

/**
 * The counted form (docs/pending-migrations/couts-1/002-admin-daily-stats-counted.sql): yesterday's plays come from closedDayPlaysBySite,
 * so the function reads plays for today only. Null when it cannot be used (the SQL is not applied, or the count could not be made): the
 * caller then runs the AD-1 function, which counts plays itself, exactly as before.
 */
async function refreshCounted(db: SupabaseClient, now: Date, from: string, to: string, closedDay: ClosedDayPlays): Promise<TaskOutcome | null> {
  let plays: Record<string, number> | null;
  try {
    plays = await closedDay(db, dayFloor(now.getTime()) - DAY_MS, now.getTime());
  } catch {
    console.error('[admin stats] closed day not counted, the full function runs');
    return null;
  }
  if (!plays) return null;
  const { error } = await db.rpc('admin_refresh_daily_stats_counted', { p_from: from, p_to: to, p_counted_to: from, p_quiz_plays: { [from]: plays } });
  if (!error) return 'done';
  if (!missing(error.code)) console.error('[admin stats] counted refresh failed:', error.code ?? 'unknown');
  return null;
}

export async function refreshDailyStats(db: SupabaseClient, now: Date = new Date(), closedDay: ClosedDayPlays = closedDayPlaysBySite): Promise<TaskOutcome> {
  try {
    // Two days only: duel_votes has no index on the date, each call scans the table (about 130 000 rows).
    const day = (back: number): string => new Date(now.getTime() - back * 86_400_000).toISOString().slice(0, 10);
    const counted = await refreshCounted(db, now, day(1), day(0), closedDay);
    if (counted) return counted;
    const { error } = await db.rpc('admin_refresh_daily_stats', { p_from: day(1), p_to: day(0) });
    if (!error) return 'done';
    if (missing(error.code)) return 'not_applied';
    console.error('[admin stats] refresh failed:', error.code ?? 'unknown');
    return 'failed';
  } catch {
    console.error('[admin stats] refresh failed');
    return 'failed';
  }
}

interface Due { id: number; user_id: string; created_by: string; starts_at: string; removed_quiz_ids: string[] | null }

/**
 * Lifts what expired: the account is unblocked and the quizzes THIS suspension removed are published again. An account banned again
 * outside this suspension keeps its ban and its quizzes stay removed. A step that fails leaves the line open for the next run.
 */
export async function liftExpiredSuspensions(client?: SupabaseClient, now: Date = new Date()): Promise<TaskOutcome> {
  try {
    const db = client ?? createServiceRoleClient();
    const { data, error } = await db.from('account_suspensions').select('id, user_id, created_by, starts_at, removed_quiz_ids')
      .is('lifted_at', null).not('ends_at', 'is', null).lte('ends_at', now.toISOString()).limit(50);
    if (error) {
      if (missing(error.code)) return 'not_applied';
      console.error('[admin suspensions] read failed:', error.code ?? 'unknown');
      return 'failed';
    }
    let outcome: TaskOutcome = 'done';
    for (const s of (data ?? []) as Due[]) {
      if (!(await liftOne(db, s, 'expired', null, now))) { outcome = 'failed'; continue; }
      await logAdminAction(s.created_by, { action: 'suspension.expired', type: 'user', id: s.user_id });
    }
    return outcome;
  } catch {
    console.error('[admin suspensions] lift failed');
    return 'failed';
  }
}
