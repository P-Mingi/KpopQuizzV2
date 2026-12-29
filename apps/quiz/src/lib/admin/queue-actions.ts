// AD-2: what "Garder" and "Retirer" do, and their undo. "Garder" files a report, "Retirer" hides the content; nothing is deleted.
// Each change returns a typed step; an undo replays only a list this server signed (undo-token.ts), and only rows still in the state the
// action left, marked with its own time where the table has one. One journal line per item. Writes with the service key: the caller has passed requireAdmin.
import { logAdminAction, type TargetType } from '@/lib/admin/journal';
import { changedQuizOf } from '@/lib/seo/changed-quiz';
import { onQuizzesChanged } from '@/lib/seo/quiz-freshness';
import { SITE_ID } from '@/lib/site/registry';
import { refreshCommunityHome } from '@/lib/ux-v1/p8/refresh';

import { openUndo } from './undo-token';

import type { QueueKind } from './queue';
import type { SupabaseClient } from '@supabase/supabase-js';

export const BATCH_MAX = 50;

export type UndoStep =
  | { readonly k: 'report'; readonly ids: readonly string[] }
  | { readonly k: 'quiz'; readonly id: string; readonly prev: 'published' | 'flagged' }
  | { readonly k: 'debate'; readonly id: string }
  | { readonly k: 'group'; readonly id: number }
  | { readonly k: 'restored'; readonly id: number; readonly flags: readonly number[] }
  | { readonly k: 'kept_hidden'; readonly id: number }
  | { readonly k: 'suggestion'; readonly id: number };

export type Op = 'keep' | 'remove';

export interface Outcome {
  readonly done: number;
  readonly failed: number;
  readonly undo: readonly UndoStep[];
  /** The time written on the rows: what the undo asks to find again. */
  readonly at: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const INT = /^[1-9][0-9]{0,15}$/;
const UUID_KINDS: readonly QueueKind[] = ['report'];

export function parseKey(key: unknown): { kind: QueueKind; id: string } | null {
  if (typeof key !== 'string') return null;
  const [kind, id, more] = key.split(':');
  if (more !== undefined || !id || !['report', 'group', 'hidden', 'suggestion'].includes(kind ?? '')) return null;
  return (UUID_KINDS.includes(kind as QueueKind) ? UUID : INT).test(id) ? { kind: kind as QueueKind, id } : null;
}

export function allowed(kind: QueueKind, op: Op): boolean {
  if (kind === 'report' || kind === 'hidden') return true;
  if (kind === 'group') return op === 'keep';
  return kind === 'suggestion' && op === 'remove';
}

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v > 0;
const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);

export function parseSteps(input: unknown): UndoStep[] | null {
  if (!Array.isArray(input) || input.length === 0 || input.length > BATCH_MAX * 2) return null;
  for (const s of input as Record<string, unknown>[]) {
    if (typeof s !== 'object' || s === null) return null;
    const ok = s['k'] === 'report' ? Array.isArray(s['ids']) && s['ids'].length > 0 && s['ids'].length <= 1000 && s['ids'].every(isUuid)
      : s['k'] === 'quiz' ? isUuid(s['id']) && (s['prev'] === 'published' || s['prev'] === 'flagged')
        : s['k'] === 'debate' ? isUuid(s['id'])
          : s['k'] === 'restored' ? isInt(s['id']) && Array.isArray(s['flags']) && s['flags'].every(isInt)
            : (s['k'] === 'group' || s['k'] === 'kept_hidden' || s['k'] === 'suggestion') && isInt(s['id']);
    if (!ok) return null;
  }
  return input as UndoStep[];
}

const HIDDEN_TABLE: Readonly<Record<string, string>> = {
  thread: 'verse_threads', essay: 'verse_essays', comment: 'verse_discussions',
  debate: 'community_debates', challenge: 'community_challenges', reply: 'community_replies',
};
const HAS_UPDATED_AT = new Set(['thread', 'essay', 'comment']);

interface HiddenRow { id: number; target_type: string; target_id: number; target_ref: string | null; prev_status: string }

const rowsOf = (res: { data: unknown; error: unknown }): Record<string, unknown>[] => {
  if (res.error) throw new Error('queue_write_failed');
  return (res.data ?? []) as Record<string, unknown>[];
};

/**
 * COUTS-1: a quiz this queue removed or put back expires like every other status change (lib/seo/quiz-freshness.ts): its page, its hub,
 * /new, / and the sitemap, and IndexNow for a quiz of this build's site only (announce). The queue runs in the hub build: these calls
 * reach the hub project's cache, not the kpop project's. Until a signed cross-project purge exists (a separate lot), a kpop quiz removed
 * here stays on its kpop hub up to CACHE_TTL.slow (3 h) and its page answers up to its revalidate (1 h); IndexNow is not told on kpop.
 */
const QUIZ_EXPIRY = 'id, slug, site_id, groups(slug)';
function expireQuizzes(change: 'removed' | 'published', rows: readonly Record<string, unknown>[]): void {
  onQuizzesChanged(change, rows.flatMap((row) => {
    const quiz = changedQuizOf(row);
    return quiz ? [{ ...quiz, announce: row['site_id'] === SITE_ID }] : [];
  }));
}

async function fileReports(db: SupabaseClient, column: 'id' | 'quiz_id', value: string, status: 'reviewed' | 'resolved'): Promise<string[]> {
  return rowsOf(await db.from('reports').update({ status }).eq(column, value).eq('status', 'pending').select('id')).map((r) => String(r['id']));
}

async function actReport(db: SupabaseClient, id: string, op: Op, now: string): Promise<UndoStep[] | null> {
  if (op === 'keep') {
    const ids = await fileReports(db, 'id', id, 'reviewed');
    return ids.length > 0 ? [{ k: 'report', ids }] : null;
  }
  const { data: report, error } = await db.from('reports').select('quiz_id, debate_vote_id, status').eq('id', id).maybeSingle();
  const r = report as { quiz_id: string | null; debate_vote_id: string | null; status: string } | null;
  if (error || !r || r.status !== 'pending') return null;
  if (r.debate_vote_id) {
    const hidden = rowsOf(await db.from('debate_votes').update({ comment_hidden_at: now }).eq('id', r.debate_vote_id).is('comment_hidden_at', null).select('id'));
    const ids = await fileReports(db, 'id', id, 'resolved');
    return [...(hidden.length > 0 ? [{ k: 'debate', id: r.debate_vote_id } as const] : []), { k: 'report', ids }];
  }
  if (!r.quiz_id) return null;
  const { data: quiz } = await db.from('quizzes').select('status').eq('id', r.quiz_id).maybeSingle();
  const prev = (quiz as { status?: string } | null)?.status;
  if (prev !== 'published' && prev !== 'flagged') return null;
  const removed = rowsOf(await db.from('quizzes').update({ status: 'removed', updated_at: now }).eq('id', r.quiz_id).eq('status', prev).select(QUIZ_EXPIRY));
  if (removed.length === 0) return null;
  expireQuizzes('removed', removed);
  const ids = await fileReports(db, 'quiz_id', r.quiz_id, 'resolved');
  return [{ k: 'quiz', id: r.quiz_id, prev }, ...(ids.length > 0 ? [{ k: 'report', ids } as const] : [])];
}

async function restoreHidden(db: SupabaseClient, id: number, adminId: string, now: string): Promise<UndoStep[] | null> {
  const { data } = await db.from('community_autohidden').select('id, target_type, target_id, target_ref, prev_status').eq('id', id).is('restored_at', null).maybeSingle();
  const row = data as HiddenRow | null;
  if (!row) return null;
  const vote = row.target_type === 'debate_vote';
  if (vote) {
    if (!row.target_ref) return null;
    rowsOf(await db.from('debate_votes').update({ comment_hidden_at: null }).eq('id', row.target_ref).select('id'));
  } else {
    const table = HIDDEN_TABLE[row.target_type];
    if (!table) return null;
    rowsOf(await db.from(table).update({ status: row.prev_status, ...(HAS_UPDATED_AT.has(row.target_type) ? { updated_at: now } : {}) })
      .eq('id', row.target_id).eq('status', 'hidden').select('id'));
  }
  // COUTS-1: /community lists it again (this build's cache only, see expireQuizzes).
  refreshCommunityHome();
  const flags = db.from('verse_flags').update({ status: 'dismissed', resolved_by: adminId, resolved_at: now }).eq('target_type', row.target_type).eq('status', 'open');
  const dismissed = rowsOf(await (vote ? flags.eq('target_ref', row.target_ref) : flags.eq('target_id', row.target_id)).select('id')).map((f) => Number(f['id']));
  rowsOf(await db.from('community_autohidden').update({ restored_at: now, restored_by: adminId }).eq('id', id).select('id'));
  return [{ k: 'restored', id, flags: dismissed }];
}

async function actOne(db: SupabaseClient, kind: QueueKind, id: string, op: Op, adminId: string, now: string): Promise<UndoStep[] | null> {
  if (kind === 'report') return actReport(db, id, op, now);
  const n = Number(id);
  if (kind === 'hidden') {
    if (op === 'keep') return restoreHidden(db, n, adminId, now);
    return [{ k: 'kept_hidden', id: n }];
  }
  if (kind === 'group') {
    const rows = rowsOf(await db.from('groups').update({ needs_review: false }).eq('id', n).eq('needs_review', true).select('id'));
    return rows.length > 0 ? [{ k: 'group', id: n }] : null;
  }
  const rows = rowsOf(await db.from('verse_edit_suggestions').update({ status: 'rejected', reviewer: adminId, reviewed_at: now })
    .eq('id', n).eq('status', 'pending').select('id'));
  return rows.length > 0 ? [{ k: 'suggestion', id: n }] : null;
}

const JOURNAL_TYPE: Readonly<Record<string, TargetType>> = { report: 'report', group: 'group', hidden: 'hidden', suggestion: 'suggestion' };

export async function applyQueue(db: SupabaseClient, op: Op, keys: readonly unknown[], adminId: string): Promise<Outcome> {
  const undo: UndoStep[] = [];
  let done = 0;
  let failed = 0;
  const now = new Date().toISOString();
  for (const key of [...new Set(keys)].slice(0, BATCH_MAX)) {
    const target = parseKey(key);
    if (!target || !allowed(target.kind, op)) { failed += 1; continue; }
    try {
      const steps = await actOne(db, target.kind, target.id, op, adminId, now);
      if (!steps) { failed += 1; continue; }
      undo.push(...steps);
      done += 1;
      await logAdminAction(adminId, { action: `queue.${op}.${target.kind}`, type: JOURNAL_TYPE[target.kind]!, id: target.id });
    } catch {
      console.error('[queue] action failed:', op, target.kind);
      failed += 1;
    }
  }
  return { done, failed, undo, at: now };
}

/** False: the row is no longer as the action left it, so it is not touched. */
async function undoOne(db: SupabaseClient, s: UndoStep, at: string, now: string): Promise<boolean> {
  switch (s.k) {
    case 'report':
      return rowsOf(await db.from('reports').update({ status: 'pending' }).in('id', [...s.ids]).in('status', ['reviewed', 'resolved']).select('id')).length > 0;
    case 'quiz': {
      // Only the removal of that action: a quiz changed since (deleted by its creator, edited, removed again) keeps what it has.
      const back = rowsOf(await db.from('quizzes').update({ status: s.prev, updated_at: now }).eq('id', s.id).eq('status', 'removed').eq('updated_at', at).select(QUIZ_EXPIRY));
      if (back.length > 0) expireQuizzes('published', back);
      return back.length > 0;
    }
    case 'debate':
      return rowsOf(await db.from('debate_votes').update({ comment_hidden_at: null }).eq('id', s.id).eq('comment_hidden_at', at).select('id')).length > 0;
    case 'group':
      return rowsOf(await db.from('groups').update({ needs_review: true }).eq('id', s.id).eq('needs_review', false).select('id')).length > 0;
    case 'suggestion':
      return rowsOf(await db.from('verse_edit_suggestions').update({ status: 'pending', reviewer: null, reviewed_at: null }).eq('id', s.id).eq('status', 'rejected').select('id')).length > 0;
    case 'restored': {
      const { data } = await db.from('community_autohidden').select('id, target_type, target_id, target_ref, prev_status').eq('id', s.id).maybeSingle();
      const row = data as HiddenRow | null;
      if (!row) throw new Error('queue_write_failed');
      if (row.target_type === 'debate_vote') rowsOf(await db.from('debate_votes').update({ comment_hidden_at: now }).eq('id', row.target_ref).select('id'));
      else rowsOf(await db.from(HIDDEN_TABLE[row.target_type]!).update({ status: 'hidden' }).eq('id', row.target_id).eq('status', row.prev_status).select('id'));
      if (s.flags.length > 0) rowsOf(await db.from('verse_flags').update({ status: 'open', resolved_by: null, resolved_at: null }).in('id', [...s.flags]).select('id'));
      rowsOf(await db.from('community_autohidden').update({ restored_at: null, restored_by: null }).eq('id', s.id).select('id'));
      refreshCommunityHome(); // hidden again: /community drops it (this build's cache only)
      return true;
    }
    case 'kept_hidden':
      return true;
  }
}

const STEP_TARGET = (s: UndoStep): { type: TargetType; id: unknown } =>
  s.k === 'report' ? { type: 'report', id: s.ids[0] }
    : s.k === 'quiz' ? { type: 'quiz', id: s.id }
      : s.k === 'debate' ? { type: 'debate_vote', id: s.id }
        : s.k === 'restored' || s.k === 'kept_hidden' ? { type: 'hidden', id: s.id }
          : { type: s.k, id: s.id };

export async function undoQueue(db: SupabaseClient, token: unknown, adminId: string): Promise<Outcome> {
  const signed = openUndo(token, adminId);
  const steps = signed ? parseSteps(signed.steps) : null;
  if (!signed || !steps) return { done: 0, failed: 1, undo: [], at: '' };
  let done = 0;
  let failed = 0;
  const now = new Date().toISOString();
  for (const step of steps) {
    try {
      if (!(await undoOne(db, step, signed.at, now))) { failed += 1; continue; }
      done += 1;
      const target = STEP_TARGET(step);
      // 'queue.undo.hidden' is what brings a "left hidden" post back into the queue (queue.ts).
      await logAdminAction(adminId, { action: `queue.undo.${target.type}`, type: target.type, id: target.id });
    } catch {
      console.error('[queue] undo failed:', step.k);
      failed += 1;
    }
  }
  return { done, failed, undo: [], at: signed.at };
}
