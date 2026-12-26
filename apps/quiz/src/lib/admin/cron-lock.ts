// AD-7 bis: "once since a given instant", held by the database (public.admin_cron_runs, AD1-socle.sql): one insert, else one
// conditional update, so two runs at the same moment cannot both win. Used for the one morning report a day and for the limit of
// the test button. Without the table the answer is 'unavailable' and the caller does not send.
import type { SupabaseClient } from '@supabase/supabase-js';

export type Claim = 'claimed' | 'taken' | 'unavailable';

/** `site_id` of a task that belongs to no one site. */
const SITE = 'all';

export async function claimRun(db: SupabaseClient, cron: string, since: Date, now: Date = new Date()): Promise<Claim> {
  try {
    const row = { cron, site_id: SITE, last_run_at: now.toISOString(), last_ok: false, error_code: null, duration_ms: null };
    const insert = await db.from('admin_cron_runs').insert(row);
    if (!insert.error) return 'claimed';
    if (insert.error.code !== '23505') return 'unavailable';
    const { data, error } = await db.from('admin_cron_runs').update(row).eq('cron', cron).eq('site_id', SITE)
      .lt('last_run_at', since.toISOString()).select('cron');
    if (error) return 'unavailable';
    return (data ?? []).length > 0 ? 'claimed' : 'taken';
  } catch {
    return 'unavailable';
  }
}

/** Writes how the claimed run ended. Never throws. */
export async function finishRun(db: SupabaseClient, cron: string, ok: boolean, errorCode: string | null, durationMs: number): Promise<void> {
  try {
    const { error } = await db.from('admin_cron_runs').update({
      last_ok: ok, error_code: errorCode, duration_ms: Math.max(0, Math.round(durationMs)), ...(ok ? { last_ok_at: new Date().toISOString() } : {}),
    }).eq('cron', cron).eq('site_id', SITE);
    if (error) console.error('[admin cron] state not written:', error.code ?? 'unknown');
  } catch {
    console.error('[admin cron] state not written');
  }
}
