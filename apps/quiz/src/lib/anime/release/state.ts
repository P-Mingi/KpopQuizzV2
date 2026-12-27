// ADSENSE-2 A1: which Team quizzes of the anime site are not released yet. One definition, read by the quiz page (robots),
// the sitemap and every list (the pattern of lib/seo/quiz-floor.ts), so they cannot disagree. The state lives in the table
// anime_quiz_release (docs/pending-migrations/adsense-2): a row with no released_at is pending; a quiz with no row (every
// quiz of a member) is never concerned. A missing table or a failed read hides nothing more than before and releases
// nothing. Not read on the kpop build.

import { SITE_ID } from '@/lib/site/registry';

import { internalPath, PATHS_WITH_CLICKS } from './pages';
import { pendingRows } from './source';

import type { PendingRow as Row } from './source';

import type { SiteId } from '@/lib/site/types';

/** The pending published quizzes, by id and slug, with their number per group. */
export interface Pending {
  readonly ids: ReadonlySet<string>;
  readonly slugs: ReadonlySet<string>;
  readonly perGroup: ReadonlyMap<number, number>;
}

export const NOTHING_PENDING: Pending = { ids: new Set(), slugs: new Set(), perGroup: new Map() };

export function pendingFrom(all: readonly Row[], clicked: ReadonlySet<string> = PATHS_WITH_CLICKS): Pending {
  // A quiz page with Google clicks is never cut, released or not.
  const kept = new Set([...clicked].map(internalPath));
  const rows = kept.size === 0 ? all : all.filter((r) => !kept.has(`/q/${r.slug}`));
  const perGroup = new Map<number, number>();
  for (const r of rows) if (r.group_id != null) perGroup.set(r.group_id, (perGroup.get(r.group_id) ?? 0) + 1);
  return { ids: new Set(rows.map((r) => r.quiz_id)), slugs: new Set(rows.map((r) => r.slug)), perGroup };
}

/** What is pending, for the build's site. Never throws: a failed read is "nothing pending". */
export async function getPendingQuizzes(build: SiteId = SITE_ID): Promise<Pending> {
  if (build === 'kpop') return NOTHING_PENDING;
  try {
    const rows: unknown = await pendingRows();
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

/** A count of published quizzes of the whole site without the pending ones. */
export function releasedTotal(p: Pending, published: number): number {
  return Math.max(0, published - p.ids.size);
}

interface Answer<T> { data: T[] | null; error: any } // eslint-disable-line @typescript-eslint/no-explicit-any -- PostgREST error object
interface Ranged { range(from: number, to: number): PromiseLike<{ data: unknown; error: any }> } // eslint-disable-line @typescript-eslint/no-explicit-any -- as above

/** The computed column of quizzes (docs/pending-migrations/adsense-2) that the database filters on. */
export const PENDING_COLUMN = 'anime_quiz_pending';

/**
 * The query with the pending quizzes left out by the database itself, so a page of a list is one read of its own size. Used
 * only when something is pending, and then the SQL that made the column is applied: with nothing pending the caller's query
 * is untouched.
 */
function withoutPending<Q extends object>(p: Pending, query: Q): Q {
  return p.ids.size === 0 ? query : (query as unknown as { is(column: string, value: boolean): Q }).is(PENDING_COLUMN, false);
}

/** The same rows once more by id and slug: the database already left them out. */
function answer<T>(p: Pending, res: unknown): Answer<T> {
  const out = res as Answer<T & { id?: string; slug?: string }>;
  return p.ids.size === 0 || !out.data ? out : { data: releasedOnly(p, out.data), error: out.error };
}

const PAGE = 1000;

/** A PostgREST builder keeps its request in `url`, and a filter changes it in place: a copy lets the read be done again without it. */
interface Built { url?: URL }

/** The code filter: the query read page by page without the column, the pending rows dropped here. */
async function filteredHere<T>(p: Pending, query: Ranged, unfiltered: URL, offset: number, limit: number): Promise<Answer<T>> {
  const kept: (T & { id?: string; slug?: string })[] = [];
  for (let from = 0; kept.length < offset + limit; from += PAGE) {
    (query as unknown as Built).url = new URL(unfiltered);
    const { data, error } = await query.range(from, from + PAGE - 1);
    if (error) return { data: null, error };
    const rows = (data ?? []) as (T & { id?: string; slug?: string })[];
    kept.push(...releasedOnly(p, rows));
    if (rows.length < PAGE) break;
  }
  return { data: kept.slice(offset, offset + limit), error: null };
}

/** One read with the database filter; if it fails (the column missing, say), the list is filtered here instead. */
async function readReleased<T>(query: object, offset: number, limit: number, read: () => PromiseLike<unknown>): Promise<Answer<T>> {
  const p = await getPendingQuizzes();
  if (p.ids.size === 0) return (await read()) as Answer<T>;
  const url = (query as Built).url;
  const unfiltered = url instanceof URL ? new URL(url) : null;
  withoutPending(p, query);
  const out = answer<T>(p, await read());
  if (!out.error || !unfiltered) return out;
  console.error('[anime release] filtered read failed, filtering here:', (out.error as { message?: string }).message ?? out.error);
  return filteredHere<T>(p, query as Ranged, unfiltered, offset, limit);
}

/** An ordered quiz query read as query.range(offset, offset + limit - 1), the pending quizzes not counted. */
export async function quizPage<T = unknown>(query: Ranged, offset: number, limit: number): Promise<Answer<T>> {
  return readReleased<T>(query, offset, limit, () => query.range(offset, offset + limit - 1));
}

/** An ordered quiz query read as query.limit(limit), the pending quizzes not counted. */
export async function quizTop<T = unknown>(query: { limit(n: number): PromiseLike<unknown> }, limit: number): Promise<Answer<T>> {
  return readReleased<T>(query, 0, limit, () => query.limit(limit));
}

/** The rows of a list read, without the pending quizzes. */
export async function listed<T extends { readonly id?: string | null; readonly slug?: string | null }>(rows: T[]): Promise<T[]> {
  return releasedOnly(await getPendingQuizzes(), rows);
}
