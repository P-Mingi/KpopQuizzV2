import { randomUUID } from 'node:crypto';

import { NextResponse } from 'next/server';

import { adminNotFound } from '@/lib/admin/guard';
import { cronForSite, isCronAuthorized } from '@/lib/cron-auth';
import { errorText } from '@/lib/insta/redact';
import { cronPreflight } from '@/lib/insta/publish/cron';
import { runScheduler } from '@/lib/insta/schedule/run';
import { dbSources } from '@/lib/insta/schedule/sources';
import { logRun } from '@/lib/insta/store';

import type { NextRequest } from 'next/server';

// GET /api/cron/insta-schedule (INSTA-1 lane D), weekly, Sunday (the vercel.json entry belongs to ORCH). Fills the week after the run with DRAFTS from the
// slots of insta_slots: quiz, Kpopdle, birthdays, debate, and the article ideas the owner accepted. It works in any INSTA_MODE (the kit needs drafts too)
// and while the general pause is on: it never calls Meta and never approves anything. The answer carries counts only.
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export async function GET(req: NextRequest): Promise<NextResponse | Response> {
  if (!isCronAuthorized(req)) return adminNotFound();
  // All three Vercel projects deploy this app with the same vercel.json: only the kpop build runs the Instagram crons (200 { skipped: true } elsewhere).
  const skip = cronForSite(['kpop']);
  if (skip) return skip;
  const pre = await cronPreflight(req);
  if ('stop' in pre) return pre.stop;
  const { db } = pre.go;
  const runId = randomUUID();
  try {
    const r = await runScheduler({ db, sources: dbSources(db), now: () => new Date(), runId });
    return NextResponse.json({ ok: true, ...r });
  } catch (err) {
    const text = errorText(err);
    console.error('[cron/insta-schedule] failed:', text);
    await logRun(db, { runId, kind: 'plan', outcome: 'fail', detail: { error: text } }).catch(() => undefined);
    return NextResponse.json({ ok: false, skipped: 'plan_failed' });
  }
}
