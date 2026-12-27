import { unstable_cache } from 'next/cache';
import { MIN_SECONDS_PER_QUESTION } from '@/lib/quiz/play-guard';

import { createServerClient, createPublicReadClient } from '@/lib/supabase/server';
import { CACHE_TTL } from '@/lib/db/cache-policy';
import { fetchAllRows } from '@/lib/db/fetch-all';
import { kept } from '@/lib/db/kept';
import { SITE_ID } from '@/lib/site/registry';
import { forSite } from '@/lib/site/scope';

import type { RecordPlayResult } from '@/lib/db/types';

export async function recordPlay(
  quizId: string,
  playerId: string | null,
  score: number,
  totalQuestions: number,
  timeTakenSeconds: number | null,
): Promise<RecordPlayResult> {
  const supabase = await createServerClient();

  const { data, error } = await supabase.rpc('record_play', {
    p_quiz_id: quizId,
    p_player_id: playerId,
    p_score: score,
    p_total_questions: totalQuestions,
    p_time_taken_seconds: timeTakenSeconds,
  });

  if (error) throw new Error(`Failed to record play: ${error.message}`);

  const result = data as unknown as RecordPlayResult[] | RecordPlayResult;
  if (Array.isArray(result)) {
    const first = result[0];
    if (!first) throw new Error('No result returned from record_play');
    return first;
  }
  return result;
}

export async function getPassRate(quizId: string, totalQuestions: number): Promise<number> {
  // Public quiz stats - cookie-free so /q/[slug] stays ISR-cacheable.
  const supabase = createPublicReadClient();

  const { count: totalPlays, error: totalError } = await supabase
    .from('plays')
    .select('*', { count: 'exact', head: true })
    .eq('quiz_id', quizId);

  if (totalError) throw new Error(`Failed to get pass rate: ${totalError.message}`);
  if (!totalPlays || totalPlays === 0) return 0;

  const passingScore = Math.ceil(totalQuestions * 0.7);
  const { count: passingPlays, error: passError } = await supabase
    .from('plays')
    .select('*', { count: 'exact', head: true })
    .eq('quiz_id', quizId)
    .gte('score', passingScore);

  if (passError) throw new Error(`Failed to get pass rate: ${passError.message}`);
  return Math.round(((passingPlays ?? 0) / totalPlays) * 100);
}

/**
 * SEO-3 U1: extra per-quiz stats that were not on the quiz row itself.
 * Real values only - honest emptiness (null) when the DB has nothing.
 * Cookie-free so /q/[slug] stays ISR-cacheable.
 */
export interface QuizExtraStats {
  // Fastest perfect run: MIN(time_taken_seconds) among plays where
  // score === total_questions. Null when no perfect play has a recorded time.
  fastestTimeSeconds: number | null;
  perfectScoreCount: number; // plays where score === total_questions
  passingPlays: number; // plays where score >= 0.7 * total_questions
  totalPlaysWithScore: number; // plays rows for this quiz (source of truth)
}

// 4 plays reads (3 of them exact counts) behind the /q stats block. Cookie-free public read. They were made again for each quiz
// each hour, played or not (about 13,000 times a day).
//
// COUTS-1: they are made again when the quiz was PLAYED. quizzes.total_completions and total_score_sum change with every plays
// row (record_play in the same transaction, the triggers of migration 150 on delete and update), so they say whether the
// stats can have changed. One hourly read lists them for every published quiz; the stats are kept under these two values. The figures
// still come from the plays table alone, and are at most an hour old, as before.
const readPlayMarks = unstable_cache(
  async (): Promise<Record<string, string>> => {
    const rows = await fetchAllRows<{ id: string; total_completions: number | null; total_score_sum: number | null }>(() =>
      forSite(createPublicReadClient().from('quizzes').select('id, total_completions, total_score_sum')).eq('status', 'published').order('id', { ascending: true }));
    return Object.fromEntries(rows.map((r) => [r.id, `${r.total_completions ?? 0}:${r.total_score_sum ?? 0}`]));
  },
  ['db:plays:marks:v1', SITE_ID],
  { revalidate: CACHE_TTL.stats, tags: ['plays'] },
);

/** The hourly entry, for a quiz the list does not have (not published, or published since) and when the list cannot be read. */
const hourlyExtraStats = unstable_cache(
  fetchQuizExtraStats,
  ['db:plays:getQuizExtraStats:v2'],
  { revalidate: CACHE_TTL.stats, tags: ['plays'] },
);

export async function getQuizExtraStats(quizId: string, totalQuestions: number): Promise<QuizExtraStats> {
  const mark = await readPlayMarks().then((m) => m[quizId], () => undefined);
  if (mark === undefined) return hourlyExtraStats(quizId, totalQuestions);
  return kept(['db:plays:getQuizExtraStats:v3', quizId, String(totalQuestions), mark], () => fetchQuizExtraStats(quizId, totalQuestions), { revalidate: 7 * 86_400, tags: ['plays'] });
}

async function fetchQuizExtraStats(
  quizId: string,
  totalQuestions: number,
): Promise<QuizExtraStats> {
  const supabase = createPublicReadClient();

  const passingScore = Math.ceil(totalQuestions * 0.7);

  // Fastest perfect play: score === total_questions with a non-null time,
  // ordered ascending. Real value from plays.time_taken_seconds; the count
  // and pass queries below mirror getPassRate's throw-on-error policy so
  // a broken sub-query surfaces via safeFetch instead of silently reading 0.
  const [fastest, perfect, passing, total] = await Promise.all([
    supabase
      .from('plays')
      .select('time_taken_seconds')
      .eq('quiz_id', quizId)
      .eq('score', totalQuestions)
      .not('time_taken_seconds', 'is', null)
      // KQ-FIX-1 P6: a plausible time only, at least 1 second per question (lib/quiz/play-guard.ts).
      .gte('time_taken_seconds', totalQuestions * MIN_SECONDS_PER_QUESTION)
      .order('time_taken_seconds', { ascending: true })
      .limit(1)
      .maybeSingle(),
    supabase
      .from('plays')
      .select('*', { count: 'exact', head: true })
      .eq('quiz_id', quizId)
      .eq('score', totalQuestions),
    supabase
      .from('plays')
      .select('*', { count: 'exact', head: true })
      .eq('quiz_id', quizId)
      .gte('score', passingScore),
    supabase
      .from('plays')
      .select('*', { count: 'exact', head: true })
      .eq('quiz_id', quizId),
  ]);

  if (fastest.error) throw new Error(`Failed to get fastest perfect: ${fastest.error.message}`);
  if (perfect.error) throw new Error(`Failed to get perfect count: ${perfect.error.message}`);
  if (passing.error) throw new Error(`Failed to get passing count: ${passing.error.message}`);
  if (total.error) throw new Error(`Failed to get total plays count: ${total.error.message}`);

  const fastestRow = fastest.data as { time_taken_seconds: number | null } | null;

  return {
    fastestTimeSeconds: fastestRow?.time_taken_seconds ?? null,
    perfectScoreCount: perfect.count ?? 0,
    passingPlays: passing.count ?? 0,
    totalPlaysWithScore: total.count ?? 0,
  };
}
