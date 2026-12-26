import { createPublicReadClient } from '@/lib/supabase/server';

import type { ResultDebateOpen } from './decide';

/** A read of today's debate failed: the guest route (a shared edge cache) must not keep that answer. */
export class DebateReadError extends Error {}

/**
 * Today's open debate (UTC day: cast_debate_vote only takes today's), or null. Public data, read with the public client.
 * A failed read is null too, unless `strict`: then it throws DebateReadError, so a cached answer is never made of a failure.
 */
export async function readOpenDebate(today: string, strict = false): Promise<ResultDebateOpen | null> {
  const db = createPublicReadClient();
  const { data: dd, error: e1 } = await db.from('daily_debates').select('date, question_id').eq('date', today).maybeSingle();
  if (e1 && strict) throw new DebateReadError('daily_debates');
  if (!dd) return null;
  const { data: q, error: e2 } = await db.from('debate_questions').select('question, side_a, side_b').eq('id', (dd as { question_id: string }).question_id).maybeSingle();
  if (e2 && strict) throw new DebateReadError('debate_questions');
  const row = q as { question: string; side_a: string; side_b: string } | null;
  if (!row || !row.question.trim()) return null;
  return { date: today, question: row.question.trim(), sideA: row.side_a, sideB: row.side_b };
}
