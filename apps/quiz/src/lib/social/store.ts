// SOCIAL-1 S1a: the data layer of the social queue. SERVER ONLY: the service role client bypasses RLS (the tables are closed to browsers,
// docs/chantier/sql/SOCIAL-1.sql). Every caller sits behind requireAdmin (lib/admin/guard.ts), except the public Pinterest feed (lib/social/feed.ts), which only selects due approved Pins. Every helper takes the client first so a test
// can pass a fake.
//  - insertPosts: idempotency_key unique, `on conflict do nothing`: a draft imported twice is one row;
//  - movePost: `update ... where id = $1 and status in (from) returning *`: a post moves only from a status the move allows (contract.ts MOVES).
import { createServiceRoleClient } from '@/lib/supabase/server';

import { approvedStatus, MOVES } from './contract';

import type { SocialStatus } from './contract';
import type { NewSocialPost, SocialPostRow } from './rows';
import type { SupabaseClient } from '@supabase/supabase-js';

export type Db = SupabaseClient;
export const socialDb = (): Db => createServiceRoleClient();

export const BUCKET = 'social-media';
const TABLE = 'social_posts';

function fail(what: string, error: { message: string } | null): never {
  throw new Error(`social ${what}: ${error?.message ?? 'unknown'}`);
}

/** True when SOCIAL-1.sql is applied (the table answers). The panel says so and writes nothing when false. */
export async function socialLive(db: Db): Promise<boolean> {
  const { error } = await db.from(TABLE).select('id').limit(1);
  return !error;
}

/** The posts planned in [from, to), cancelled ones left out, by time. */
export async function listWindow(db: Db, from: string, to: string, limit = 300): Promise<SocialPostRow[]> {
  const { data, error } = await db.from(TABLE).select('*').gte('scheduled_at', from).lt('scheduled_at', to).neq('status', 'cancelled')
    .order('scheduled_at', { ascending: true }).limit(limit);
  if (error) fail('listWindow', error);
  return (data ?? []) as SocialPostRow[];
}

export async function getPost(db: Db, id: string): Promise<SocialPostRow | null> {
  const { data, error } = await db.from(TABLE).select('*').eq('id', id).maybeSingle();
  if (error) fail('getPost', error);
  return (data as SocialPostRow | null) ?? null;
}

/** Which of these keys are already in the queue (the import says "déjà importé" for them). */
export async function existingKeys(db: Db, keys: readonly string[]): Promise<Set<string>> {
  if (keys.length === 0) return new Set();
  const { data, error } = await db.from(TABLE).select('idempotency_key').in('idempotency_key', [...keys]);
  if (error) fail('existingKeys', error);
  return new Set(((data ?? []) as { idempotency_key: string }[]).map((r) => r.idempotency_key));
}

/** Inserts the imported posts (status guarded). A key already present is skipped, not an error. Answers the keys really inserted. */
export async function insertPosts(db: Db, posts: readonly NewSocialPost[]): Promise<string[]> {
  if (posts.length === 0) return [];
  const { data, error } = await db.from(TABLE).upsert(posts.map((p) => ({ ...p, status: 'guarded' as const })), { onConflict: 'idempotency_key', ignoreDuplicates: true })
    .select('idempotency_key');
  if (error) fail('insertPosts', error);
  return ((data ?? []) as { idempotency_key: string }[]).map((r) => r.idempotency_key);
}

/** Moves one post from one of `from` with `patch`. Null when the post is not (or no longer) in one of those statuses. */
export async function movePost(db: Db, id: string, from: readonly SocialStatus[], patch: Record<string, unknown>): Promise<SocialPostRow | null> {
  const { data, error } = await db.from(TABLE).update(patch).eq('id', id).in('status', [...from]).select('*').maybeSingle();
  if (error) fail('movePost', error);
  return (data as SocialPostRow | null) ?? null;
}

export function approvePost(db: Db, post: Pick<SocialPostRow, 'id' | 'autopilot_level'>, adminId: string, now = new Date()): Promise<SocialPostRow | null> {
  return movePost(db, post.id, MOVES.approve.from, { status: approvedStatus(post.autopilot_level), approved_by: adminId, approved_at: now.toISOString() });
}

export const unapprovePost = (db: Db, id: string): Promise<SocialPostRow | null> =>
  movePost(db, id, MOVES.unapprove.from, { status: 'guarded', approved_by: null, approved_at: null });

export const withdrawPost = (db: Db, id: string): Promise<SocialPostRow | null> => movePost(db, id, MOVES.withdraw.from, { status: 'cancelled' });

export const markPosted = (db: Db, id: string, url: string, now = new Date()): Promise<SocialPostRow | null> =>
  movePost(db, id, MOVES.markPosted.from, { status: 'published', external_url: url, published_at: now.toISOString() });

/** "Approuver tout ce qui est PASS": every guarded post of these ids. Level 0 to manual_pending, the others to approved. Answers the count. */
export async function approveAllGuarded(db: Db, ids: readonly string[], adminId: string, now = new Date()): Promise<number> {
  if (ids.length === 0) return 0;
  const at = now.toISOString();
  const [hand, auto] = await Promise.all([
    db.from(TABLE).update({ status: 'manual_pending', approved_by: adminId, approved_at: at }).in('id', [...ids]).eq('status', 'guarded').eq('autopilot_level', 0).select('id'),
    db.from(TABLE).update({ status: 'approved', approved_by: adminId, approved_at: at }).in('id', [...ids]).eq('status', 'guarded').gt('autopilot_level', 0).select('id'),
  ]);
  if (hand.error) fail('approveAllGuarded', hand.error);
  if (auto.error) fail('approveAllGuarded', auto.error);
  return (hand.data ?? []).length + (auto.data ?? []).length;
}
