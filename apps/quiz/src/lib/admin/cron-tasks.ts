// AD-1: the two automatic tasks of the panel. Each runs inside an existing cron, never fails it, and does nothing while the SQL
// (docs/pending-migrations/admin/AD1-socle.sql) is not applied.
//   refreshDailyStats        called by /api/cron/plays-counter-reconcile (nightly): yesterday and today (UTC) are recomputed, once a day only.
//   liftExpiredSuspensions   called by /api/cron/community-sweep (hourly): a suspension past its end is lifted.
import { logAdminAction } from '@/lib/admin/journal';
import { createServiceRoleClient } from '@/lib/supabase/server';
import { changedQuizOf } from '@/lib/seo/changed-quiz';
import { onQuizzesChanged } from '@/lib/seo/quiz-freshness';
import { SITE_ID } from '@/lib/site/registry';

import type { SupabaseClient } from '@supabase/supabase-js';

export type TaskOutcome = 'done' | 'not_applied' | 'failed';

const missing = (code: string | undefined): boolean => code === '42P01' || code === '42883' || code === 'PGRST202' || code === 'PGRST205';

export async function refreshDailyStats(db: SupabaseClient, now: Date = new Date()): Promise<TaskOutcome> {
  try {
    // Two days only: duel_votes has no index on the date, each call scans the table (about 130 000 rows).
    const day = (back: number): string => new Date(now.getTime() - back * 86_400_000).toISOString().slice(0, 10);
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
 * after the suspension started keeps its ban and its quizzes stay removed. A step that fails leaves the line open for the next run.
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
      const unban = await db.from('profiles').update({ banned_at: null }).eq('id', s.user_id).lte('banned_at', s.starts_at);
      if (unban.error) { outcome = 'failed'; continue; }
      const { data: account, error: readError } = await db.from('profiles').select('banned_at').eq('id', s.user_id).maybeSingle();
      if (readError) { outcome = 'failed'; continue; }
      const ids = s.removed_quiz_ids ?? [];
      if (ids.length > 0 && !(account as { banned_at: string | null } | null)?.banned_at) {
        const { data: back, error: quizError } = await db.from('quizzes').update({ status: 'published' })
          .in('id', ids).eq('creator_id', s.user_id).eq('status', 'removed').select('slug, site_id, groups(slug)');
        if (quizError) { outcome = 'failed'; continue; }
        onQuizzesChanged('published', ((back ?? []) as unknown[]).flatMap((row) => {
          const quiz = changedQuizOf(row);
          return quiz ? [{ ...quiz, announce: (row as { site_id?: string }).site_id === SITE_ID }] : [];
        }));
      }
      const closed = await db.from('account_suspensions').update({ lifted_at: now.toISOString(), lift_kind: 'expired' }).eq('id', s.id).is('lifted_at', null);
      if (closed.error) { outcome = 'failed'; continue; }
      await logAdminAction(s.created_by, { action: 'suspension.expired', type: 'user', id: s.user_id });
    }
    return outcome;
  } catch {
    console.error('[admin suspensions] lift failed');
    return 'failed';
  }
}
