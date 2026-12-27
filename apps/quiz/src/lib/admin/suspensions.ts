// AD-4: a suspension with a length and a reason (public.account_suspensions, AD1-socle.sql). profiles.banned_at stays the switch that
// blocks the account and is set to the suspension's own start: lifting clears it only while it still holds that exact instant, so an
// older permanent ban, or a later one, stays. A lift publishes back the quizzes THIS suspension removed, and no other. Nothing is deleted.
// The sign-in itself is blocked too (Auth ban_duration), so a signed-in session cannot be renewed; a lift takes it away only when no
// other ban is left on the profile.
import { fetchAllRows } from '@/lib/db/fetch-all';
import { changedQuizOf } from '@/lib/seo/changed-quiz';
import { onQuizzesChanged } from '@/lib/seo/quiz-freshness';
import { SITE_ID } from '@/lib/site/registry';


import type { SupabaseClient } from '@supabase/supabase-js';

export const DURATIONS = [1, 7, 30] as const;
export const REASON_MAX = 300;

export interface Suspension {
  id: number; user_id: string; reason: string; starts_at: string; ends_at: string | null;
  removed_quiz_ids: string[] | null; lifted_at: string | null; lift_kind: string | null;
}

export type SuspendOutcome = 'ok' | 'ok_session_kept' | 'bad_input' | 'admin' | 'not_found' | 'already_blocked' | 'not_applied' | 'failed';

const missing = (code: string | undefined): boolean => code === '42P01' || code === 'PGRST205';
const chunks = <T>(list: readonly T[], size = 200): T[][] => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

function announce(rows: readonly unknown[], change: 'published' | 'removed'): void {
  onQuizzesChanged(change, rows.flatMap((row) => {
    const quiz = changedQuizOf(row);
    return quiz ? [{ ...quiz, announce: (row as { site_id?: string }).site_id === SITE_ID }] : [];
  }));
}

/** Auth has no "no end": a hundred years stands for it. 'none' lifts. */
export async function authBan(db: SupabaseClient, userId: string, duration: string): Promise<boolean> {
  try {
    const { error } = await db.auth.admin.updateUserById(userId, { ban_duration: duration });
    return !error;
  } catch {
    return false;
  }
}
export const banDuration = (days: number | null): string => `${(days ?? 36_500) * 24}h`;

/** True unless no open suspension can be shown for the account: an unreadable table keeps the sign-in blocked, a missing one does not. */
export async function hasOpenSuspension(db: SupabaseClient, userId: string): Promise<boolean> {
  try {
    const { data, error } = await db.from('account_suspensions').select('id').eq('user_id', userId).is('lifted_at', null).limit(1);
    if (error) return error.code !== '42P01' && error.code !== 'PGRST205';
    return (data ?? []).length > 0;
  } catch {
    return true;
  }
}

/** `days` null: no end. */
export async function suspendAccount(
  db: SupabaseClient,
  input: { userId: string; days: number | null; reason: string; adminId: string; now?: Date },
): Promise<SuspendOutcome> {
  const reason = input.reason.trim();
  const { userId, days, adminId } = input;
  if (reason.length < 1 || reason.length > REASON_MAX || (days !== null && !(DURATIONS as readonly number[]).includes(days))) return 'bad_input';
  // The one admin is the one acting: nobody suspends their own account.
  if (userId === adminId) return 'admin';
  const now = input.now ?? new Date();
  const starts = now.toISOString();
  try {
    const account = await db.from('profiles').select('id, banned_at').eq('id', userId).maybeSingle();
    if (account.error) return 'failed';
    if (!account.data) return 'not_found';
    // A ban already there is not this suspension's to lift: refused.
    if ((account.data as { banned_at: string | null }).banned_at) return 'already_blocked';

    const ids = (await fetchAllRows<{ id: string }>(() => db.from('quizzes').select('id').eq('creator_id', userId).eq('status', 'published').order('id'))).map((q) => q.id);
    // The line starts with no removed quiz: the list is what the removal really returns, written as it goes.
    const insert = await db.from('account_suspensions').insert({
      user_id: userId, reason, starts_at: starts, created_by: adminId, removed_quiz_ids: [],
      ends_at: days === null ? null : new Date(now.getTime() + days * 86_400_000).toISOString(),
    });
    if (insert.error) return insert.error.code === '23505' ? 'already_blocked' : missing(insert.error.code) ? 'not_applied' : 'failed';

    const ban = await db.from('profiles').update({ banned_at: starts }).eq('id', userId).is('banned_at', null).select('id');
    if (ban.error || (ban.data ?? []).length === 0) {
      // Nothing was removed: the line is closed at once. After an error the write may still have landed, so its own instant is cleared.
      if (ban.error) await db.from('profiles').update({ banned_at: null }).eq('id', userId).eq('banned_at', starts);
      await db.from('account_suspensions').update({ lifted_at: starts, lift_kind: 'manual', lifted_by: adminId, removed_quiz_ids: [] }).eq('user_id', userId).is('lifted_at', null);
      // An error: failed. No row: banned in between by something else.
      return ban.error ? 'failed' : 'already_blocked';
    }
    const session = await authBan(db, userId, banDuration(days));

    const gone: unknown[] = [];
    const removed: string[] = [];
    try {
      for (const part of chunks(ids)) {
        const { data, error } = await db.from('quizzes').update({ status: 'removed' }).in('id', part).eq('creator_id', userId).eq('status', 'published').select('id, slug, site_id, groups(slug)');
        if (error) return 'failed';
        const got = ((data ?? []) as { id: string }[]).map((row) => row.id);
        if (got.length === 0) continue;
        const kept = await db.from('account_suspensions').update({ removed_quiz_ids: [...removed, ...got] }).eq('user_id', userId).is('lifted_at', null);
        if (kept.error) {
          // A removal no lift would know of is put back.
          await db.from('quizzes').update({ status: 'published' }).in('id', got).eq('creator_id', userId).eq('status', 'removed');
          return 'failed';
        }
        removed.push(...got);
        gone.push(...((data ?? []) as unknown[]));
      }
    } finally {
      announce(gone, 'removed');
    }
    return session ? 'ok' : 'ok_session_kept';
  } catch {
    console.error('[admin suspensions] suspend failed');
    return 'failed';
  }
}

/** Unblocks, publishes back, closes the line. False: a step failed and the line stays open, to be tried again. */
export async function liftOne(
  db: SupabaseClient,
  s: Pick<Suspension, 'id' | 'user_id' | 'starts_at' | 'removed_quiz_ids'>,
  kind: 'manual' | 'expired',
  liftedBy: string | null,
  now: Date,
): Promise<boolean> {
  const unban = await db.from('profiles').update({ banned_at: null }).eq('id', s.user_id).eq('banned_at', s.starts_at);
  if (unban.error) return false;
  const { data: account, error: readError } = await db.from('profiles').select('banned_at').eq('id', s.user_id).maybeSingle();
  if (readError) return false;
  // No ban left on the profile: this suspension's was the only one, so the sign-in opens again. An older or a later ban keeps both.
  const free = !(account as { banned_at: string | null } | null)?.banned_at;
  if (free && !(await authBan(db, s.user_id, 'none'))) return false;
  const ids = s.removed_quiz_ids ?? [];
  if (ids.length > 0 && free) {
    const back: unknown[] = [];
    for (const part of chunks(ids)) {
      const { data, error } = await db.from('quizzes').update({ status: 'published' })
        .in('id', part).eq('creator_id', s.user_id).eq('status', 'removed').select('slug, site_id, groups(slug)');
      if (error) return false;
      back.push(...((data ?? []) as unknown[]));
    }
    announce(back, 'published');
  }
  const closed = await db.from('account_suspensions').update({ lifted_at: now.toISOString(), lift_kind: kind, ...(liftedBy ? { lifted_by: liftedBy } : {}) }).eq('id', s.id).is('lifted_at', null);
  return !closed.error;
}

/** The admin lifts the open suspension of an account. 'none': there is none (an old ban is not lifted from here). */
export async function liftAccount(db: SupabaseClient, userId: string, adminId: string, now: Date = new Date()): Promise<'ok' | 'none' | 'failed'> {
  try {
    const { data, error } = await db.from('account_suspensions').select('id, user_id, starts_at, removed_quiz_ids').eq('user_id', userId).is('lifted_at', null).maybeSingle();
    if (error) return 'failed';
    if (!data) return 'none';
    return (await liftOne(db, data as Suspension, 'manual', adminId, now)) ? 'ok' : 'failed';
  } catch {
    console.error('[admin suspensions] lift failed');
    return 'failed';
  }
}
