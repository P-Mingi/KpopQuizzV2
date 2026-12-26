// ADSENSE-2 A1: the read behind lib/anime/release/state.ts (service role: the public role only sees released rows). On its own
// so that a test of another read can stand it aside.

import { unstable_cache } from 'next/cache';

import { fetchAllRows } from '@/lib/db/fetch-all';
import { createServiceRoleClient } from '@/lib/supabase/server';

export interface PendingRow { quiz_id: string; slug: string; group_id: number | null }

/** The pending rows. Throws on a failed read (the caller decides; a failure is never cached). */
export async function readPendingRows(db: { from(table: string): any }): Promise<PendingRow[]> { // eslint-disable-line @typescript-eslint/no-explicit-any -- untyped builder
  const rows = await fetchAllRows<{ quiz_id: string; quizzes: { slug: string; group_id: number | null } | null }>(
    () => db.from('anime_quiz_release').select('quiz_id, quizzes!inner(slug, group_id, status)')
      .is('released_at', null).eq('quizzes.status', 'published').order('quiz_id', { ascending: true }),
  );
  return rows.flatMap((r) => (r.quizzes ? [{ quiz_id: r.quiz_id, slug: r.quizzes.slug, group_id: r.quizzes.group_id }] : []));
}

// Built at the first call, not at import: the modules that list quizzes import the state, and loading them reads nothing.
let cached: (() => Promise<PendingRow[]>) | null = null;

export function pendingRows(): Promise<PendingRow[]> {
  cached ??= unstable_cache(async () => readPendingRows(createServiceRoleClient()), ['anime:release:pending:v1'], { revalidate: 300, tags: ['quizzes'] });
  return cached();
}
