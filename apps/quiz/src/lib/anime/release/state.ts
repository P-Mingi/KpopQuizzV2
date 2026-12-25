// ADSENSE-2 A1: which Team quizzes of the anime site are not released yet. One definition, read by the quiz page (robots),
// the sitemap and every list (the pattern of lib/seo/quiz-floor.ts), so they cannot disagree. The state lives in the table
// anime_quiz_release (docs/pending-migrations/adsense-2): a row with no released_at is pending; a quiz with no row (every
// quiz of a member) is never concerned. A missing table or a failed read hides nothing more than before and releases
// nothing. Not read on the kpop build.

import { unstable_cache } from 'next/cache';

import { fetchAllRows } from '@/lib/db/fetch-all';
import { SITE_ID } from '@/lib/site/registry';
import { createServiceRoleClient } from '@/lib/supabase/server';

import type { SiteId } from '@/lib/site/types';

/** The pending published quizzes, by id and slug, with their number per group. */
export interface Pending {
  readonly ids: ReadonlySet<string>;
  readonly slugs: ReadonlySet<string>;
  readonly perGroup: ReadonlyMap<number, number>;
}

export const NOTHING_PENDING: Pending = { ids: new Set(), slugs: new Set(), perGroup: new Map() };

interface Row { quiz_id: string; slug: string; group_id: number | null }

/** The pending rows. Throws on a failed read (the caller decides; a failure is never cached). */
export async function readPendingRows(db: { from(table: string): any }): Promise<Row[]> { // eslint-disable-line @typescript-eslint/no-explicit-any -- untyped builder
  const rows = await fetchAllRows<{ quiz_id: string; quizzes: { slug: string; group_id: number | null } | null }>(
    () => db.from('anime_quiz_release').select('quiz_id, quizzes!inner(slug, group_id, status)')
      .is('released_at', null).eq('quizzes.status', 'published').order('quiz_id', { ascending: true }),
  );
  return rows.flatMap((r) => (r.quizzes ? [{ quiz_id: r.quiz_id, slug: r.quizzes.slug, group_id: r.quizzes.group_id }] : []));
}

export function pendingFrom(rows: readonly Row[]): Pending {
  const perGroup = new Map<number, number>();
  for (const r of rows) if (r.group_id != null) perGroup.set(r.group_id, (perGroup.get(r.group_id) ?? 0) + 1);
  return { ids: new Set(rows.map((r) => r.quiz_id)), slugs: new Set(rows.map((r) => r.slug)), perGroup };
}

const cachedRows = unstable_cache(async () => readPendingRows(createServiceRoleClient()), ['anime:release:pending:v1'], { revalidate: 300, tags: ['quizzes'] });

/** What is pending, for the build's site. Never throws: a failed read is "nothing pending". */
export async function getPendingQuizzes(build: SiteId = SITE_ID): Promise<Pending> {
  if (build === 'kpop') return NOTHING_PENDING;
  try {
    const rows: unknown = await cachedRows();
    return Array.isArray(rows) ? pendingFrom(rows as Row[]) : NOTHING_PENDING;
  } catch (err) {
    console.error('[anime release] read failed:', err instanceof Error ? err.message : err);
    return NOTHING_PENDING;
  }
}

/** True when this quiz is pending. Give its id, its slug or both. */
export function isPending(p: Pending, q: { readonly id?: string | null | undefined; readonly slug?: string | null | undefined }): boolean {
  return (!!q.id && p.ids.has(q.id)) || (!!q.slug && p.slugs.has(q.slug));
}

/** The rows of a list without the pending quizzes (the same array when nothing is pending). */
export function releasedOnly<T extends { readonly id?: string | null; readonly slug?: string | null }>(p: Pending, rows: T[]): T[] {
  return p.ids.size === 0 ? rows : rows.filter((r) => !isPending(p, r));
}

/** A published count of a group without its pending quizzes. */
export function releasedCount(p: Pending, groupId: number, published: number): number {
  return Math.max(0, published - (p.perGroup.get(groupId) ?? 0));
}

const PAGE = 1000;

interface Ranged { range(from: number, to: number): PromiseLike<{ data: unknown; error: any }> } // eslint-disable-line @typescript-eslint/no-explicit-any -- PostgREST error object

/**
 * Rows offset .. offset + limit of an ordered quiz query, counted without the pending quizzes. Used only when something is
 * pending: the caller keeps its own query otherwise, so nothing changes on a site with no pending quiz.
 */
export async function releasedPage<T = unknown>(p: Pending, query: Ranged, offset: number, limit: number): Promise<{ data: T[] | null; error: any }> { // eslint-disable-line @typescript-eslint/no-explicit-any -- as above
  const kept: T[] = [];
  for (let from = 0; kept.length < offset + limit; from += PAGE) {
    const { data, error } = await query.range(from, from + PAGE - 1);
    if (error) return { data: null, error };
    const rows = (data ?? []) as (T & { id?: string; slug?: string })[];
    kept.push(...releasedOnly(p, rows));
    if (rows.length < PAGE) break;
  }
  return { data: kept.slice(offset, offset + limit), error: null };
}
