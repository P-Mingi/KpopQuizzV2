// P1b: the quizzes of one account in one status, read before an admin action changes them all (ban, unban), so the action can
// expire the cache of each one (lib/seo/quiz-freshness.ts). Read in pages: an account can hold more quizzes than one
// PostgREST answer carries.
//
// The read has the scope of the page that serves these quizzes (forSite, as getQuizBySlug in lib/db/queries/quizzes.ts):
// each site has its own pages, its own cache and its own IndexNow host. So a world build reads its own quizzes only, and
// the kpop build reads what it serves: its own quizzes when SITE_SCOPE is on, every quiz while it is off.
//
// Never throws: a failed read, of any page, returns no quiz at all. The action still runs, and the pages then wait for
// their cache entries to age out (an hour at most), as they did before this existed.

import { fetchAllRows } from '@/lib/db/fetch-all';
import { changedQuizOf } from '@/lib/seo/changed-quiz';
import { forSite } from '@/lib/site/scope';

import type { ChangedQuiz } from '@/lib/seo/changed-quiz';
import type { SupabaseClient } from '@supabase/supabase-js';

export async function quizzesOfAccount(db: SupabaseClient, creatorId: string, status: 'published' | 'removed'): Promise<ChangedQuiz[]> {
  try {
    const rows = await fetchAllRows<unknown>(() => forSite(db.from('quizzes').select('slug, groups(slug)'))
      .eq('creator_id', creatorId)
      .eq('status', status)
      .order('id'));
    return rows.map(changedQuizOf).filter((q): q is ChangedQuiz => q !== null);
  } catch (err) {
    console.error('[account-quizzes] read failed:', err instanceof Error ? err.message : String(err));
    return [];
  }
}
