// INSTA-1 lane A: the data layer of the Instagram tables. SERVER ONLY (the service role client bypasses RLS: the tables are closed to browsers).
// Small typed helpers, one per question the panel and the crons ask. Every helper takes the client as its first argument so a test can pass a fake;
// `instaDb()` is the real one, the same service role client the admin routes and crons use (lib/supabase/server.ts).
//
// Idempotence (I3 6.2), implemented here for lane D:
//  - insertPost: dedupe_key unique, `on conflict do nothing` (ignoreDuplicates): the second insert of the same content returns null;
//  - claimPost: the SQL function insta_claim_post, atomic: two crons at once cannot both get the row;
//  - transitionPost: `update ... where id = $1 and status in (from) returning *`: a post moves only from a status the move allows;
//  - releaseClaim: only the holder of the token releases it.
import { createServiceRoleClient } from '@/lib/supabase/server';

import { canTransition } from './contract';
import { redact } from './redact';

import type { PostStatus, PostType } from './contract';
import type { InstaAssetRow, InstaIdeaRow, InstaLogRow, InstaPostRow, InstaSettingsRow, InstaSlotRow, NewPost } from './rows';
import type { LogKind, LogOutcome } from './contract';
import type { SupabaseClient } from '@supabase/supabase-js';

export type Db = SupabaseClient;
export const instaDb = (): Db => createServiceRoleClient();

function fail(what: string, error: { message: string } | null): never {
  throw new Error(`insta ${what}: ${error?.message ?? 'unknown'}`);
}

/** True when 001-insta-core.sql is applied (the settings row answers). Crons answer "not_live" when false and write nothing. */
export async function instaLive(db: Db): Promise<boolean> {
  const { data, error } = await db.from('insta_settings').select('id').eq('id', 1).maybeSingle();
  return !error && data !== null;
}

// ---------- settings ----------

export async function getSettings(db: Db): Promise<InstaSettingsRow> {
  const { data, error } = await db.from('insta_settings').select('*').eq('id', 1).single();
  if (error || !data) fail('getSettings', error);
  return data as InstaSettingsRow;
}

export type SettingsPatch = Partial<Pick<InstaSettingsRow, 'paused' | 'paused_reason' | 'dry_run' | 'caps' | 'auto_types' | 'auto_from' | 'birthday_template' | 'account' | 'quota' | 'token_set_on' | 'token_ok' | 'token_checked_at' | 'updated_by'>>;
export async function updateSettings(db: Db, patch: SettingsPatch): Promise<InstaSettingsRow> {
  const { data, error } = await db.from('insta_settings').update(patch).eq('id', 1).select('*').single();
  if (error || !data) fail('updateSettings', error);
  return data as InstaSettingsRow;
}

// ---------- posts ----------

export interface PostFilter {
  status?: readonly PostStatus[];
  postType?: readonly PostType[];
  lane?: 'feed' | 'story';
  /** scheduled_at window, ISO strings, from inclusive to exclusive. */
  from?: string;
  to?: string;
  limit?: number;
}

export async function listPosts(db: Db, f: PostFilter = {}): Promise<InstaPostRow[]> {
  let q = db.from('insta_posts').select('*');
  if (f.status?.length) q = q.in('status', [...f.status]);
  if (f.postType?.length) q = q.in('post_type', [...f.postType]);
  if (f.lane) q = q.eq('lane', f.lane);
  if (f.from) q = q.gte('scheduled_at', f.from);
  if (f.to) q = q.lt('scheduled_at', f.to);
  const { data, error } = await q.order('scheduled_at', { ascending: true, nullsFirst: false }).order('id', { ascending: true }).limit(Math.min(f.limit ?? 200, 500));
  if (error) fail('listPosts', error);
  return (data ?? []) as InstaPostRow[];
}

export async function getPost(db: Db, id: number): Promise<InstaPostRow | null> {
  const { data, error } = await db.from('insta_posts').select('*').eq('id', id).maybeSingle();
  if (error) fail('getPost', error);
  return (data as InstaPostRow | null) ?? null;
}

/** Inserts a draft. Returns null when a post with the same dedupe_key exists (nothing changes: the same content is never two rows). */
export async function insertPost(db: Db, post: NewPost): Promise<InstaPostRow | null> {
  const { data, error } = await db.from('insta_posts').upsert(post, { onConflict: 'dedupe_key', ignoreDuplicates: true }).select('*');
  if (error) fail('insertPost', error);
  const row = (data ?? [])[0] as InstaPostRow | undefined;
  return row ?? null;
}

export type PostPatch = Partial<Omit<InstaPostRow, 'id' | 'site_id' | 'lane' | 'created_at' | 'updated_at' | 'dedupe_key'>>;

/**
 * One conditional update: moves a post to `to` (with `patch`) only when it is now in one of `from` and the move is in TRANSITIONS.
 * Returns the new row, or null when the post was not in a `from` status (someone else moved it first). Never throws on that.
 */
export async function transitionPost(db: Db, id: number, from: readonly PostStatus[], to: PostStatus, patch: PostPatch = {}): Promise<InstaPostRow | null> {
  const allowed = from.filter((s) => canTransition(s, to));
  if (allowed.length === 0) throw new Error(`insta transitionPost: no move to ${to} from ${from.join(',')}`);
  const { data, error } = await db.from('insta_posts').update({ ...patch, status: to }).eq('id', id).in('status', [...allowed]).select('*');
  if (error) fail('transitionPost', error);
  return ((data ?? [])[0] as InstaPostRow | undefined) ?? null;
}

/** An edit that keeps the status (caption, payload, template, color, media, slot). Approved or scheduled posts go back to draft: call editPost instead. */
export async function patchPost(db: Db, id: number, statuses: readonly PostStatus[], patch: PostPatch): Promise<InstaPostRow | null> {
  const { data, error } = await db.from('insta_posts').update(patch).eq('id', id).in('status', [...statuses]).select('*');
  if (error) fail('patchPost', error);
  return ((data ?? [])[0] as InstaPostRow | undefined) ?? null;
}

/**
 * The owner edits the content of a post: it goes back to `draft` with the approval cleared and the slot released, so what gets
 * published is always what the owner approved (I3 5.2). Allowed from draft, to_approve, scheduled and failed.
 */
export async function editPost(db: Db, id: number, patch: PostPatch): Promise<InstaPostRow | null> {
  return patchPost(db, id, ['draft', 'to_approve', 'scheduled', 'failed'], {
    ...patch, status: 'draft', approved_by: null, approved_at: null, claim_token: null, claimed_at: null, media_ready: patch.media_ready ?? false,
    // A staged Meta container holds the OLD content: it must never be published after an edit.
    ig_container_id: null, ig_child_ids: [], attempts: 0, next_attempt_at: null, last_error: null,
  });
}

export async function approvePost(db: Db, id: number, adminId: string, scheduledAt: string, now = new Date()): Promise<InstaPostRow | null> {
  return transitionPost(db, id, ['to_approve'], 'scheduled', { approved_by: adminId, approved_at: now.toISOString(), scheduled_at: scheduledAt });
}

export async function rejectPost(db: Db, id: number, reason: string): Promise<InstaPostRow | null> {
  return transitionPost(db, id, ['draft', 'to_approve', 'scheduled', 'failed'], 'rejected', { rejected_reason: reason.slice(0, 200), claim_token: null, claimed_at: null });
}

/** "Marquer publie a la main": the same status condition as the API path, so the two are exclusive. */
export async function markPublishedByHand(db: Db, id: number, permalink: string | null, now = new Date()): Promise<InstaPostRow | null> {
  return transitionPost(db, id, ['to_approve', 'scheduled', 'failed'], 'published_by_hand', {
    published_via: 'hand', published_at: now.toISOString(), ig_permalink: permalink, claim_token: null, claimed_at: null,
  });
}

/** The atomic claim of a scheduled post. Returns the row, or null when someone holds it, it is not scheduled, or the claim is not stale (default 20 minutes). */
export async function claimPost(db: Db, id: number, runId: string, staleMinutes = 20): Promise<InstaPostRow | null> {
  const { data, error } = await db.rpc('insta_claim_post', { p_id: id, p_run: runId, p_stale_minutes: staleMinutes });
  if (error) fail('claimPost', error);
  const row = (Array.isArray(data) ? data[0] : data) as InstaPostRow | null | undefined;
  return row && row.id != null ? row : null;
}

export async function releaseClaim(db: Db, id: number, runId: string): Promise<void> {
  const { error } = await db.from('insta_posts').update({ claim_token: null, claimed_at: null }).eq('id', id).eq('claim_token', runId);
  if (error) fail('releaseClaim', error);
}

/** Container ids are written at once after each Meta call (I3 6.1 step 9). Guarded by the claim token. */
export async function saveContainer(db: Db, id: number, runId: string, ids: { ig_container_id?: string; ig_child_ids?: string[] }): Promise<void> {
  const { error } = await db.from('insta_posts').update(ids).eq('id', id).eq('claim_token', runId);
  if (error) fail('saveContainer', error);
}

// ---------- slots ----------

export async function listSlots(db: Db): Promise<InstaSlotRow[]> {
  const { data, error } = await db.from('insta_slots').select('*').order('weekday').order('time_utc');
  if (error) fail('listSlots', error);
  return (data ?? []) as InstaSlotRow[];
}

export async function saveSlot(db: Db, slot: Omit<InstaSlotRow, 'id'> & { id?: number }): Promise<InstaSlotRow> {
  const { data, error } = await db.from('insta_slots').upsert(slot, { onConflict: slot.id ? 'id' : 'weekday,time_utc,lane' }).select('*').single();
  if (error || !data) fail('saveSlot', error);
  return data as InstaSlotRow;
}

export async function deleteSlot(db: Db, id: number): Promise<void> {
  const { error } = await db.from('insta_slots').delete().eq('id', id);
  if (error) fail('deleteSlot', error);
}

// ---------- assets ----------

export async function listAssets(db: Db, onlyVerified = false): Promise<InstaAssetRow[]> {
  let q = db.from('insta_assets').select('*');
  if (onlyVerified) q = q.eq('verified', true);
  const { data, error } = await q.order('created_at', { ascending: false }).limit(200);
  if (error) fail('listAssets', error);
  return (data ?? []) as InstaAssetRow[];
}

export type NewAsset = Pick<InstaAssetRow, 'kind' | 'file_path'> & Partial<Pick<InstaAssetRow, 'author' | 'licence' | 'source_url' | 'commons_title' | 'subject_adult' | 'width' | 'height' | 'sha256' | 'created_by'>>;
export async function insertAsset(db: Db, a: NewAsset): Promise<InstaAssetRow> {
  const { data, error } = await db.from('insta_assets').insert(a).select('*').single();
  if (error || !data) fail('insertAsset', error);
  return data as InstaAssetRow;
}

/** The "verified" box. The SQL check refuses it without an author, a licence and (for Commons) a link. */
export async function setAssetVerified(db: Db, id: number, verified: boolean, adminId: string, now = new Date()): Promise<InstaAssetRow> {
  const patch = verified ? { verified: true, verified_by: adminId, verified_at: now.toISOString() } : { verified: false, verified_by: null, verified_at: null };
  const { data, error } = await db.from('insta_assets').update(patch).eq('id', id).select('*').single();
  if (error || !data) fail('setAssetVerified', error);
  return data as InstaAssetRow;
}

// ---------- ideas ----------

export async function listIdeas(db: Db, status: InstaIdeaRow['status'] = 'new', limit = 100): Promise<InstaIdeaRow[]> {
  const { data, error } = await db.from('insta_ideas').select('*').eq('status', status).order('source_date', { ascending: false, nullsFirst: false }).limit(limit);
  if (error) fail('listIdeas', error);
  return (data ?? []) as InstaIdeaRow[];
}

/** New ideas only: a source link already stored is ignored. Returns how many were new. */
export async function insertIdeas(db: Db, ideas: ReadonlyArray<Pick<InstaIdeaRow, 'source' | 'source_title' | 'source_url'> & { source_date?: string | null }>): Promise<number> {
  if (ideas.length === 0) return 0;
  const { data, error } = await db.from('insta_ideas').upsert([...ideas], { onConflict: 'source,source_url', ignoreDuplicates: true }).select('id');
  if (error) fail('insertIdeas', error);
  return (data ?? []).length;
}

export async function setIdeaStatus(db: Db, id: number, status: InstaIdeaRow['status'], postId: number | null = null): Promise<void> {
  const { error } = await db.from('insta_ideas').update({ status, post_id: postId }).eq('id', id);
  if (error) fail('setIdeaStatus', error);
}

// ---------- log ----------

export interface LogLine {
  runId: string;
  kind: LogKind;
  outcome: LogOutcome;
  postId?: number | null;
  detail?: Record<string, unknown>;
  costUsd?: number | null;
}

/** One insta_log row. The detail is redacted here, so no caller can forget it. Never a caption, a token, or a birth date in `detail`. */
export async function logRun(db: Db, line: LogLine, secrets: readonly string[] = []): Promise<void> {
  const { error } = await db.from('insta_log').insert({
    run_id: line.runId, kind: line.kind, outcome: line.outcome, post_id: line.postId ?? null,
    detail: redact(line.detail ?? {}, secrets), cost_usd: line.costUsd ?? null,
  });
  if (error) console.error('[insta] log failed:', error.message);
}

export async function recentLog(db: Db, limit = 20): Promise<InstaLogRow[]> {
  const { data, error } = await db.from('insta_log').select('*').order('at', { ascending: false }).limit(Math.min(limit, 200));
  if (error) fail('recentLog', error);
  return (data ?? []) as InstaLogRow[];
}

/** USD spent on AI drafts in the UTC month of `now` (sum of insta_log.cost_usd). The panel and the draft button stop at INSTA_AI_MONTHLY_CAP. */
export async function aiSpendThisMonth(db: Db, now = new Date()): Promise<number> {
  const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
  const to = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString();
  const { data, error } = await db.from('insta_log').select('cost_usd').eq('kind', 'ai').gte('at', from).lt('at', to).not('cost_usd', 'is', null).limit(10000);
  if (error) fail('aiSpendThisMonth', error);
  return (data ?? []).reduce((s: number, r: { cost_usd: number | string | null }) => s + Number(r.cost_usd ?? 0), 0);
}
