// AD-1: the journal of the admin's writes (table public.admin_actions, docs/pending-migrations/admin/AD1-socle.sql): who, what,
// target, site, at. Never an email, a username or a text: the action is a short code, and target_id is only an id whose format
// matches its target type (a number or a uuid), else it is dropped. Written and read with the service key, after the guard.
// The table may not exist yet: a write is then skipped and the Journal page says so.
import { createServiceRoleClient } from '@/lib/supabase/server';

import type { SiteId } from '@/lib/site/types';

export const TARGET_FORMATS = {
  user: 'uuid', quiz: 'uuid', report: 'uuid', quiz_bank: 'uuid', song: 'uuid', game: 'uuid', post: 'uuid',
  group: 'int', draft: 'int', comeback: 'int', mv: 'int', citation: 'int', album: 'int', idol: 'int', hidden: 'int',
  insta_post: 'int', insta_idea: 'int', insta_slot: 'int', insta_asset: 'int', term: 'int', asset: 'int', suggestion: 'int', debate_vote: 'uuid',
} as const;

export type TargetType = keyof typeof TARGET_FORMATS;

export interface JournalEntry {
  /** A dotted code of lowercase words, e.g. 'quiz.remove'. */
  readonly action: string;
  readonly type?: TargetType;
  /** Kept only when it has the format of `type`. */
  readonly id?: unknown;
  /** The site the write was scoped to, when it was; else absent. */
  readonly site?: SiteId | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const INT = /^[1-9][0-9]{0,17}$/;

export function targetIdFor(type: TargetType, id: unknown): string | null {
  if (typeof id !== 'string' && typeof id !== 'number') return null;
  const s = String(id);
  return (TARGET_FORMATS[type] === 'uuid' ? UUID : INT).test(s) ? s : null;
}

export function actionCode(action: string): string {
  return action.toLowerCase().replace(/[^a-z0-9_.]+/g, '_').slice(0, 64) || 'unknown';
}

const missing = (error: { code?: string } | null | undefined): boolean => error?.code === '42P01' || error?.code === 'PGRST205';

/** Writes one line. Never throws and never fails the write it records. The log line holds the error code only. */
export async function logAdminAction(adminId: string, entry: JournalEntry): Promise<void> {
  try {
    const { error } = await createServiceRoleClient().from('admin_actions').insert({
      admin_id: adminId,
      action: actionCode(entry.action),
      target_type: entry.type ?? null,
      target_id: entry.type ? targetIdFor(entry.type, entry.id) : null,
      site_id: entry.site ?? null,
    });
    if (error && !missing(error)) console.error('[admin journal] not written:', error.code ?? 'unknown');
  } catch {
    console.error('[admin journal] not written');
  }
}

/** Records `entry` when `res` is a success and an admin made the request, then hands `res` back. */
export async function journaled<R extends Response>(res: R, adminId: string | null, entry: JournalEntry): Promise<R> {
  if (adminId && res.status < 400) await logAdminAction(adminId, entry);
  return res;
}

export interface JournalRow {
  readonly id: number;
  readonly at: string;
  readonly admin_id: string;
  readonly site_id: string | null;
  readonly action: string;
  readonly target_type: string | null;
  readonly target_id: string | null;
}

export type Journal =
  | { readonly state: 'ok'; readonly rows: JournalRow[] }
  | { readonly state: 'missing' | 'error'; readonly rows: [] };

/** The newest lines. With a site, the lines of that site and those about no site. Call only after requireAdmin. */
export async function readJournal(site: SiteId | null, limit = 200): Promise<Journal> {
  try {
    let q = createServiceRoleClient().from('admin_actions').select('id, at, admin_id, site_id, action, target_type, target_id');
    if (site) q = q.or(`site_id.eq.${site},site_id.is.null`);
    const { data, error } = await q.order('at', { ascending: false }).limit(limit);
    if (error) return { state: missing(error) ? 'missing' : 'error', rows: [] };
    return { state: 'ok', rows: (data ?? []) as JournalRow[] };
  } catch {
    return { state: 'error', rows: [] };
  }
}
