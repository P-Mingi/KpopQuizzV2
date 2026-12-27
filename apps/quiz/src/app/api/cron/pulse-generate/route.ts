import { NextResponse } from 'next/server';

import { journalManualRun } from '@/lib/admin/journal-run';
import { isCronAuthorized } from '@/lib/cron-auth';
import { createServiceRoleClient } from '@/lib/supabase/server';
import { adminNotFound, requireAdmin } from '@/lib/admin/guard';
import { sameOrigin } from '@/lib/entity-images/route-kit';
import { computePulse } from '@/lib/pulse/compute';
import { announcePulse } from '@/lib/pulse/announce';
import { approved } from '@/lib/pulse/headline';
import { announceChange, overPrevious } from '@/lib/pulse/publish';

import type { AnnounceResult } from '@/lib/pulse/announce';
import type { PulsePayload } from '@/lib/pulse/compute';
import type { NextRequest } from 'next/server';

// Workstream T0: monthly K-pop Pulse generator. Vercel cron (1st of month
// 06:00 UTC) computes the just-ended month's numbers and upserts one
// pulse_reports row. Idempotent: re-running a month recomputes the same row.
// Auth: Bearer CRON_SECRET (Vercel sends it on cron invocations) or a signed-in admin.
export const dynamic = 'force-dynamic';
// PU-1: the month's blind test runs and duel votes are read page by page.
export const maxDuration = 120;

/** The previous UTC month as 'YYYY-MM' (what a 1st-of-month run reports on). */
function previousUtcMonth(): string {
  const now = new Date();
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export async function GET(req: NextRequest): Promise<NextResponse> {

  // ADMIN-1: Bearer CRON_SECRET, or an admin that requireAdmin lets through (verified, listed, aal2) on a same-origin request: this GET writes,
  // and a Lax session cookie goes along on a link from another site. Anyone else gets the admin 404.
  if (!isCronAuthorized(req)) {
    if (!sameOrigin(req)) return adminNotFound();
    const gate = await requireAdmin('api');
    if (!gate.ok) return gate.res;
  }
  await journalManualRun(req, 'run.pulse_generate');

  const monthParam = req.nextUrl.searchParams.get('month');
  const month = /^\d{4}-\d{2}$/.test(monthParam ?? '') ? monthParam! : previousUtcMonth();
  // Distribution control: '1' force a Discord post, '0' suppress it, 'preview'
  // build the message without sending, null = auto (post only on first run).
  const announceMode = req.nextUrl.searchParams.get('announce');

  const svc = createServiceRoleClient();
  const nowIso = new Date().toISOString();

  try {
    // Detect the first-ever generation for this month so the scheduled 1st-of-
    // month run announces exactly once; re-runs (manual regenerate) stay silent
    // unless forced. This is the idempotent "post once" guard, no extra column.
    const { data: existing, error: readError } = await svc.from('pulse_reports').select('payload').eq('month', month).maybeSingle();
    if (readError) throw new Error(readError.message); // an approval must not be lost to a failed read
    const isFirstGeneration = !existing;

    const { payload, changed } = overPrevious((existing?.payload ?? null) as PulsePayload | null, await computePulse(svc, month, nowIso));
    if (changed) {
      const { error } = await svc
        .from('pulse_reports')
        .upsert({ month, payload, updated_at: nowIso }, { onConflict: 'month' });
      if (error) {
        console.error('[pulse-generate] upsert failed:', error.message);
        return NextResponse.json({ error: 'Failed to store report' }, { status: 500 });
      }
      announceChange(month);
    }

    // Announce to Discord (which carries the Reddit draft as a spoiler). A
    // failed post never fails generation, since the row is already written.
    let announced: AnnounceResult | null = null;
    const shouldAnnounce = announceMode === '1' || announceMode === 'preview' || (announceMode !== '0' && isFirstGeneration);
    if (announceMode === '1' && !approved(payload.headline)) {
      // A forced post needs an approved headline. The automatic first post goes out without one (owner, 2026-12-26).
      announced = { ok: false, skipped: 'no_approved_headline' };
    } else if (shouldAnnounce) {
      announced = await announcePulse(payload, { preview: announceMode === 'preview' });
    }

    return NextResponse.json({
      ok: true,
      month,
      firstGeneration: isFirstGeneration,
      changed,
      droppedHeadline: payload.headline?.droppedText ?? null,
      headline: {
        fandom: payload.fandom?.name ?? null,
        plays: payload.community.plays,
        newFans: payload.community.newFans,
      },
      announced: announced
        ? {
            ok: announced.ok,
            skipped: announced.skipped ?? null,
            status: announced.status ?? null,
            ...(announced.message ? { preview: announced.message } : {}),
          }
        : null,
    });
  } catch (err) {
    console.error('[pulse-generate]', err);
    return NextResponse.json({ error: 'Generation failed' }, { status: 500 });
  }
}
