// COUTS-1 (lane isr): what Next would give a page as its revalidate and its tags, measured without a build.
//
// Next lowers the revalidate of the page being rendered to the shortest revalidate of the unstable_cache entries the render reads,
// and gives the page all their tags (next/dist/server/web/spec-extension/unstable-cache.js, case 'prerender-legacy'). An entry read
// inside another entry does not count (case 'unstable-cache'). This file reproduces that rule: `cacheMock` replaces next/cache,
// `measure` renders a page tree (server components only: a component that needs a browser hook is skipped) and returns the entries
// read. The database is a fake PostgREST that answers plausible rows.
import { AsyncLocalStorage } from 'node:async_hooks';

export interface CacheRead { readonly key: string; readonly revalidate: number | false | undefined; readonly tags: readonly string[] }

interface Scope { nested: boolean; reads: CacheRead[] }
const scope = new AsyncLocalStorage<Scope>();

export const cacheMock = {
  unstable_cache: <A extends unknown[], R>(fn: (...a: A) => Promise<R>, key: string[] = [], opts: { revalidate?: number | false; tags?: string[] } = {}) => async (...args: A): Promise<R> => {
    const s = scope.getStore();
    if (s && !s.nested) s.reads.push({ key: key.join('|'), revalidate: opts.revalidate, tags: opts.tags ?? [] });
    return s ? scope.run({ nested: true, reads: s.reads }, () => fn(...args)) : fn(...args);
  },
  revalidateTag: (): void => undefined,
  revalidatePath: (): void => undefined,
  unstable_noStore: (): void => undefined,
};

type Node = unknown;

async function walk(node: Node, depth = 0): Promise<void> {
  if (depth > 60 || node === null || node === undefined || typeof node !== 'object') return;
  if (Array.isArray(node)) { for (const n of node) await walk(n, depth + 1); return; }
  if (typeof (node as Promise<unknown>).then === 'function') { await walk(await (node as Promise<unknown>), depth + 1); return; }
  const el = node as { type?: unknown; props?: Record<string, unknown> };
  if (!el.props) return;
  if (typeof el.type === 'function') {
    try { await walk(await (el.type as (p: unknown) => unknown)(el.props), depth + 1); } catch { /* a client component: its hooks need a renderer */ }
  }
  for (const v of Object.values(el.props)) await walk(v, depth + 1);
}

export interface Measured { readonly revalidate: number; readonly tags: readonly string[]; readonly reads: readonly CacheRead[]; readonly shortest: readonly string[] }

/** Runs `render` (metadata and page) and applies Next's rule to the page's own `revalidate`. */
export async function measure(own: number | undefined, render: () => Promise<unknown>): Promise<Measured> {
  const s: Scope = { nested: false, reads: [] };
  await scope.run(s, async () => { await walk(await render()); });
  const times = s.reads.map((r) => r.revalidate).filter((r): r is number => typeof r === 'number');
  const revalidate = Math.min(own ?? Number.POSITIVE_INFINITY, ...times);
  return {
    revalidate,
    tags: [...new Set(s.reads.flatMap((r) => r.tags))].sort(),
    reads: s.reads,
    shortest: [...new Set(s.reads.filter((r) => r.revalidate === Math.min(...times)).map((r) => r.key))],
  };
}

const NOW = '2026-12-20T10:00:00.000Z';
const ROW: Record<string, unknown> = {
  id: 1, slug: 'bts', name: 'BTS', fandom_name: 'ARMY', generation: '3rd Gen', display_color: '#000000', text_color: '#ffffff', logo_url: null, quiz_count: 12, total_plays: 100,
  title: 'A BTS quiz', quiz_type: 'multiple_choice', difficulty: 'medium', play_count: 9, like_count: 1, total_score_sum: 50, total_completions: 10, question_count: 8, status: 'published', group_id: 1,
  questions: [], username: 'fan', display_name: 'Fan', avatar_bg: '#000', avatar_text: '#fff', avatar_kind: 'photo', xp: 500, follower_count: 1, following_count: 1, total_quizzes_created: 3, total_plays_received: 9,
  created_at: NOW, earned_at: NOW, updated_at: NOW, ult_groups: ['bts'], user_id: 'u1', member_name: 'RM', member_slug: 'rm', active: true, event_type: 'quiz_completed', payload: { score: 8, total: 8 },
  date: NOW.slice(0, 10), question: 'Which?', side_a: 'A', side_b: 'B', ord: 1,
  options: [{ text: 'Yes', weights: { energy: 1 } }, { text: 'No', weights: { care: 1 } }], axes: { energy: 50, chaos: 50, care: 50, craft: 50, heart: 50, spotlight: 50 }, content: 'Nice quiz', badge_id: 'first_quiz', description: 'First', plays_week: 5, plays_prev: 4, fans_week: 3,
};

/** Eight copies of one row, one when the query names a row (a slug, an id, a day, limit 1) or asks for an object, with their exact count. */
export async function fakePostgrest(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = String(input instanceof Request ? input.url : input);
  // The Kpopdle pool is one object (019-dle-core.sql), not rows: the hub card reads it and fails closed on any other answer.
  if (url.includes('/rpc/dle_pool')) return new Response(JSON.stringify({ entities: [], attributes: [] }), { status: 200, headers: { 'content-type': 'application/json' } });
  const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
  const groups = { ...ROW };
  const row = { ...ROW, groups, quizzes: { ...ROW, groups }, profiles: { ...ROW } };
  const one = (headers.get('accept') ?? '').includes('vnd.pgrst.object');
  const q = new URL(url).searchParams;
  const offset = Number(q.get('offset') ?? 0);
  const named = q.get('limit') === '1' || ['slug', 'id', 'username', 'date', 'quiz_of_the_day_date'].some((k) => (q.get(k) ?? '').startsWith('eq.'));
  const all = offset > 0 ? [] : url.includes('/songs') ? Array.from({ length: 40 }, (_, i) => ({ ...row, id: i + 1, title: `Song ${i}` })) : Array.from({ length: 8 }, (_, i) => ({ ...row, id: i + 1, ord: i + 1, member_name: `M${i}`, member_slug: `m${i}`, ...(i ? { slug: `row-${i}` } : {}) }));
  const rows = named ? all.slice(0, 1) : all;
  return new Response(init?.method === 'HEAD' ? null : JSON.stringify(one ? row : rows), { status: 200, headers: { 'content-type': 'application/json', 'content-range': `0-1/${rows.length}` } });
}
