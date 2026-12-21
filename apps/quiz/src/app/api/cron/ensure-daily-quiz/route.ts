import { isCronAuthorized } from '@/lib/cron-auth';
import { quizTag } from '@/lib/db/cache-policy';
import { createServiceRoleClient } from '@/lib/supabase/server';
import { ensureDailyQuizRpc } from '@/lib/daily-quiz';
import { runDleMaintenance } from '@/lib/dle/maintenance';
import { SITE } from '@/lib/site/registry';
import { forSite } from '@/lib/site/scope';
import { revalidatePath, revalidateTag } from 'next/cache';
import { NextResponse } from 'next/server';

import { bankRefillAlert, qotdRotationFixEnabled } from '@/lib/quiz-bank-scheduling';
import { rotateQotd, supabaseQotdStore } from '@/lib/ux-v1/p1/qotd-rotation';

import type { NextRequest } from 'next/server';

/**
 * FREE-VIABILITY - daily publish of the Quiz of the Day.
 *
 * This is the WRITE half of getQuizOfTheDay, moved OUT of the page render.
 * getQuizOfTheDay used to call the ensure_daily_quiz RPC (a service_role write)
 * on EVERY home render - 329 calls/24h, 38% of them failing under nano load - so
 * the home did a DB write on every request. That write is idempotent and only
 * needs to run once per day, so it belongs on a schedule. The home read is now
 * pure + cached; this cron does the one daily publish.
 *
 * Auth guard: same scheme as the other crons (Bearer CRON_SECRET, which Vercel
 * sends on cron invocations). ensure_daily_quiz is idempotent ("publish today's bank quiz if
 * not yet done"), so a retry or a manual hit is safe.
 *
 * Run O1 (K1): one quiz of the day per site. The kpop build still calls ensure_daily_quiz(p_date), exactly as before (010
 * makes it the kpop wrapper); any other build calls ensure_daily_quiz_v2(p_date, SITE.id) (lib/daily-quiz.ts).
 *
 * UX v11 P1, rotation fix: ensure_daily_quiz only publishes a bank row dated
 * exactly today, and no row has matched since 2026-06-30 (root cause in
 * lib/quiz-bank-scheduling.ts), so the rotation silently stopped. With the server
 * env switch QOTD_ROTATION_FIX=1 an empty day is filled (next open bank row pulled
 * to today, else a catalog pick, logged in qotd_log) and a day that stays empty
 * answers 500 so the cron shows as failed. Switch OFF (the default): exactly
 * today's behaviour and response.
 *
 * Daily games: on the hub build only, the nightly dle_daily_maintenance of 019 runs after the quiz's work, whatever its result.
 * It logs and never changes the response (lib/dle/maintenance.ts). 00:05 UTC is after the games' change of day (00:00 UTC).
 */
export const dynamic = 'force-dynamic';

/**
 * Mission U (owner, 2026-10-15): the open bank rows left after today's run, and the refill
 * alert under BANK_REFILL_THRESHOLD. Logged and returned so a cron run shows it; a failed
 * count never fails the run. Run O1: the count is per site (forSite on the build's site: the kpop build with SITE_SCOPE off
 * sends main's exact query), and the alert names the site off kpop.
 */
async function bankStatus(supabase: ReturnType<typeof createServiceRoleClient>): Promise<{ bank_open?: number; refill_alert?: string }> {
  const { count, error } = await forSite(supabase.from('quiz_bank').select('id', { count: 'exact', head: true }), SITE.id).in('status', ['verified', 'scheduled']);
  if (error || typeof count !== 'number') return {};
  const alert = bankRefillAlert(count, SITE.id);
  if (alert) console.warn(`[ensure-daily-quiz] ${alert}`);
  return alert ? { bank_open: count, refill_alert: alert } : { bank_open: count };
}

export async function GET(req: NextRequest): Promise<NextResponse> {

  if (!isCronAuthorized(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const supabase = createServiceRoleClient();
  const today = new Date().toISOString().split('T')[0]!;
  const target = publishTarget(new Date(), today);

  try {
    const { res, quizId } = await publishDailyQuiz(supabase, target.date);
    // Audit 01 P0-4: the pick is published before the day turns over, so the caches must forget the old one now.
    if (res.status < 400) bustQotdCaches(await slugOfQuiz(supabase, quizId));
    return res;
  } finally {
    // The nightly dle maintenance keeps its 00:05 UTC slot (after the games' change of day); the evening run is for the quiz only.
    if (!target.early) await runDleMaintenance(supabase);
  }
}

/**
 * Audit 01 P0-4: the run of 23:50 UTC publishes TOMORROW's quiz (so 00:00 UTC already has it), the run of 00:05 UTC is the
 * same publish for today (idempotent: a second run finds the pick). The cut is noon UTC: both runs have a margin of hours.
 */
export function publishTarget(now: Date, today: string = now.toISOString().split('T')[0]!): { date: string; early: boolean } {
  if (now.getUTCHours() < 12) return { date: today, early: false };
  const next = new Date(now.getTime() + 86_400_000);
  return { date: next.toISOString().split('T')[0]!, early: true };
}

/**
 * The slug of the quiz of the day, for its cache tag. Null when the publish named no quiz or the read fails: the caches then
 * fall back to their own TTL, as before. Never throws.
 */
async function slugOfQuiz(supabase: ReturnType<typeof createServiceRoleClient>, quizId: string | null): Promise<string | null> {
  if (!quizId) return null;
  try {
    const { data } = await supabase.from('quizzes').select('slug').eq('id', quizId).maybeSingle();
    const slug = (data as { slug?: unknown } | null)?.slug;
    return typeof slug === 'string' && slug !== '' ? slug : null;
  } catch {
    return null;
  }
}

function bustQotdCaches(slug: string | null): void {
  try {
    revalidateTag('quizzes', { expire: 0 });
    // P1b: the publish can CREATE the quiz (a bank row becomes a quiz). A "not found" read of its page before that is cached
    // under the quiz's own tag, which the 'quizzes' tag no longer covers: without this the new page could stay a 404 for an hour.
    if (slug) revalidateTag(quizTag(slug), { expire: 0 });
    revalidatePath('/');
  } catch (err) {
    // a failed bust never fails the publish: the caches then fall back to their short TTLs
    console.warn('[ensure-daily-quiz] cache bust failed', err instanceof Error ? err.message : String(err));
  }
}

/** The response of the run, and the id of the quiz of the day when the publish named one. */
async function publishDailyQuiz(supabase: ReturnType<typeof createServiceRoleClient>, today: string): Promise<{ res: NextResponse; quizId: string | null }> {
  if (qotdRotationFixEnabled()) {
    try {
      const result = await rotateQotd(supabaseQotdStore(supabase, SITE.id), today);
      console.log(`[ensure-daily-quiz] ${today}: ${result.method}${result.quizId ? ` ${result.quizId}` : ''}`);
      const bank = await bankStatus(supabase);
      if (result.method === 'none') {
        return { res: NextResponse.json({ ok: false, date: today, method: result.method, reason: result.reason, ...bank }, { status: 500 }), quizId: null };
      }
      return { res: NextResponse.json({ ok: true, date: today, method: result.method, quiz_id: result.quizId, ...bank }), quizId: result.quizId };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[ensure-daily-quiz]', message);
      return { res: NextResponse.json({ error: message }, { status: 500 }), quizId: null };
    }
  }

  const { data, error } = await ensureDailyQuizRpc(supabase, today, SITE.id);
  if (error) {
    console.error('[ensure-daily-quiz]', error.message);
    return { res: NextResponse.json({ error: error.message }, { status: 500 }), quizId: null };
  }

  console.log(`[ensure-daily-quiz] ensured daily quiz for ${today}`);
  return { res: NextResponse.json({ ok: true, date: today, ...(await bankStatus(supabase)) }), quizId: typeof data === 'string' && data !== '' ? data : null };
}
