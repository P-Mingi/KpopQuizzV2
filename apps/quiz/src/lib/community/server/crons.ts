// The three community crons (plan 11.10), as functions the route files wrap, so tests drive them on the fake store.
//   community-daily-thread  00:20 UTC  one daily thread per open Lounge of this build's site
//   community-daily         03:35 UTC  cm_daily (stats, trusted, bands, quiet, role decay, archive, retention purge, indexability), then cm_automod_purge (decision log, 730 days unless legal hold)
//   community-digest        Monday 08:17 UTC  the weekly digest, opt-in only, needs NET_COMMUNITY_EMAIL
//   community-sweep         hourly  cm_automod_sweep (AM04): held P2 and P3 messages nobody read in 24 hours expire
// Flags off: every one answers `{ ok: true, skipped: 'disabled' }`. A site outside the cron's list answers `skipped`.
// Lane D (CMD).

import { SITE } from '@/lib/site/registry';

import { communityOn, emailOn } from '../flags';
import { CmError } from '../types';

import { digestMail, digestUnsubToken, sendDigestTo } from './email';
import { engineRpc } from './engine-rpc';
import { applyEffects } from './notify';
import { cmService } from './rpc';

import type { CmEffects } from '../contract.types';
import type { SiteId } from '../types';

export const DISABLED = { ok: true, skipped: 'disabled' } as const;

/** The quiz of the day of a site, or null (the daily quiz publisher is idempotent). Replaced by tests. */
export type DailyQuizReader = (site: SiteId, day: string) => Promise<string | null>;

let quizReader: DailyQuizReader | null = null;
export function useDailyQuizReader(r: DailyQuizReader | null): void {
  quizReader = r;
}

async function defaultQuiz(site: SiteId, day: string): Promise<string | null> {
  const { createServiceRoleClient } = await import('@/lib/supabase/server');
  const { ensureDailyQuizRpc } = await import('@/lib/daily-quiz');
  const { data, error } = await ensureDailyQuizRpc(createServiceRoleClient(), day, site);
  if (error || data === null || data === undefined) return null;
  if (typeof data === 'string') return data;
  const row = (Array.isArray(data) ? data[0] : data) as { id?: unknown; quiz_id?: unknown } | undefined;
  const id = row?.quiz_id ?? row?.id;
  return typeof id === 'string' || typeof id === 'number' ? String(id) : null;
}

/** UTC day, `YYYY-MM-DD`. */
export const utcDay = (d: Date): string => d.toISOString().slice(0, 10);

/** Monday of the week of `d` (UTC), `YYYY-MM-DD`: the key of `cm_digest_sends`. */
export function weekStart(d: Date): string {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const back = (x.getUTCDay() + 6) % 7;
  x.setUTCDate(x.getUTCDate() - back);
  return utcDay(x);
}

export async function runDailyThread(now = new Date(), site: SiteId = SITE.id): Promise<Record<string, unknown>> {
  if (!communityOn()) return { ...DISABLED };
  if (site === 'hub') return { ok: true, skipped: 'no_lounge_thread_on_hub' };
  const day = utcDay(now);
  const quiz = await (quizReader ?? defaultQuiz)(site, day);
  // "If the quiz of the day is missing, no thread is posted."
  if (!quiz) return { ok: true, skipped: 'no_quiz', day };
  const r = await cmService().call('cm_daily_thread', { p_site: site, p_quiz: quiz, p_day: day });
  return { ok: true, day, created: r.created, post_id: r.post_id };
}

export async function runDaily(now = new Date()): Promise<Record<string, unknown>> {
  if (!communityOn()) return { ...DISABLED };
  // The retention job of the contract computes the day that just ended.
  const y = new Date(now.getTime() - 86_400_000);
  const r = await cmService().call('cm_daily', { p_day: utcDay(y) });
  // AUTOMOD-1: the decision log keeps 730 days unless a legal hold. A failure here (the SQL not applied yet) never fails the day's job.
  let automodPurged: number | null = null;
  try {
    automodPurged = (await cmService().call('cm_automod_purge', {})).deleted;
  } catch (e) {
    console.error('community-daily: cm_automod_purge failed', e instanceof Error ? e.message : String(e));
  }
  // CM-6: direct messages keep 90 days (unless a legal hold or a decision of the team); the ghosts of requests go with them. Same rule: a failure never fails the day.
  let dmPurged: Record<string, number> | null = null;
  try {
    dmPurged = await cmService().call('cm_dm_purge', {});
  } catch (e) {
    console.error('community-daily: cm_dm_purge failed', e instanceof Error ? e.message : String(e));
  }
  // CM-7: old space proposals (decided after 180 days, undecided after a year). The function exists only once the private CM-07 file is applied: until then the call fails and the day goes on.
  let proposalsPurged: number | null = null;
  try {
    const n = await (cmService() as unknown as { call(n: string, a: unknown): Promise<unknown> }).call('cm_space_proposal_purge', {});
    proposalsPurged = typeof n === 'number' ? n : null;
  } catch {
    proposalsPurged = null;
  }
  return { ok: true, ...r, automod_purged: automodPurged, dm_purged: dmPurged, proposals_purged: proposalsPurged };
}

export interface DigestOpts {
  origin: string;
  secret: string | undefined;
  /** Fans per batch (default 90). */
  limit?: number;
  /** Time budget of the whole run in ms (default 240 s, under the 300 s limit of the function). The run stops between two mails once it is spent. */
  budgetMs?: number;
}

export const DIGEST_BUDGET_MS = 240_000;

/**
 * The weekly digest. One run loops over batches until `cm_digest_batch` returns nobody (every opted-in fan of the week was marked) or the time budget
 * is spent: `cm_digest_mark` makes the next batch skip the fans already done this week, so a big list is never cut at the first 90 (CM-1b OPS7).
 * A batch where nobody could be marked (no secret, so no unsubscribe link) ends the run instead of asking for the same fans again.
 */
export async function runDigest(now = new Date(), o: DigestOpts): Promise<Record<string, unknown>> {
  if (!communityOn()) return { ...DISABLED };
  if (!emailOn()) return { ok: true, skipped: 'email_off' };
  const week = weekStart(now);
  const budget = o.budgetMs ?? DIGEST_BUDGET_MS;
  const t0 = Date.now();
  const spent = (): boolean => Date.now() - t0 >= budget;
  let sent = 0;
  let users = 0;
  let batches = 0;
  let complete = false;
  for (;;) {
    const batch = await cmService().call('cm_digest_batch', { p_week: week, p_limit: o.limit ?? 90 });
    if (batch.users.length === 0) { complete = true; break; }
    batches += 1;
    let marked = 0;
    let stop = false;
    for (const u of batch.users) {
      users += 1;
      const tok = digestUnsubToken(u.user_id, o.secret);
      if (!tok) continue; // no secret, no unsubscribe link, no mail
      const unsub = `${o.origin}/api/community/digest/unsubscribe?u=${u.user_id}&t=${tok}`;
      // Marked before the send: a crash can lose one digest, never send two in a week.
      await cmService().call('cm_digest_mark', { p_user: u.user_id, p_week: week });
      marked += 1;
      if (await sendDigestTo(u.user_id, digestMail(u, o.origin, SITE.brand.name, unsub))) sent += 1;
      if (spent()) { stop = true; break; }
    }
    if (stop || marked === 0 || spent()) break;
  }
  return { ok: true, week, users, sent, batches, complete };
}

/**
 * AM04, held messages: the hourly sweep. `cm_automod_sweep` expires the held messages of priority P2 and P3 that nobody read in 24 hours (they are never
 * published; the author's page says "We couldn't review this in time"). P0 and P1 never expire. Its `effects.removed` tell the rooms to drop them. A database
 * where AM04 is not applied answers `not_live`: the job reports it and never fails the build of anything else.
 */
export async function runSweep(): Promise<Record<string, unknown>> {
  if (!communityOn()) return { ...DISABLED };
  let out: unknown;
  try {
    out = await engineRpc('cm_automod_sweep');
  } catch (e) {
    // AM04 not applied yet: nothing to sweep. Any other failure is a real one and the route answers 500.
    if (e instanceof CmError && e.code === 'not_live') return { ok: true, skipped: 'not_live' };
    throw e;
  }
  const r = (typeof out === 'object' && out !== null ? out : {}) as { expired?: unknown; effects?: CmEffects };
  const expired = typeof r.expired === 'number' && Number.isFinite(r.expired) ? r.expired : 0;
  if (r.effects && typeof r.effects === 'object') await applyEffects(r.effects);
  return { ok: true, expired };
}
