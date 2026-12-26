import { createPublicReadClient } from '@/lib/supabase/server';

import type { ResultDebateOpen } from './decide';

/** Today's open debate (UTC day: cast_debate_vote only takes today's), or null. Public data, read with the public client. */
export async function readOpenDebate(today: string): Promise<ResultDebateOpen | null> {
  const db = createPublicReadClient();
  const { data: dd } = await db.from('daily_debates').select('date, question_id').eq('date', today).maybeSingle();
  if (!dd) return null;
  const { data: q } = await db.from('debate_questions').select('question, side_a, side_b').eq('id', (dd as { question_id: string }).question_id).maybeSingle();
  const row = q as { question: string; side_a: string; side_b: string } | null;
  if (!row || !row.question.trim()) return null;
  return { date: today, question: row.question.trim(), sideA: row.side_a, sideB: row.side_b };
}
