import { NextResponse } from 'next/server';

import { adminNotFound } from '@/lib/admin/guard';
import { cronForSite, isCronAuthorized } from '@/lib/cron-auth';
import { runInsights } from '@/lib/insta/insights/run';
import { hasInstaToken, instaAuthHeader, instaGraphVersion, instaIgUserId, instaSecrets, instaTokenSetOnEnv } from '@/lib/insta/env';
import { instaMode } from '@/lib/insta/flags';
import { createMetaClient, realFetch } from '@/lib/insta/meta/client';
import { cronPreflight } from '@/lib/insta/publish/cron';
import { errorText } from '@/lib/insta/redact';
import { logRun } from '@/lib/insta/store';

import type { NextRequest } from 'next/server';

// GET /api/cron/insta-insights (INSTA-1 lane D), `17 */6 * * *` (the vercel.json entry belongs to ORCH). Read only on Meta: the account check (which is
// also the token check), the publishing quota, the insights of the posts the API published, the token age alert, and the retention of old rows.
// Besides the checks of cronPreflight, it does nothing when INSTA_MODE is not 'api' (200 skipped 'mode') or the token or account id is not set
// (200 skipped 'no_token'). The pause does not stop it: it only reads.
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export async function GET(req: NextRequest): Promise<NextResponse | Response> {
  if (!isCronAuthorized(req)) return adminNotFound();
  // All three Vercel projects deploy this app with the same vercel.json: only the kpop build runs the Instagram crons (200 { skipped: true } elsewhere).
  const skip = cronForSite(['kpop']);
  if (skip) return skip;
  const pre = await cronPreflight(req);
  if ('stop' in pre) return pre.stop;
  const { db, runId } = pre.go;
  if (instaMode() !== 'api') return NextResponse.json({ ok: true, skipped: 'mode' });
  const userId = instaIgUserId();
  if (!hasInstaToken() || userId === null) return NextResponse.json({ ok: true, skipped: 'no_token' });
  try {
    const meta = createMetaClient({ fetch: realFetch, userId, auth: instaAuthHeader, secrets: instaSecrets, version: instaGraphVersion(), allowWrites: false });
    const r = await runInsights({ db, meta, runId, now: () => new Date(), secrets: instaSecrets(), tokenSetOnEnv: instaTokenSetOnEnv() });
    return NextResponse.json({ ok: true, tokenOk: r.tokenOk, postsRead: r.postsRead, postsFailed: r.postsFailed, alert: r.alert });
  } catch (err) {
    const text = errorText(err, instaSecrets());
    console.error('[cron/insta-insights] failed:', text);
    await logRun(db, { runId, kind: 'insights', outcome: 'fail', detail: { error: text } }, instaSecrets()).catch(() => undefined);
    return NextResponse.json({ ok: false, skipped: 'insights_failed' });
  }
}
