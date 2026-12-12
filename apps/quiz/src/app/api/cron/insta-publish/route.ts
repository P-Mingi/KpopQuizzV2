import { NextResponse } from 'next/server';

import { adminNotFound } from '@/lib/admin/guard';
import { cronForSite, isCronAuthorized } from '@/lib/cron-auth';
import { hasInstaToken, instaAuthHeader, instaGraphVersion, instaIgUserId, instaSecrets } from '@/lib/insta/env';
import { dryRun, instaMode } from '@/lib/insta/flags';
import { createMetaClient, realFetch } from '@/lib/insta/meta/client';
import { cronPreflight } from '@/lib/insta/publish/cron';
import { runPublisher } from '@/lib/insta/publish/run';
import { mediaHost, rightsGate } from '@/lib/insta/publish/wire';
import { logRun } from '@/lib/insta/store';
import { errorText } from '@/lib/insta/redact';

import type { NextRequest } from 'next/server';

// GET /api/cron/insta-publish (INSTA-1 lane D), schedule `7,22,37,52 * * * *` (the vercel.json entry belongs to ORCH). One post per run.
// Besides the checks of cronPreflight, it does nothing, in this order:
//   INSTA_MODE is not 'api' (default 'kit')      200 { ok: true, skipped: 'mode' }     Meta is never called
//   the general pause is on (default)            200 { ok: true, skipped: 'paused' }
//   the token or the account id is not set       200 { ok: true, skipped: 'no_token' }
// Dry run (INSTA_DRY_RUN is not '0', or insta_settings.dry_run): the Meta client is built read-only, so no write call can leave.
// The answer carries a reason and a post id, never a caption, a URL or a token.
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export async function GET(req: NextRequest): Promise<NextResponse | Response> {
  if (!isCronAuthorized(req)) return adminNotFound();
  // All three Vercel projects deploy this app with the same vercel.json: only the kpop build runs the Instagram crons (200 { skipped: true } elsewhere).
  const skip = cronForSite(['kpop']);
  if (skip) return skip;
  const pre = await cronPreflight(req);
  if ('stop' in pre) return pre.stop;
  const { db, settings, runId } = pre.go;
  if (instaMode() !== 'api') return NextResponse.json({ ok: true, skipped: 'mode' });
  if (settings.paused) return NextResponse.json({ ok: true, skipped: 'paused' });
  const userId = instaIgUserId();
  if (!hasInstaToken() || userId === null) return NextResponse.json({ ok: true, skipped: 'no_token' });

  const dry = dryRun(settings.dry_run);
  try {
    const meta = createMetaClient({
      fetch: realFetch, userId, auth: instaAuthHeader, secrets: instaSecrets, version: instaGraphVersion(), allowWrites: !dry,
    });
    const r = await runPublisher({ db, meta, media: mediaHost(db), gate: rightsGate(db), settings, dry, runId, now: () => new Date(), secrets: instaSecrets() });
    return NextResponse.json({ ok: true, dry, outcome: r.outcome, reason: r.reason, postId: r.postId });
  } catch (err) {
    const text = errorText(err, instaSecrets());
    console.error('[cron/insta-publish] failed:', text);
    await logRun(db, { runId, kind: 'publish', outcome: 'fail', detail: { error: text } }, instaSecrets()).catch(() => undefined);
    return NextResponse.json({ ok: false, skipped: 'publish_failed' });
  }
}
